// As rotas /api/cron/* só rodam com o cabeçalho "Authorization: Bearer CRON_SECRET".
// A Vercel envia esse cabeçalho sozinha nos crons agendados (vercel.json).
// O segredo nunca é aceito pela URL.
import { NextRequest } from 'next/server'
import { timingSafeEqual } from 'crypto'

export function cronAutorizado(req: NextRequest): boolean {
  const segredo = process.env.CRON_SECRET
  if (!segredo) return false
  const recebido = req.headers.get('authorization') || ''
  const esperado = `Bearer ${segredo}`
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}
