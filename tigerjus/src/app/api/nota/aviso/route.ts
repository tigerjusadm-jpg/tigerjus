// POST { email, aceite, site } → guarda quem pediu o aviso do gabarito. A resposta é a mesma para e-mail novo ou repetido.
import { NextRequest, NextResponse } from 'next/server'
import { guardarAviso } from '@/lib/avisoGabarito'
import { limparEmail } from '@/lib/leadCampos'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const email = limparEmail(b?.email)
  if (!email || b.aceite !== true) return NextResponse.json({ error: 'dados inválidos' }, { status: 400 })
  if (b.site) return NextResponse.json({ ok: true }) // campo escondido: só robô preenche
  try { await guardarAviso(email); return NextResponse.json({ ok: true }) }
  catch (e) { console.error('[nota/aviso]', e instanceof Error ? e.message : 'falha'); return NextResponse.json({ error: 'falha' }, { status: 500 }) }
}
