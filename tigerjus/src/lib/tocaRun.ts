// Motor da Toca do Tigre: decide quem recebe cada e-mail e dispara os envios.
//
// Regras do Tigre (valem para todos os agentes):
//   - nunca envia para administradores;
//   - respeita o descadastro (feito em lib/email.ts);
//   - no máximo 1 e-mail de relacionamento por aluno a cada 20 horas;
//   - cada etapa (ex.: boas-vindas dia 1) é enviada uma única vez por aluno;
//   - teto diário de 90 envios (o plano grátis do Resend permite 100/dia);
//   - só roda agente marcado como ativo em public.toca_agentes.
//   - avisos de serviço (Águia: vencimento; Cortesia: plano bonificado parado ou no fim do prazo) e o relatório ao administrador
//     (Macaco) são transacionais: não contam a regra das 20 horas nem o opt-out.
//
// Datas: profiles.ultimo_acesso é gravado em data UTC pelo /api/xp, por isso
// as contas de "dias sem acessar" e "streak" usam o dia UTC.

import { createHash } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { cotaDoAluno } from '@/lib/cota'
import { rank } from '@/lib/trocaPlano'
import { enviarEmail, urlBase, type ConteudoEmail } from '@/lib/email'
import { getNivelByXp, getNextNivel, normalizePlano } from '@/lib/planos'
import { avisoPrecoNovo, brl as valorBR, carregarDescontoAnual, carregarPrecos, emLancamento, precoNormal, precoVigente } from '@/lib/precos'

export type SlugAgente = 'arara' | 'onca' | 'coruja' | 'elefante' | 'aguia' | 'beija-flor' | 'tucano' | 'jacare' | 'macaco' | 'lobo-guara' | 'cortesia' | 'comunicado'
export const AGENTES_IMPLEMENTADOS: SlugAgente[] = ['arara', 'onca', 'coruja', 'elefante', 'aguia', 'beija-flor', 'tucano', 'jacare', 'macaco', 'lobo-guara', 'cortesia', 'comunicado']

const ASSINATURA: Record<SlugAgente, { emoji: string; nome: string }> = {
  arara: { emoji: '🦜', nome: 'Arara' },
  onca: { emoji: '🐆', nome: 'Onça' },
  coruja: { emoji: '🦉', nome: 'Coruja' },
  elefante: { emoji: '🐘', nome: 'Elefante' },
  aguia: { emoji: '🦅', nome: 'Águia' },
  'beija-flor': { emoji: '🐦', nome: 'Beija-flor' },
  tucano: { emoji: '🪶', nome: 'Tucano' },
  jacare: { emoji: '🐊', nome: 'Jacaré' },
  macaco: { emoji: '🐒', nome: 'Macaco' },
  'lobo-guara': { emoji: '🐺', nome: 'Lobo-guará' },
  cortesia: { emoji: '🐯', nome: 'Tigre' },
  comunicado: { emoji: '🐯', nome: 'Tigre' },
}

/** Avisos de serviço: não respeitam a regra das 20 h nem o opt-out de marketing. */
const TRANSACIONAIS: SlugAgente[] = ['aguia', 'macaco', 'cortesia']

export const TETO_DIARIO = 90
const INTERVALO_MIN_HORAS = 20
const PAUSA_MS = 600 // Resend: até 2 requisições por segundo

type Aluno = {
  id: string; email: string; nome: string | null; plano: string | null
  streak: number | null; ultimo_acesso: string | null; created_at: string
  xp?: number | null; referral_code?: string | null; cortesia_ate?: string | null
}

export type EnvioPlanejado = {
  aluno: Aluno
  tipo: string
  assunto: string
  conteudo: ConteudoEmail
  /** Ação que precisa dar certo antes do e-mail sair (ex.: trocar o plano). false = não envia. */
  antes?: () => Promise<boolean>
}

export type ResultadoAgente = {
  agente: SlugAgente
  planejados: number
  enviados: number
  ignorados: number
  erros: number
  destinatarios: string[]
  simulacao: boolean
  /** E-mails que saíram de fato nesta execução (base do resumo ao administrador). */
  envios?: { nome: string | null; email: string; assunto: string; conteudo: ConteudoEmail }[]
}

// ─── utilidades de data ──────────────────────────────────────────────────────

function hojeUTC(): string {
  return new Date().toISOString().slice(0, 10)
}
function diasEntre(dataA: string, dataB: string): number {
  return Math.round((Date.parse(dataB + 'T00:00:00Z') - Date.parse(dataA + 'T00:00:00Z')) / 86_400_000)
}
function diaSemanaPortoVelho(): number {
  const d = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Porto_Velho', weekday: 'short' }).format(new Date())
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(d)
}
const pausa = (ms: number) => new Promise(r => setTimeout(r, ms))
function hojeBrasilia(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}
function somaDias(dataIso: string, n: number): string {
  return new Date(Date.parse(dataIso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)
}
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const brl = (v: number) => 'R$ ' + v.toFixed(2).replace('.', ',')
const nomePlano = (p?: string | null) => ({ start: 'Start', plus: 'Pro', pro: 'Pro', elite: 'Elite' } as Record<string, string>)[String(p || '').toLowerCase()] || 'pago'

// ─── dados ───────────────────────────────────────────────────────────────────

async function alunos(): Promise<Aluno[]> {
  const { data } = await supabaseAdmin()
    .from('profiles')
    .select('id, email, nome, plano, streak, ultimo_acesso, created_at, role, xp, referral_code, cortesia_ate')
    .neq('role', 'admin')
    .not('email', 'is', null)
  // Sócios não são alunos: ficam fora de todos os agentes (inclusive da regra da cortesia).
  return ((data as (Aluno & { role: string | null })[]) || []).filter(a => a.email && !ehEquipe(a))
}

/** Tipos já enviados com sucesso para cada aluno (para não repetir etapa). */
async function tiposJaEnviados(userIds: string[], prefixo: string): Promise<Set<string>> {
  if (!userIds.length) return new Set()
  const { data } = await supabaseAdmin()
    .from('email_envios')
    .select('user_id, tipo')
    .in('user_id', userIds)
    .eq('status', 'enviado')
    .like('tipo', `${prefixo}%`)
  return new Set((data || []).map(r => `${r.user_id}|${r.tipo}`))
}

/** Alunos que já receberam e-mail de relacionamento nas últimas 20 horas. */
async function recebeuRecentemente(): Promise<Set<string>> {
  const desde = new Date(Date.now() - INTERVALO_MIN_HORAS * 3_600_000).toISOString()
  const { data } = await supabaseAdmin()
    .from('email_envios')
    .select('user_id')
    .eq('status', 'enviado')
    .not('agente', 'is', null)
    .neq('tipo', 'teste')
    .neq('tipo', 'previa')
    .gte('created_at', desde)
  return new Set((data || []).map(r => String(r.user_id)))
}

export async function enviadosHoje(): Promise<number> {
  const { count } = await supabaseAdmin()
    .from('email_envios')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'enviado')
    .gte('created_at', hojeUTC() + 'T00:00:00Z')
  return count || 0
}

type Desempenho = { total: number; acertos: number; porDisciplina: { disciplina: string; total: number; acertos: number }[] }

async function desempenho(userIds: string[], desdeIso: string): Promise<Map<string, Desempenho>> {
  // O app grava cada quiz em public.quiz_resultados (disciplina, acertos, total).
  const mapa = new Map<string, Desempenho>()
  if (!userIds.length) return mapa
  const { data } = await supabaseAdmin()
    .from('quiz_resultados')
    .select('user_id, disciplina, acertos, total')
    .in('user_id', userIds)
    .gte('created_at', desdeIso)
    .limit(20000)
  for (const r of (data || []) as { user_id: string; disciplina: string | null; acertos: number | null; total: number | null }[]) {
    const total = Math.max(0, r.total || 0)
    const acertos = Math.min(total, Math.max(0, r.acertos || 0))
    if (!total) continue
    const d = mapa.get(r.user_id) || { total: 0, acertos: 0, porDisciplina: [] }
    d.total += total
    d.acertos += acertos
    const nome = (r.disciplina || 'Outras').trim()
    let disc = d.porDisciplina.find(x => x.disciplina === nome)
    if (!disc) { disc = { disciplina: nome, total: 0, acertos: 0 }; d.porDisciplina.push(disc) }
    disc.total += total
    disc.acertos += acertos
    mapa.set(r.user_id, d)
  }
  return mapa
}

function pior(d?: Desempenho, minimo = 3) {
  const c = (d?.porDisciplina || []).filter(x => x.total >= minimo)
  return c.sort((a, b) => a.acertos / a.total - b.acertos / b.total)[0]
}
function melhor(d?: Desempenho, minimo = 3) {
  const c = (d?.porDisciplina || []).filter(x => x.total >= minimo)
  return c.sort((a, b) => b.acertos / b.total - a.acertos / a.total)[0]
}
const pct = (a: number, t: number) => (t ? Math.round((a / t) * 100) : 0)

// ─── agentes ─────────────────────────────────────────────────────────────────

