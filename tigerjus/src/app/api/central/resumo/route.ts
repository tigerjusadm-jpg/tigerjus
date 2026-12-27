// Leitura da Central Tiger: resumo comercial, só leitura e só com chave.
// Aqui fica apenas o sha256 da chave (aleatória, 256 bits); a chave mora no cofre do banco da Foco.
import { NextRequest, NextResponse } from 'next/server'
import { createHash, timingSafeEqual } from 'crypto'
import { lerResumo } from '@/lib/resumoCentral'
import { lerVendas } from '@/lib/metricasVendas'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const CHAVE_SHA256: string = '92a39ee1faa0b32cf77ba95bf849540345f26a2bac622c0b4643d72945252816'

function autorizado(req: NextRequest): boolean {
  if (CHAVE_SHA256.length !== 64) return false
  const chave = (req.headers.get('authorization') || '').replace(/^Bearer /, '')
  return timingSafeEqual(createHash('sha256').update(chave).digest(), Buffer.from(CHAVE_SHA256, 'hex'))
}

export async function GET(req: NextRequest) {
  const semCache = { 'Cache-Control': 'no-store' }
  if (!autorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401, headers: semCache })
  try {
    // Se só os números de venda falharem, o campo vai nulo: a Central entende "não lido", nunca "zero".
    const [resumo, comercial] = await Promise.all([lerResumo(), lerVendas().catch(e => { console.error('[central] vendas', e); return null })])
    return NextResponse.json({ ...resumo, comercial }, { headers: semCache })
  } catch (e) {
    console.error('[central] resumo', e)
    return NextResponse.json({ error: 'Falha ao ler' }, { status: 500, headers: semCache })
  }
}
