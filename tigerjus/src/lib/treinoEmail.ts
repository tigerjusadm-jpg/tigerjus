// Treino por e-mail do Desafio OAB: quem deixa o e-mail no fim do Desafio recebe um e-mail só, com 10 questões.
// O site guarda o pedido e monta o e-mail; a Central busca os pedidos a cada 2 minutos e envia por tigerjusadm@gmail.com.
// Só recebe quem pediu. Cada aceite, envio e saída é uma linha em email_envios; vale sempre o aceite ou a saída mais recente.
// O link de saída leva um código calculado do próprio e-mail, então não há senha nem conta para guardar.
import { createHmac, timingSafeEqual } from 'crypto'
import { urlBase } from '@/lib/email'
import { montarTreino } from '@/lib/emailParceria'
import { MAX_DESAFIO, desafioDiferente } from '@/lib/desafio'
import { supabaseAdmin } from '@/lib/supabase'

export const ACEITE = 'treino_aceite'
export const SAIDA = 'treino_saida'
export const ENVIO = 'treino_email'
export const TEXTO_ACEITE = 'Ao enviar, você aceita receber e-mails do TigerJus. Pode sair quando quiser.'
const ASSUNTO = 'Seu treino da 1ª fase da OAB: mais 10 questões'
const MAX_DIA = 40 // folga para o Gmail, que também manda os e-mails aos leads
const ESPERA = 3_600_000 // depois de uma falha, tenta de novo em 1 hora

type Linha = { destinatario: string; tipo: string; assunto: string; status: string; created_at: string }
export type Pessoa = { email: string; ativo: boolean; envios: number; falhas: number; falhou: number; feito: number | null }

export const limparEmail = (v: unknown): string | null => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  return e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(e) ? e : null
}

function resumo(email: string): Buffer {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!chave) throw new Error('SUPABASE_SERVICE_ROLE_KEY ausente')
  return createHmac('sha256', chave).update(`treino-por-email:${email}`).digest()
}
export const codigoSaida = (email: string) => resumo(email).toString('hex').slice(0, 32)
export const codigoConfere = (email: string, codigo: string) =>
  /^[0-9a-f]{32}$/.test(codigo) && timingSafeEqual(Buffer.from(codigo), Buffer.from(codigoSaida(email)))
export const linkSaida = (email: string) => `${urlBase()}/api/desafio/treino/sair?e=${encodeURIComponent(email)}&c=${codigoSaida(email)}`

/** Outro desafio, sem repetir as questões do que a pessoa acabou de fazer. */
const outroDesafio = (email: string, feito: number | null) => desafioDiferente((resumo(email).readUInt32BE(0) % MAX_DESAFIO) + 1, feito)

/** Junta as linhas de cada pessoa. As linhas chegam da mais antiga para a mais nova. */
export function agrupar(linhas: Linha[]): Pessoa[] {
  const m = new Map<string, Pessoa>()
  for (const l of linhas) {
    const p = m.get(l.destinatario) ?? { email: l.destinatario, ativo: false, envios: 0, falhas: 0, falhou: 0, feito: null }
    if (l.tipo === ACEITE) { p.ativo = true; p.feito = Number(l.assunto.match(/\[desafio (\d+)\]$/)?.[1]) || null }
    else if (l.tipo === SAIDA) p.ativo = false
    else if (l.tipo === ENVIO && l.status === 'enviado') { p.envios++; p.falhas = 0 }
    else if (l.tipo === ENVIO) { p.falhas++; p.falhou = Date.parse(l.created_at) }
    m.set(l.destinatario, p)
  }
  return [...m.values()]
}

export async function lerPessoas(email?: string): Promise<Pessoa[]> {
  const linhas: Linha[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabaseAdmin().from('email_envios').select('destinatario, tipo, assunto, status, created_at').in('tipo', [ACEITE, SAIDA, ENVIO])
    if (email) q = q.eq('destinatario', email)
    const { data, error } = await q.order('created_at').order('id').range(de, de + 999)
    if (error) throw new Error(error.message)
    linhas.push(...(data as Linha[]))
    if (data.length < 1000) return agrupar(linhas)
  }
}

export async function anotar(email: string, tipo: typeof ACEITE | typeof SAIDA, texto: string) {
  const { error } = await supabaseAdmin().from('email_envios').insert({ destinatario: email, tipo, assunto: texto, status: 'ignorado' })
  if (error) throw new Error(error.message)
}

export async function enviadosHoje(): Promise<number> {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const { count, error } = await supabaseAdmin().from('email_envios').select('id', { count: 'exact', head: true })
    .eq('tipo', ENVIO).eq('status', 'enviado').gte('created_at', `${hoje}T00:00:00-04:00`)
  if (error) throw new Error(error.message)
  return count ?? 0
}

export const vagasHoje = (enviados: number) => Math.max(0, MAX_DIA - enviados)
/** Um e-mail por pessoa, para sempre. Três falhas seguidas: o endereço não recebe, para de tentar. */
export const faltaMandar = (p: Pessoa, agora = Date.now()) => p.ativo && p.envios === 0 && p.falhas < 3 && agora - p.falhou >= ESPERA

/** O e-mail pronto para uma pessoa. Quem envia é a Central, pelo Gmail da empresa (tigerjusadm@gmail.com). */
export async function cartaDoTreino(p: Pessoa) {
  const link = `${urlBase()}/desafio?s=${await outroDesafio(p.email, p.feito)}&utm_source=treino&utm_medium=email`
  const sair = linkSaida(p.email)
  const titulo = 'Aqui está o treino que você pediu'
  const corpo = 'São 10 questões de provas anteriores da 1ª fase, com a nota na hora. Leva poucos minutos.'
  const rodape = 'Você recebeu este e-mail porque pediu treino no fim do Desafio OAB. Se não foi você ou não quer mais, saia por este link'
  return {
    para: p.email, assunto: ASSUNTO, sair,
    html: montarTreino({
      assunto: ASSUNTO, previa: corpo, link,
      miolo: `<h2 class="t2" style="margin:0 0 16px;font-size:30px;line-height:1.18;letter-spacing:-.4px;font-weight:bold;color:#0b2a1d;">${titulo}</h2>\n<p style="margin:0 0 26px;font-size:17px;line-height:1.6;color:#2b3d34;">${corpo}</p>`,
      rodape: `${rodape}: <a href="${sair.replace(/&/g, '&amp;')}" style="color:#f9b62c;">não quero mais receber</a>.`,
    }),
    text: `${titulo}\n\n${corpo}\n\nFazer o Desafio OAB: ${link}\n\n---\n${rodape}: ${sair}\nTigerJus é da FOCO Consultoria e Marketing - E. da Rocha · CNPJ 01.631.077/0001-22`,
  }
}

/** Guarda o que aconteceu com o envio que a Central fez. */
export async function anotarEnvio(email: string, envio: string | null, erro: string | null) {
  const { error } = await supabaseAdmin().from('email_envios').insert({ destinatario: email, tipo: ENVIO, assunto: ASSUNTO, status: envio ? 'enviado' : 'erro', resend_id: envio, erro })
  if (error) throw new Error(error.message)
}
