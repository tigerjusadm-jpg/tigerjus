// Motor da Toca do Tigre: decide quem recebe cada e-mail e dispara os envios.
//
// Regras do Tigre (valem para todos os agentes):
//   - nunca envia para administradores;
//   - respeita o descadastro (feito em lib/email.ts);
//   - no máximo 1 e-mail de relacionamento por aluno a cada 20 horas;
//   - cada etapa (ex.: boas-vindas dia 1) é enviada uma única vez por aluno;
//   - teto diário de 90 envios (o plano grátis do Resend permite 100/dia);
//   - só roda agente marcado como ativo em public.toca_agentes.
//
// Datas: profiles.ultimo_acesso é gravado em data UTC pelo /api/xp, por isso
// as contas de "dias sem acessar" e "streak" usam o dia UTC.

import { supabaseAdmin } from '@/lib/supabase'
import { enviarEmail, urlBase, type ConteudoEmail } from '@/lib/email'

export type SlugAgente = 'arara' | 'onca' | 'coruja' | 'elefante'
export const AGENTES_IMPLEMENTADOS: SlugAgente[] = ['arara', 'onca', 'coruja', 'elefante']

const ASSINATURA: Record<SlugAgente, { emoji: string; nome: string }> = {
  arara: { emoji: '🦜', nome: 'Arara' },
  onca: { emoji: '🐆', nome: 'Onça' },
  coruja: { emoji: '🦉', nome: 'Coruja' },
  elefante: { emoji: '🐘', nome: 'Elefante' },
}

const TETO_DIARIO = 90
const INTERVALO_MIN_HORAS = 20
const PAUSA_MS = 600 // Resend: até 2 requisições por segundo

type Aluno = {
  id: string; email: string; nome: string | null; plano: string | null
  streak: number | null; ultimo_acesso: string | null; created_at: string
}

export type EnvioPlanejado = {
  aluno: Aluno
  tipo: string
  assunto: string
  conteudo: ConteudoEmail
}

export type ResultadoAgente = {
  agente: SlugAgente
  planejados: number
  enviados: number
  ignorados: number
  erros: number
  destinatarios: string[]
  simulacao: boolean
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

// ─── dados ───────────────────────────────────────────────────────────────────

async function alunos(): Promise<Aluno[]> {
  const { data } = await supabaseAdmin()
    .from('profiles')
    .select('id, email, nome, plano, streak, ultimo_acesso, created_at, role')
    .neq('role', 'admin')
    .not('email', 'is', null)
  return ((data as (Aluno & { role: string | null })[]) || []).filter(a => a.email)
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

async function enviadosHoje(): Promise<number> {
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
      botao: { texto: 'COMEÇAR A ESTUDAR', url: app },
    } })
    if (etapa === 'd1') out.push({ aluno: a, tipo, assunto: '🦜 Já respondeu a Questão do Dia de hoje?', conteudo: {
      nome: a.nome, titulo: 'Um hábito pequeno que muda tudo',
      paragrafos: [
        'Todo dia o TigerJus separa uma Questão do Dia para você. Ela vale XP extra e mantém sua sequência de estudos (a famosa streak) viva.',
        'Errou? Ótimo: leia o comentário e o artigo de lei que aparece logo abaixo. É assim que o conteúdo fixa.',
      ],
      botao: { texto: 'RESPONDER A QUESTÃO DO DIA', url: app },
    } })
    if (etapa === 'd3') out.push({ aluno: a, tipo, assunto: '🐯 Conheça a Lei Seca e a IA TIGER Exclusiva do TigerJus', conteudo: {
      nome: a.nome, titulo: 'Duas ferramentas que aceleram sua aprovação',
      paragrafos: [
        'IA TIGER Exclusiva (plano Elite): tire dúvidas, peça para explicar um artigo ou entender por que errou uma questão. Ela responde com base na lei seca, indicando a fonte oficial, em linguagem simples.',
        'Lei Seca: os principais códigos e leis cobrados na OAB, organizados por artigo, para você ler direto da fonte.',
        'Comece hoje pela Lei Seca, disponível no seu plano. Uma dúvida resolvida agora é um ponto a mais no dia da prova.',
      ],
      botao: { texto: 'ABRIR O TIGERJUS', url: app },
    } })
  }
  return out
}

