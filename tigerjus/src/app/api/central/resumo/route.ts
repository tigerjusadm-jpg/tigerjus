// Leitura da Central Tiger: resumo comercial, só leitura e só com chave.
import { ultimoAviso } from '@/lib/avisarBuscadores'
import { NextRequest, NextResponse } from 'next/server'
import { centralAutorizada } from '@/lib/chaveCentral'
import { lerResumo } from '@/lib/resumoCentral'
import { lerVendas } from '@/lib/metricasVendas'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(req: NextRequest) {
  const semCache = { 'Cache-Control': 'no-store' }
  if (!centralAutorizada(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401, headers: semCache })
  try {
    // Se só os números de venda falharem, o campo vai nulo: a Central entende "não lido", nunca "zero".
    const [resumo, comercial, buscadores] = await Promise.all([lerResumo(), lerVendas().catch(e => { console.error('[central] vendas', e); return null }), ultimoAviso().catch(() => null)])
    return NextResponse.json({ ...resumo, comercial, buscadores }, { headers: semCache })
  } catch (e) {
    console.error('[central] resumo', e)
    return NextResponse.json({ error: 'Falha ao ler' }, { status: 500, headers: semCache })
  }
}
