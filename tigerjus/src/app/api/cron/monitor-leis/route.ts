// Cron diário: confere as páginas oficiais das leis e cria rascunhos de atualização para o admin revisar.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { rodarMonitor } from '@/lib/monitorLeis'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const resultados = await rodarMonitor(45000)
  console.log('[monitor-leis]', JSON.stringify(resultados))
  return NextResponse.json({ ok: true, resultados })
}
