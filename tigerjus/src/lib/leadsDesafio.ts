// Leads do Desafio OAB. Só servidor.
// Cada envio do formulário e cada saída é uma linha em email_envios (como o treino por e-mail); o registro da pessoa é a soma das linhas dela.
// Nome, e-mail e WhatsApp vão cifrados (AES-256-GCM) e o destinatário é um código, porque essa tabela também é lida pelo painel.
// A chave sai de SUPABASE_SERVICE_ROLE_KEY: se ela for trocada, exportar o CSV antes.
// Boas-vindas: um e-mail por pessoa, com o resultado. Sai pelo mesmo caminho do treino (a Central busca e envia pelo Gmail do TigerJus).
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'crypto'
import { montarEmail, urlBase, type ConteudoEmail } from '@/lib/email'
import { supabaseAdmin } from '@/lib/supabase'

export const BOAS_VINDAS = 'desafio_boas_vindas'
export const LEAD = 'lead_desafio'
export const LEAD_SAIDA = 'lead_desafio_saida'
const HORA = 3_600_000
const MAX_LINHAS = 100 // por pessoa: envio repetido por robô não enche a tabela
export type LeadCarta = { email: string; acertos: number; total: number; reforcar: string[]; aceite_em: string | null }
type Dados = {
  nome: string; email: string; whatsapp: string | null; desafio: number; acertos: number; total: number; reforcar: string[]
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; aceite_texto: string | null
}
export type Lead = Omit<Dados, 'aceite_texto'> & LeadCarta & {
  id: string; aceite_texto: string | null; saiu_em: string | null; criado_em: string; atualizado_em: string
  aceites_anteriores: { em: string; texto: string | null; whatsapp: string | null; saiu_em: string | null }[]
}
type Linha = { destinatario: string; tipo: string; assunto: string; created_at: string }

function chave(uso: string): Buffer {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!k) throw new Error('SUPABASE_SERVICE_ROLE_KEY ausente')
  return Buffer.from(hkdfSync('sha256', k, 'tigerjus-leads-desafio', uso, 32))
}
export const codigoLead = (email: string) => `${createHmac('sha256', chave('codigo')).update(email).digest('hex').slice(0, 40)}@lead.invalid`
export function fecharTexto(t: string, dono: string): string {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', chave('dados'), iv).setAAD(Buffer.from(dono))
  const corpo = Buffer.concat([c.update(t, 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), corpo]).toString('base64')
}
export function abrirTexto(t: string, dono: string): string {
  const b = Buffer.from(t, 'base64'), c = createDecipheriv('aes-256-gcm', chave('dados'), b.subarray(0, 12)).setAAD(Buffer.from(dono))
  c.setAuthTag(b.subarray(12, 28))
  return Buffer.concat([c.update(b.subarray(28)), c.final()]).toString('utf8')
}

/** Junta as linhas de cada pessoa, da mais antiga para a mais nova. Guarda os aceites antigos e a primeira origem. */
export function juntarLeads(linhas: Linha[]): Lead[] {
  const m = new Map<string, Lead>()
  for (const l of linhas) {
    const antes = m.get(l.destinatario)
    if (l.tipo === LEAD_SAIDA) { if (antes && !antes.saiu_em) antes.saiu_em = l.created_at; continue }
    let d: Dados
    try { d = JSON.parse(abrirTexto(l.assunto, l.destinatario)) } catch { console.error('[leads] linha que não abre'); continue }
    const aceitou = !!d.aceite_texto
    if (!antes) {
      m.set(l.destinatario, { ...d, id: l.destinatario.slice(0, 40), aceite_em: aceitou ? l.created_at : null, saiu_em: null, criado_em: l.created_at, atualizado_em: l.created_at, aceites_anteriores: [] })
      continue
    }
    if (aceitou && antes.aceite_em) antes.aceites_anteriores.push({ em: antes.aceite_em, texto: antes.aceite_texto, whatsapp: antes.whatsapp, saiu_em: antes.saiu_em })
    if (!antes.utm_source) Object.assign(antes, { utm_source: d.utm_source, utm_medium: d.utm_medium, utm_campaign: d.utm_campaign })
    Object.assign(antes, { nome: d.nome, desafio: d.desafio, acertos: d.acertos, total: d.total, reforcar: d.reforcar, atualizado_em: l.created_at })
    // Sem marcar a caixa desta vez, o aceite, o WhatsApp e a saída que já existiam continuam como estavam.
    if (aceitou) Object.assign(antes, { whatsapp: d.whatsapp ?? antes.whatsapp, aceite_em: l.created_at, aceite_texto: d.aceite_texto, saiu_em: null })
  }
  return [...m.values()]
}

