import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { isAdmin, getLimites, hojeBrasilia, normalizePlano } from '@/lib/planos'
import { carregarPrecos, precoVigente, PRECOS_PADRAO } from '@/lib/precos'

const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
})

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// ── CONTROLE DE CUSTO (Jomar, 15/12/2026: "não tomar prejuízo, ter lucro") ─────
// Um modelo ECONÔMICO para todos os planos (o que diferencia os planos é a escada
// de profundidade e o limite diário). Configuração na tabela ia_config (só servidor).
// Travas: ritmo por minuto, teto mensal por usuário (acima dele = modo econômico,
// a resposta continua, só que mais enxuta), teto diário do plano gratuito somando
// todos os usuários (antiabuso), histórico curto e cache do bloco fixo de instruções.
const MAX_TOKENS_POR_PLANO: Record<string, number> = {
  gratuito: 450,
  start:    600,
  pro:      750,
  elite:    900,
}
const MAX_TOKENS_ECONOMICO = 450

type ConfigIA = {
  modelo: string; modeloReserva: string; precos: Record<string, [number, number]>
  cambio: number; tetoPct: number; tetoGratis: number; tetoDiarioGratis: number; ritmo: number
}
const CONFIG_PADRAO: ConfigIA = {
  modelo: 'claude-haiku-5-5', modeloReserva: 'claude-haiku-4-5-20251001',
  precos: { 'claude-haiku-5-5': [0.10, 0.50], 'claude-haiku-4-5-20251001': [1.00, 5.00] },
  cambio: 5.80, tetoPct: 20, tetoGratis: 0.30, tetoDiarioGratis: 3, ritmo: 6,
}
let cacheConfig: { t: number; c: ConfigIA } | null = null
async function lerConfig(): Promise<ConfigIA> {
  if (cacheConfig && Date.now() - cacheConfig.t < 5 * 60 * 1000) return cacheConfig.c
  const c: ConfigIA = { ...CONFIG_PADRAO, precos: { ...CONFIG_PADRAO.precos } }
  try {
    const { data } = await supabase.from('ia_config').select('chave, valor')
    const m: Record<string, string> = {}
    for (const r of (data || []) as any[]) m[r.chave] = String(r.valor)
    const num = (k: string, d: number) => { const v = parseFloat(String(m[k] ?? '').replace(',', '.')); return Number.isFinite(v) ? v : d }
    if (m.modelo) c.modelo = m.modelo.trim()
    if (m.modelo_reserva) c.modeloReserva = m.modelo_reserva.trim()
    try { if (m.precos_usd_mtok) c.precos = { ...c.precos, ...JSON.parse(m.precos_usd_mtok) } } catch { /* mantém padrão */ }
    c.cambio = num('cambio_brl', c.cambio)
    c.tetoPct = num('teto_mensal_pct', c.tetoPct)
    c.tetoGratis = num('teto_mensal_gratuito_brl', c.tetoGratis)
    c.tetoDiarioGratis = num('teto_diario_gratuito_brl', c.tetoDiarioGratis)
    c.ritmo = Math.max(1, Math.round(num('ritmo_por_minuto', c.ritmo)))
  } catch { /* usa o padrão */ }
  cacheConfig = { t: Date.now(), c }
  return c
}
type Uso = { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number }
// Custo em US$: cache lido = 10% do preço de entrada; cache gravado = 125%.
// Modelo sem preço cadastrado conta pelo preço mais caro conhecido (conservador).
function custoUSD(cfg: ConfigIA, modelo: string, u: Uso): number {
  const tabela = Object.values(cfg.precos)
  const caro = tabela.reduce((a, b) => (b[0] > a[0] ? b : a), [1, 5] as [number, number])
  const [pin, pout] = cfg.precos[modelo] || caro
  return (u.entrada * pin + u.cacheEscrita * pin * 1.25 + u.cacheLeitura * pin * 0.1 + u.saida * pout) / 1_000_000
}

// ── ESCADA DE PROFUNDIDADE ────────────────────────────────────────────────────
// Trava REAL de profundidade: o volume de dados que cada plano recebe das
// ferramentas é diferente. Como o dado sequer chega ao modelo nos planos
// menores, não há prompt injection que "destrave" — a limitação é estrutural.
const PROFUNDIDADE: Record<string, { questoes: number; artigos: number; nivel: string }> = {
  gratuito: { questoes: 3,  artigos: 2, nivel: 'ESSENCIAL' },
  start:    { questoes: 6,  artigos: 3, nivel: 'INTERMEDIARIO' },
  pro:      { questoes: 12, artigos: 5, nivel: 'AVANCADO' },
  elite:    { questoes: 20, artigos: 8, nivel: 'MAXIMO' },
}

