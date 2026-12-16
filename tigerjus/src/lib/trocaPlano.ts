// Regra de troca de plano do TigerJus (sem renovação automática — Opção A).
//
// • Mesmo plano antes de vencer  → o novo período começa quando o atual termina (nada se perde).
// • Subir de plano (upgrade)      → vale na confirmação do pagamento, por um período completo,
//                                    mais um crédito em dias pelo saldo não usado do plano anterior
//                                    (saldo em R$ convertido pelo preço diário do plano novo).
// • Descer de plano (downgrade)   → só depois que o período atual terminar. Enquanto houver um plano
//                                    mais caro ativo, a compra do mais barato é bloqueada na criação.
// • Diferença de valores não é devolvida (exceto o direito de arrependimento de 7 dias).

export const RANK_PLANO: Record<string, number> = { gratuito: 0, start: 1, plus: 2, pro: 2, elite: 3 }

const DIA = 24 * 60 * 60 * 1000

export type PeriodoAtual = { plano: string; valor: number; inicio: string; fim: string }

export type ResultadoTroca = {
  tipo: 'novo' | 'renovacao' | 'upgrade' | 'downgrade'
  inicio: Date
  fim: Date
  creditoDias: number
  agendada: boolean      // true quando o período começa no futuro
  encerrarAtual: boolean // true no upgrade: o período anterior termina agora
}

export function rank(plano: string | null | undefined): number {
  return RANK_PLANO[String(plano || 'gratuito').toLowerCase()] ?? 0
}

/**
 * Calcula o período do pagamento que acabou de ser confirmado.
 * @param novo   plano, valor pago e duração (dias) do pagamento confirmado
 * @param atual  período ativo que ainda não terminou (o de fim mais distante), se houver
 */
export function calcularPeriodo(
  novo: { plano: string; valor: number; dias: number },
  atual: PeriodoAtual | null,
  agora: Date = new Date()
): ResultadoTroca {
  const dias = Math.max(1, Math.round(novo.dias))
  const fimAtual = atual ? new Date(atual.fim) : null

  if (!atual || !fimAtual || fimAtual.getTime() <= agora.getTime()) {
    return { tipo: 'novo', inicio: agora, fim: new Date(agora.getTime() + dias * DIA), creditoDias: 0, agendada: false, encerrarAtual: false }
  }

  const rNovo = rank(novo.plano)
  const rAtual = rank(atual.plano)

  if (rNovo > rAtual) {
    const durAtual = Math.max(1, Math.round((fimAtual.getTime() - new Date(atual.inicio).getTime()) / DIA))
    const restante = Math.max(0, (fimAtual.getTime() - agora.getTime()) / DIA)
    const diarioAtual = (Number(atual.valor) || 0) / durAtual
    const diarioNovo = (Number(novo.valor) || 0) / dias
    const credito = diarioNovo > 0 ? Math.floor((restante * diarioAtual) / diarioNovo) : 0
    const creditoDias = Math.max(0, Math.min(credito, 365))
    return {
      tipo: 'upgrade', inicio: agora,
      fim: new Date(agora.getTime() + (dias + creditoDias) * DIA),
      creditoDias, agendada: false, encerrarAtual: true,
    }
  }

  // Mesmo plano (renovação antecipada) ou plano menor (downgrade): começa quando o atual terminar.
  return {
    tipo: rNovo === rAtual ? 'renovacao' : 'downgrade',
    inicio: fimAtual,
    fim: new Date(fimAtual.getTime() + dias * DIA),
    creditoDias: 0, agendada: true, encerrarAtual: false,
  }
}
