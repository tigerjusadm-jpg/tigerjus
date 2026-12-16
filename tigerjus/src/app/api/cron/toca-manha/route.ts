// Cron da manhã (8h de Porto Velho): Águia (vencimento), Arara (boas-vindas),
// Onça (reativação), Lobo-guará (convite ao Elite), Tucano (indicação), Elefante (segunda), Jacaré (quarta)
// e Macaco (relatório da IA ao administrador). Agendado em vercel.json.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { executarAgente } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const resultados = []
  const ate = Date.now() + 50_000 // folga dentro dos 60 s da função
  for (const agente of ['aguia', 'macaco', 'arara', 'onca', 'elefante', 'jacare', 'lobo-guara', 'tucano'] as const) {
    try {
      resultados.push(await executarAgente(agente, { ate }))
    } catch (e) {
      console.error(`[toca] falha no agente ${agente}:`, e)
      resultados.push({ agente, erro: e instanceof Error ? e.message : 'erro' })
    }
  }
  console.log('[toca] manhã', JSON.stringify(resultados.map(r => ({ ...r, destinatarios: undefined }))))
  return NextResponse.json({ ok: true, resultados: resultados.map(r => ({ ...r, destinatarios: undefined })) })
}