async function planoOnca(lista: Aluno[]): Promise<EnvioPlanejado[]> {
  const hoje = hojeUTC()
  const ja = await tiposJaEnviados(lista.map(a => a.id), 'reativacao_')
  const alvo = lista.filter(a => a.ultimo_acesso && [3, 7, 14].includes(diasEntre(a.ultimo_acesso, hoje)))
  const desdeIso = new Date(Date.now() - 60 * 86_400_000).toISOString()
  const perf = await desempenho(alvo.map(a => a.id), desdeIso)
  const app = urlBase() + '/dashboard'
  const out: EnvioPlanejado[] = []
  for (const a of alvo) {
    const dias = diasEntre(a.ultimo_acesso as string, hoje)
    const tipo = `reativacao_${dias}d_${a.ultimo_acesso}`
    if (ja.has(`${a.id}|${tipo}`)) continue
    const fraca = pior(perf.get(a.id))
    const dica = fraca
      ? `Uma sugestão para voltar: ${fraca.disciplina} foi a disciplina em que você mais errou ultimamente. Que tal 5 questões só dela hoje?`
      : 'Uma sugestão para voltar: comece pela Questão do Dia. É rápida e já reativa o seu ritmo.'
    const textos: Record<number, { assunto: string; titulo: string; abertura: string }> = {
      3: { assunto: '🐆 A selva sentiu sua falta', titulo: 'Faz 3 dias que você não aparece', abertura: 'Três dias parece pouco, mas é o suficiente para o cérebro começar a esquecer o que você estudou. Uma revisão rápida agora segura tudo no lugar.' },
      7: { assunto: '🐆 Uma semana longe da OAB? Vamos voltar juntos', titulo: 'Uma semana sem estudar no TigerJus', abertura: 'Acontece com todo mundo: a rotina aperta e o estudo fica para depois. O importante é retomar, mesmo que seja com 10 minutos hoje.' },
      14: { assunto: '🐆 Sua vaga na OAB continua te esperando', titulo: 'Duas semanas longe da selva', abertura: 'Sabemos que a vida corre. Mas a aprovação na OAB vem de pequenos passos repetidos. Que tal dar o primeiro passo de volta hoje?' },
    }
    const t = textos[dias]
    out.push({ aluno: a, tipo, assunto: t.assunto, conteudo: {
      nome: a.nome, titulo: t.titulo, paragrafos: [t.abertura, dica], botao: { texto: 'VOLTAR A ESTUDAR', url: app },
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
        'Hoje você ainda não entrou no TigerJus. Basta acessar e responder uma questão até o fim do dia (21h no horário de Brasília) para manter a sequência.',
      ],
      botao: { texto: 'MANTER MINHA STREAK', url: app },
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
      ? 'Você está num ritmo excelente. Na 1ª fase da OAB, 50% de acertos já aprovam: siga assim.'
      : 'Lembre: na 1ª fase da OAB, 40 acertos em 80 (50%) já aprovam. Cada semana de treino aproxima você dessa marca.')
    out.push({ aluno: a, tipo, assunto: `🐘 Seu relatório da semana: ${p}% de acertos`, conteudo: {
      nome: a.nome, titulo: 'Como foi a sua semana no TigerJus', paragrafos, botao: { texto: 'VER MEU DESEMPENHO', url: app },
    } })
  }
  return out
}

export async function planejar(agente: SlugAgente, opcoes: { forcar?: boolean } = {}): Promise<EnvioPlanejado[]> {
  const lista = await alunos()
  if (agente === 'arara') return planoArara(lista)
  if (agente === 'onca') return planoOnca(lista)
  if (agente === 'coruja') return planoCoruja(lista)
  return planoElefante(lista, opcoes.forcar)
}

// ─── execução ────────────────────────────────────────────────────────────────

export async function executarAgente(agente: SlugAgente, opcoes: { simular?: boolean; forcar?: boolean; ignorarAtivo?: boolean } = {}): Promise<ResultadoAgente> {
  const db = supabaseAdmin()
  const base: ResultadoAgente = { agente, planejados: 0, enviados: 0, ignorados: 0, erros: 0, destinatarios: [], simulacao: !!opcoes.simular }

  if (!opcoes.ignorarAtivo && !opcoes.simular) {
    const { data } = await db.from('toca_agentes').select('ativo').eq('slug', agente).maybeSingle()
    if (!data?.ativo) return base
  }

  const plano = await planejar(agente, { forcar: opcoes.forcar })
  const recentes = await recebeuRecentemente()
  const filtrado = plano.filter(p => !recentes.has(p.aluno.id))
  base.planejados = filtrado.length
  base.ignorados = plano.length - filtrado.length
  base.destinatarios = filtrado.map(p => p.aluno.email)

  if (opcoes.simular) return base

  let usados = await enviadosHoje()
  for (const p of filtrado) {
    if (usados >= TETO_DIARIO) { base.ignorados++; continue }
    const r = await enviarEmail({
      para: p.aluno.email, assunto: p.assunto, tipo: p.tipo, agente, userId: p.aluno.id,
      conteudo: { ...p.conteudo, agente: ASSINATURA[agente] },
    })
    if (r.ok) { base.enviados++; usados++ } else if (r.ignorado) base.ignorados++; else base.erros++
    await pausa(PAUSA_MS)
  }

  await db.from('toca_agentes').update({
    ultima_execucao: new Date().toISOString(),
    ultimo_resultado: { planejados: base.planejados, enviados: base.enviados, ignorados: base.ignorados, erros: base.erros },
  }).eq('slug', agente)

  return base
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
  const p = plano[0] || {
    aluno: exemplo,
    tipo: 'previa',
    assunto: agente === 'elefante' ? '🐘 Seu relatório da semana: 68% de acertos' : 'Prévia',
    conteudo: agente === 'elefante'
      ? { nome: exemplo.nome, titulo: 'Como foi a sua semana no TigerJus', botao: { texto: 'VER MEU DESEMPENHO', url: urlBase() + '/dashboard' }, paragrafos: [
          'Nos últimos 7 dias você respondeu 25 questões e acertou 17 (68% de aproveitamento).',
          'Seu ponto forte foi Direito Constitucional: 83% de acertos.',
          'Para esta semana, foque em Direito Tributário, onde você acertou 40%. Revisar a lei seca dessa matéria antes das questões ajuda muito.',
          'Lembre: na 1ª fase da OAB, 40 acertos em 80 (50%) já aprovam. Cada semana de treino aproxima você dessa marca.',
        ] }
      : { nome: exemplo.nome, titulo: 'Prévia', paragrafos: ['Sem conteúdo de exemplo.'] },
  }
  return enviarEmail({
    para, assunto: `[PRÉVIA] ${p.assunto}`, tipo: 'previa', agente, userId: adminId, marketing: false,
    conteudo: { ...p.conteudo, agente: ASSINATURA[agente] },
  })
}