async function planoArara(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const ja = await tiposJaEnviados(lista.map(a => a.id), 'boas_vindas_')
  const app = urlBase() + '/dashboard'
  const out: EnvioPlanejado[] = []
  for (const a of lista) {
    // Sequência em etapas: d0 → d1 → d3. Uma etapa por execução; a regra das
    // 20 horas impede duas no mesmo dia. Quem se cadastrou antes de a Arara
    // existir (mais de 2 dias) não entra na sequência.
    const dias = diasEntre(a.created_at.slice(0, 10), hoje)
    const fez = (e: string) => ja.has(`${a.id}|boas_vindas_${e}`)
    let etapa: 'd0' | 'd1' | 'd3' | null = null
    if (!fez('d0')) etapa = dias <= 2 ? 'd0' : null
    else if (!fez('d1')) etapa = dias >= 1 && dias <= 4 ? 'd1' : null
    else if (!fez('d3')) etapa = dias >= 3 && dias <= 7 ? 'd3' : null
    if (!etapa) continue
    const tipo = `boas_vindas_${etapa}`
    if (etapa === 'd0') out.push({ aluno: a, tipo, assunto: '🐯 Bem-vindo à selva: seus primeiros passos no TigerJus', conteudo: {
      nome: a.nome, titulo: 'Sua jornada até a OAB começa agora',
      paragrafos: [
        'Que bom ter você no TigerJus! Aqui você estuda para a 1ª fase da OAB com questões oficiais da FGV, comentários com a lei seca e, no plano Elite, a IA TIGER Exclusiva, uma tutora que explica tudo de forma simples.',
        'Para começar com o pé direito: responda a Questão do Dia, faça um quiz curto na disciplina em que você tem mais dificuldade e leia na Lei Seca os artigos que aparecerem nos comentários.',
        'Dez minutos por dia já fazem diferença. O segredo é a constância.',
      ],
      botao: { texto: 'Começar a estudar', url: app },
    } })
    if (etapa === 'd1') out.push({ aluno: a, tipo, assunto: '🦜 Já respondeu a Questão do Dia de hoje?', conteudo: {
      nome: a.nome, titulo: 'Um hábito pequeno que muda tudo',
      paragrafos: [
        'Todo dia o TigerJus separa uma Questão do Dia para você. Ela vale XP extra e mantém sua sequência de estudos (a famosa streak) viva.',
        'Errou? Ótimo: leia o comentário e o artigo de lei que aparece logo abaixo. É assim que o conteúdo fixa.',
      ],
      botao: { texto: 'Responder a questão do dia', url: app },
    } })
    if (etapa === 'd3') out.push({ aluno: a, tipo, assunto: '🐯 Conheça a Lei Seca e a IA TIGER Exclusiva do TigerJus', conteudo: {
      nome: a.nome, titulo: 'Duas ferramentas para estudar melhor',
      paragrafos: [
        'IA TIGER Exclusiva (plano Elite): tire dúvidas, peça para explicar um artigo ou entender por que errou uma questão. Ela responde com base na lei seca, indicando a fonte oficial, em linguagem simples.',
        'Lei Seca: os principais códigos e leis cobrados na OAB, organizados por artigo, para você ler direto da fonte.',
        'Comece hoje pela Lei Seca, disponível no seu plano. Uma dúvida resolvida agora é uma dúvida a menos no dia da prova.',
      ],
      botao: { texto: 'Abrir o TigerJus', url: app },
    } })
  }
  return out
}

async function planoOnca(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const ja = await tiposJaEnviados(lista.map(a => a.id), 'reativacao_')
  // Cada etapa tem um dia de folga (3–4, 7–8, 14–15): se a regra das 20 horas barrar no dia
  // certo (ex.: o Beija-flor escreveu na véspera), o aviso sai no dia seguinte em vez de se perder.
  const etapaDe = (d: number) => [3, 7, 14].find(e => d === e || d === e + 1)
  const alvo = lista.filter(a => a.ultimo_acesso && etapaDe(diasEntre(a.ultimo_acesso, hoje)))
  const desdeIso = new Date(Date.now() - 60 * 86_400_000).toISOString()
  const perf = await desempenho(alvo.map(a => a.id), desdeIso)
  const app = urlBase() + '/dashboard'
  const out: EnvioPlanejado[] = []
  for (const a of alvo) {
    const dias = diasEntre(a.ultimo_acesso as string, hoje)
    const etapa = etapaDe(dias) as number
    const tipo = `reativacao_${etapa}d_${a.ultimo_acesso}`
    if (ja.has(`${a.id}|${tipo}`)) continue
    const fraca = pior(perf.get(a.id))
    const dica = fraca
      ? `Uma sugestão para voltar: ${fraca.disciplina} foi a disciplina em que você mais errou ultimamente. Que tal 5 questões só dela hoje?`
      : 'Uma sugestão para voltar: comece pela Questão do Dia. É rápida e já reativa o seu ritmo.'
    const textos: Record<number, { assunto: string; titulo: string; abertura: string }> = {
      3: { assunto: '🐆 A selva sentiu sua falta', titulo: `Faz ${dias} dias que você não aparece`, abertura: 'Parece pouco, mas é o suficiente para o cérebro começar a esquecer o que você estudou. Uma revisão rápida agora segura tudo no lugar.' },
      7: { assunto: '🐆 Uma semana longe da OAB? Vamos voltar juntos', titulo: 'Uma semana sem estudar no TigerJus', abertura: 'Acontece com todo mundo: a rotina aperta e o estudo fica para depois. O importante é retomar, mesmo que seja com 10 minutos hoje.' },
      14: { assunto: '🐆 Seu treino para a OAB continua te esperando', titulo: 'Duas semanas longe da selva', abertura: 'Sabemos que a vida corre. Mas o preparo para a OAB vem de pequenos passos repetidos. Que tal dar o primeiro passo de volta hoje?' },
    }
    const t = textos[etapa]
    out.push({ aluno: a, tipo, assunto: t.assunto, conteudo: {
      nome: a.nome, titulo: t.titulo, paragrafos: [t.abertura, dica], botao: { texto: 'Voltar a estudar', url: app },
    } })
  }
  return out
}

async function planoCoruja(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const ontem = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10)
  const ja = await tiposJaEnviados(lista.map(a => a.id), `streak_${hoje}`)
  const app = urlBase() + '/dashboard'
  return lista
    .filter(a => (a.streak || 0) >= 2 && a.ultimo_acesso === ontem && !ja.has(`${a.id}|streak_${hoje}`))
    .map(a => ({ aluno: a, tipo: `streak_${hoje}`, assunto: `🦉 Sua sequência de ${a.streak} dias está em risco`, conteudo: {
      nome: a.nome, titulo: `Não deixe a sua streak de ${a.streak} dias acabar hoje`,
      paragrafos: [
        `Você vem estudando há ${a.streak} dias seguidos. Isso é disciplina de tigre!`,
        'Hoje você ainda não entrou no TigerJus. Basta entrar até o fim do dia (21h no horário de Brasília) para manter a sequência.',
      ],
      botao: { texto: 'Manter minha streak', url: app },
    } }))
}

async function planoElefante(lista: Aluno[], forcar = false): Promise<EnvioPlanejado[]> {
  if (!forcar && diaSemanaPortoVelho() !== 1) return [] // só às segundas
  const hoje = hojeUTC()
  const ja = await tiposJaEnviados(lista.map(a => a.id), `relatorio_${hoje}`)
  const desdeIso = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const perf = await desempenho(lista.map(a => a.id), desdeIso)
  const app = urlBase() + '/dashboard'
  const out: EnvioPlanejado[] = []
  for (const a of lista) {
    const d = perf.get(a.id)
    if (!d || d.total === 0) continue // quem não estudou na semana fica com a Onça
    const tipo = `relatorio_${hoje}`
    if (ja.has(`${a.id}|${tipo}`)) continue
    const p = pct(d.acertos, d.total)
    const fraca = pior(d, 2)
    const forte = melhor(d, 2)
    const paragrafos = [
      `Nos últimos 7 dias você respondeu ${d.total} ${d.total === 1 ? 'questão' : 'questões'} e acertou ${d.acertos} (${p}% de aproveitamento).`,
    ]
    if (forte) paragrafos.push(`Seu ponto forte foi ${forte.disciplina}: ${pct(forte.acertos, forte.total)}% de acertos.`)
    if (fraca && fraca.disciplina !== forte?.disciplina) paragrafos.push(`Para esta semana, foque em ${fraca.disciplina}, onde você acertou ${pct(fraca.acertos, fraca.total)}%. Revisar a lei seca dessa matéria antes das questões ajuda muito.`)
    paragrafos.push(p >= 70
      ? 'Você está num ótimo ritmo de treino. Siga assim.'
      : 'Lembre: na 1ª fase da OAB, a nota mínima é de 40 acertos em 80. Use a semana para treinar onde você mais errou.')
    out.push({ aluno: a, tipo, assunto: `🐘 Seu relatório da semana: ${p}% de acertos`, conteudo: {
      nome: a.nome, titulo: 'Como foi a sua semana no TigerJus', paragrafos, botao: { texto: 'Ver meu desempenho', url: app },
    } })
  }
  return out
}


/** Carta de 3 dias antes do vencimento. `novo` é o aviso de preço, só para quem pagou outro valor. */
function cartaAguiaAntes(nome: string | null, plano: string, url: string, dias: number, fim: string, novo: string | null): Pick<EnvioPlanejado, 'assunto' | 'conteudo'> {
  return { assunto: `🦅 Seu plano ${plano} vence em ${dias} dias`, conteudo: {
    nome, titulo: `Seu plano ${plano} vale até ${fmtData(fim)}`,
    paragrafos: [
      'A assinatura do TigerJus não renova sozinha: nada é cobrado sem você pedir. Para continuar com todos os recursos, basta renovar.',
      ...(novo ? [novo] : []),
      'Se renovar agora, o novo período começa só quando o atual terminar. Você não perde nenhum dia.',
    ],
    botao: { texto: `Renovar o plano ${plano}`, url },
  } }
}

/**
 * Prova do aviso de preço: manda a carta de exemplo SÓ ao administrador (ou à nossa caixa de testes, reconhecida pelo resumo), com os preços do painel,
 * e conta quantos assinantes receberiam o aviso. Não escreve a aluno nem marca envio de aluno.
 */
