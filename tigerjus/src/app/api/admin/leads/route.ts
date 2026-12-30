// Leads do Desafio OAB para o painel. Só admin.
import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import type { LeadPainel } from '@/lib/leadCampos'
import { ORIGEM_DIRETA, nomeOrigem } from '@/lib/origem'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await exigirAdmin(req)
  if (!a.ok) return NextResponse.json({ error: a.erro }, { status: a.status })
  const leads: LeadPainel[] = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabaseAdmin().from('leads_desafio')
      .select('id, nome, email, whatsapp, acertos, total, utm_source, utm_medium, utm_campaign, atualizado_em, aceite_em, saiu_em')
      .order('atualizado_em', { ascending: false }).order('id', { ascending: false }).range(de, de + 999)
    if (error) { console.error('[admin/leads]', error.message); return NextResponse.json({ error: 'Não deu para ler os leads agora.' }, { status: 500 }) }
    for (const { utm_source, utm_medium, utm_campaign, ...l } of data) leads.push({ ...l, origem: nomeOrigem({ utm_source, utm_medium }) || ORIGEM_DIRETA, campanha: utm_campaign })
    if (data.length < 1000) break
  }
  return NextResponse.json({ leads }, { headers: { 'Cache-Control': 'no-store' } })
}
