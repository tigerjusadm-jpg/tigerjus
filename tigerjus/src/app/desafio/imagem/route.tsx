// Imagem do convite no WhatsApp/Instagram: com a nota de quem convidou (?n=7) ou genérica.
import { ImageResponse } from 'next/og'
import type { NextRequest } from 'next/server'

export const runtime = 'edge'

export function GET(req: NextRequest) {
  const v = req.nextUrl.searchParams.get('n') || ''
  const nota = /^(10|\d)$/.test(v) ? v : null
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #0a0a0a 0%, #241803 100%)', color: '#F8F1E2' }}>
        <div style={{ display: 'flex', fontSize: 40, color: '#F5B921', letterSpacing: 4 }}>DESAFIO OAB</div>
        {nota
          ? <div style={{ display: 'flex', fontSize: 170, color: '#FFD66E', margin: '10px 0 6px' }}>{nota} de 10</div>
          : <div style={{ display: 'flex', fontSize: 84, color: '#FFD66E', margin: '34px 0 26px' }}>Você acerta quantas de 10?</div>}
        <div style={{ display: 'flex', fontSize: 46 }}>{nota ? 'E você, acerta quantas?' : 'Questões reais da 1ª fase'}</div>
        <div style={{ display: 'flex', fontSize: 28, color: '#A39C90', marginTop: 34 }}>Grátis, resultado na hora · tigerjus.com.br/desafio</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=2592000' } },
  )
}