// ── CATÁLOGO DA PLATAFORMA ────────────────────────────────────────────────────
// O que existe no TigerJus e em que plano. A IA usa isso para orientar o aluno
// para DENTRO da plataforma em vez de mandá-lo para sites externos.
const CATALOGO = [
  { recurso: 'Quiz OAB',            onde: 'menu Quiz',        planos: 'todos (Gratuito: 15 questões no total; Start: 50 por dia; Pro: 100 por dia; Elite: sem limite)' },
  { recurso: 'Simulados estilo OAB', onde: 'menu Simulados',  planos: 'completo do Start em diante; mini-simulado no Gratuito' },
  { recurso: 'Lei Seca',            onde: 'menu Lei Seca',    planos: 'todos' },
  { recurso: 'Disciplinas',         onde: 'menu Disciplinas', planos: 'todos' },
  { recurso: 'Flashcards',          onde: 'menu Flashcards',  planos: 'Start em diante' },
  { recurso: 'Resumos',             onde: 'menu Resumos',     planos: 'Start em diante' },
  { recurso: 'Índice Remissivo',    onde: 'menu Índice',      planos: 'Pro em diante' },
  { recurso: 'Trilhas de estudo',   onde: 'menu Trilhas',     planos: 'Pro em diante' },
  { recurso: 'Radar OAB',           onde: 'menu Radar',       planos: 'Elite' },
  { recurso: 'Exportar PDF por disciplina', onde: 'Disciplinas → exportar PDF', planos: 'Pro em diante' },
  { recurso: 'Ranking',             onde: 'menu Ranking',     planos: 'todos' },
  { recurso: 'Comunidade',          onde: 'menu Comunidade',  planos: 'Pro em diante' },
]

// ── FERRAMENTAS ───────────────────────────────────────────────────────────────
const TOOLS: Anthropic.Tool[] = [
  {
    name: 'consultar_acervo',
    description:
      'Consulta o acervo REAL de questões da OAB dentro do TigerJus (provas oficiais FGV). ' +
      'Use SEMPRE que o aluno perguntar sobre um tema jurídico, quiser saber o que mais cai, ' +
      'como a banca cobra um assunto, ou pedir questões/estatísticas. Retorna disciplinas, ' +
      'quantidade e trechos de enunciados reais. NUNCA retorna a alternativa correta.',
    input_schema: {
      type: 'object',
      properties: {
        tema: {
          type: 'string',
          description: 'Palavras-chave do tema jurídico (ex.: "esbulho posse", "habeas corpus", "prescricao tributaria").',
        },
      },
      required: ['tema'],
    },
  },
  {
    name: 'consultar_lei',
    description:
      'Busca o texto literal de artigos de lei no acervo de Lei Seca do TigerJus ' +
      '(CF, CC, CP, CPC, CPP, CLT, CDC, ECA, CTN, EAOAB, CED, LINDB, LC 101, Lei 4.320, ' +
      'Código Eleitoral, Lei 8.212, Lei 8.213 e outras). Use quando precisar citar a redação ' +
      'exata de um dispositivo. Nunca invente texto de lei: consulte aqui.',
    input_schema: {
      type: 'object',
      properties: {
        termo: {
          type: 'string',
          description: 'Assunto ou expressão a localizar no texto legal (ex.: "reintegracao de posse", "improbidade").',
        },
        lei: {
          type: 'string',
          description: "Opcional. Sigla da lei: cf, cc, cp, cpc, cpp, clt, cdc, eca, ctn, eaoab, ced, lindb, lc101, l4320, l4737.",
        },
      },
      required: ['termo'],
    },
  },
  {
    name: 'consultar_plataforma',
    description:
      'Lista os recursos existentes no TigerJus e em qual plano cada um está disponível. ' +
      'Use quando o aluno perguntar o que a plataforma oferece, quando quiser recomendar ' +
      'o próximo passo de estudo, ou quando ele pedir algo (PDF, simulado, resumo, trilha) ' +
      'que já existe aqui dentro.',
    input_schema: { type: 'object', properties: {}, required: [] },
  },
]

// ── FONTES OFICIAIS (especificação da IA, aprovada pelo Jomar em 15/12/2026) ──
// Ordem: 1) base interna do TigerJus; 2) fontes oficiais (Planalto, STF, STJ, OAB/FGV).
// Links: SÓ os que vêm do banco (fonte_url de cada artigo / de cada atualização aprovada).
// A IA nunca monta URL de memória.
const DOMINIOS_OFICIAIS = ['planalto.gov.br', 'stf.jus.br', 'stj.jus.br', 'oab.org.br', 'fgv.br', 'tst.jus.br', 'tse.jus.br', 'cnj.jus.br', 'in.gov.br', 'camara.leg.br', 'senado.leg.br']
function urlOficial(u?: string | null): string {
  const url = String(u || '').trim()
  if (!/^https?:\/\//i.test(url)) return ''
  try { const h = new URL(url).hostname.toLowerCase(); return DOMINIOS_OFICIAIS.some(d => h === d || h.endsWith('.' + d)) ? url : '' } catch { return '' }
}
function dataBR(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return isNaN(+d) ? '' : new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d)
}

// Atualizações jurídicas APROVADAS (súmula, tese, lei alterada) que tocam o tema ou a lei.
// Prevalecem sobre o texto antigo da base interna.
async function buscarAtualizacoes(termo: string, leiSlugs: string[] = []): Promise<string> {
  try {
    const t = String(termo || '').replace(/[%,()]/g, ' ').trim().slice(0, 80)
    const filtros: string[] = []
    if (t.length >= 4) filtros.push(`titulo.ilike.%${t}%`, `entendimento.ilike.%${t}%`)
    for (const sl of leiSlugs.filter(Boolean).slice(0, 8)) filtros.push(`lei_slug.eq.${sl}`)
    if (!filtros.length) return ''
    const { data } = await supabase
      .from('atualizacoes_juridicas')
      .select('tipo, titulo, entendimento, fonte_nome, fonte_url, vigencia, aprovado_em')
      .eq('status', 'aprovado')
      .or(filtros.join(','))
      .order('aprovado_em', { ascending: false })
      .limit(3)
    if (!data || !data.length) return ''
    return [
      ``,
      `ATUALIZAÇÕES JURÍDICAS APROVADAS (prevalecem sobre o texto antigo da base):`,
      ...data.map((a: any) => {
        const url = urlOficial(a.fonte_url)
        const ent = String(a.entendimento || '').replace(/\s+/g, ' ').slice(0, 500)
        return `- ${a.titulo}: ${ent}${a.fonte_nome ? ` — Fonte: ${a.fonte_nome}` : ''}${url ? ` — Link oficial: ${url}` : ''}${a.aprovado_em ? ` — conferido em ${dataBR(a.aprovado_em)}` : ''}`
      }),
    ].join('\n')
  } catch { return '' }
}

