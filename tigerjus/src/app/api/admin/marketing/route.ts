// /api/admin/marketing?dias=30 — números do painel de Marketing (somente admin).
//   situação   pagante  = assinatura paga em vigor
//              cortesia = plano Start/Pro/Elite liberado sem pagamento
//              gratuito = sem plano pago
//   receita    pagamentos confirmados de alunos; crédito de indicação não é dinheiro novo e fica de fora
//   visitantes jornada_eventos (dados próprios, sem cookies de terceiros); navegador de admin não conta
//   e-mails    enviados, abertos e clicados por campanha e por agente
import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'
import { nomeOrigem, ORIGEM_DIRETA } from '@/lib/origem'
import { primeiroNome } from '@/lib/email'

export const dynamic = 'force-dynamic'
const MEDICAO_EMAIL_DESDE = '2026-12-19T18:50:00.000Z' // antes disso os e-mails não tinham medição de abertura e clique
const UTC4 = 4 * 3600_000 // Rondônia: UTC-4, sem horário de verão
const diaRO = (iso: string | number) => new Date(new Date(iso).getTime() - UTC4).toISOString().slice(0, 10)
const inicioMes = (menos: number) => { const r = new Date(Date.now() - UTC4); return new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() - menos, 1, 4)).toISOString() }
const soma = (l: { valor: number }[]) => Math.round(l.reduce((s, a) => s + Number(a.valor || 0), 0) * 100) / 100

