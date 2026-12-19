// Clique em botão de e-mail: registra e leva ao destino (só destinos assinados pelo próprio TigerJus).
import { NextRequest, NextResponse } from 'next/server'
import { destinoValido, registrarEventoEmail } from '@/lib/rastreioEmail'
import { urlBase } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams
  const envio = p.get('e') || ''
  const destino = destinoValido(envio, p.get('u') || '', p.get('s') || '')
  if (!destino) return NextResponse.redirect(urlBase(), 302)
  const ua = req.headers.get('user-agent') || ''
  if (req.method === 'GET') await registrarEventoEmail(envio, 'email_clique', ua)
  return NextResponse.redirect(destino, { status: 302, headers: { 'Cache-Control': 'no-store' } })
}