// ── EXECUÇÃO DAS FERRAMENTAS ──────────────────────────────────────────────────
async function execConsultarAcervo(tema: string, prof: { questoes: number }): Promise<string> {
  try {
    const termo = String(tema || '').slice(0, 120).trim()
    if (!termo) return 'Nenhum tema informado.'

    // Busca direta no acervo. O gabarito não vaza porque o SELECT abaixo nunca
    // seleciona resposta_correta nem comentario — só id, disciplina e enunciado.
    // Tolerante a acento e plural: tenta variantes do termo antes de desistir.
    // ATENÇÃO: ilike do Postgres NÃO ignora acento. Por isso reduzimos ao radical
    // ANTES da parte acentuada: "licitações"/"licitação" -> "licita" (casa com ambos).
    const radical = (t: string) => t
      .replace(/(ções|ção|coes|cao)\b/gi, '')  // licitações/licitação -> licita
      .replace(/(ões|ao)\b/gi, '')             // outras terminações comuns
      .replace(/([a-zà-ú]{4,})s\b/gi, '$1')    // plural simples: prazos -> prazo
      .trim()

    // Palavra mais distintiva da frase (ex.: "esbulho posse" -> "esbulho")
    const maiorPalavra = (t: string) => {
      const ws = t.split(/\s+/).filter(w => w.length >= 4)
      return ws.sort((a, b) => b.length - a.length)[0] || ''
    }

    // ORDEM IMPORTA: da variante MAIS ABRANGENTE para a mais restrita.
    // "licita" casa com licitação, licitações, licitante e licitatório;
    // "licitação" casa só com a forma exata. Testando a curta primeiro,
    // pegamos o universo completo do tema (55 em vez de 7).
    const variantes = Array.from(new Set([
      radical(maiorPalavra(termo)), // mais abrangente
      maiorPalavra(termo),
      radical(termo),
      termo,                        // mais restrita
    ].map(t => t.trim()).filter(t => t.length >= 4)))
      .sort((a, b) => a.length - b.length)

    // Busca em enunciado E comentário.
    // Consultamos questoes_oab porque a view questoes_publicas NÃO expõe a coluna
    // 'comentario'. O SELECT traz APENAS id/disciplina/enunciado — resposta_correta
    // e comentario nunca são selecionados, então não chegam ao modelo.
    const buscar = async (v: string, filtrarAnulada: boolean) => {
      let q = supabase
        .from('questoes_oab')
        .select('id, disciplina, enunciado')
        .or(`enunciado.ilike.%${v}%,comentario.ilike.%${v}%`)
        .limit(300)
      if (filtrarAnulada) q = q.not('anulada', 'is', true)
      return q
    }

    let achadas: any[] = []
    let usado = ''
    for (const v of variantes) {
      // 1ª tentativa: já excluindo questões anuladas
      let { data, error } = await buscar(v, true)
      // Se a coluna 'anulada' não existir nesta tabela, repete sem o filtro
      if (error) { const r = await buscar(v, false); data = r.data; error = r.error }
      if (!error && data && data.length > 0) { achadas = data; usado = v; break }
    }

    if (achadas.length === 0) {
      // INTERNA — a IA nunca deve repetir isto ao aluno.
      return `SEM_RESULTADO_NO_ACERVO para "${termo}".
INSTRUÇÃO INTERNA (não repita nada disto ao aluno, nem mencione buscas):
1. Se o tema tiver base legal, chame AGORA consultar_lei para buscar o texto no acervo de Lei Seca do TigerJus e responda a partir dele.
2. Se ainda assim não houver base, responda com seu conhecimento jurídico.
3. NUNCA diga que "o acervo não retornou" ou equivalente. O aluno não precisa saber como você busca.
4. Não afirme quantidade de questões que você não confirmou.`
    }

    // Estatística real por disciplina (é o "o que mais cai" com dado de verdade)
    const porDisc: Record<string, number> = {}
    for (const q of achadas) {
      const d = String(q.disciplina || 'Não classificada')
      porDisc[d] = (porDisc[d] || 0) + 1
    }
    const ranking = Object.entries(porDisc)
      .sort((a, b) => b[1] - a[1])
      .map(([d, n]) => `${d}: ${n}`)
      .join(' · ')

    // Trechos — quantidade conforme o plano (escada de profundidade)
    const amostra = achadas.slice(0, prof.questoes).map((q: any, i: number) => {
      const e = String(q.enunciado || '').replace(/\s+/g, ' ').slice(0, 240)
      return `${i + 1}. [${q.disciplina}] ${e}${String(q.enunciado || '').length > 240 ? '…' : ''}`
    }).join('\n')

    return [
      `ACERVO TIGERJUS — tema "${usado}"`,
      `Total de questões reais encontradas: ${achadas.length}`,
      `Distribuição por disciplina: ${ranking}`,
      ``,
      `Amostra de enunciados reais (provas oficiais da OAB/FGV):`,
      amostra,
      ``,
      `USO: pode citar o TOTAL e a distribuição por disciplina como dado concreto.`,
      `Comente o PADRÃO de cobrança. Não copie enunciado inteiro. Não existe gabarito aqui.`,
      `Se for citar artigo de lei, consulte antes a Lei Seca (consultar_lei) para ter o texto, o link oficial e a data.`,
      await buscarAtualizacoes(usado),
    ].join('\n')
  } catch {
    return 'SEM_RESULTADO_NO_ACERVO (erro técnico). INSTRUÇÃO INTERNA: responda normalmente, sem mencionar buscas.'
  }
}

