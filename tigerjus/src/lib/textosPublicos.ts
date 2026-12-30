// Frases que precisam ser iguais no site inteiro (Jomar, 30/12/2026).
export const CONFIANCA = 'Pix, sem renovação automática, reembolso integral em até 7 dias'
export const REGRA_GRATIS = '15 questões para experimentar, sem renovação'
export const IA_SO_ELITE = 'IA TIGER só no Elite'

/** Texto do painel que ainda diga "Cancele quando quiser" dá lugar à frase completa. */
export const comConfianca = (t: string) => (/cancele quando quiser/i.test(t) ? `Sem cartão de crédito · ${CONFIANCA}` : t)
