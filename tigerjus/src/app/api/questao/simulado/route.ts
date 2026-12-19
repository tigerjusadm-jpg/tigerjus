// Começar um simulado. Sem saldo, não começa. Quem paga e já começou vai até o fim,
// mesmo que o limite do dia acabe no meio da prova (um simulado por vez).
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cotaDoAluno } from '@/lib/cota'

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: NextRequest) {
  try {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
    if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const body = await req.json().catch(() => ({}))
    const ids = (Array.isArray(body?.ids) ? body.ids : []).filter((x: unknown) => typeof x === 'string' && UUID.test(x)).slice(0, 80)
    if (!ids.length) return NextResponse.json({ error: 'sem questões' }, { status: 400 })
    const cota = await cotaDoAluno(admin, user.id)
    if (cota.modo === 'livre') return NextResponse.json({ ok: true, ...cota })
    if ((cota.restantes || 0) <= 0) return NextResponse.json({ error: 'LIMIT_REACHED', ...cota }, { status: 403 })
    if (cota.modo === 'dia') {
      const { error } = await admin.from('simulado_liberado').upsert({ user_id: user.id, questoes: ids, em: new Date().toISOString() }, { onConflict: 'user_id' })
      if (error) throw new Error(error.message)
    }
    return NextResponse.json({ ok: true, ...cota })
  } catch (e) {
    console.error('questao/simulado:', e)
    return NextResponse.json({ error: 'erro interno' }, { status: 500 })
  }
}