export async function lerLeads(email?: string): Promise<Lead[]> {
  const linhas: Linha[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabaseAdmin().from('email_envios').select('destinatario, tipo, assunto, created_at').in('tipo', [LEAD, LEAD_SAIDA])
    if (email) q = q.eq('destinatario', codigoLead(email))
    const { data, error } = await q.order('created_at').order('id').range(de, de + 999)
    if (error) throw new Error(error.message)
    linhas.push(...(data as Linha[]))
    if (data.length < 1000) return juntarLeads(linhas)
  }
}

export async function gravarLead(p: Dados) {
  if (p.whatsapp && !p.aceite_texto) throw new Error('WhatsApp sem aceite')
  const email = p.email.toLowerCase(), dono = codigoLead(email)
  const { count, error: e1 } = await supabaseAdmin().from('email_envios').select('id', { count: 'exact', head: true }).eq('tipo', LEAD).eq('destinatario', dono)
  if (e1) throw new Error(e1.message)
  if ((count ?? 0) >= MAX_LINHAS) return
  const { error } = await supabaseAdmin().from('email_envios').insert({ destinatario: dono, tipo: LEAD, assunto: fecharTexto(JSON.stringify({ ...p, email }), dono), status: 'ignorado' })
  if (error) throw new Error(error.message)
}

/** Apaga tudo o que o formulário guardou da pessoa (pedido de exclusão, LGPD, ou contato de teste). */
export async function apagarLead(email: string) {
  const { error } = await supabaseAdmin().from('email_envios').delete().in('tipo', [LEAD, LEAD_SAIDA]).eq('destinatario', codigoLead(email))
  if (error) throw new Error(error.message)
  const r = await supabaseAdmin().from('email_envios').delete().eq('tipo', BOAS_VINDAS).eq('destinatario', email)
  if (r.error) throw new Error(r.error.message)
}

/** O que já aconteceu com as boas-vindas de cada e-mail. */
async function boasVindas(emails: string[]) {
  const m = new Map<string, { enviado: boolean; falhas: number; tentou: number }>()
  for (let i = 0; i < emails.length; i += 100) {
    const { data, error } = await supabaseAdmin().from('email_envios').select('destinatario, status, created_at').eq('tipo', BOAS_VINDAS).in('destinatario', emails.slice(i, i + 100)).limit(1000)
    if (error) throw new Error(error.message)
    for (const l of data) {
      const b = m.get(l.destinatario) ?? { enviado: false, falhas: 0, tentou: 0 }
      if (l.status === 'enviado') b.enviado = true; else b.falhas++
      b.tentou = Math.max(b.tentou, Date.parse(l.created_at)); m.set(l.destinatario, b)
    }
  }
  return m
}

/** Quem deixou o contato, não saiu e ainda não recebeu o resultado. Três falhas: o endereço não recebe, para de tentar. */
export async function leadsSemBoasVindas(limite: number, agora = Date.now()): Promise<LeadCarta[]> {
  if (limite <= 0) return []
  const leads = (await lerLeads()).filter(l => !l.saiu_em), feito = await boasVindas(leads.map(l => l.email))
  return leads.filter(l => { const b = feito.get(l.email); return !b || (!b.enviado && b.falhas < 3 && agora - b.tentou >= HORA) }).slice(0, limite)
}

export const assuntoBoasVindas = (l: LeadCarta) => `Seu resultado no Desafio OAB: ${l.acertos} de ${l.total}`

