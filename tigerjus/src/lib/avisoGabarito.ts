// Aviso "o gabarito saiu" da página Confira sua nota. Um pedido e um e-mail por pessoa e por exame, só para quem marcou a caixa.
// Fica em email_envios, com o endereço cifrado, como os contatos do Desafio. Quem envia é a Central, pelo Gmail do TigerJus.
import { montarEmail, urlBase, type ConteudoEmail } from '@/lib/email'
import { PROVA, gabaritoValido, type Prova } from '@/lib/gabaritoProva'
import { abrirTexto, codigoLead, fecharTexto } from '@/lib/leadsDesafio'
import { supabaseAdmin } from '@/lib/supabase'

export const AVISO_ENVIO = 'aviso_gabarito_envio'
const PEDIDO = `lead_aviso_gabarito_${PROVA.exame}`
const SAIDA = 'lead_aviso_gabarito_saida'
const HORA = 3_600_000
type Linha = { destinatario: string; tipo: string; assunto: string; status: string; created_at: string }

async function linhas(email?: string): Promise<Linha[]> {
  const r: Linha[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabaseAdmin().from('email_envios').select('destinatario, tipo, assunto, status, created_at').in('tipo', [PEDIDO, SAIDA, AVISO_ENVIO])
    if (email) q = q.eq('destinatario', codigoLead(email))
    const { data, error } = await q.order('created_at').order('id').range(de, de + 999)
    if (error) throw new Error(error.message)
    r.push(...(data as Linha[]))
    if (data.length < 1000) return r
  }
}
const gravar = async (l: Record<string, unknown>) => { const { error } = await supabaseAdmin().from('email_envios').insert(l); if (error) throw new Error(error.message) }
const ativo = (l: Linha[]) => l.filter(x => x.tipo !== AVISO_ENVIO).pop()?.tipo === PEDIDO

export async function guardarAviso(email: string) {
  if (ativo(await linhas(email))) return
  const dono = codigoLead(email)
  await gravar({ destinatario: dono, tipo: PEDIDO, assunto: fecharTexto(email, dono), status: 'ignorado' })
}
export async function sairDoAviso(email: string) {
  if (ativo(await linhas(email))) await gravar({ destinatario: codigoLead(email), tipo: SAIDA, assunto: 'Saiu pelo link do e-mail', status: 'ignorado' })
}

/** Só devolve alguém quando o gabarito oficial já está na página. */
export async function avisosAMandar(limite: number, prova: Prova = PROVA, agora = Date.now()): Promise<string[]> {
  if (limite <= 0 || !prova.gabarito || !gabaritoValido(prova.gabarito)) return []
  const m = new Map<string, Linha[]>()
  for (const l of await linhas()) m.set(l.destinatario, [...(m.get(l.destinatario) ?? []), l])
  const r: string[] = []
  for (const [dono, l] of m) {
    if (r.length >= limite) break
    const envios = l.filter(x => x.tipo === AVISO_ENVIO)
    if (!ativo(l) || envios.some(x => x.status === 'enviado') || envios.length >= 3 || (envios.length && agora - Date.parse(envios[envios.length - 1].created_at) < HORA)) continue
    try { r.push(abrirTexto(l.find(x => x.tipo === PEDIDO)!.assunto, dono)) } catch { console.error('[aviso] linha que não abre') }
  }
  return r
}

const ASSUNTO = `O gabarito do ${PROVA.exame}º Exame da OAB saiu: confira sua nota`
export function cartaAviso(email: string, sair: string, agora = new Date()) {
  const c: ConteudoEmail = {
    titulo: 'O gabarito saiu',
    paragrafos: [`O gabarito oficial da FGV para a 1ª fase do ${PROVA.exame}º Exame já está na página Confira sua nota.`, 'Se você já marcou as respostas, abra no mesmo aparelho: elas estão salvas lá. A nota é preliminar e pode mudar depois dos recursos.'],
    botao: { texto: 'Conferir minha nota', url: `${urlBase()}/confira-sua-nota?utm_source=email&utm_medium=aviso_gabarito` },
    motivo: 'Você recebeu este e-mail porque pediu o aviso do gabarito. Se não foi você, saia pelo link abaixo.', linkDescadastro: sair,
  }
  return { para: email, assunto: ASSUNTO, sair, tipo: AVISO_ENVIO, ...montarEmail(c, agora) }
}
export async function anotarAviso(email: string, envio: string | null, erro: string | null) {
  const l = await linhas(email)
  if (!l.some(x => x.tipo === PEDIDO)) return false
  if (!l.some(x => x.tipo === AVISO_ENVIO && x.status === 'enviado')) await gravar({ destinatario: codigoLead(email), tipo: AVISO_ENVIO, assunto: ASSUNTO, status: envio ? 'enviado' : 'erro', resend_id: envio, erro })
  return true
}
