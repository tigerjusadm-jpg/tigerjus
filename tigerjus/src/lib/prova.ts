// Data da próxima prova da 1ª fase. A contagem se atualiza sozinha e some no dia seguinte à prova.
export const PROVA_1A_FASE = '2027-01-10'
export const PROVA_BR = PROVA_1A_FASE.split('-').reverse().join('/')

/** Dias que faltam, pelo calendário de Brasília. 0 = é hoje; null = já passou. */
export function diasParaProva(agora = Date.now()): number | null {
  const hoje = new Date(agora - 3 * 3_600_000).toISOString().slice(0, 10)
  const n = Math.round((Date.parse(PROVA_1A_FASE) - Date.parse(hoje)) / 86_400_000)
  return n >= 0 ? n : null
}
export const seloProva = (n: number) => `${n === 0 ? 'A prova é hoje' : n === 1 ? 'Falta 1 dia' : `Faltam ${n} dias`} • 1ª fase em ${PROVA_BR}`