const CAIXA_DE_TESTES = 'fafcb4fa5fe1e262dfa38f63d3d836719dc865d540a067f16d5164134b09c50c'
export async function provarAvisoRenovacao(paraTeste?: unknown) {
  const caixa = String(paraTeste || '').trim().toLowerCase()
  const nossa = createHash('sha256').update(caixa).digest('hex') === CAIXA_DE_TESTES
  const db = supabaseAdmin()
  const [tabela, desconto, { data, error }] = await Promise.all([carregarPrecos(db), carregarDescontoAnual(db),
    db.from('assinaturas').select('plano, valor, inicio, fim').eq('status', 'ativo').gte('fim', new Date().toISOString())])
  if (error) throw new Error(error.message)
  const ativos = (data || []) as { plano: string; valor: number; inicio: string; fim: string }[]
  const inicio = new Date(Date.now() - 27 * 86_400_000).toISOString(), fim = new Date(Date.now() + 3 * 86_400_000).toISOString()
  const novo = avisoPrecoNovo(tabela, desconto, { plano: 'pro', valor: 14.99, inicio, fim })
  const carta = cartaAguiaAntes('Aluno Exemplo', nomePlano('pro'), `${urlBase()}/checkout?plan=pro`, 3, fim, novo)
  const r = await enviarEmail({ para: nossa ? caixa : (process.env.EMAIL_ADMIN || ADMIN_PADRAO).trim(), assunto: `[TESTE] ${carta.assunto}`, tipo: 'previa', agente: 'aguia', marketing: false,
    conteudo: { ...carta.conteudo, agente: ASSINATURA.aguia } })
  return { enviado: r.ok, aviso: novo, periodosAtivos: ativos.length, avisosPrevistos: ativos.map(a => avisoPrecoNovo(tabela, desconto, a)).filter(Boolean) }
}

// Águia — aviso de vencimento da assinatura (não há renovação automática).
// Etapas: 3 dias antes, no dia (ou véspera) e logo depois de vencer.
async function planoAguia(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const db = supabaseAdmin()
  const desde = new Date(Date.now() - 4 * 86_400_000).toISOString()
  const limite = Date.now() + 5 * 86_400_000
  const ids = lista.map(a => a.id)
  if (!ids.length) return []
  // Fim do acesso pago = o fim mais distante entre os períodos ativos (inclui renovação já paga).
  const [{ data }, tabela, desconto] = await Promise.all([
    db.from('assinaturas').select('user_id, plano, valor, inicio, fim').in('user_id', ids).eq('status', 'ativo').gte('fim', desde),
    carregarPrecos(db), carregarDescontoAnual(db),
  ])
  type Periodo = { plano: string; valor: number; inicio: string; fim: string }
  const fimPorAluno = new Map<string, Periodo>()
  for (const r of (data || []) as (Periodo & { user_id: string })[]) {
    const atual = fimPorAluno.get(r.user_id)
    if (!atual || new Date(r.fim).getTime() > new Date(atual.fim).getTime()) fimPorAluno.set(r.user_id, r)
  }
  const ja = await tiposJaEnviados(ids, 'vencimento_')
  const out: EnvioPlanejado[] = []
  for (const a of lista) {
    const v = fimPorAluno.get(a.id)
    if (!v || new Date(v.fim).getTime() > limite) continue
    const dataFim = v.fim.slice(0, 10)
    const dias = diasEntre(hoje, dataFim)
    const etapa = dias >= 2 && dias <= 3 ? 'antes' : dias >= 0 && dias <= 1 ? 'dia' : dias >= -3 && dias <= -1 ? 'depois' : null
    if (!etapa) continue
    const tipo = `vencimento_${etapa}_${dataFim}`
    if (ja.has(`${a.id}|${tipo}`)) continue
    const plano = nomePlano(v.plano)
    const url = `${urlBase()}/checkout?plan=${encodeURIComponent(String(v.plano || 'pro').toLowerCase() === 'plus' ? 'pro' : String(v.plano || 'pro').toLowerCase())}`
    const novo = avisoPrecoNovo(tabela, desconto, v)
    if (etapa === 'antes') out.push({ aluno: a, tipo, ...cartaAguiaAntes(a.nome, plano, url, dias, v.fim, novo) })
    if (etapa === 'dia') out.push({ aluno: a, tipo, assunto: dias === 0 ? `🦅 Seu plano ${plano} vence hoje` : `🦅 Seu plano ${plano} vence amanhã`, conteudo: {
      nome: a.nome, titulo: dias === 0 ? 'Último dia do seu plano' : 'Seu plano vence amanhã',
      paragrafos: [
        `Seu acesso ao plano ${plano} termina em ${fmtData(v.fim)}. Depois disso, a conta volta ao plano gratuito, sem multa e sem cobrança.`,
        'Seu histórico, seu XP e sua sequência de estudos continuam salvos. Renove para não perder o ritmo na reta da OAB.',
      ],
      botao: { texto: 'Renovar agora', url },
    } })
    if (etapa === 'depois') out.push({ aluno: a, tipo, assunto: `🦅 Seu plano ${plano} venceu`, conteudo: {
      nome: a.nome, titulo: 'Sua conta voltou ao plano gratuito',
      paragrafos: [
        `O período do plano ${plano} terminou em ${fmtData(v.fim)}. Nenhum valor foi cobrado.`,
        'Tudo o que você conquistou continua aqui: XP, nível, histórico e desempenho. Para voltar a ter todos os recursos, é só renovar.',
      ],
      botao: { texto: 'Voltar ao plano', url },
    } })
  }
  return out
}

// Beija-flor — estímulo diário: quem não entrou hoje (ou ontem) recebe "você está quase lá".
// Máximo de 1 a cada 48 horas. A Coruja cuida de quem tem sequência de 2+ dias.
async function planoBeijaFlor(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const ontem = somaDias(hoje, -1)
  const alvo = lista.filter(a => {
    if (!a.ultimo_acesso) return false
    const d = diasEntre(a.ultimo_acesso, hoje)
    return d === 2 || (d === 1 && (a.streak || 0) < 2)
  })
  const ja = await tiposJaEnviados(alvo.map(a => a.id), 'estimulo_')
  const perf = await desempenho(alvo.map(a => a.id), new Date(Date.now() - 30 * 86_400_000).toISOString())
  const app = urlBase() + '/dashboard'
  const out: EnvioPlanejado[] = []
  for (const a of alvo) {
    if (ja.has(`${a.id}|estimulo_${hoje}`) || ja.has(`${a.id}|estimulo_${ontem}`)) continue
    const xp = Math.max(0, a.xp || 0)
    const nivel = getNivelByXp(xp)
    const prox = getNextNivel(xp)
    const fraca = pior(perf.get(a.id))
    const paragrafos: string[] = []
    let assunto = '🐦 Sua meta de hoje leva só 10 minutos'
    let titulo = 'Uma questão hoje mantém você no jogo'
    if (prox) {
      const faltam = prox.xp_min - xp
      const caminho = Math.min(99, Math.max(1, Math.round(((xp - nivel.xp_min) / (prox.xp_min - nivel.xp_min)) * 100)))
      const questoes = Math.max(1, Math.ceil(faltam / 100))
      if (caminho >= 60 || faltam <= 1500) {
        assunto = `🐦 Você está quase lá: faltam ${faltam.toLocaleString('pt-BR')} XP para ${prox.nome}`
        titulo = `Você já fez ${caminho}% do caminho até ${prox.nome}`
        paragrafos.push(`Você parou no nível ${nivel.nome}, com ${xp.toLocaleString('pt-BR')} XP. Faltam ${faltam.toLocaleString('pt-BR')} XP para chegar a ${prox.nome}: são cerca de ${questoes} ${questoes === 1 ? 'questão certa' : 'questões certas'}.`)
      } else {
        paragrafos.push(`Você está no nível ${nivel.nome}, com ${xp.toLocaleString('pt-BR')} XP. Cada questão certa vale 100 XP e a Questão do Dia vale 150: o próximo nível, ${prox.nome}, chega mais rápido do que parece.`)
      }
    } else {
      paragrafos.push(`Você é Mestre TigerJus, com ${xp.toLocaleString('pt-BR')} XP. Agora o objetivo é manter o ritmo até a prova.`)
    }
    paragrafos.push(fraca
      ? `Sugestão para hoje: 5 questões de ${fraca.disciplina}, a disciplina em que você mais errou no último mês.`
      : 'Sugestão para hoje: comece pela Questão do Dia. É rápida e já conta XP.')
    paragrafos.push('Na 1ª fase da OAB, constância vence intensidade. Dez minutos hoje valem mais que três horas no fim de semana.')
    out.push({ aluno: a, tipo: `estimulo_${hoje}`, assunto, conteudo: { nome: a.nome, titulo, paragrafos, botao: { texto: 'Continuar de onde parei', url: app } } })
  }
  return out
}

// Tucano — programa de indicação: lembra alunos engajados de indicar colegas.
// Quem acessou nos últimos 7 dias e tem conta há 7+ dias; no máximo 1 a cada 15 dias.
async function planoTucano(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const alvo = lista.filter(a => a.referral_code && a.ultimo_acesso
    && diasEntre(a.ultimo_acesso, hoje) <= 7 && diasEntre(a.created_at.slice(0, 10), hoje) >= 7)
  if (!alvo.length) return []
  const { data } = await supabaseAdmin().from('email_envios').select('user_id')
    .in('user_id', alvo.map(a => a.id)).eq('status', 'enviado').like('tipo', 'indicacao_%')
    .gte('created_at', new Date(Date.now() - 15 * 86_400_000).toISOString())
  const recentes = new Set((data || []).map(r => String(r.user_id)))
  const out: EnvioPlanejado[] = []
  for (const a of alvo) {
    if (recentes.has(a.id)) continue
    const link = `${urlBase()}/login?ref=${encodeURIComponent(String(a.referral_code))}`
    const msg = `Estou estudando para a OAB no TigerJus: questões oficiais da FGV com comentário e lei seca, ranking e XP. Cria sua conta pelo meu link: ${link}`
    out.push({ aluno: a, tipo: `indicacao_${hoje}`, assunto: '🪶 Indique um colega e ganhe créditos no TigerJus', conteudo: {
      nome: a.nome, titulo: 'Estudar em bando rende mais',
      paragrafos: [
        'Tem colega de faculdade ou de cursinho se preparando para a OAB? Mande o seu link de indicação.',
        `Seu link: ${link}`,
        'Quando alguém que você indicou assina um plano, você ganha créditos na sua carteira TigerJus a cada pagamento dessa pessoa: de 3% a 10%, conforme quantos indicados ativos você tiver. Os créditos servem para pagar a sua assinatura ou presentear alguém.',
        'Indicando você também ganha selos de Embaixador: Recrutador (1 indicação), Bronze (3), Prata (5) e Ouro (10).',
      ],
      botao: { texto: 'Compartilhar no WhatsApp', url: `https://wa.me/?text=${encodeURIComponent(msg)}` },
    } })
  }
  return out
}

