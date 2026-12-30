// Simulado em áudio do Elite.
//   GET  ?simulado=1            lista as partes e diz onde o aluno parou
//   GET  ?simulado=1&bloco=3    entrega o endereço temporário daquela parte
//   POST {simulado,bloco,segundo}  guarda onde parou
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { PARTES, VALE_SEGUNDOS, enderecoDaParte, guardarPosicao, ondeParou, podeOuvir, posicaoValida } from '@/lib/simuladoAudio'

export const dynamic = 'force-dynamic'
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const responde = (corpo: object, status = 200) => NextResponse.json(corpo, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function alunoElite(req: NextRequest): Promise<string | NextResponse> {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return responde({ error: 'unauthorized' }, 401)
  const { data: { user } } = await admin.auth.getUser(token)
  if (!user) return responde({ error: 'unauthorized' }, 401)
  return (await podeOuvir(admin, user.id)) ? user.id : responde({ error: 'SO_ELITE' }, 403)
}

export async function GET(req: NextRequest) {
  try {
    const quem = await alunoElite(req)
    if (typeof quem !== 'string') return quem
    const simulado = Number(req.nextUrl.searchParams.get('simulado') ?? 1)
    const partes = PARTES.filter(p => p.simulado === simulado)
    if (!partes.length) return responde({ error: 'não encontrado' }, 404)
    const bloco = req.nextUrl.searchParams.get('bloco')
    if (bloco === null) return responde({ simulado, partes: partes.map(({ simulado: _, ...p }) => p), parou: await ondeParou(admin, quem, simulado) })
    const parte = partes.find(p => p.bloco === Number(bloco))
    if (!parte) return responde({ error: 'não encontrado' }, 404)
    return responde({ url: await enderecoDaParte(admin, parte), vale_segundos: VALE_SEGUNDOS })
  } catch (e) {
    console.error('simulado-audio:', e)
    return responde({ error: 'erro interno' }, 500)
  }
}

export async function POST(req: NextRequest) {
  try {
    const quem = await alunoElite(req)
    if (typeof quem !== 'string') return quem
    const posicao = posicaoValida(PARTES, await req.json().catch(() => null))
    if (!posicao) return responde({ error: 'posição inválida' }, 400)
    await guardarPosicao(admin, quem, posicao)
    return responde({ ok: true })
  } catch (e) {
    console.error('simulado-audio:', e)
    return responde({ error: 'erro interno' }, 500)
  }
}
