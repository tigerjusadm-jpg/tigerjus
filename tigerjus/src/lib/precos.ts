// Preços oficiais do TigerJus — FONTE ÚNICA (definidos pelo Jomar).
// Landing, página de planos, checkout, telas internas, cobrança no Mercado Pago,
// carteira de créditos, IA, e-mails e painel admin leem daqui.
// Anual = 12x o mensal, com o desconto de app_settings (desconto_anual_*), calculado
// no servidor na hora da cobrança. Quem já pagou mantém o valor contratado: o período
// pago fica gravado em assinaturas.valor e não depende destes números.

export const PRECO_MENSAL = { start: 9.99, pro: 14.99, elite: 39.99 } as const

export type PlanoPago = keyof typeof PRECO_MENSAL

/** Preço mensal do plano (plano legado 'plus' cobra como Pro). */
export function precoMensalDe(plano: string | null | undefined): number | undefined {
  const p = String(plano || '').toLowerCase()
  if (p === 'plus') return PRECO_MENSAL.pro
  return (PRECO_MENSAL as Record<string, number>)[p]
}

/** 9.99 → "9,99" */
export function brl(valor: number): string {
  return (Math.round(valor * 100) / 100).toFixed(2).replace('.', ',')
}

export const PRECO_TEXTO: Record<PlanoPago, string> = {
  start: brl(PRECO_MENSAL.start),
  pro: brl(PRECO_MENSAL.pro),
  elite: brl(PRECO_MENSAL.elite),
}
