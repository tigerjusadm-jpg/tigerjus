// TigerCast do Elite.
//   GET                          as próximas questões do sorteio, com endereço temporário, e onde o aluno parou
//   POST {questao, segundo}      guarda onde parou
//   POST {questao, terminou}     marca como ouvida: não volta até o aluno ouvir todas
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { VALE_SEGUNDOS, marcaValida, marcar, podeOuvir, proximas } from '@/lib/tigercast'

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
    return responde({ ...(await proximas(admin, quem)), vale_segundos: VALE_SEGUNDOS })
  } catch (e) {
    console.error('tigercast:', e)
    return responde({ error: 'erro interno' }, 500)
  }
}

export async function POST(req: NextRequest) {
  try {
    const quem = await alunoElite(req)
    if (typeof quem !== 'string') return quem
    const m = marcaValida(await req.json().catch(() => null))
    if (!m) return responde({ error: 'pedido inválido' }, 400)
    return (await marcar(admin, quem, m)) ? responde({ ok: true }) : responde({ error: 'não encontrado' }, 404)
  } catch (e) {
    console.error('tigercast:', e)
    return responde({ error: 'erro interno' }, 500)
  }
}
