// POST { ref, letra } → correção de uma parada da Trilha da OAB, com a explicação. Não grava nada.
import { NextRequest, NextResponse } from 'next/server'
import { corrigirParada } from '@/lib/trilha'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  if (typeof b?.ref !== 'string' || !/^[A-D]$/.test(String(b?.letra))) return NextResponse.json({ error: 'dados inválidos' }, { status: 400 })
  try {
    const r = await corrigirParada(b.ref, b.letra)
    return r ? NextResponse.json(r) : NextResponse.json({ error: 'questão não encontrada' }, { status: 404 })
  } catch (e) {
    console.error('[trilha]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
