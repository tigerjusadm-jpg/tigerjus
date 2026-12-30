import type { MetadataRoute } from 'next'

// /campanha guarda só imagens e vídeos usados pelos agendamentos do Instagram: o endereço das imagens precisa abrir
// (quem publica vem buscar o arquivo), então ali o bloqueio é das páginas; o noindex da pasta está em next.config.js.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api', '/dashboard', '/plataforma', '/checkout', '/campanha/*.html$'],
    },
    sitemap: 'https://www.tigerjus.com.br/sitemap.xml',
  }
}