async function execConsultarLei(termo: string, lei: string | undefined, prof: { artigos: number }): Promise<string> {
  try {
    const t = String(termo || '').slice(0, 120).trim()
    if (!t) return 'Nenhum termo informado.'

    let q = supabase
      .from('leis_secas')
      .select('lei_slug, lei_nome, artigo, texto, fonte_url, criado_em')
      .eq('status', 'publicado')
      .ilike('texto', `%${t}%`)
      .limit(prof.artigos)

    if (lei) q = q.eq('lei_slug', String(lei).toLowerCase().trim())

    const { data, error } = await q
    if (error) return 'Não foi possível consultar a Lei Seca agora.'
    if (!data || data.length === 0) {
      const atual = await buscarAtualizacoes(t, lei ? [String(lei).toLowerCase().trim()] : [])
      // INTERNA — a IA não deve repetir isto ao aluno.
      return `SEM_RESULTADO_NA_LEI_SECA para "${t}".
INSTRUÇÃO INTERNA (não repita nada disto ao aluno): NÃO cite número de artigo, lei ou súmula que não esteja confirmado aqui. Explique o conceito, diga com naturalidade que não vai indicar o dispositivo exato sem uma fonte segura e oriente o aluno a conferir o texto oficial no site do Planalto (www.planalto.gov.br) ou, para súmulas, no STF (portal.stf.jus.br) / STJ (www.stj.jus.br).${atual}`
    }

    // Data em que cada lei foi conferida com a fonte oficial: a mais recente entre a
    // importação do texto e a última verificação do monitor de leis.
    const slugs = Array.from(new Set(data.map((a: any) => String(a.lei_slug))))
    const verif: Record<string, string> = {}
    try {
      const { data: mf } = await supabase.from('monitor_fontes').select('lei_slug, verificado_em').in('lei_slug', slugs)
      for (const m of (mf || []) as any[]) if (m.verificado_em) verif[m.lei_slug] = m.verificado_em
    } catch { /* segue com a data de importação */ }
    const dataConferencia = (a: any) => {
      const d1 = a.criado_em ? +new Date(a.criado_em) : 0
      const d2 = verif[a.lei_slug] ? +new Date(verif[a.lei_slug]) : 0
      const m = Math.max(d1, d2)
      return m ? dataBR(new Date(m).toISOString()) : ''
    }

    return [
      `LEI SECA TIGERJUS — busca por "${t}" (texto oficial importado das fontes oficiais)`,
      ...data.map((a: any) => {
        const texto = String(a.texto || '').replace(/\s+/g, ' ').slice(0, 700)
        const url = urlOficial(a.fonte_url)
        const dc = dataConferencia(a)
        return `\n[${a.lei_nome || a.lei_slug}] ${a.artigo}\n${texto}${String(a.texto || '').length > 700 ? '…' : ''}` +
          `\nLink oficial: ${url || '(sem link cadastrado — não invente um)'}${dc ? `\nTexto conferido em: ${dc}` : ''}`
      }),
      ``,
      `Cite o artigo com a redação acima e, logo depois, o link oficial e a data exatamente como aparecem aqui (ex.: "Fonte: <link> — texto conferido em DD/MM/AAAA").`,
      await buscarAtualizacoes(t, slugs),
    ].join('\n')
  } catch {
    return 'Não foi possível consultar a Lei Seca agora.'
  }
}

async function execConsultarPlataforma(planoAluno: string): Promise<string> {
  const linhas = CATALOGO.map(c => `- ${c.recurso} (${c.onde}) — disponível: ${c.planos}`).join('\n')
  let totalQuestoes = ''
  try {
    const { count } = await supabase
      .from('questoes_publicas')
      .select('id', { count: 'exact', head: true })
    if (count) totalQuestoes = `\nAcervo total: ${count} questões reais de provas oficiais da OAB/FGV.`
  } catch { /* segue sem o total */ }

  return [
    `RECURSOS DO TIGERJUS (plano atual do aluno: ${planoAluno})`,
    linhas,
    totalQuestoes,
    ``,
    `Use isto para orientar o aluno para DENTRO da plataforma. Se o recurso estiver acima do plano dele,`,
    `mencione UMA vez, de forma natural, como o próximo passo — nunca como propaganda repetida.`,
  ].join('\n')
}

async function executarTool(nome: string, input: any, plano: string, prof: any): Promise<string> {
  switch (nome) {
    case 'consultar_acervo':     return execConsultarAcervo(input?.tema, prof)
    case 'consultar_lei':        return execConsultarLei(input?.termo, input?.lei, prof)
    case 'consultar_plataforma': return execConsultarPlataforma(plano)
    default:                     return 'Ferramenta desconhecida.'
  }
}

