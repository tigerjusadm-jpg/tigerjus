import { ImageResponse } from 'next/og'

// Ícone do app (tela inicial): logo oficial do TigerJus sobre fundo ônix.
const LOGO = 'https://pmzwikcwyulznulgqswy.supabase.co/storage/v1/object/public/tigerjus-assets/branding/identidade/1781620080063-logo-tigerjus-transparencia.png'

export function iconeTigerJus(lado: number, mascaravel = false) {
  const logo = Math.round(lado * (mascaravel ? 0.62 : 0.82))
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'radial-gradient(circle at 50% 40%, #2a1a06 0%, #0b0d0e 62%, #050607 100%)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO} width={logo} height={logo} style={{ objectFit: 'contain' }} alt="" />
      </div>
    ),
    { width: lado, height: lado, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800' } },
  )
}

