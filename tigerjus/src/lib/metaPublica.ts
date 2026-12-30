import type { Metadata } from 'next'

/** Título, descrição e cartão de compartilhamento (WhatsApp, redes) de uma página pública. */
export function metaPublica(url: string, title: string, description: string): Metadata {
  return {
    title, description, alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'TigerJus', type: 'website', locale: 'pt_BR', images: [{ url: '/opengraph-image', width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, description, images: ['/opengraph-image'] },
  }
}