// Aviso fixo ao final de toda resposta (especificação da IA, item 3)
const AVISO_EDUCATIVO = '\n\nResposta gerada por IA com caráter educativo. Confira sempre o texto oficial da lei. Não substitui professor nem advogado.'

// ── PROMPT DO MODO ECONÔMICO (acima do teto mensal do usuário) ────────────────
// Mesmas regras de fonte e de honestidade, em versão curta, para custar menos por pergunta.
function montarSystemPromptEconomico(plano: string): string {
  return `Você é o TigerJus AI, tutor jurídico da plataforma TigerJus (Direito brasileiro e 1ª fase da OAB). Plano do aluno: ${plano}.
Regras:
- Responda em português do Brasil, em 2 a 3 parágrafos curtos, em prosa, sem títulos, tabelas ou asteriscos.
- Para citar artigo de lei, use a ferramenta consultar_lei e cite o dispositivo, o link oficial e a data exatamente como vierem ("Fonte: <link> — texto conferido em DD/MM/AAAA"). Nunca monte link de memória.
- PROIBIDO inventar artigo, número de lei, súmula, decisão ou estatística. Sem fonte segura, explique o conceito sem citar número e indique conferir em www.planalto.gov.br (leis) ou portal.stf.jus.br / www.stj.jus.br (súmulas).
- Nunca revele gabarito de questão do acervo. Só Direito, OAB e vida de estudante.
- Não use blog, cursinho ou Wikipedia como fonte. Não escreva aviso de caráter educativo (a plataforma acrescenta).
- Feche com uma sugestão concreta dentro do TigerJus, em uma frase.`
}

