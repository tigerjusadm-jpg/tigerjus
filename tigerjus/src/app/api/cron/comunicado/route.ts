// Comunicado a todos os alunos no dia marcado (COMUNICADO_DIA, em lib/tocaRun.ts).
// Em qualquer outro dia não faz nada. Cada aluno recebe o mesmo comunicado uma única vez.
import { NextRequest, NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cronAuth'
import { comunicadoHoje, enviarResumoAdmin, executarAgente } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  if (!cronAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  if (!comunicadoHoje()) return NextResponse.json({ ok: true, enviado: false })
  const r = await executarAgente('comunicado', { ate: Date.now() + 50_000 })
  await enviarResumoAdmin([r], 'Comunicado')
  console.log('[toca] comunicado', r.enviados, 'enviados', r.erros, 'erros')
  return NextResponse.json({ ok: true, enviados: r.enviados, erros: r.erros })
}
