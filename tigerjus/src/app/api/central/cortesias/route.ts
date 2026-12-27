// Leitura da Central Tiger: treino de cada cortesia, só leitura e só com chave.
// Fica fora do resumo de propósito: tem nome de aluno e não deve ir para as cópias que o Supervisor guarda.
import { NextRequest, NextResponse } from 'next/server'
import { centralAutorizada } from '@/lib/chaveCentral'
import { lerCortesias } from '@/lib/treinoCortesias'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function GET(req: NextRequest) {
  const semCache = { 'Cache-Control': 'no-store' }
  if (!centralAutorizada(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401, headers: semCache })
  try {
    return NextResponse.json(await lerCortesias(), { headers: semCache })
  } catch (e) {
    console.error('[central] cortesias', e)
    return NextResponse.json({ error: 'Falha ao ler' }, { status: 500, headers: semCache })
  }
}
