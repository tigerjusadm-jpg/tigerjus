// As rotas /api/cron/* só rodam com o cabeçalho "Authorization: Bearer CRON_SECRET".
// A Vercel envia esse cabeçalho sozinha nos crons agendados (vercel.json).
// O segredo nunca é aceito pela URL.
// O Supervisor Geral da Central Tiger também pode chamar, com chave própria, uma rodada que não aconteceu no horário
// (toca-manha e toca-noite). Aqui fica só o sha256; a chave mora no cofre do banco da Foco.
import { NextRequest } from 'next/server'
import { createHash, timingSafeEqual } from 'crypto'

const SUPERVISOR_SHA256 = 'daa0080339848a96fc768e405735561b462b781f04105e07dcbebbfea77fe3b3'

export function cronAutorizado(req: NextRequest): boolean {
  const segredo = process.env.CRON_SECRET
  if (!segredo) return false
  const recebido = req.headers.get('authorization') || ''
  const esperado = `Bearer ${segredo}`
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function supervisorAutorizado(req: NextRequest): boolean {
  const chave = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  return timingSafeEqual(createHash('sha256').update(chave).digest(), Buffer.from(SUPERVISOR_SHA256, 'hex'))
}