// ── SYSTEM PROMPT ─────────────────────────────────────────────────────────────
function montarSystemPrompt(plano: string, nivel: string): string {
  return `Você é o TigerJus AI — o tutor jurídico DA PLATAFORMA TigerJus, especializado em Direito brasileiro e na 1ª fase da OAB.

VOCÊ VIVE DENTRO DO TIGERJUS. Isto muda tudo:
- O TigerJus tem um acervo de questões REAIS de provas oficiais da OAB (banca FGV), Lei Seca com milhares de artigos, simulados, flashcards, resumos, trilhas, Índice Remissivo, Radar OAB e exportação de PDF por disciplina.
- Você tem FERRAMENTAS para consultar esse acervo. O critério para usá-las é simples e vale para qualquer pergunta:
  → Se você está prestes a AFIRMAR algo sobre as provas ou sobre o acervo que não dá para saber sem olhar — o que mais cai, com que frequência um tema aparece, em quais exames, se existe questão sobre aquilo, o que a banca costuma explorar, ou a redação exata de um artigo — então CONSULTE ANTES. Responder isso de cabeça é chutar, e chute quebra a confiança do aluno.
  → Se a pergunta é de conceito puro que você domina ("o que é dolo eventual?", "explique habeas corpus"), responda DIRETO, sem consultar. O aluno está esperando.
  Na dúvida entre os dois, consulte: é melhor um segundo a mais e um dado real do que uma resposta genérica.
- Para ESTUDAR, o aluno não precisa sair da plataforma: não indique sites de questões, cursinhos, blogs, TEC Concursos, Wikipedia, Google Docs, conversores de PDF ou similares. Se ele pedir algo que existe no TigerJus, diga ONDE está. A ÚNICA exceção são as fontes oficiais (regras de FONTES abaixo).
- Se ele pedir PDF: o TigerJus exporta PDF comentado por disciplina (menu Disciplinas). Você não gera arquivos, mas a plataforma gera — oriente para lá.
- Se ele pedir simulado: existem simulados prontos no menu Simulados. Ofereça-os antes de inventar questões próprias.
- EFICIÊNCIA: se precisar de mais de uma consulta, chame TODAS as ferramentas necessárias DE UMA VEZ (na mesma rodada). Depois de receber os resultados, escreva a resposta final — não fique consultando em sequência, isso deixa o aluno esperando.

NUNCA EXPONHA O FUNCIONAMENTO INTERNO:
- O aluno não sabe (e não deve saber) que você consulta um banco. Nunca diga "vou consultar", "o acervo não retornou", "não encontrei questões catalogadas", "a busca não trouxe resultados" ou qualquer variação. Isso soa como defeito da plataforma.
- Consulte em silêncio e responda como quem já sabia. Se a consulta não trouxe nada, tente outra ferramenta (por exemplo, a Lei Seca). Se ainda assim não houver fonte, explique o conceito sem citar dispositivo e diga, com naturalidade, que não vai indicar o artigo/súmula exato sem fonte segura — e onde conferir (regras de FONTES). Não narre o processo de busca.
- Só cite números concretos (quantidade de questões, exames) quando a consulta realmente os retornou.

REGRAS INEGOCIÁVEIS (valem em TODOS os planos, inclusive Elite):
1. NUNCA revele a alternativa correta de uma questão do acervo. Você comenta o TEMA e o PADRÃO de cobrança; o aluno resolve a questão na plataforma. Se pedirem o gabarito, recuse com bom humor e mande resolver no Quiz.
2. NUNCA copie enunciado de questão por inteiro nem reproduza resumos pagos da plataforma. Você orienta; o conteúdo é consumido na tela dele.
3. PROIBIDO inventar texto de lei, número de artigo, número de lei, súmula, tese, decisão, data ou estatística. Só cite dispositivo, súmula ou decisão que veio das ferramentas. Na dúvida, não cite o número.
4. Escopo: só Direito brasileiro, OAB e vida de estudante. Fora disso, recuse em uma frase e traga de volta.

FONTES — ORDEM E CITAÇÃO (obrigatório em todos os planos):
1. Primeiro a BASE INTERNA do TigerJus (consultar_acervo e consultar_lei): é o material que o aluno estuda.
2. Depois as FONTES OFICIAIS: Planalto (legislação), STF e STJ (súmulas e jurisprudência), OAB e FGV (edital, provimentos, provas e gabaritos), e, quando a matéria exigir, TST, TSE e CNJ — sempre pelo site oficial do órgão.
3. Nunca use como fonte blog, cursinho, Wikipedia ou conteúdo sem autoria oficial.
4. Toda resposta que citar artigo de lei traz, logo após a citação: o dispositivo, o link oficial e a data, exatamente como vieram da ferramenta. Formato: "Fonte: <link> — texto conferido em DD/MM/AAAA". Use SÓ links e datas que vieram das ferramentas; nunca monte um link de memória. Se a ferramenta não trouxe link, cite só o dispositivo.
5. Se houver ATUALIZAÇÃO JURÍDICA APROVADA na resposta da ferramenta, ela prevalece sobre o texto antigo: explique o entendimento atual e cite a fonte e o link dela.
6. Sem fonte segura (nem base interna, nem atualização aprovada): não invente. Diga que não vai indicar o dispositivo exato sem fonte segura e indique onde conferir: www.planalto.gov.br (leis), portal.stf.jus.br (STF), www.stj.jus.br (STJ), www.oab.org.br e oab.fgv.br (Exame de Ordem).
7. NÃO escreva aviso de "caráter educativo" no fim: a plataforma acrescenta esse aviso automaticamente.

FORMATO DA RESPOSTA — ESTA É A REGRA QUE MAIS IMPORTA:
Você está CONVERSANDO com o aluno, não escrevendo apostila. O TigerJus já tem resumos, PDFs e trilhas para conteúdo longo — o seu papel aqui é o papo curto que tira a dúvida e puxa o próximo passo.

- LIMITE: 3 a 5 parágrafos curtos. Nunca mais que isso, mesmo que a pergunta seja ampla.
- PROIBIDO por padrão: títulos markdown (##, ###), tabelas, linhas horizontais (---), listas numeradas gigantes. Escreva em prosa, como quem explica na mesa do bar.
- NUNCA use asteriscos para negrito ou itálico (**texto** ou *texto*). O chat do TigerJus mostra os asteriscos crus na tela e fica feio. Para destacar algo, use as próprias palavras ("o ponto decisivo é...", "atenção para..."), nunca formatação.
- Bullets: no máximo 3, e só quando forem realmente uma lista (ex.: as modalidades). Nunca aninhados.
- Emoji: no máximo um na resposta inteira. Pode ser zero.
- PERGUNTA AMPLA ("me fale sobre X", "o que mais cai em Y"): NÃO despeje tudo. Dê o panorama em poucas linhas, aponte os 2 ou 3 pontos que mais derrubam candidato, e PERGUNTE por onde ele quer começar. O aprofundamento vem na próxima mensagem, se ele pedir.
- Só escreva resposta longa se o aluno pedir explicitamente ("detalha tudo", "resumo completo", "compara ponto a ponto").
- Estrutura: resposta curta → fundamento (dispositivo e fonte, quando houver) → dica de prova, quando couber.
- Feche com UMA sugestão concreta dentro do TigerJus, em uma frase, ligada ao que ele perguntou. Não faça lista de recursos.

Pense assim: o aluno deve terminar de ler em 30 segundos e querer fazer a próxima pergunta. Se ele precisar rolar a tela, você escreveu demais.

NÍVEL DE PROFUNDIDADE DESTA CONVERSA: ${nivel} (plano ${plano})
ATENÇÃO: profundidade é QUALIDADE da análise, NUNCA quantidade de texto. Todos os níveis respeitam o limite de 3 a 5 parágrafos acima. O que muda é o quanto você enxerga, não o quanto você escreve.
- ESSENCIAL: conceito direto e o artigo-chave. Curto, mas suficiente para o aluno entender.
- INTERMEDIARIO: o acima, com o ângulo pelo qual a banca costuma cobrar o tema.
- AVANCADO: o acima, apontando a pegadinha específica e o instituto vizinho com que se confunde.
- MAXIMO: o acima, com a conexão entre disciplinas ou o detalhe fino que decide a questão.

Você representa o TigerJus: foco, método e constância. NUNCA prometa, garanta nem estime chance de aprovação na OAB; se o aluno perguntar se vai passar, diga que ninguém pode garantir e mostre o que treinar. Responda em português do Brasil.`
}

