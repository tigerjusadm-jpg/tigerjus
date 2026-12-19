import type { MetadataRoute } from 'next'

// Só páginas públicas que o Google pode indexar (as bloqueadas no robots.ts ficam de fora),
// sempre no endereço oficial com www.
export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://www.tigerjus.com.br'
  return [
    { url: `${base}/`,            changeFrequency: 'weekly',  priority: 1 },
    { url: `${base}/app`,         changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/login`,       changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/assinatura`,  changeFrequency: 'monthly', priority: 0.3 },
    { url: `${base}/termos`,      changeFrequency: 'yearly',  priority: 0.2 },
    { url: `${base}/privacidade`, changeFrequency: 'yearly',  priority: 0.2 },
  ]
}