export async function GET(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })
  const dias = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get('dias')) || 30))
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
  const agora = new Date().toISOString()
  const db = supabaseAdmin()

  try {
    const [perfis, assin, jornada, envios, primeira] = await Promise.all([
      buscarTudo((a, b) => db.from('profiles').select('id, nome, plano, role, created_at').order('id').range(a, b)),
      buscarTudo((a, b) => db.from('assinaturas').select('id, user_id, plano, status, valor, fim, created_at, mp_payment_id').order('id').range(a, b)),
      buscarTudo((a, b) => db.from('jornada_eventos').select('id, visitante, user_id, evento, pagina, meta, created_at').gte('created_at', desde).order('id').range(a, b)),
      buscarTudo((a, b) => db.from('email_envios').select('id, user_id, assunto, tipo, agente, created_at').eq('status', 'enviado').not('agente', 'is', null).not('tipo', 'in', '(teste,previa)').gte('created_at', desde > MEDICAO_EMAIL_DESDE ? desde : MEDICAO_EMAIL_DESDE).order('id').range(a, b)),
      db.from('jornada_eventos').select('created_at').order('created_at', { ascending: true }).limit(1),
    ])

    const admins = new Set(perfis.filter(ehEquipe).map(p => p.id))
    const alunos = perfis.filter(p => !ehEquipe(p))
    const ids = new Set(alunos.map(p => p.id))
    const vigente = new Map<string, string>()
    for (const a of assin) if (a.status === 'ativo' && Number(a.valor) > 0 && a.fim > agora && a.fim > (vigente.get(a.user_id) || '')) vigente.set(a.user_id, a.fim)
    const situacao: Record<string, { situacao: string; ate: string | null }> = {}
    const planos: Record<string, { plano: string; pagantes: number; cortesias: number; total: number }> = {}
    const cont = { pagante: 0, cortesia: 0, gratuito: 0 }
    for (const p of alunos) {
      const plano = String(p.plano || 'gratuito').toLowerCase()
      const s = vigente.has(p.id) ? 'pagante' : plano !== 'gratuito' ? 'cortesia' : 'gratuito'
      cont[s]++
      situacao[p.id] = { situacao: s, ate: vigente.get(p.id) || null }
      const l = (planos[plano] ||= { plano, pagantes: 0, cortesias: 0, total: 0 })
      l.total++; if (s === 'pagante') l.pagantes++; if (s === 'cortesia') l.cortesias++
    }

    const vendas = assin.filter(a => ids.has(a.user_id) && a.status === 'ativo' && Number(a.valor) > 0 && !String(a.mp_payment_id || '').startsWith('credito-'))
    const mes = inicioMes(0), mesAnt = inicioMes(1)
    const vMes = vendas.filter(v => v.created_at >= mes)
    const vPer = vendas.filter(v => v.created_at >= desde)
    const pagouNoPeriodo = new Set(vPer.map(v => v.user_id))
    const contaNova = new Set(alunos.filter(p => p.created_at >= desde).map(p => p.id))

    // Visitantes
    const navAdmin = new Set(jornada.filter(e => e.user_id && admins.has(e.user_id)).map(e => e.visitante))
    const ev = jornada.filter(e => e.visitante !== 'servidor' && !e.visitante.startsWith('testecentral') && !navAdmin.has(e.visitante))
    type V = { origem: string | null; cadastrou: boolean; checkout: boolean; pagou: boolean; aparelho: string | null }
    const vis = new Map<string, V>()
    const pag = new Map<string, { vistas: number; v: Set<string> }>()
    const porDia = new Map<string, Set<string>>()
    for (const e of ev) {
      const v = vis.get(e.visitante) || { origem: null, cadastrou: false, checkout: false, pagou: false, aparelho: null }
      v.origem ||= nomeOrigem(e.meta); v.aparelho ||= e.meta?.aparelho || null
      if (e.evento === 'cadastro_enviado' || (e.user_id && contaNova.has(e.user_id))) v.cadastrou = true
      if (e.pagina === '/checkout') v.checkout = true
      if (e.user_id && pagouNoPeriodo.has(e.user_id)) v.pagou = true
      vis.set(e.visitante, v)
      const d = diaRO(e.created_at); if (!porDia.has(d)) porDia.set(d, new Set()); porDia.get(d)!.add(e.visitante)
      if (e.evento === 'page_view' && e.pagina) { const p = pag.get(e.pagina) || { vistas: 0, v: new Set<string>() }; p.vistas++; p.v.add(e.visitante); pag.set(e.pagina, p) }
    }
    const origens: Record<string, { origem: string; visitantes: number; cadastros: number; checkout: number; pagou: number }> = {}
    const aparelhos: Record<string, number> = {}
    for (const v of vis.values()) {
      const n = v.origem || ORIGEM_DIRETA
      const o = (origens[n] ||= { origem: n, visitantes: 0, cadastros: 0, checkout: 0, pagou: 0 })
      o.visitantes++; if (v.cadastrou) o.cadastros++; if (v.checkout) o.checkout++; if (v.pagou) o.pagou++
      const a = v.aparelho || 'Não identificado'; aparelhos[a] = (aparelhos[a] || 0) + 1
    }

    // E-mails: abertura e clique contam uma vez por envio
    const abertos = new Set<string>(), clicados = new Set<string>()
    for (const e of jornada) {
      if (e.evento === 'email_aberto' && e.meta?.envio) abertos.add(e.meta.envio)
      if (e.evento === 'email_clique' && e.meta?.envio) { clicados.add(e.meta.envio); abertos.add(e.meta.envio) } // clicou = abriu
    }
    const emails: Record<string, { chave: string; campanha: boolean; nome: string; quando: string; enviados: number; abertos: number; clicados: number }> = {}
    const nomes = new Map<string, string>(perfis.map(p => [p.id, primeiroNome(p.nome)]))
    // O assunto sai com o nome de cada aluno; na lista de campanhas o nome não aparece.
    const semNome = (t: string, n?: string) => (n ? t.split(n).join('') : t).replace(/\s+([,.!?])/g, '$1').replace(/^[,\s]+|[,\s]+$/g, '').replace(/^./, c => c.toUpperCase())
    for (const e of envios) {
      const campanha = e.agente === 'campanha'
      const chave = campanha ? e.tipo : `agente:${e.agente}`
      const l = (emails[chave] ||= { chave, campanha, nome: campanha ? semNome(e.assunto, nomes.get(e.user_id)) : e.agente, quando: e.created_at, enviados: 0, abertos: 0, clicados: 0 })
      if (e.created_at > l.quando) l.quando = e.created_at
      l.enviados++; if (abertos.has(e.id)) l.abertos++; if (clicados.has(e.id)) l.clicados++
    }

    return NextResponse.json({
      alunos: alunos.length, pagantes: cont.pagante, cortesias: cont.cortesia, gratuitos: cont.gratuito,
      situacao, planos: Object.values(planos).sort((a, b) => b.total - a.total),
      receitaMes: soma(vMes), vendasMes: vMes.length,
      receitaMesAnterior: soma(vendas.filter(v => v.created_at >= mesAnt && v.created_at < mes)),
      receitaPeriodo: soma(vPer), vendasPeriodo: vPer.length,
      pixNaoPagos: assin.filter(a => ids.has(a.user_id) && a.status === 'pendente' && a.created_at >= desde).length,
      visitantes: vis.size, visitantesHoje: porDia.get(diaRO(Date.now()))?.size || 0,
      paginasVistas: [...pag.values()].reduce((s, p) => s + p.vistas, 0),
      medindoDesde: primeira.data?.[0]?.created_at || null,
      origens: Object.values(origens).sort((a, b) => b.visitantes - a.visitantes),
      aparelhos: Object.entries(aparelhos).map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
      paginas: [...pag.entries()].map(([pagina, p]) => ({ pagina, visitantes: p.v.size, vistas: p.vistas })).sort((a, b) => b.visitantes - a.visitantes).slice(0, 8),
      porDia: [...porDia.entries()].map(([dia, s]) => ({ dia, n: s.size })).sort((a, b) => (a.dia < b.dia ? -1 : 1)),
      emails: Object.values(emails).sort((a, b) => (a.quando < b.quando ? 1 : -1)),
    })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Falha ao montar os números' }, { status: 500 })
  }
}
