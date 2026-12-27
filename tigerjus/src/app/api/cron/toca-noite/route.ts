// Cron do fim da tarde (18h de Porto Velho, 22h UTC): Lobo-guará (só recuperação de vendas), Coruja (guarda da streak)
// e depois Beija-flor (estímulo diário). Roda antes da virada do dia UTC, que é
// quando a streak do TigerJus é contada. A regra das 20 horas evita que o mesmo
// aluno receba os dois no mesmo dia.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado, supervisorAutorizado } from '@/lib/cronAuth'
import { comunicadoHoje, enviarResumoAdmin, executarAgente } from '@/lib/tocaRun'
import { avisarBuscadores } from '@/lib/avisarBuscadores'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req) && !supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const ate = Date.now() + 50_000
  const resultados = []
  // No dia do comunicado, envia a quem ainda não recebeu (reserva do cron próprio).
  for (const agente of [...(comunicadoHoje() ? ['comunicado'] as const : []), 'lobo-guara', 'coruja', 'beija-flor'] as const) {
    try {
      const r = await executarAgente(agente, { ate, soVendas: agente === 'lobo-guara' })
      resultados.push(r)
    } catch (e) {
      console.error(`[toca] falha no agente ${agente}:`, e)
      resultados.push({ agente, erro: e instanceof Error ? e.message : 'erro' })
    }
  }
  // Página nova no mapa do site: avisa os buscadores uma vez. Falha aqui não atrapalha os agentes.
  try {
    console.log('[buscadores]', JSON.stringify(await avisarBuscadores()))
  } catch (e) {
    console.error('[buscadores] falha:', e)
  }
  // Um único resumo ao administrador com tudo o que saiu nesta rodada.
  await enviarResumoAdmin(resultados, 'Rodada da noite')
  const limpos = resultados.map(r => ({ ...r, destinatarios: undefined, envios: undefined }))
  console.log('[toca] noite', JSON.stringify(limpos))
  return NextResponse.json({ ok: true, resultados: limpos })
}
