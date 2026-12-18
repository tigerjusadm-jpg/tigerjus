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
      // Mídia do pacote skins-3d: cache longo (ao trocar um arquivo, mudar o nome).
      {
        source: '/:dir(animacao|icones3d|avatares|landing)/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=86400' }],
      },
    ]
  },
}

module.exports = nextConfig
