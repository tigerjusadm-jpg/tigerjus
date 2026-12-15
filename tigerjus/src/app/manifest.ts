import type { MetadataRoute } from 'next'

// Instalação na tela inicial (PWA): o ícone abre direto a plataforma,
// em tela cheia, e a sessão do Supabase continua salva no aparelho.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TigerJus — Estude como um Tigre',
    short_name: 'TigerJus',
    description: 'Plataforma de preparação para a 1ª fase da OAB.',
    id: '/plataforma',
    start_url: '/plataforma',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#07090a',
    theme_color: '#07090a',
    lang: 'pt-BR',
    icons: [
      { src: '/app-icon?s=192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/app-icon?s=512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/app-icon?s=512&m=1', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