export function cartaBoasVindas(l: LeadCarta, sair: string, agora = new Date()) {
  const errou = l.reforcar.slice(0, 3)
  const conteudo: ConteudoEmail = {
    titulo: `Você acertou ${l.acertos}\u00a0de\u00a0${l.total}`,
    paragrafos: [
      `${l.aceite_em ? 'Boas-vindas ao TigerJus. ' : ''}Este é o seu resultado no Desafio OAB, com questões de provas anteriores da 1ª fase.`,
      errou.length ? `Para reforçar no próximo treino: ${errou.join(', ')}.` : 'Você acertou todas. Agora é manter o ritmo de treino até a prova.',
      // Sem o aceite, vai só o resultado: nenhum convite.
      ...(l.aceite_em ? ['A conta grátis tem 15 questões para experimentar, sem renovação, com correção na hora e desempenho por disciplina.'] : []),
    ],
    botao: !l.aceite_em ? undefined : { texto: 'Criar minha conta grátis', url: `${urlBase()}/login?modo=cadastro&utm_source=email&utm_medium=boas_vindas&utm_campaign=desafio` },
    motivo: `Você recebeu este e-mail porque pediu o resultado do Desafio OAB.${l.aceite_em ? '' : ' Não vamos enviar ofertas.'} Se não foi você, saia pelo link abaixo.`,
    linkDescadastro: sair,
  }
  return { para: l.email, assunto: assuntoBoasVindas(l), sair, tipo: BOAS_VINDAS, ...montarEmail(conteudo, agora) }
}

export async function anotarBoasVindas(email: string, envio: string | null, erro: string | null) {
  const [l] = await lerLeads(email)
  if (!l) return false
  if ((await boasVindas([email])).get(email)?.enviado) return true
  const { error } = await supabaseAdmin().from('email_envios').insert({ destinatario: email, tipo: BOAS_VINDAS, assunto: assuntoBoasVindas(l), status: envio ? 'enviado' : 'erro', resend_id: envio, erro })
  if (error) throw new Error(error.message)
  return true
}

/** Saiu pelo link: vale para e-mail e WhatsApp. */
export async function sairDosLeads(email: string) {
  const [l] = await lerLeads(email)
  if (!l || l.saiu_em) return
  const { error } = await supabaseAdmin().from('email_envios').insert({ destinatario: codigoLead(email), tipo: LEAD_SAIDA, assunto: 'Saiu pelo link do e-mail', status: 'ignorado' })
  if (error) throw new Error(error.message)
}

/** Prova no banco de verdade, com um contato inventado que é apagado no fim. Nenhum e-mail sai. */
export async function provarLeads() {
  const email = `prova-${randomBytes(6).toString('hex')}@lead.invalid`
  const d: Dados = { nome: 'Prova Çã', email, whatsapp: '5569999990000', desafio: 1, acertos: 6, total: 10, reforcar: ['Direito Processual do Trabalho'], utm_source: 'prova', utm_medium: 'teste', utm_campaign: null, aceite_texto: 'prova' }
  let ok = false, campos: Record<string, unknown> = {}
  try {
    await gravarLead(d); await gravarLead({ ...d, acertos: 9 })
    await sairDosLeads(email)
    const [l, ...resto] = await lerLeads(email)
    campos = {
      nome: l?.nome === d.nome, email: l?.email === email, whatsapp: l?.whatsapp === d.whatsapp, nota: l?.acertos === 9 && l.total === 10,
      origem: l?.utm_source === 'prova' && l.utm_medium === 'teste', aceite_texto: l?.aceite_texto === 'prova', aceite_em: l?.aceite_em ?? null, saida_em: l?.saiu_em ?? null,
    }
    ok = !resto.length && Object.values(campos).every(Boolean) && l?.acertos === 9 && l.nome === d.nome && l.whatsapp === d.whatsapp && !!l.aceite_em && !!l.saiu_em && l.aceites_anteriores.length === 1
  } finally { await apagarLead(email) }
  return { ok, campos, apagado: !(await lerLeads(email)).length }
}
