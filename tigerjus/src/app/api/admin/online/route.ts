// /api/admin/online — quem está usando a plataforma agora (somente admin).
// Fonte: analytics_eventos. O app manda um "session_ping" a cada 45s enquanto a
// aba está visível, então "online" = aluno com algum evento nos últimos 2 minutos.
// Admins não entram na conta (o app já não registra eventos de admin).

import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const JANELA_ONLINE_MS = 2 * 60 * 1000

/** Meia-noite de hoje no horário de Rondônia (UTC-4, sem horário de verão). */
function inicioDoDiaRO(agora = new Date()): Date {
  const ro = new Date(agora.getTime() - 4 * 3600_000)
  return new Date(Date.UTC(ro.getUTCFullYear(), ro.getUTCMonth(), ro.getUTCDate(), 4, 0, 0))
}

export async function GET(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })

  const db = supabaseAdmin()
  const agora = new Date()
  const desdeOnline = new Date(agora.getTime() - JANELA_ONLINE_MS).toISOString()
  const desdeHoje = inicioDoDiaRO(agora).toISOString()

  const { data: eventos, error } = await db
    .from('analytics_eventos')
    .select('user_id, aba, evento, created_at')
    .gte('created_at', desdeHoje)
    .order('created_at', { ascending: false })
    .limit(5000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // último evento e última aba de cada aluno hoje
  const porAluno = new Map<string, { ultimo: string; aba: string | null }>()
  for (const e of eventos || []) {
    if (!e.user_id) continue
    const atual = porAluno.get(e.user_id)
    if (!atual) porAluno.set(e.user_id, { ultimo: e.created_at, aba: e.aba })
    else if (!atual.aba && e.aba) atual.aba = e.aba
  }

  const idsOnline = [...porAluno.entries()].filter(([, v]) => v.ultimo >= desdeOnline).map(([id]) => id)
  let online: { nome: string; plano: string | null; aba: string | null; ultimo: string }[] = []
  if (idsOnline.length) {
    const { data: perfis } = await db.from('profiles').select('id, nome, email, plano, role').in('id', idsOnline)
    online = (perfis || [])
      .filter(p => p.role !== 'admin')
      .map(p => ({
        nome: (p.nome || String(p.email || '').split('@')[0] || 'Aluno').trim(),
        plano: p.plano ?? null,
        aba: porAluno.get(p.id)?.aba ?? null,
        ultimo: porAluno.get(p.id)!.ultimo,
      }))
      .sort((a, b) => (a.ultimo < b.ultimo ? 1 : -1))
  }

  return NextResponse.json({
    online: online.length,
    alunosOnline: online,
    ativosHoje: porAluno.size,
    atualizadoEm: agora.toISOString(),
  })
}
