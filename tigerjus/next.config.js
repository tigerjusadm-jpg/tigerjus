/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ['lh3.googleusercontent.com', 'avatars.githubusercontent.com'],
  },
  // Endereços antigos do "instalar o app" levam para a página atual (/app).
  async redirects() {
    return [
      { source: '/instalar', destination: '/app', permanent: true },
      { source: '/instalar-app', destination: '/app', permanent: true },
      // Links curtos de divulgação: levam já marcados com a origem; Instagram e TikTok abrem o Desafio OAB (Admin › Marketing).
      { source: '/bio', destination: '/desafio?utm_source=instagram&utm_medium=bio', permanent: false },
      { source: '/stories', destination: '/desafio?utm_source=instagram&utm_medium=stories', permanent: false },
      { source: '/tiktok', destination: '/desafio?utm_source=tiktok&utm_medium=bio', permanent: false },
      { source: '/zap', destination: '/?utm_source=whatsapp&utm_medium=mensagem', permanent: false },
      // Endereços que alguém pode digitar ou ter salvo para assinar: levam à tabela de planos, sem página de erro.
      ...['planos', 'plano', 'assinar', 'assinaturas', 'assine', 'precos', 'campanha/reta-final.html'].map(e => (
        { source: `/${e}`, destination: '/#planos', permanent: false })),
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      // Artes das campanhas: abrem para quem publica, mas ficam fora dos buscadores.
      { source: '/campanha/:file*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }] },
      // Mídia do pacote skins-3d: cache longo (ao trocar um arquivo, mudar o nome).
      {
        source: '/:dir(animacao|icones3d|avatares|landing)/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }],
      },
    ]
  },
}

module.exports = nextConfig
