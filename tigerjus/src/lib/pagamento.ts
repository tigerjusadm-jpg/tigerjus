// Regras que ligam um pagamento do Mercado Pago ao pedido certo.
//
// O pedido (linha 'pendente' em assinaturas) nasce ANTES da cobrança, com plano, valor e prazo definidos pelo
// servidor. O número dele vai na cobrança (external_reference). Na confirmação, o pagamento só ativa o próprio
// pedido, e só se tudo bater. Nunca se procura "o pedido pendente mais recente": isso deixava uma mensalidade
// liberar um pedido anual que não foi pago.
import crypto from 'crypto'

const DIA = 24 * 60 * 60 * 1000
export const PREFIXO_PEDIDO = 'pedido-'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type Pedido = {
  id: string; user_id: string; plano: string; status: string; valor: number | string | null
  inicio: string; fim: string; agendada?: boolean | null; mp_payment_id?: string | null
}

export const diasDoPedido = (p: Pick<Pedido, 'inicio' | 'fim'>) =>
  Math.round((new Date(p.fim).getTime() - new Date(p.inicio).getTime()) / DIA)

/** Número do pedido que veio na cobrança, se for mesmo um número de pedido. */
export function pedidoDaCobranca(pagamento: any): string | null {
  const ref = String(pagamento?.external_reference || '').trim()
  return UUID.test(ref) ? ref : null
}

const centavos = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : NaN }

/** Confere o pagamento contra o pedido. Devolve o motivo da recusa, ou null se está tudo certo. */
export function motivoRecusa(pagamento: any, pedido: Pedido): string | null {
  if (pagamento?.status !== 'approved') return 'nao_aprovado'
  if (pagamento?.currency_id !== 'BRL') return 'moeda'
  if (!(centavos(pedido.valor) > 0) || centavos(pagamento?.transaction_amount) !== centavos(pedido.valor)) return 'valor'
  if (Number(pagamento?.transaction_amount_refunded || 0) > 0) return 'devolvido'
  const m = pagamento?.metadata || {}
  if (m.user_id && String(m.user_id) !== String(pedido.user_id)) return 'aluno'
  if (m.plan && String(m.plan) !== String(pedido.plano)) return 'plano'
  const ref = pedidoDaCobranca(pagamento)
  if (ref && ref.toLowerCase() !== String(pedido.id).toLowerCase()) return 'pedido'
  // O prazo só pode ser conferido enquanto o pedido está pendente: na ativação ele muda (renovação, crédito de dias).
  if (m.ciclo && pedido.status === 'pendente' && (m.ciclo === 'anual') !== (diasDoPedido(pedido) > 300)) return 'ciclo'
  return null
}

/** Assinatura do aviso do Mercado Pago. Sem chave configurada, ou sem assinatura válida, o aviso é recusado. */
export function conferirAssinatura(a: { segredo?: string; assinatura?: string | null; requisicao?: string | null; dataId: string }): { ok: boolean; motivo: string } {
  if (!a.segredo) return { ok: false, motivo: 'chave-nao-configurada' }
  let ts = '', v1 = ''
  for (const parte of String(a.assinatura || '').split(',')) {
    const i = parte.indexOf('=')
    if (i < 0) continue
    const chave = parte.slice(0, i).trim(), valor = parte.slice(i + 1).trim()
    if (chave === 'ts') ts = valor
    else if (chave === 'v1') v1 = valor
  }
  if (!ts || !v1) return { ok: false, motivo: 'sem-assinatura' }
  const texto = `id:${a.dataId.toLowerCase()};request-id:${a.requisicao || ''};ts:${ts};`
  const certo = Buffer.from(crypto.createHmac('sha256', a.segredo).update(texto).digest('hex'))
  const veio = Buffer.from(v1)
  return certo.length === veio.length && crypto.timingSafeEqual(certo, veio) ? { ok: true, motivo: 'certa' } : { ok: false, motivo: 'errada' }
}
