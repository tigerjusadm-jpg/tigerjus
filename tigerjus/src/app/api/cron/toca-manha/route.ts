// Cron da manhã (8h de Porto Velho): Arara (boas-vindas), Onça (reativação)
// e, às segundas, Elefante (relatório semanal). Agendado em vercel.json.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { executarAgente } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const resultados = []
  for (const agente of ['arara', 'onca', 'elefante'] as const) {
    try {
      resultados.push(await executarAgente(agente))
    } catch (e) {
      console.error(`[toca] falha no agente ${agente}:`, e)
      resultados.push({ agente, erro: e instanceof Error ? e.message : 'erro' })
    }
  }
  console.log('[toca] manhã', JSON.stringify(resultados.map(r => ({ ...r, destinatarios: undefined }))))
  return NextResponse.json({ ok: true, resultados: resultados.map(r => ({ ...r, destinatarios: undefined })) })
}
