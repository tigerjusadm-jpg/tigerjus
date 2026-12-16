// Cron do fim da tarde (18h de Porto Velho, 22h UTC): Coruja (guarda da streak)
// e depois Beija-flor (estímulo diário). Roda antes da virada do dia UTC, que é
// quando a streak do TigerJus é contada. A regra das 20 horas evita que o mesmo
// aluno receba os dois no mesmo dia.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { executarAgente } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const ate = Date.now() + 50_000
  const resultados = []
  for (const agente of ['coruja', 'beija-flor'] as const) {
    try {
      const r = await executarAgente(agente, { ate })
      resultados.push({ ...r, destinatarios: undefined })
    } catch (e) {
      console.error(`[toca] falha no agente ${agente}:`, e)
      resultados.push({ agente, erro: e instanceof Error ? e.message : 'erro' })
    }
  }
  console.log('[toca] noite', JSON.stringify(resultados))
  return NextResponse.json({ ok: true, resultados })
}