// Jacaré — Desafio de Mestre: estímulo semanal (quarta-feira) para quem já chegou ao nível máximo.
async function planoJacare(lista: Aluno[], forcar = false): Promise<EnvioPlanejado[]> {
  if (!forcar && diaSemanaPortoVelho() !== 3) return [] // só às quartas
  const hoje = hojeUTC()
  const ranking = [...lista].sort((a, b) => (b.xp || 0) - (a.xp || 0))
  const mestres = lista.filter(a => (a.xp || 0) >= 40000 && a.ultimo_acesso && diasEntre(a.ultimo_acesso, hoje) <= 14)
  if (!mestres.length) return []
  const ja = await tiposJaEnviados(mestres.map(a => a.id), `mestre_${hoje}`)
  const perf = await desempenho(mestres.map(a => a.id), new Date(Date.now() - 30 * 86_400_000).toISOString())
  const app = urlBase() + '/dashboard'
  const out: EnvioPlanejado[] = []
  for (const a of mestres) {
    const tipo = `mestre_${hoje}`
    if (ja.has(`${a.id}|${tipo}`)) continue
    const xp = a.xp || 0
    const pos = ranking.findIndex(r => r.id === a.id) + 1
    const acima = pos > 1 ? ranking[pos - 2] : null
    const abaixo = ranking[pos] || null
    const fraca = pior(perf.get(a.id))
    const d = perf.get(a.id)
    const paragrafos = [
      `Você é Mestre TigerJus, com ${xp.toLocaleString('pt-BR')} XP. Pouquíssimos alunos chegam aqui.`,
      acima
        ? `No Ranking Nacional você está em #${pos}. Faltam ${Math.max(1, (acima.xp || 0) - xp + 1).toLocaleString('pt-BR')} XP para passar quem está em #${pos - 1}.`
        : `Você lidera o Ranking Nacional.${abaixo ? ` Quem vem atrás está a ${Math.max(0, xp - (abaixo.xp || 0)).toLocaleString('pt-BR')} XP: defenda o topo.` : ''}`,
      fraca
        ? `Desafio de Mestre desta semana: 20 questões de ${fraca.disciplina} (sua disciplina com menos acertos no último mês: ${pct(fraca.acertos, fraca.total)}%) e 7 dias seguidos de estudo.`
        : 'Desafio de Mestre desta semana: 40 questões em 7 dias seguidos de estudo, misturando as disciplinas que mais caem.',
      d && d.total
        ? `Seu aproveitamento no último mês foi de ${pct(d.acertos, d.total)}%. O nível é o caminho; a referência é a prova: na 1ª fase, a nota mínima é de 40 acertos em 80.`
        : 'O nível é o caminho; a referência é a prova: na 1ª fase, a nota mínima é de 40 acertos em 80.',
    ]
    out.push({ aluno: a, tipo, assunto: pos === 1 ? '🐊 Desafio de Mestre: defenda o topo do ranking' : `🐊 Desafio de Mestre: você está em #${pos} no ranking`, conteudo: {
      nome: a.nome, titulo: 'O desafio desta semana é seu', paragrafos, botao: { texto: 'Aceitar o desafio', url: app },
    } })
  }
  return out
}

// Macaco — vigia da IA: relatório diário para o administrador (não vai para alunos).
// Mostra perguntas e custo de ontem, gasto do mês e quem está perto do teto.
async function planoMacaco(): Promise<EnvioPlanejado[]> {
  const tabelaPrecos = await carregarPrecos(supabaseAdmin())
  const para = process.env.EMAIL_ADMIN
  if (!para) return []
  const db = supabaseAdmin()
  const hoje = hojeBrasilia()
  const ontem = somaDias(hoje, -1)
  const tipo = `monitor_ia_${hoje}`
  const { count: jaFoi } = await db.from('email_envios').select('id', { count: 'exact', head: true }).eq('tipo', tipo).eq('status', 'enviado')
  if (jaFoi) return []
  const { data: cfgRows } = await db.from('ia_config').select('chave, valor')
  const cfg = new Map((cfgRows || []).map(r => [String(r.chave), String(r.valor)]))
  const cambio = Number(cfg.get('cambio_brl')) || 5.8
  const tetoPct = Number(cfg.get('teto_mensal_pct')) || 20
  const { data: usos } = await db.from('ia_uso_diario')
    .select('user_id, dia, plano, perguntas, perguntas_economicas, custo_usd')
    .gte('dia', hoje.slice(0, 8) + '01').lte('dia', ontem)
  const linhas = (usos || []) as { user_id: string; dia: string; plano: string; perguntas: number; perguntas_economicas: number; custo_usd: number }[]
  const deOntem = linhas.filter(l => l.dia === ontem)
  const perguntasOntem = deOntem.reduce((s, l) => s + (l.perguntas || 0), 0)
  const econOntem = deOntem.reduce((s, l) => s + (l.perguntas_economicas || 0), 0)
  const custoOntem = deOntem.reduce((s, l) => s + Number(l.custo_usd || 0), 0) * cambio
  const custoMes = linhas.reduce((s, l) => s + Number(l.custo_usd || 0), 0) * cambio

  const porUser = new Map<string, { plano: string; custo: number; perguntas: number }>()
  for (const l of linhas) {
    const u = porUser.get(l.user_id) || { plano: l.plano, custo: 0, perguntas: 0 }
    u.custo += Number(l.custo_usd || 0) * cambio
    u.perguntas += l.perguntas || 0
    u.plano = l.plano
    porUser.set(l.user_id, u)
  }
  const ids = Array.from(porUser.keys())
  const { data: perfis } = ids.length ? await db.from('profiles').select('id, email, nome').in('id', ids) : { data: [] as { id: string; email: string; nome: string | null }[] }
  const quem = new Map((perfis || []).map(p => [p.id, p.nome ? `${p.nome} (${p.email})` : p.email]))

  const alertas: string[] = []
  for (const [id, u] of Array.from(porUser.entries())) {
    const preco = precoVigente(tabelaPrecos, u.plano)
    if (!preco) continue
    const teto = preco * tetoPct / 100
    if (u.custo >= teto * 0.8) alertas.push(`${quem.get(id) || id}: ${brl(u.custo)} no mês, ${Math.round((u.custo / teto) * 100)}% do teto do plano ${nomePlano(u.plano)} (${brl(teto)}).`)
  }
  for (const l of deOntem) {
    if ((l.perguntas || 0) >= 60) alertas.push(`${quem.get(l.user_id) || l.user_id}: ${l.perguntas} perguntas ontem (uso muito alto).`)
    else if ((l.perguntas_economicas || 0) > 0) alertas.push(`${quem.get(l.user_id) || l.user_id}: ${l.perguntas_economicas} respostas em modo econômico ontem.`)
  }
  if (!perguntasOntem && !alertas.length) return []

  const porPlano = new Map<string, number>()
  for (const l of linhas) porPlano.set(l.plano, (porPlano.get(l.plano) || 0) + Number(l.custo_usd || 0) * cambio)
  const paragrafos = [
    `Ontem (${ontem.split('-').reverse().join('/')}): ${perguntasOntem} ${perguntasOntem === 1 ? 'pergunta' : 'perguntas'} à IA TIGER, de ${deOntem.length} ${deOntem.length === 1 ? 'aluno' : 'alunos'}, custo de ${brl(custoOntem)}${econOntem ? ` (${econOntem} em modo econômico)` : ''}.`,
    `No mês até ontem: ${brl(custoMes)} no total` + (porPlano.size ? ` (${Array.from(porPlano.entries()).map(([p, v]) => `${p}: ${brl(v)}`).join(', ')}).` : '.'),
    alertas.length ? `Atenção: ${alertas.join(' ')}` : `Nenhum aluno passou de 80% do teto mensal (${tetoPct}% do preço do plano).`,
  ]
  const admin: Aluno = { id: '', email: para, nome: 'Administrador', plano: null, streak: null, ultimo_acesso: null, created_at: new Date().toISOString() }
  return [{ aluno: admin, tipo, assunto: `🐒 IA TIGER ontem: ${perguntasOntem} perguntas, ${brl(custoOntem)}${alertas.length ? ' (com alertas)' : ''}`, conteudo: {
    nome: 'Administrador', titulo: 'Vigia da IA TIGER', paragrafos, botao: { texto: 'Abrir o painel admin', url: urlBase() + '/admin' },
  } }]
}

