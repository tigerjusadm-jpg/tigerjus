// Admin envia um aviso para o sino de notificações (tabela chat_notificacoes, tipo 'sistema').
// Destino: todos os alunos ou um e-mail específico. Sem custo de IA.
import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'

export async function POST(req: NextRequest) {
  const ck = await exigirAdmin(req)
  if (!ck.ok) return NextResponse.json({ error: ck.erro }, { status: ck.status })
  const body = await req.json().catch(() => ({}))
  const titulo = String(body?.titulo || '').trim().slice(0, 80)
  const texto = String(body?.texto || '').trim().slice(0, 280)
  const link = String(body?.link || '').trim().slice(0, 200) || null
  const destino = String(body?.destino || '').trim().toLowerCase()
  if (!titulo) return NextResponse.json({ error: 'Informe o título.' }, { status: 400 })
  if (link && !/^(https:\/\/|[a-z]+$)/.test(link)) return NextResponse.json({ error: 'Link inválido (use https://… ou o nome de uma página, ex.: simulados).' }, { status: 400 })

  const db = supabaseAdmin()
  let q = db.from('profiles').select('id')
  if (destino && destino !== 'todos') q = q.eq('email', destino)
  const { data: alvos, error } = await q
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!alvos?.length) return NextResponse.json({ error: 'Nenhum aluno encontrado para esse destino.' }, { status: 404 })

  const linhas = alvos.map((a: any) => ({ user_id: a.id, tipo: 'sistema', titulo, texto: texto || null, link }))
  for (let i = 0; i < linhas.length; i += 500) {
    const { error: e } = await db.from('chat_notificacoes').insert(linhas.slice(i, i + 500))
    if (e) return NextResponse.json({ error: e.message }, { status: 500 })
  }
  await db.from('admin_audit_logs').insert({ user_id: ck.userId, action_type: 'notificacao_enviada', target_type: 'notificacao', target_id: destino || 'todos', metadata: { titulo, total: linhas.length } })
  return NextResponse.json({ ok: true, total: linhas.length })
}
