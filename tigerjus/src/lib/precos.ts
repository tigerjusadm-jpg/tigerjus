// Preços do TigerJus — FONTE ÚNICA (definidos pelo Jomar).
//
// Cada plano pago tem dois preços mensais, editáveis no painel (Configurações →
// Planos & Limites), sem mexer no código:
//   • preço normal          → aparece riscado em vermelho durante o lançamento
//   • preço de lançamento   → aparece grande e é o valor COBRADO enquanto o
//                             lançamento estiver ligado (preco_lancamento_ativo)
// Desligando o lançamento, o site mostra e cobra só o preço normal, sem selo.
//
// Os valores ficam em public.app_settings (leitura pública, escrita só admin).
// Os números abaixo são só o padrão de segurança, usado se o banco não responder.
// Anual = 12x o preço vigente, com o desconto de app_settings (desconto_anual_*).
// Quem já pagou mantém o valor contratado (assinaturas.valor); nada aqui muda isso.

export type PlanoPago = 'start' | 'pro' | 'elite'
export const PLANOS_PAGOS: PlanoPago[] = ['start', 'pro', 'elite']

export type TabelaPrecos = {
  lancamentoAtivo: boolean
  normal: Record<PlanoPago, number>
  lancamento: Record<PlanoPago, number>
}

export const PRECOS_PADRAO: TabelaPrecos = {
  lancamentoAtivo: false,
  normal: { start: 12.99, pro: 17.99, elite: 43.99 },
  lancamento: { start: 12.99, pro: 17.99, elite: 43.99 },
}

// Desconto do anual em vigor. Vale na tela enquanto o painel não responde e na cobrança se a leitura falhar:
// sem isto, a primeira pintura mostrava o anual cheio e trocava para o valor certo.
export const DESCONTO_ANUAL_PADRAO = 20

/** Chaves em app_settings. */
export const CHAVES_PRECO = [
  'preco_lancamento_ativo',
  'preco_start_normal', 'preco_start_lancamento',
  'preco_pro_normal', 'preco_pro_lancamento',
  'preco_elite_normal', 'preco_elite_lancamento',
] as const

function num(v: unknown, padrao: number): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : padrao
}
function bool(v: unknown, padrao: boolean): boolean {
  if (typeof v === 'boolean') return v
  const s = String(v ?? '').trim().toLowerCase()
  if (s === 'true' || s === '1') return true
  if (s === 'false' || s === '0') return false
  return padrao
}

/** Monta a tabela a partir de um mapa chave → valor (app_settings ou settings do app). */
export function tabelaDeMapa(m: Record<string, unknown>): TabelaPrecos {
  const P = PRECOS_PADRAO
  return {
    lancamentoAtivo: bool(m['preco_lancamento_ativo'], P.lancamentoAtivo),
    normal: {
      start: num(m['preco_start_normal'], P.normal.start),
      pro: num(m['preco_pro_normal'], P.normal.pro),
      elite: num(m['preco_elite_normal'], P.normal.elite),
    },
    lancamento: {
      start: num(m['preco_start_lancamento'], P.lancamento.start),
      pro: num(m['preco_pro_lancamento'], P.lancamento.pro),
      elite: num(m['preco_elite_lancamento'], P.lancamento.elite),
    },
  }
}

function chave(plano: string | null | undefined): PlanoPago | null {
  const p = String(plano || '').toLowerCase()
  if (p === 'plus') return 'pro' // legado: cobra como Pro
  return (PLANOS_PAGOS as string[]).includes(p) ? (p as PlanoPago) : null
}

/** Mostra "de/por" só quando o lançamento está ligado E é mesmo mais barato que o normal. */
export function emLancamento(t: TabelaPrecos, plano: string | null | undefined): boolean {
  const k = chave(plano)
  return !!k && t.lancamentoAtivo && t.lancamento[k] < t.normal[k]
}

/** Preço mensal vigente = o valor cobrado. */
export function precoVigente(t: TabelaPrecos, plano: string | null | undefined): number | undefined {
  const k = chave(plano)
  if (!k) return undefined
  return emLancamento(t, k) ? t.lancamento[k] : t.normal[k]
}

/** Preço normal (o "de", riscado). */
export function precoNormal(t: TabelaPrecos, plano: string | null | undefined): number | undefined {
  const k = chave(plano)
  return k ? t.normal[k] : undefined
}

/** Anual = 12x o mensal, com o desconto anual (0–50%). */
export function precoAnual(mensal: number, descontoPct = 0): number {
  const d = Math.min(50, Math.max(0, Number(descontoPct) || 0))
  return Math.round(Math.round(mensal * 12 * 100) / 100 * (1 - d / 100) * 100) / 100
}

/** Desconto anual vigente (0–50), a partir de app_settings. Sem a informação, vale o padrão. */
export function descontoAnual(m: Record<string, unknown>): number {
  if (!bool(m['desconto_anual_ativo'], true)) return 0
  const bruto = m['desconto_anual_percent']
  const d = bruto === undefined || bruto === null || bruto === '' ? DESCONTO_ANUAL_PADRAO : Number(bruto)
  return Number.isFinite(d) ? Math.min(50, Math.max(0, d)) : 0
}

/** Servidor: lê o desconto anual (cai no padrão só se o banco falhar). */
export async function carregarDescontoAnual(db: { from: (t: string) => any }): Promise<number> {
  try {
    const { data, error } = await db.from('app_settings').select('key, value').in('key', ['desconto_anual_ativo', 'desconto_anual_percent'])
    if (error || !data) return DESCONTO_ANUAL_PADRAO
    const m: Record<string, unknown> = { desconto_anual_ativo: false }
    for (const r of data as { key: string; value: string }[]) m[r.key] = r.value
    return descontoAnual(m)
  } catch {
    return DESCONTO_ANUAL_PADRAO
  }
}

/** 9.99 → "9,99" */
export function brl(valor: number): string {
  return (Math.round(valor * 100) / 100).toFixed(2).replace('.', ',')
}

/** Servidor: lê a tabela de preços em app_settings (cai no padrão se falhar). */
export async function carregarPrecos(db: { from: (t: string) => any }): Promise<TabelaPrecos> {
  try {
    const { data, error } = await db.from('app_settings').select('key, value, ativo').in('key', CHAVES_PRECO as unknown as string[])
    if (error || !data) return PRECOS_PADRAO
    const m: Record<string, unknown> = {}
    for (const r of data as { key: string; value: string; ativo: boolean | null }[]) if (r.ativo !== false) m[r.key] = r.value
    return tabelaDeMapa(m)
  } catch {
    return PRECOS_PADRAO
  }
}

/**
 * Aviso de preço novo a quem vai renovar (as regras da assinatura pedem comunicação antes).
 * Só quando o valor pago é diferente do de hoje. Período de 300 dias ou mais conta como anual.
 */
export function avisoPrecoNovo(t: TabelaPrecos, desconto: number, p: { plano: string; valor: number; inicio: string; fim: string }): string | null {
  const mensal = precoVigente(t, p.plano), pago = Number(p.valor)
  if (!mensal || !(pago > 0)) return null
  const anual = (new Date(p.fim).getTime() - new Date(p.inicio).getTime()) / 86_400_000 >= 300
  const hoje = anual ? precoAnual(mensal, desconto) : mensal
  if (Math.round(hoje * 100) === Math.round(pago * 100)) return null
  return `Mudança de preço: você pagou R$ ${brl(pago)} por este período, e ele não muda. Na renovação, o valor passa a ser R$ ${brl(hoje)} por ${anual ? 'ano' : 'mês'}.`
}
