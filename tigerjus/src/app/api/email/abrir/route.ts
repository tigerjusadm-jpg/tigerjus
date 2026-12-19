// Pixel de abertura dos e-mails de relacionamento. Sempre devolve a imagem, mesmo se o registro falhar.
import { NextRequest } from 'next/server'
import { registrarEventoEmail } from '@/lib/rastreioEmail'

export const dynamic = 'force-dynamic'
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')

export async function GET(req: NextRequest) {
  await registrarEventoEmail(req.nextUrl.searchParams.get('e') || '', 'email_aberto', req.headers.get('user-agent') || '')
  return new Response(new Uint8Array(GIF), { headers: { 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0' } })
}