// Lobo-guará — recuperação de vendas (pedido do Jomar, 23/12/2026). Roda de manhã e no fim da tarde.
//   1) gerou o Pix e não pagou (de 2 h a 3 dias atrás) → lembrete com o link do mesmo plano,
//      no máximo 1 a cada 7 dias;
//   2) usou todas as questões do plano que não renova (grátis ou cortesia) → oferta do próximo
//      plano, no máximo 1 a cada 15 dias.
// São e-mails de relacionamento: respeitam o descadastro, as 20 horas e o teto diário.
async function planoVendas(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  if (!lista.length) return []
  const db = supabaseAdmin()
  const hoje = hojeUTC()
  const ha = (ms: number) => new Date(Date.now() - ms).toISOString()
  const D = 86_400_000
  const [pend, ativas, enviados, precos] = await Promise.all([
    db.from('assinaturas').select('id, user_id, plano, valor, inicio, fim, created_at').eq('status', 'pendente')
      .gte('created_at', ha(3 * D)).lte('created_at', ha(2 * 3_600_000)).order('created_at', { ascending: false }).limit(500),
    db.from('assinaturas').select('user_id, plano').eq('status', 'ativo').gt('valor', 0).gt('fim', new Date().toISOString()).limit(1000),
    db.from('email_envios').select('user_id, tipo, created_at').eq('status', 'enviado').gte('created_at', ha(15 * D))
      .or('tipo.like.pix_pendente_%,tipo.like.cota_fim_%').limit(1000),
    carregarPrecos(db),
  ])
  // Sem certeza de quem já pagou e de quem já foi avisado, não escreve para ninguém.
  if (pend.error || ativas.error || enviados.error) throw new Error('Lobo-guará (vendas): falha ao consultar pagamentos ou envios')
  const pago = new Map<string, number>()
  for (const r of ativas.data || []) pago.set(String(r.user_id), Math.max(pago.get(String(r.user_id)) || 0, rank(r.plano)))
  const avisado = (id: string, prefixo: string, dias: number) =>
    (enviados.data || []).some(r => r.user_id === id && String(r.tipo).startsWith(prefixo) && String(r.created_at) >= ha(dias * D))
  const porId = new Map(lista.map(a => [a.id, a]))
  const out = new Map<string, EnvioPlanejado>()

  for (const p of pend.data || []) {
    const id = String(p.user_id)
    const a = porId.get(id)
    if (!a || out.has(id) || (pago.get(id) || 0) >= rank(p.plano) || avisado(id, 'pix_pendente_', 7)) continue
    const anual = Date.parse(p.fim) - Date.parse(p.inicio) > 300 * D
    const plano = String(p.plano).toLowerCase() === 'plus' ? 'pro' : String(p.plano).toLowerCase()
    const nome = nomePlano(plano)
    out.set(id, { aluno: a, tipo: `pix_pendente_${p.id}`, assunto: `Seu Pix do plano ${nome} ficou em aberto`, conteudo: {
      nome: a.nome, titulo: `Falta só o Pix para liberar o seu ${nome}`,
      paragrafos: [
        `Você gerou o Pix do plano ${nome}${anual ? ' anual' : ''}, e o pagamento ainda não foi confirmado.`,
        ...(O_QUE_TEM[plano] ? [`O ${nome} tem ${O_QUE_TEM[plano]}. O acesso é liberado assim que o pagamento é confirmado, e a assinatura não renova sozinha.`] : []),
        'Pelo botão abaixo você gera um código novo em poucos segundos.',
        'Se você já pagou ou teve algum problema, responda a este e-mail que a gente resolve.',
      ],
      botao: { texto: 'Gerar meu Pix', url: `${urlBase()}/checkout?plan=${plano}${anual ? '&ciclo=anual' : ''}` },
    } })
  }

  const candidatos = lista.filter(a => !out.has(a.id) && normalizePlano(a.plano) !== 'elite' && !pago.has(a.id)
    && a.ultimo_acesso && diasEntre(a.ultimo_acesso, hoje) <= 14 && !avisado(a.id, 'cota_fim_', 15)
    && !avisado(a.id, 'pix_pendente_', 4)).slice(0, 200) // quem acabou de receber o lembrete do Pix não ganha outra oferta em seguida
  for (let i = 0; i < candidatos.length; i += 10) {
    const lote = candidatos.slice(i, i + 10)
    const cotas = await Promise.all(lote.map(a => cotaDoAluno(db, a.id).catch(() => null)))
    lote.forEach((a, j) => {
      const c = cotas[j]
      if (!c || c.modo !== 'total' || c.restantes !== 0) return
      const atual = normalizePlano(a.plano)
      const alvo = atual === 'gratuito' ? 'start' : atual
      const acima = PLANO_ACIMA[alvo]
      const oferta = (p: string) => { const v = precoVigente(precos, p); return `${nomePlano(p)}${v ? ` por ${brl(v)} ao mês` : ''}: ${O_QUE_TEM[p]}.` }
      const assinar = (p: string) => ({ texto: `Assinar o ${nomePlano(p)}`, url: `${urlBase()}/checkout?plan=${p}` })
      out.set(a.id, { aluno: a, tipo: `cota_fim_${hoje}`, assunto: `Você usou as ${c.limite} questões do seu plano. Continue estudando`, conteudo: {
        nome: a.nome, titulo: `Você já respondeu as suas ${c.limite} questões`,
        paragrafos: [
          `As ${c.limite} questões do seu plano ${atual === 'gratuito' ? 'grátis' : `${nomePlano(atual)} de cortesia`} acabaram e não renovam. O seu XP e o seu histórico estão salvos.`,
          `Para continuar de onde parou: ${oferta(alvo)}`,
          ...(acima ? [`Se quiser ir além: ${oferta(acima)}`] : []),
          'O pagamento é por Pix, sem renovação automática.',
        ],
        botao: assinar(alvo), ...(acima ? { botao2: assinar(acima) } : {}),
      } })
    })
  }
  return [...out.values()]
}

// Lobo-guará — volta de quem já assinou e deixou vencer: 7 e 21 dias depois do fim (a Águia cuida dos 3 primeiros dias).
// Sem desconto. DESLIGADO até o Jomar aprovar o texto no app da Central: ligar = trocar para true.
const VOLTA_APROVADA: boolean = false
async function planoVolta(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const db = supabaseAdmin()
  const ids = lista.map(a => a.id)
  if (!ids.length) return []
  const [pagas, enviados, precos] = await Promise.all([
    db.from('assinaturas').select('user_id, plano, fim').in('user_id', ids).eq('status', 'ativo').gt('valor', 0),
    db.from('email_envios').select('user_id, tipo').in('user_id', ids).eq('status', 'enviado').like('tipo', 'volta_%'),
    carregarPrecos(db),
  ])
  // Sem certeza de quem paga e de quem já foi avisado, não escreve para ninguém.
  if (pagas.error || enviados.error) throw new Error('Lobo-guará (volta): falha ao consultar assinaturas ou envios')
  const ja = new Set((enviados.data || []).map(r => `${r.user_id}|${r.tipo}`))
  const ultimo = new Map<string, { plano: string; fim: string }>()
  for (const r of pagas.data || []) if (Date.parse(r.fim) > Date.parse(ultimo.get(r.user_id)?.fim || '1970-01-01')) ultimo.set(r.user_id, { plano: r.plano, fim: r.fim })
  const out: EnvioPlanejado[] = []
  for (const a of lista) {
    const u = ultimo.get(a.id)
    if (!u || normalizePlano(a.plano) !== 'gratuito') continue
    const dias = Math.floor((Date.now() - Date.parse(u.fim)) / 86_400_000)
    const etapa = dias >= 7 && dias <= 9 ? 7 : dias >= 21 && dias <= 23 ? 21 : null
    if (!etapa) continue
    const tipo = `volta_${etapa}_${u.fim.slice(0, 10)}`
    if (ja.has(`${a.id}|${tipo}`)) continue
    const plano = String(u.plano).toLowerCase() === 'plus' ? 'pro' : String(u.plano).toLowerCase()
    const nome = nomePlano(plano)
    const preco = precoVigente(precos, plano)
    out.push({ aluno: a, tipo, assunto: etapa === 7 ? 'Seu treino para a OAB continua salvo' : `Quer voltar ao ${nome}?`, conteudo: {
      nome: a.nome, titulo: etapa === 7 ? 'Dá para continuar de onde você parou' : `O seu lugar no ${nome} continua aqui`,
      paragrafos: [
        `Seu plano ${nome} terminou em ${fmtData(u.fim)}. O seu histórico, o seu XP e o seu desempenho por disciplina continuam na conta.`,
        `Para voltar: ${nome}${preco ? ` por ${brl(preco)} ao mês` : ''}${O_QUE_TEM[plano] ? `, com ${O_QUE_TEM[plano]}` : ''}.`,
        'O pagamento é por Pix e não renova sozinho. Se parou por algum problema, responda a este e-mail e conte para a gente.',
      ],
      botao: { texto: `Voltar ao ${nome}`, url: `${urlBase()}/checkout?plan=${plano}` },
    } })
  }
  return out
}

// Lobo-guará — convite para migrar ao Elite (Gratuito, Start e Pro).
// Alunos ativos (acessaram nos últimos 14 dias), conta com 3+ dias; no máximo 1 a cada 15 dias.
async function planoLoboGuara(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const tabelaPrecos = await carregarPrecos(supabaseAdmin())
  const eliteVig = precoVigente(tabelaPrecos, 'elite')!
  const precoElite = emLancamento(tabelaPrecos, 'elite')
    ? `Elite no preço especial de lançamento: de R$ ${valorBR(precoNormal(tabelaPrecos, 'elite')!)} por R$ ${valorBR(eliteVig)} por mês`
    : `Elite: R$ ${valorBR(eliteVig)} por mês`
  const hoje = hojeUTC()
  const alvo = lista.filter(a => normalizePlano(a.plano) !== 'elite' && a.ultimo_acesso
    && diasEntre(a.ultimo_acesso, hoje) <= 14 && diasEntre(a.created_at.slice(0, 10), hoje) >= 3)
  if (!alvo.length) return []
  const db = supabaseAdmin()
  const ids = alvo.map(a => a.id)
  const { data: env } = await db.from('email_envios').select('user_id')
    .in('user_id', ids).eq('status', 'enviado').like('tipo', 'upgrade_elite_%')
    .gte('created_at', new Date(Date.now() - 15 * 86_400_000).toISOString())
  const recentes = new Set((env || []).map(r => String(r.user_id)))
  const { data: pagos } = await db.from('assinaturas').select('user_id')
    .in('user_id', ids).eq('status', 'ativo').gt('fim', new Date().toISOString())
  const comPeriodoPago = new Set((pagos || []).map(r => String(r.user_id)))
  const perf = await desempenho(ids, new Date(Date.now() - 30 * 86_400_000).toISOString())
  const url = `${urlBase()}/checkout?plan=elite`
  const out: EnvioPlanejado[] = []
  for (const a of alvo) {
    if (recentes.has(a.id)) continue
    const plano = normalizePlano(a.plano)
    const nome = nomePlano(plano)
    const fraca = pior(perf.get(a.id))
    const paragrafos = [
      plano === 'gratuito'
        ? 'Você já conhece o TigerJus no plano gratuito. No Elite você destrava a plataforma inteira, sem limites de questões.'
        : `Você já é Tiger ${nome}. Falta um passo para ter o TigerJus completo: o plano Elite.`,
      'No Elite você tem a IA TIGER exclusiva (tira dúvidas, explica artigos e mostra por que você errou, com a fonte oficial), o Radar OAB com a incidência histórica de cada tema, a Lei Seca de memorização, os simulados oficiais até o 46º Exame e flashcards de todas as disciplinas.',
      fraca
        ? `No último mês você acertou ${pct(fraca.acertos, fraca.total)}% em ${fraca.disciplina}. É aí que a IA TIGER faz diferença: pergunte por que a alternativa está errada e veja o artigo da lei na hora.`
        : 'Na reta da OAB, entender o porquê de cada erro vale mais do que responder mais questões. É isso que a IA TIGER faz por você.',
      `${precoElite}, via Pix, sem renovação automática.` + (comPeriodoPago.has(a.id)
        ? ` Os dias que ainda faltam no seu plano ${nome} viram dias a mais no Elite.`
        : ''),
    ]
    out.push({ aluno: a, tipo: `upgrade_elite_${hoje}`,
      assunto: plano === 'gratuito' ? '🐺 Destrave o TigerJus completo: conheça o Elite' : `🐺 Do ${nome} para o Elite: a IA TIGER está esperando você`,
      conteudo: { nome: a.nome, titulo: 'Vire Elite e estude com a IA TIGER', paragrafos, botao: { texto: 'Quero ser Elite', url } } })
  }
  return out
}

