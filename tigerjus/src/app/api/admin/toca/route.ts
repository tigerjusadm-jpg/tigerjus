// /api/admin/toca — controle dos agentes da Toca do Tigre (somente admin).
// GET  → estado dos agentes (ativo, última execução e resultado)
// POST → { acao: 'ligar' | 'desligar' | 'previa' | 'simular' | 'executar', slug }
//   previa   envia ao admin o e-mail que o agente mandaria (dados de exemplo)
//   simular  lista quem receberia hoje, sem enviar nada
//   executar roda o agente agora para os alunos reais (precisa estar ligado)

import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'
import { AGENTES_IMPLEMENTADOS, enviarPrevia, enviarResumoAdmin, executarAgente, type SlugAgente } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })
  const { data } = await supabaseAdmin().from('toca_agentes').select('slug, ativo, ultima_execucao, ultimo_resultado')
  return NextResponse.json({ agentes: data || [] })
}

export async function POST(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })

  const body = await req.json().catch(() => ({}))
  const acao = String(body.acao || '')
  const slug = String(body.slug || '') as SlugAgente
  if (!AGENTES_IMPLEMENTADOS.includes(slug)) return NextResponse.json({ error: 'Agente inválido.' }, { status: 400 })

  const db = supabaseAdmin()

  if (acao === 'ligar' || acao === 'desligar') {
    const ativo = acao === 'ligar'
    const { error } = await db.from('toca_agentes').upsert({ slug, ativo, atualizado_em: new Date().toISOString() }, { onConflict: 'slug' })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, slug, ativo })
  }

  if (acao === 'previa') {
    const para = process.env.EMAIL_ADMIN || admin.email
    if (!para) return NextResponse.json({ error: 'Sem e-mail de destino.' }, { status: 400 })
    const r = await enviarPrevia(slug, para, admin.userId)
    if (!r.ok) return NextResponse.json({ error: r.erro }, { status: 502 })
    return NextResponse.json({ ok: true, para })
  }

  if (acao === 'simular') {
    const r = await executarAgente(slug, { simular: true, forcar: true })
    return NextResponse.json({ ok: true, ...r, envios: undefined })
  }

  if (acao === 'executar') {
    const { data } = await db.from('toca_agentes').select('ativo').eq('slug', slug).maybeSingle()
    if (!data?.ativo) return NextResponse.json({ error: 'Ligue o agente antes de executar.' }, { status: 400 })
    const r = await executarAgente(slug, { forcar: true })
    await enviarResumoAdmin([r], 'Enviar agora')
    return NextResponse.json({ ok: true, ...r, envios: undefined })
  }

  return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
}
