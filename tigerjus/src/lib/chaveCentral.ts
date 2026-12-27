// Chave da Central Tiger para as leituras (resumo e cortesias).
// Aqui fica apenas o sha256 da chave (aleatória, 256 bits); a chave mora no cofre do banco da Foco.
import { NextRequest } from 'next/server'
import { createHash, timingSafeEqual } from 'crypto'

const CHAVE_SHA256: string = '92a39ee1faa0b32cf77ba95bf849540345f26a2bac622c0b4643d72945252816'

export function centralAutorizada(req: NextRequest): boolean {
  if (CHAVE_SHA256.length !== 64) return false
  const chave = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  return timingSafeEqual(createHash('sha256').update(chave).digest(), Buffer.from(CHAVE_SHA256, 'hex'))
}
