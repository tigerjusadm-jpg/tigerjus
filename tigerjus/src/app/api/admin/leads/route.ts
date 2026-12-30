// Leads do Desafio OAB para o painel. Só admin.
import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import type { LeadPainel } from '@/lib/leadCampos'
import { lerLeads } from '@/lib/leadsDesafio'
import { ORIGEM_DIRETA, nomeOrigem } from '@/lib/origem'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await exigirAdmin(req)
  if (!a.ok) return NextResponse.json({ error: a.erro }, { status: a.status })
  let leads: LeadPainel[]
  try {
    leads = (await lerLeads()).sort((x, y) => Date.parse(y.atualizado_em) - Date.parse(x.atualizado_em)).map(l => ({
      id: l.id, nome: l.nome, email: l.email, whatsapp: l.whatsapp, acertos: l.acertos, total: l.total, atualizado_em: l.atualizado_em, aceite_em: l.aceite_em, saiu_em: l.saiu_em,
      origem: nomeOrigem({ utm_source: l.utm_source, utm_medium: l.utm_medium }) || ORIGEM_DIRETA, campanha: l.utm_campaign,
    }))
  } catch (e) {
    console.error('[admin/leads]', e instanceof Error ? e.message : 'falha')
    return NextResponse.json({ error: 'Não deu para ler os leads agora.' }, { status: 500 })
  }
  return NextResponse.json({ leads }, { headers: { 'Cache-Control': 'no-store' } })
}
