// Cron da manhã (8h de Porto Velho): Águia (vencimento), Cortesia (plano bonificado sem uso), Arara (boas-vindas),
// Onça (reativação), Lobo-guará (convite ao Elite), Tucano (indicação), Elefante (segunda), Jacaré (quarta)
// e Macaco (relatório da IA ao administrador). A recuperação de vendas do Lobo-guará (Pix em aberto e
// questões esgotadas) roda antes das mensagens de estudo. O placar comercial sai no começo. Agendado em vercel.json.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { enviarResumoAdmin, executarAgente, type SlugAgente } from '@/lib/tocaRun'
import { enviarPlacarComercial } from '@/lib/placarComercial'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const resultados = []
  const ate = Date.now() + 50_000 // folga dentro dos 60 s da função
  // O placar sai primeiro: mostra o dia anterior e não pode ficar de fora se faltar tempo.
  try {
    console.log('[placar]', JSON.stringify(await enviarPlacarComercial()))
  } catch (e) {
    console.error('[placar] falha:', e)
  }
  for (const [agente, soVendas] of [['aguia'], ['cortesia'], ['lobo-guara', true], ['macaco'], ['arara'], ['onca'], ['elefante'], ['jacare'], ['lobo-guara'], ['tucano']] as [SlugAgente, boolean?][]) {
    try {
      resultados.push(await executarAgente(agente, { ate, soVendas }))
    } catch (e) {
      console.error(`[toca] falha no agente ${agente}:`, e)
      resultados.push({ agente, erro: e instanceof Error ? e.message : 'erro' })
    }
  }
  // Um único resumo ao administrador com tudo o que saiu nesta rodada.
  await enviarResumoAdmin(resultados, 'Rodada da manhã')
  const limpos = resultados.map(r => ({ ...r, destinatarios: undefined, envios: undefined }))
  console.log('[toca] manhã', JSON.stringify(limpos))
  return NextResponse.json({ ok: true, resultados: limpos })
}
