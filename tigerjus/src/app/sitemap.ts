import type { MetadataRoute } from 'next'
import { DISCIPLINAS, SITE as base, questoesDaDisciplina } from '@/lib/questoesPublicas'

export const revalidate = 86400

// Só páginas públicas que o Google pode indexar (as bloqueadas no robots.ts ficam de fora),
// sempre no endereço oficial com www.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixas: MetadataRoute.Sitemap = [
    { url: `${base}/`,             changeFrequency: 'weekly',  priority: 1 },
    { url: `${base}/trilha`,       changeFrequency: 'weekly',  priority: 0.9 },
    { url: `${base}/desafio`,      changeFrequency: 'weekly',  priority: 0.9 },
    { url: `${base}/confira-sua-nota`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/planos`,       changeFrequency: 'weekly',  priority: 0.9 },
    { url: `${base}/questoes-oab`, changeFrequency: 'weekly',  priority: 0.9 },
    { url: `${base}/app`,          changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/login`,        changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/assinatura`,   changeFrequency: 'monthly', priority: 0.3 },
    { url: `${base}/termos`,       changeFrequency: 'yearly',  priority: 0.2 },
    { url: `${base}/privacidade`,  changeFrequency: 'yearly',  priority: 0.2 },
  ]
  const grupos = await Promise.all(DISCIPLINAS.map(async d => {
    // Sem resposta do banco, a disciplina fica fora desta edição do mapa (o site não quebra).
    const lista = await questoesDaDisciplina(d).catch(() => [])
    if (!lista.length) return []
    const url = `${base}/questoes-oab/${d.slug}`
    return [{ url, changeFrequency: 'weekly' as const, priority: 0.8 }, ...lista.map(q => ({ url: `${url}/${q.slug}`, changeFrequency: 'monthly' as const, priority: 0.7 }))]
  }))
  return [...fixas, ...grupos.flat()]
}
