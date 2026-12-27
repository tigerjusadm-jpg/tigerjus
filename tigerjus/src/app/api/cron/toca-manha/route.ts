// Cron da manhã (8h de Porto Velho): Águia (vencimento), Cortesia (plano bonificado sem uso), Arara (boas-vindas),
// Onça (reativação), Lobo-guará (convite ao Elite), Tucano (indicação), Elefante (segunda), Jacaré (quarta)
// e Macaco (relatório da IA ao administrador). Agendado em vercel.json.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado, supervisorAutorizado } from '@/lib/cronAuth'
import { enviarResumoAdmin, executarAgente, type SlugAgente } from '@/lib/tocaRun'
import { enviarPlacarComercial } from '@/lib/placarComercial'
import { enviarBalancoCampanha } from '@/lib/balancoCampanha'
import { avisarBuscadores } from '@/lib/avisarBuscadores'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req) && !supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const resultados = []
  const ate = Date.now() + 50_000 // folga dentro dos 60 s da função
  // Placar de vendas ao administrador (a cada DIAS_PLACAR dias). Falha aqui não atrapalha os agentes.
  try {
    console.log('[placar]', JSON.stringify(await enviarPlacarComercial()))
  } catch (e) {
    console.error('[placar] falha:', e)
  }
  // Balanço da campanha da prova de 10/01: sai uma vez, em 11/01/2027. Falha aqui também não atrapalha os agentes.
  try {
    console.log('[balanco]', JSON.stringify(await enviarBalancoCampanha()))
  } catch (e) {
    console.error('[balanco] falha:', e)
  }
  // A recuperação de vendas do Lobo-guará (Pix em aberto e questões esgotadas) roda antes das mensagens de estudo.
  for (const [agente, soVendas] of [['aguia'], ['cortesia'], ['lobo-guara', true], ['macaco'], ['arara'], ['onca'], ['elefante'], ['jacare'], ['lobo-guara'], ['tucano']] as [SlugAgente, boolean?][]) {
    try {
      resultados.push(await executarAgente(agente, { ate, soVendas }))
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
  await enviarResumoAdmin(resultados, 'Rodada da manhã')
  const limpos = resultados.map(r => ({ ...r, destinatarios: undefined, envios: undefined }))
  console.log('[toca] manhã', JSON.stringify(limpos))
  return NextResponse.json({ ok: true, resultados: limpos })
}
