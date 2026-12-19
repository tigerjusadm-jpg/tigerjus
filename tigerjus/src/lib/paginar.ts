// O Supabase devolve no máximo 1.000 linhas por consulta. Este helper busca em páginas até acabar
// (ou até o teto), para os números do painel não ficarem cortados quando o volume crescer.
export async function buscarTudo<T = any>(
  consulta: (de: number, ate: number) => PromiseLike<{ data: any[] | null; error: { message: string } | null }>,
  teto = 50000,
): Promise<T[]> {
  const TAM = 1000
  const tudo: T[] = []
  for (let de = 0; de < teto; de += TAM) {
    const { data, error } = await consulta(de, de + TAM - 1)
    if (error) throw new Error(error.message)
    tudo.push(...((data || []) as T[]))
    if (!data || data.length < TAM) break
  }
  return tudo
}
