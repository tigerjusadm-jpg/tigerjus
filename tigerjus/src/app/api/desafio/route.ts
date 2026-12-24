// POST { numero, respostas: { ref: 'A'|'B'|'C'|'D' } } → nota e gabarito do Desafio OAB. Não grava nada.
import { NextRequest, NextResponse } from 'next/server'
import { corrigir, numeroValido } from '@/lib/desafio'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const numero = numeroValido(b?.numero)
  if (!numero || typeof b?.respostas !== 'object' || !b.respostas) return NextResponse.json({ error: 'dados inválidos' }, { status: 400 })
  try {
    return NextResponse.json(await corrigir(numero, b.respostas))
  } catch (e) {
    console.error('[desafio]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
