// Cron do fim da tarde (18h de Porto Velho, 22h UTC): Coruja, guarda da streak.
// Roda antes da virada do dia UTC, que é quando a streak do TigerJus é contada.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { executarAgente } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  try {
    const r = await executarAgente('coruja')
    console.log('[toca] noite', JSON.stringify({ ...r, destinatarios: undefined }))
    return NextResponse.json({ ok: true, resultado: { ...r, destinatarios: undefined } })
  } catch (e) {
    console.error('[toca] falha na coruja:', e)
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
