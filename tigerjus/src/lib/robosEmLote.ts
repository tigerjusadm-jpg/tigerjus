// Aberturas em lote: verificadores de link (YouTube, Instagram, e-mail) abrem a página em um navegador de computador,
// várias vezes no mesmo minuto, e vão embora sem fazer nada. Não são gente parando no caminho da compra.
// Regra estreita de propósito, para não apagar aluno: só computador, sem conta, no máximo 2 registros em até 2 segundos,
// e pelo menos outra visita igual, na mesma página, com menos de 2 minutos de diferença.
type Evento = { visitante: string; user_id?: string | null; pagina?: string | null; meta?: any; created_at: string }

export function robosEmLote(eventos: Evento[]): Set<string> {
  const por = new Map<string, Evento[]>()
  for (const e of eventos) por.set(e.visitante, [...(por.get(e.visitante) || []), e])
  const suspeitos = [...por].flatMap(([v, l]) => {
    const t = l.map(e => Date.parse(e.created_at))
    const ini = Math.min(...t)
    if (l.length > 2 || Math.max(...t) - ini > 2000 || l.some(e => e.user_id || e.meta?.aparelho !== 'Computador')) return []
    return [{ v, ini, paginas: new Set(l.map(e => String(e.pagina || ''))) }]
  })
  return new Set(suspeitos.filter(a => suspeitos.some(b => b.v !== a.v && Math.abs(a.ini - b.ini) < 120_000 && [...a.paginas].some(p => b.paginas.has(p)))).map(a => a.v))
}