// Tigre · Cortesia — fim do prazo (regra do Jomar, 19/12/2026). Toda cortesia vale 30 dias;
// a data fica em profiles.cortesia_ate, gravada pelo banco quando o plano é liberado sem pagamento.
//   1) 7 dias antes → aviso com o convite para assinar o mesmo plano ou subir um;
//   2) passou a data → a conta vai para o grátis e a pessoa é avisada.
const CORTESIA_AVISO_ANTES = 7
const PLANO_ACIMA: Record<string, string> = { start: 'pro', pro: 'elite' }
const O_QUE_TEM: Record<string, string> = {
  start: '50 questões por dia, simulados completos, flashcards e resumos rápidos',
  pro: '100 questões por dia, simulados completos, resumos completos, Índice, trilhas e PDF',
  elite: 'questões sem limite, IA TIGER, Radar e Lei Seca de memorização',
}
const diaBrasilia = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso))
/** Dias até o fim da cortesia (negativo = já passou). null = sem prazo. */
function diasDeCortesia(a: Aluno): number | null {
  return a.cortesia_ate ? diasEntre(hojeBrasilia(), diaBrasilia(a.cortesia_ate)) : null
}

async function planoCortesiaPrazo(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const db = supabaseAdmin()
  const candidatos = lista.filter(a => {
    const d = diasDeCortesia(a)
    return normalizePlano(a.plano) !== 'gratuito' && d !== null && d <= CORTESIA_AVISO_ANTES
  })
  if (!candidatos.length) return []
  const ids = candidatos.map(a => a.id)
  const [pagos, avisos, precos] = await Promise.all([
    db.from('assinaturas').select('user_id').in('user_id', ids).eq('status', 'ativo').gt('valor', 0).gt('fim', new Date().toISOString()),
    db.from('email_envios').select('user_id, tipo').in('user_id', ids).eq('status', 'enviado').like('tipo', 'cortesia_vence_%'),
    carregarPrecos(db),
  ])
  // Sem certeza de quem paga e de quem já foi avisado, não mexe em ninguém.
  if (pagos.error || avisos.error) throw new Error('Cortesia (prazo): falha ao consultar assinaturas ou avisos')
  const pagantes = new Set((pagos.data || []).map(r => String(r.user_id)))
  const avisado = new Set((avisos.data || []).map(r => `${r.user_id}|${r.tipo}`))
  const checkout = (p: string) => `${urlBase()}/checkout?plan=${p}`
  const preco = (p: string) => { const v = precoVigente(precos, p); return v ? ` por ${brl(v)} ao mês` : '' }

  const out: EnvioPlanejado[] = []
  for (const a of candidatos) {
    if (pagantes.has(a.id)) continue
    const plano = normalizePlano(a.plano)
    const nome = nomePlano(plano)
    const acima = PLANO_ACIMA[plano]
    const dia = diaBrasilia(a.cortesia_ate as string)
    const data = fmtData(a.cortesia_ate as string)
    const faltam = diasDeCortesia(a) as number
    const botoes = {
      botao: { texto: `Assinar o ${nome}`, url: checkout(plano) },
      ...(acima ? { botao2: { texto: `Subir para o ${nomePlano(acima)}`, url: checkout(acima) } } : {}),
    }
    const oferta = [
      `Para ${faltam >= 0 ? `continuar no ${nome}` : `voltar ao ${nome}`}, assine${preco(plano)}: ${O_QUE_TEM[plano]}.`,
      ...(acima ? [`Ou suba para o ${nomePlano(acima)}${preco(acima)}: ${O_QUE_TEM[acima]}.`] : []),
    ]

    if (faltam >= 0) {
      const tipo = `cortesia_vence_${dia}`
      if (avisado.has(`${a.id}|${tipo}`)) continue
      const quando = faltam === 0 ? 'hoje' : faltam === 1 ? 'amanhã' : `em ${faltam} dias`
      out.push({ aluno: a, tipo, assunto: `Seu plano ${nome} de cortesia termina ${quando}`, conteudo: {
        nome: a.nome, titulo: `Seu ${nome} de cortesia vale até ${data}`,
        paragrafos: [
          `O plano ${nome} que você ganhou do TigerJus termina ${quando}, em ${data}.`,
          ...oferta,
          'Se preferir não assinar, nada é cobrado: depois dessa data, a conta passa para o plano grátis, que tem 15 questões no total, contando as que você já respondeu. O seu histórico e o seu XP continuam salvos.',
        ],
        ...botoes,
      } })
      continue
    }
    out.push({ aluno: a, tipo: `cortesia_venceu_${dia}`, assunto: `Seu plano ${nome} de cortesia terminou`, conteudo: {
      nome: a.nome, titulo: 'Sua conta passou para o plano grátis',
      paragrafos: [
        `O plano ${nome} que você ganhou de cortesia terminou em ${data}. Nada foi cobrado, e o seu histórico e o seu XP estão salvos.`,
        ...oferta,
      ],
      ...botoes,
    }, antes: async () => {
      // Só rebaixa se nada mudou desde a checagem: mesmo plano e mesma data (não pagou nem teve a cortesia renovada).
      const { data: ok, error } = await db.from('profiles').update({ plano: 'gratuito' })
        .eq('id', a.id).eq('plano', a.plano as string).eq('cortesia_ate', a.cortesia_ate as string).neq('role', 'admin').select('id')
      if (error || !ok?.length) return false
      await db.from('admin_audit_logs').insert({
        user_id: null, action_type: 'UPDATE', target_type: 'user', target_id: a.id,
        metadata: { campos: { plano: { de: a.plano, para: 'gratuito' } }, motivo: 'cortesia_prazo_encerrado', cortesia_ate: a.cortesia_ate },
      })
      return true
    } })
  }
  return out
}