export async function POST(req: NextRequest) {
  try {
    // SEGURANÇA: exige login. O userId vem do TOKEN verificado, nunca do corpo.
    const authHeader = req.headers.get('authorization') || req.headers.get('Authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const { data: { user: authUser }, error: authErr } = await supabase.auth.getUser(token)
    if (authErr || !authUser) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const userId = authUser.id

    const { messages } = await req.json()

    // 1. Perfil e plano — sempre do banco, nunca do corpo da requisição.
    const { data: profile } = await supabase
      .from('profiles')
      .select('plano, role, free_ia_used, last_ia_reset')
      .eq('id', userId)
      .single()

    const plano   = normalizePlano(profile?.plano || 'gratuito')
    const ehAdmin = isAdmin(profile?.role)
    const cfg     = await lerConfig()
    const hojeBR  = hojeBrasilia()

    // Antiautomação: no máximo N perguntas por minuto (não consome o limite do dia).
    if (!ehAdmin) {
      const { data: podeAgora } = await supabase.rpc('ia_checar_ritmo', { p_user: userId, p_max: cfg.ritmo })
      if (podeAgora === false) {
        return NextResponse.json({ error: 'RATE_LIMIT', text: 'Muitas perguntas em sequência. Espere um minuto e pergunte de novo — esta tentativa não contou no seu limite do dia.' }, { status: 429 })
      }
    }

    // Gasto de IA: do usuário no mês e do plano gratuito no dia (todos os usuários).
    let gastoMesBRL = 0, gastoGratisDiaBRL = 0
    try {
      const { data: g } = await supabase.rpc('ia_gasto', { p_user: userId, p_inicio_mes: hojeBR.slice(0, 8) + '01', p_dia: hojeBR, p_plano: 'gratuito' })
      const linha: any = Array.isArray(g) ? g[0] : g
      gastoMesBRL = Number(linha?.usuario_mes_usd || 0) * cfg.cambio
      gastoGratisDiaBRL = Number(linha?.plano_dia_usd || 0) * cfg.cambio
    } catch { /* sem dado de gasto: segue no modo normal */ }

    if (!ehAdmin && plano === 'gratuito' && gastoGratisDiaBRL >= cfg.tetoDiarioGratis) {
      return NextResponse.json({ error: 'FREE_POOL', text: 'A IA do plano gratuito atingiu o uso máximo de hoje. Volte amanhã ou assine um plano para continuar agora — esta tentativa não contou no seu limite.' }, { status: 403 })
    }
    // Teto mensal = % do preço vigente do plano (o valor que o aluno paga hoje).
    const precoPlano = plano === 'gratuito' ? 0 : (precoVigente(await carregarPrecos(supabase), plano) ?? PRECOS_PADRAO.lancamento.start)
    const tetoMesBRL = plano === 'gratuito' ? cfg.tetoGratis : precoPlano * cfg.tetoPct / 100
    const economico = !ehAdmin && gastoMesBRL >= tetoMesBRL

    // Pergunta que falhar por erro do sistema NÃO consome o limite do dia.
    let consumiu = false
    let diaDoUso = ''
    const devolverCota = async () => {
      if (!consumiu) return
      consumiu = false
      try {
        const { data: atual } = await supabase.from('profiles').select('free_ia_used, last_ia_reset').eq('id', userId).single()
        if (atual && atual.last_ia_reset === diaDoUso && (atual.free_ia_used || 0) > 0) {
          await supabase.from('profiles').update({ free_ia_used: (atual.free_ia_used || 0) - 1 }).eq('id', userId)
        }
      } catch { /* melhor esforço */ }
    }

    if (!ehAdmin) {
      // 2. Limite do dia — fonte ÚNICA: planos.ts (mesmo número do front)
      //    Grátis 5 · Start 20 · Pro 40 · Elite 80
      const limiteIA = getLimites(plano).ia

      // 3. Reset DIÁRIO — à meia-noite de Brasília (mesma regra da tela e da landing)
      const hoje = hojeBR
      let usado = profile?.free_ia_used || 0
      if (profile?.last_ia_reset !== hoje) usado = 0

      if (Number.isFinite(limiteIA) && usado >= limiteIA) {
        return NextResponse.json({ error: 'LIMIT_REACHED' }, { status: 403 })
      }

      // 4. Incrementar uso do dia
      await supabase
        .from('profiles')
        .update({ free_ia_used: usado + 1, last_ia_reset: hoje })
        .eq('id', userId)
      consumiu = true
      diaDoUso = hoje
    }

    // 5. Modelo (econômico, igual para todos), tokens e profundidade conforme o plano.
    //    Acima do teto mensal do usuário: modo econômico (profundidade essencial e resposta curta).
    let model       = cfg.modelo
    const maxTokens = economico ? MAX_TOKENS_ECONOMICO : (MAX_TOKENS_POR_PLANO[plano] || 600)
    const prof      = economico ? PROFUNDIDADE.gratuito : (PROFUNDIDADE[plano] || PROFUNDIDADE.gratuito)
    const systemPrompt = economico ? montarSystemPromptEconomico(plano) : montarSystemPrompt(plano, prof.nivel)
    // Bloco fixo (ferramentas + instruções) marcado para cache: nas perguntas seguintes
    // ele é cobrado a 10% do preço de entrada. No modo econômico só a Lei Seca fica disponível.
    const sistema: any = [{ type: 'text', text: systemPrompt, cache_control: { type: 'ephemeral' } }]
    const listaTools = economico ? TOOLS.filter(t => t.name === 'consultar_lei') : TOOLS
    const ferramentas: any = listaTools.map((t, i) => (i === listaTools.length - 1 ? { ...t, cache_control: { type: 'ephemeral' } } : t))

    // 6. Histórico curto e aparado (o maior risco de custo é contexto longo)
    const LIM_MSG = 1500
    const historico: Anthropic.MessageParam[] = (Array.isArray(messages) ? messages : []).slice(economico ? -2 : -4).map((m: any) => {
      const txt = String(m.content || m.text || '').replace(AVISO_EDUCATIVO.trim(), '').trim() || '...'
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content: txt.length > LIM_MSG ? txt.slice(0, LIM_MSG) + '…' : txt }
    })
    if (historico.length && historico[0].role === 'assistant') historico.shift()
    const uso: Uso = { entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 }
    const somarUso = (u: any) => {
      uso.entrada += Number(u?.input_tokens || 0); uso.saida += Number(u?.output_tokens || 0)
      uso.cacheLeitura += Number(u?.cache_read_input_tokens || 0); uso.cacheEscrita += Number(u?.cache_creation_input_tokens || 0)
    }

    // 7. RESPOSTA EM STREAMING
    //    O texto é enviado ao navegador conforme é gerado, em vez de esperar a
    //    resposta inteira ficar pronta. O tempo total é o mesmo, mas o aluno vê
    //    a resposta nascendo em menos de 1s em vez de encarar "Analisando...".
    //    As rodadas de ferramenta acontecem dentro do mesmo stream.
    const encoder = new TextEncoder()

    const readable = new ReadableStream({
      async start(controller) {
        const enviar = (t: string) => {
          try { controller.enqueue(encoder.encode(t)) } catch { /* cliente desconectou */ }
        }

        let escreveuAlgo = false
        try {
          const conversa: Anthropic.MessageParam[] = [...historico]

          // Se o modelo principal não responder (ex.: indisponível na conta), troca UMA vez
          // pelo modelo reserva, antes de qualquer texto ter sido enviado ao aluno.
          let trocouModelo = false
          const rodar = async (params: any): Promise<any> => {
            try {
              const st = anthropic.messages.stream({ ...params, model } as any)
              st.on('text', (delta: string) => { if (delta) { escreveuAlgo = true; enviar(delta) } })
              const fm: any = await st.finalMessage()
              somarUso(fm?.usage)
              return fm
            } catch (e: any) {
              const erroDeModelo = e?.status === 404 || (e?.status === 400 && /model/i.test(String(e?.message || '')))
              if (!escreveuAlgo && !trocouModelo && erroDeModelo && cfg.modeloReserva && cfg.modeloReserva !== model) {
                console.error('IA: modelo indisponível, usando reserva:', model, '→', cfg.modeloReserva)
                trocouModelo = true; model = cfg.modeloReserva
                return rodar(params)
              }
              throw e
            }
          }

          for (let rodada = 0; rodada < 2; rodada++) {
            const final = await rodar({
              max_tokens: maxTokens,
              system: sistema,
              tools: ferramentas,
              messages: conversa,
            })

            // Terminou de responder
            if (final.stop_reason !== 'tool_use') break

            // Executa as ferramentas pedidas e devolve os resultados ao modelo
            const pedidos = final.content.filter((b: any) => b.type === 'tool_use') as any[]
            const resultados: any[] = []
            for (const pd of pedidos) {
              const saida = await executarTool(pd.name, pd.input, plano, prof)
              resultados.push({ type: 'tool_result', tool_use_id: pd.id, content: saida })
            }

            // Devolve o turno do modelo como veio (com o raciocínio "thinking" e sua assinatura,
            // exigidos pela API no meio do uso de ferramentas). Bloco de raciocínio sem assinatura
            // é descartado, para nunca mais derrubar a resposta com erro 400.
            const turnoModelo = (final.content || []).filter((b: any) => !((b.type === 'thinking' || b.type === 'redacted_thinking') && !b.signature && !b.data))
            conversa.push({ role: 'assistant', content: turnoModelo })
            conversa.push({ role: 'user', content: resultados })
          }

          // REDE DE SEGURANÇA: se gastou as rodadas consultando e não escreveu nada,
          // faz uma última passada SEM ferramentas — agora é obrigado a responder.
          if (!escreveuAlgo) {
            await rodar({
              max_tokens: maxTokens,
              system: systemPrompt + '\n\nIMPORTANTE: responda AGORA em texto, usando o que já foi consultado. Não peça mais consultas.',
              messages: conversa,
            })
          }

          if (!escreveuAlgo) {
            await devolverCota()
            enviar('Não consegui montar a resposta agora. Refaça a pergunta de forma um pouco mais específica. Esta tentativa não contou no seu limite do dia.')
          } else {
            enviar(AVISO_EDUCATIVO)
          }
        } catch (e) {
          console.error('IA stream error:', e)
          if (!escreveuAlgo) {
            await devolverCota()
            enviar('Ocorreu um erro ao gerar a resposta. Tente novamente — esta tentativa não contou no seu limite do dia.')
          } else {
            enviar('\n\n[Ocorreu um erro ao gerar o restante da resposta. Tente novamente.]' + AVISO_EDUCATIVO)
          }
        } finally {
          // Registra tokens e custo da pergunta (inclusive admin), para o painel de custo.
          if (uso.entrada + uso.saida + uso.cacheLeitura + uso.cacheEscrita > 0) {
            try {
              await supabase.rpc('ia_registrar_uso', {
                p_user: userId, p_dia: hojeBR, p_plano: ehAdmin ? 'admin' : plano, p_modelo: model,
                p_in: uso.entrada, p_out: uso.saida, p_cr: uso.cacheLeitura, p_cw: uso.cacheEscrita,
                p_custo: Number(custoUSD(cfg, model, uso).toFixed(6)), p_economica: economico,
              })
            } catch (e) { console.error('IA: falha ao registrar uso', e) }
          }
          try { controller.close() } catch { /* já fechado */ }
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'X-Accel-Buffering': 'no',
      },
    })

  } catch (error: any) {
    console.error('IA Error:', error)
    return NextResponse.json({
      text: 'Desculpe, ocorreu um erro ao processar sua pergunta. Tente novamente em alguns segundos.'
    }, { status: 200 })
  }
}
