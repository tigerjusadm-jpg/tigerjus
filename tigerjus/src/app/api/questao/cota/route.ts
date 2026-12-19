// GET  → quanto o aluno ainda pode responder.
// GET ?refazer=1 → ids já respondidos (só para quem paga: refazer não gasta o limite).
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { cotaDoAluno } from '@/lib/cota'

export const dynamic = 'force-dynamic'
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

export async function GET(req: NextRequest) {
  try {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
    if (!token) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    const cota = await cotaDoAluno(admin, user.id)
    if (req.nextUrl.searchParams.get('refazer') !== '1') return NextResponse.json(cota)
    if (cota.modo === 'total') return NextResponse.json({ ...cota, ids: [] })
    const { data } = await admin.from('questoes_usadas').select('questao_id').eq('user_id', user.id).order('em', { ascending: false }).limit(1000)
    return NextResponse.json({ ...cota, ids: (data || []).map(r => r.questao_id) })
  } catch (e) {
    console.error('questao/cota:', e)
    return NextResponse.json({ error: 'erro interno' }, { status: 500 })
  }
}