// Tigre · Cortesia — plano bonificado sem uso (regra do Jomar, 19/12/2026).
// Vale só para Pro/Elite liberado sem pagamento. Quem paga nunca entra aqui.
//   1) mais de 30 dias sem acessar → aviso com prazo de 7 dias;
//   2) passou o prazo e não entrou → a conta vai para o Start e a pessoa é avisada.
// Se entrar em qualquer momento, a contagem recomeça do zero.
const CORTESIA_DIAS = 30
const CORTESIA_PRAZO = 7
// Plano liberado a partir desta data conta 30 dias da liberação (ninguém perde logo depois de ganhar).
const CORTESIA_REGRA_DESDE = '2026-12-19T00:00:00Z'
async function planoCortesia(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const db = supabaseAdmin()
  // Nos últimos 7 dias da cortesia vale só o aviso de fim do prazo (nunca dois avisos juntos).
  const candidatos = lista.filter(a => ['pro', 'elite'].includes(normalizePlano(a.plano))
    && (diasDeCortesia(a) ?? 99) > CORTESIA_AVISO_ANTES
    && diasEntre(a.ultimo_acesso || a.created_at.slice(0, 10), hoje) > CORTESIA_DIAS)
  if (!candidatos.length) return []
  const ids = candidatos.map(a => a.id)
  const [pagos, logs, avisos] = await Promise.all([
    db.from('assinaturas').select('user_id').in('user_id', ids).eq('status', 'ativo').gt('fim', new Date().toISOString()),
    db.from('admin_audit_logs').select('target_id, metadata, created_at').in('target_id', ids).gte('created_at', CORTESIA_REGRA_DESDE),
    db.from('email_envios').select('user_id, tipo, created_at').in('user_id', ids).eq('status', 'enviado').like('tipo', 'cortesia_aviso_%'),
  ])
  // Sem certeza de quem paga e de quem já foi avisado, não mexe em ninguém.
  if (pagos.error || logs.error || avisos.error) throw new Error('Cortesia: falha ao consultar assinaturas, liberações ou avisos')
  const pagantes = new Set((pagos.data || []).map(r => String(r.user_id)))
  const liberado = new Map<string, string>()
  for (const l of (logs.data || []) as { target_id: string; created_at: string; metadata: any }[]) {
    const de = l.metadata?.campos?.plano?.de ?? l.metadata?.plano_anterior
    const para = l.metadata?.campos?.plano?.para ?? l.metadata?.plano_novo
    if (de !== para && ['pro', 'elite'].includes(String(para))) {
      const dia = l.created_at.slice(0, 10)
      if (dia > (liberado.get(l.target_id) || '')) liberado.set(l.target_id, dia)
    }
  }
  const avisado = new Map((avisos.data || []).map(r => [`${r.user_id}|${r.tipo}`, String(r.created_at).slice(0, 10)]))

  const out: EnvioPlanejado[] = []
  for (const a of candidatos) {
    if (pagantes.has(a.id)) continue
    const lib = liberado.get(a.id)
    if (lib && diasEntre(lib, hoje) <= CORTESIA_DIAS) continue
    const nome = nomePlano(a.plano)
    const chave = a.ultimo_acesso || 'nunca' // muda quando a pessoa entra: a contagem recomeça
    const tipoAviso = `cortesia_aviso_${chave}`
    const diaAviso = avisado.get(`${a.id}|${tipoAviso}`)

    if (!diaAviso) {
      const prazo = fmtData(somaDias(hoje, CORTESIA_PRAZO) + 'T12:00:00Z')
      out.push({ aluno: a, tipo: tipoAviso, assunto: `Entre até ${prazo} para manter o seu plano ${nome} de cortesia`, conteudo: {
        nome: a.nome, titulo: `Seu plano ${nome} de cortesia está parado`,
        paragrafos: [
          `Você ganhou o plano ${nome} do TigerJus como cortesia, sem pagar nada, mas ${a.ultimo_acesso ? `faz mais de ${CORTESIA_DIAS} dias que não acessa a plataforma` : 'ainda não acessou a plataforma'}.`,
          `Para manter o ${nome}${a.cortesia_ate ? ` até o fim da cortesia, em ${fmtData(a.cortesia_ate)}` : ''}, basta entrar na sua conta até ${prazo}. Se você não entrar até lá, ela passa para o plano Start, com 50 questões no total, flashcards e resumos rápidos.`,
          'Nada é cobrado em nenhum dos casos, e o seu histórico e o seu XP continuam salvos.',
        ],
        botao: { texto: `Manter meu plano ${nome}`, url: urlBase() + '/plataforma' },
      } })
      continue
    }
    if (diasEntre(diaAviso, hoje) <= CORTESIA_PRAZO) continue
    out.push({ aluno: a, tipo: `cortesia_fim_${chave}`, assunto: 'Sua conta do TigerJus agora está no plano Start', conteudo: {
      nome: a.nome, titulo: 'Sua conta passou para o plano Start',
      paragrafos: [
        `O plano ${nome} de cortesia foi encerrado porque a conta ficou mais de ${CORTESIA_DIAS} dias sem acesso. Nada foi cobrado.`,
        `Você continua com o plano Start${a.cortesia_ate ? ` até ${fmtData(a.cortesia_ate)}` : ''}: 50 questões no total, flashcards e resumos rápidos. O seu histórico e o seu XP estão salvos.`,
        'Quando quiser retomar os estudos, é só entrar.',
      ],
      botao: { texto: 'Voltar a estudar', url: urlBase() + '/plataforma' },
    }, antes: async () => {
      // Só troca se nada mudou desde a checagem: mesmo plano e nenhum acesso novo.
      let q = db.from('profiles').update({ plano: 'start' }).eq('id', a.id).eq('plano', a.plano as string).neq('role', 'admin')
      q = a.ultimo_acesso ? q.eq('ultimo_acesso', a.ultimo_acesso) : q.is('ultimo_acesso', null)
      const { data, error } = await q.select('id')
      if (error || !data?.length) return false
      await db.from('admin_audit_logs').insert({
        user_id: null, action_type: 'UPDATE', target_type: 'user', target_id: a.id,
        metadata: { campos: { plano: { de: a.plano, para: 'start' } }, motivo: 'cortesia_sem_uso', ultimo_acesso: a.ultimo_acesso, avisado_em: diaAviso },
      })
      return true
    } })
  }
  return out
}

// Tigre — comunicado único para todos os alunos cadastrados. Só roda quando o admin
// clica em "Enviar agora" ou, no dia marcado em COMUNICADO_DIA, pelo cron. Cada comunicado vai uma vez por aluno.
// Para um comunicado novo, troque o ID e o texto abaixo.
//
// Comunicado anterior, ainda NÃO enviado (guardado para usar depois):
//   ID: 'novidades_dez2026'
//   assunto: '🐯 Novidades no TigerJus: visual novo e a prova do 47º Exame'
//   título: 'O TigerJus está de cara nova'
//   parágrafos: 'Preparamos uma plataforma nova para você: visual renovado, mais rápida e mais bonita, no computador e no celular.'
//     Elite: 'E a prova da 1ª fase do 47º Exame de Ordem já está liberada para você: as 80 questões, com o gabarito oficial da FGV. Faça a prova e veja como você se sairia.'
//     demais: 'E a prova da 1ª fase do 47º Exame de Ordem já está na plataforma: as 80 questões, com o gabarito oficial da FGV, no plano Elite.'
//     'Seu XP, seu nível e seu histórico continuam lá, esperando você.'
//   botão: 'CONHECER O NOVO TIGERJUS' → /dashboard
//
// Já enviado: 'instagram_dez2026' (16/12/2026) — convite para seguir @tiger.jus no Instagram.
const COMUNICADO_ID = 'pix_resolvido_dez2026'
/** Dia (Brasília) em que o comunicado pode sair sozinho pelo cron. Fora dele, só pelo "Enviar agora". */
export const COMUNICADO_DIA = '2026-12-20'
export const comunicadoHoje = () => hojeBrasilia() === COMUNICADO_DIA
async function planoComunicado(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const tipo = `comunicado_${COMUNICADO_ID}`
  const [ja, precos] = await Promise.all([tiposJaEnviados(lista.map(a => a.id), tipo), carregarPrecos(supabaseAdmin())])
  const valores = ['start', 'pro', 'elite'].map(p => [nomePlano(p), precoVigente(precos, p)] as const)
    .filter(([, v]) => v).map(([n, v]) => `${n} por ${brl(v as number)}`)
  const site = urlBase()
  return lista.filter(a => !ja.has(`${a.id}|${tipo}`)).map(a => {
    // Os botões vão direto para o pagamento: o plano da pessoa (ou o Start) e o de cima.
    const plano = normalizePlano(a.plano) === 'gratuito' ? 'start' : normalizePlano(a.plano)
    const acima = PLANO_ACIMA[plano]
    const assinar = (p: string) => ({ texto: `Assinar o ${nomePlano(p)}`, url: `${site}/checkout?plan=${p}` })
    return { aluno: a, tipo, assunto: '✅ Pix resolvido: assine o TigerJus agora', conteudo: {
      nome: a.nome, titulo: 'O QR Code do Pix está resolvido',
      paragrafos: [
        'O pagamento por Pix do TigerJus já está funcionando. É só escolher o seu plano, pagar e começar a estudar.',
        ...(valores.length ? [`${valores.slice(0, -1).join(', ')}${valores.length > 1 ? ' e ' : ''}${valores[valores.length - 1]} ao mês.`] : []),
        'Assine agora e estude como um Tigre.',
      ],
      botao: assinar(plano),
      ...(acima ? { botao2: assinar(acima) } : {}),
    } }
  })
}

export async function planejar(agente: SlugAgente, opcoes: { forcar?: boolean; soVendas?: boolean } = {}): Promise<EnvioPlanejado[]> {
  if (agente === 'macaco') return planoMacaco()
  const lista = await alunos()
  if (agente === 'arara') return planoArara(lista)
  if (agente === 'onca') return planoOnca(lista)
  if (agente === 'coruja') return planoCoruja(lista)
  if (agente === 'aguia') return planoAguia(lista)
  if (agente === 'beija-flor') return planoBeijaFlor(lista)
  if (agente === 'tucano') return planoTucano(lista)
  if (agente === 'jacare') return planoJacare(lista, opcoes.forcar)
  if (agente === 'lobo-guara') {
    // Recuperação de venda vem antes do convite ao Elite: cada aluno recebe um e-mail só.
    const vendas = await planoVendas(lista)
    if (VOLTA_APROVADA) {
      const comPix = new Set(vendas.map(v => v.aluno.id))
      vendas.push(...(await planoVolta(lista)).filter(v => !comPix.has(v.aluno.id)))
    }
    if (opcoes.soVendas) return vendas
    const comVenda = new Set(vendas.map(v => v.aluno.id))
    return [...vendas, ...(await planoLoboGuara(lista)).filter(c => !comVenda.has(c.aluno.id))]
  }
  if (agente === 'cortesia') return [...await planoCortesiaPrazo(lista), ...await planoCortesia(lista)]
  if (agente === 'comunicado') return planoComunicado(lista)
  return planoElefante(lista, opcoes.forcar)
}

// ─── execução ────────────────────────────────────────────────────────────────

export async function executarAgente(agente: SlugAgente, opcoes: { simular?: boolean; forcar?: boolean; ignorarAtivo?: boolean; ate?: number; soVendas?: boolean } = {}): Promise<ResultadoAgente> {
  const db = supabaseAdmin()
  const base: ResultadoAgente = { agente, planejados: 0, enviados: 0, ignorados: 0, erros: 0, destinatarios: [], simulacao: !!opcoes.simular, envios: [] }

  if (!opcoes.ignorarAtivo && !opcoes.simular) {
    const { data } = await db.from('toca_agentes').select('ativo').eq('slug', agente).maybeSingle()
    if (!data?.ativo) return base
  }

  const plano = await planejar(agente, { forcar: opcoes.forcar, soVendas: opcoes.soVendas })
  const transacional = TRANSACIONAIS.includes(agente)
  const recentes = (transacional || agente === 'comunicado') ? new Set<string>() : await recebeuRecentemente()
  const filtrado = plano.filter(p => !recentes.has(p.aluno.id))
  base.planejados = filtrado.length
  base.ignorados = plano.length - filtrado.length
  base.destinatarios = filtrado.map(p => p.aluno.email)

  if (opcoes.simular) return base

  let usados = await enviadosHoje()
  for (const p of filtrado) {
    // Prazo da execução (o cron tem 60 s): o que sobrar sai na próxima rodada.
    if (opcoes.ate && Date.now() > opcoes.ate) { base.ignorados++; continue }
    if (usados >= TETO_DIARIO && !transacional && agente !== 'comunicado') { base.ignorados++; continue }
    if (p.antes && !(await p.antes())) { base.ignorados++; continue }
    const r = await enviarEmail({
      para: p.aluno.email, assunto: p.assunto, tipo: p.tipo, agente, userId: p.aluno.id || undefined,
      marketing: !transacional,
      conteudo: { ...p.conteudo, agente: ASSINATURA[agente] },
    })
    if (r.ok) { base.enviados++; usados++; base.envios!.push({ nome: p.aluno.nome, email: p.aluno.email, assunto: p.assunto, conteudo: p.conteudo }) } else if (r.ignorado) base.ignorados++; else base.erros++
    await pausa(PAUSA_MS)
  }

  await db.from('toca_agentes').update({
    ultima_execucao: new Date().toISOString(),
    ultimo_resultado: { planejados: base.planejados, enviados: base.enviados, ignorados: base.ignorados, erros: base.erros },
  }).eq('slug', agente)

  return base
}

// ─── resumo ao administrador ─────────────────────────────────────────────────
// Em vez de uma cópia por aluno, o administrador recebe UM e-mail por rodada
// (cron da manhã, cron da noite ou "Enviar agora") com: para quem foi enviado e
// o texto de cada mensagem. Mensagens idênticas aparecem uma vez só, com a lista
// de quem recebeu. O Macaco (relatório da IA) já vai ao admin e fica de fora.

const ADMIN_PADRAO = 'tigerjusadm@gmail.com'
const MAX_MENSAGENS_NO_RESUMO = 25

export async function enviarResumoAdmin(resultados: Partial<ResultadoAgente>[], origem: string) {
  const grupos = new Map<string, { agente: SlugAgente; assunto: string; conteudo: ConteudoEmail; para: string[] }>()
  let total = 0
  const alunos = new Set<string>()
  const porAgente: string[] = []
  let erros = 0
  for (const r of resultados) {
    if (!r.agente || r.agente === 'macaco') continue
    erros += r.erros || 0
    const envios = r.envios || []
    if (!envios.length) continue
    const a = ASSINATURA[r.agente]
    porAgente.push(`${a.emoji} ${a.nome}: ${envios.length} e-mail${envios.length > 1 ? 's' : ''}`)
    for (const e of envios) {
      total++
      alunos.add(e.email)
      const chave = r.agente + '|' + e.assunto + '|' + JSON.stringify({ t: e.conteudo.titulo, p: e.conteudo.paragrafos, b: e.conteudo.botao, b2: e.conteudo.botao2 })
      const g = grupos.get(chave) || { agente: r.agente, assunto: e.assunto, conteudo: e.conteudo, para: [] }
      g.para.push(e.nome ? `${e.nome.trim()} (${e.email})` : e.email)
      grupos.set(chave, g)
    }
  }
  if (!total) return

  const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Porto_Velho', dateStyle: 'short', timeStyle: 'short' }).format(new Date())
  const paragrafos: string[] = [
    `${origem} · ${quando}: ${total} e-mail${total > 1 ? 's' : ''} enviado${total > 1 ? 's' : ''} para ${alunos.size} aluno${alunos.size > 1 ? 's' : ''}.`,
    ...porAgente,
    ...(erros ? [`⚠️ ${erros} envio${erros > 1 ? 's' : ''} com erro nesta rodada (veja email_envios).`] : []),
  ]
  let n = 0
  for (const g of grupos.values()) {
    n++
    if (n > MAX_MENSAGENS_NO_RESUMO) {
      paragrafos.push(`… e mais ${grupos.size - MAX_MENSAGENS_NO_RESUMO} mensagem(ns) diferentes, não mostradas para o resumo não ficar longo demais.`)
      break
    }
    const a = ASSINATURA[g.agente]
    paragrafos.push(
      `━━━━━━━━━━  MENSAGEM ${n} · ${a.emoji} ${a.nome}  ━━━━━━━━━━`,
      `Enviado para (${g.para.length}): ${g.para.join('; ')}`,
      `Assunto: ${g.assunto}`,
      `Título: ${g.conteudo.titulo}`,
      ...g.conteudo.paragrafos.map(p => `“${p}”`),
      ...(g.conteudo.botao ? [`Botão: ${g.conteudo.botao.texto} → ${g.conteudo.botao.url}`] : []),
      ...(g.conteudo.botao2 ? [`Botão: ${g.conteudo.botao2.texto} → ${g.conteudo.botao2.url}`] : []),
    )
  }

  const para = (process.env.EMAIL_ADMIN || ADMIN_PADRAO).trim()
  try {
    await enviarEmail({
      para, tipo: 'resumo_admin', marketing: false, userId: null,
      assunto: `📋 Resumo de envios: ${total} e-mail${total > 1 ? 's' : ''} para ${alunos.size} aluno${alunos.size > 1 ? 's' : ''} (${origem})`,
      conteudo: { nome: 'Administrador', titulo: 'Resumo dos e-mails enviados', paragrafos,
        botao: { texto: 'Abrir a Toca do Tigre', url: urlBase() + '/admin' } },
    })
  } catch (e) {
    console.error('[toca] falha no resumo ao admin:', e)
  }
}

/** Prévia: manda ao administrador o e-mail que o agente enviaria, com dados de exemplo. */
export async function enviarPrevia(agente: SlugAgente, para: string, adminId: string) {
  const exemplo: Aluno = {
    id: adminId, email: para, nome: 'Aluno Exemplo', plano: 'gratuito', streak: 5,
    ultimo_acesso: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
    created_at: new Date().toISOString(),
  }
  let plano: EnvioPlanejado[] = []
  if (agente === 'arara') plano = await planoArara([exemplo])
  if (agente === 'coruja') plano = await planoCoruja([exemplo])
  if (agente === 'onca') plano = await planoOnca([{ ...exemplo, ultimo_acesso: new Date(Date.now() - 3 * 86_400_000).toISOString().slice(0, 10) }])
  if (agente === 'beija-flor') plano = await planoBeijaFlor([{ ...exemplo, id: '00000000-0000-0000-0000-000000000000', streak: 0, xp: 4200 }])
  if (agente === 'cortesia') plano = await planoCortesia([{ ...exemplo, id: '00000000-0000-0000-0000-000000000000', plano: 'pro', ultimo_acesso: somaDias(hojeUTC(), -35) }])
  if (agente === 'comunicado') plano = await planoComunicado([{ ...exemplo, id: '00000000-0000-0000-0000-000000000000', plano: 'pro' }])
  if (agente === 'lobo-guara') plano = await planoLoboGuara([{ ...exemplo, id: '00000000-0000-0000-0000-000000000000', plano: 'pro', created_at: new Date(Date.now() - 30 * 86_400_000).toISOString() }])
  if (agente === 'tucano') plano = await planoTucano([{ ...exemplo, id: '00000000-0000-0000-0000-000000000000', referral_code: 'EXEMPLO1', created_at: new Date(Date.now() - 30 * 86_400_000).toISOString() }])
  if (agente === 'jacare') plano = await planoJacare([
    { ...exemplo, id: 'x1', xp: 52300 }, { ...exemplo, id: '00000000-0000-0000-0000-000000000000', xp: 47850 }, { ...exemplo, id: 'x3', xp: 41000 },
  ], true).then(l => l.filter(p => p.aluno.id === '00000000-0000-0000-0000-000000000000'))
  if (agente === 'macaco') plano = [{ aluno: exemplo, tipo: 'previa', assunto: '🐒 IA TIGER ontem: 37 perguntas, R$ 0,42', conteudo: {
    nome: 'Administrador', titulo: 'Vigia da IA TIGER', botao: { texto: 'Abrir o painel admin', url: urlBase() + '/admin' }, paragrafos: [
      'Ontem (15/12/2026): 37 perguntas à IA TIGER, de 4 alunos, custo de R$ 0,42.',
      'No mês até ontem: R$ 3,85 no total (elite: R$ 3,85).',
      'Nenhum aluno passou de 80% do teto mensal (20% do preço do plano).',
    ] } }]
  if (agente === 'aguia') {
    const fim = new Date(Date.now() + 3 * 86_400_000).toISOString()
    plano = [{ aluno: exemplo, tipo: 'previa', assunto: '🦅 Seu plano Elite vence em 3 dias', conteudo: {
      nome: exemplo.nome, titulo: `Seu plano Elite vale até ${fmtData(fim)}`, botao: { texto: 'Renovar o plano Elite', url: urlBase() + '/checkout?plan=elite' }, paragrafos: [
        'A assinatura do TigerJus não renova sozinha: nada é cobrado sem você pedir. Para continuar com todos os recursos, basta renovar.',
        'Se renovar agora, o novo período começa só quando o atual terminar. Você não perde nenhum dia.',
      ] } }]
  }
  const p = plano[0] || {
    aluno: exemplo,
    tipo: 'previa',
    assunto: agente === 'elefante' ? '🐘 Seu relatório da semana: 68% de acertos' : 'Prévia',
    conteudo: agente === 'elefante'
      ? { nome: exemplo.nome, titulo: 'Como foi a sua semana no TigerJus', botao: { texto: 'Ver meu desempenho', url: urlBase() + '/dashboard' }, paragrafos: [
          'Nos últimos 7 dias você respondeu 25 questões e acertou 17 (68% de aproveitamento).',
          'Seu ponto forte foi Direito Constitucional: 83% de acertos.',
          'Para esta semana, foque em Direito Tributário, onde você acertou 40%. Revisar a lei seca dessa matéria antes das questões ajuda muito.',
          'Lembre: na 1ª fase da OAB, a nota mínima é de 40 acertos em 80. Use a semana para treinar onde você mais errou.',
        ] }
      : { nome: exemplo.nome, titulo: 'Prévia', paragrafos: ['Sem conteúdo de exemplo.'] },
  }
  return enviarEmail({
    para, assunto: `[PRÉVIA] ${p.assunto}`, tipo: 'previa', agente, userId: adminId, marketing: false,
    conteudo: { ...p.conteudo, agente: ASSINATURA[agente] },
  })
}
