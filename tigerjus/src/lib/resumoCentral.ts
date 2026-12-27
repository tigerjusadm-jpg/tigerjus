// Resumo comercial do TigerJus para a Central Tiger (painel interno da Foco), pedido do Jomar em 25/12/2026.
// Só devolve números somados: nenhum nome, e-mail, telefone ou identificador de aluno sai daqui.
// As contas são as mesmas do placar comercial: só entra como venda o pagamento confirmado pelo Mercado Pago.
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'
import { lerMarketing, META_DIARIA } from '@/lib/placarComercial'

const DIA = 86_400_000
const UTC3 = 3 * 3_600_000 // Brasília

type Perfil = { id: string; role?: string | null; created_at: string }
type Assinatura = { user_id: string; status: string; valor: number | string | null; inicio: string; fim: string; created_at: string; mp_payment_id?: string | null }
type Evento = { visitante: string; user_id?: string | null; evento?: string | null; pagina?: string | null; meta?: any; created_at: string }
type Pagamento = { user_id: string; meta?: any; created_at: string }
type Envio = { agente: string; created_at: string }
type Agente = { slug: string; ativo: boolean; ultima_execucao?: string | null }
export type DadosDoResumo = { perfis: Perfil[]; assin: Assinatura[]; jornada: Evento[]; pagos: Pagamento[]; envios: Envio[]; agentes: Agente[]; agora: string; toques?: Toque[] | null }
type Toque = { visitante: string; meta?: any; created_at: string }

const DIAS_ANUNCIO = 30 // por quantos dias o clique no anúncio ainda responde pela venda
const diaBr = (iso: string) => new Date(Date.parse(iso) - UTC3).toISOString().slice(0, 10)

/**
 * Resultado de cada anúncio pago (utm_campaign "ct-<número>", posto pelo gestor de tráfego da Central), por dia de Brasília.
 * Cada passo conta para o último anúncio que trouxe aquele visitante, até 30 dias antes. Só números somados saem daqui.
 */
export function porCampanha({ toques, eventos, contas, vendas, desde, agora }: { toques: Toque[]; eventos: Evento[]; contas: Perfil[]; vendas: Pagamento[]; desde: string; agora: string }) {
  const doVisitante = new Map<string, { c: string; em: number }[]>()
  const primeiro = new Map<string, string>()
  for (const t of toques) {
    const c = String(t.meta?.utm_campaign || '')
    if (!/^ct-\d+$/.test(c)) continue
    doVisitante.set(t.visitante, [...(doVisitante.get(t.visitante) || []), { c, em: Date.parse(t.created_at) }])
    if (!primeiro.has(c) || t.created_at < primeiro.get(c)!) primeiro.set(c, t.created_at)
  }
  const daConta = new Map<string, Set<string>>()
  for (const e of eventos) if (e.user_id) daConta.set(e.user_id, (daConta.get(e.user_id) || new Set()).add(e.visitante))
  const anuncio = (visitantes: Iterable<string>, quando: string) => {
    const t = Date.parse(quando)
    let melhor: { c: string; em: number } | null = null
    for (const v of visitantes) for (const x of doVisitante.get(v) || []) if (x.em <= t && x.em >= t - DIAS_ANUNCIO * DIA && (!melhor || x.em > melhor.em)) melhor = x
    return melhor?.c
  }

  const nova = () => ({ visitantes: new Set<string>(), comecou: new Set<string>(), terminou: new Set<string>(), checkout: new Set<string>(), contas: 0, vendas: 0, receita: 0 })
  const linhas = new Map<string, ReturnType<typeof nova>>()
  // Todo dia desde o primeiro clique tem linha, mesmo zerada: zero lido é diferente de não lido.
  for (const [c, em] of primeiro) {
    for (let t = Date.parse(diaBr(em > desde ? em : desde)); t <= Date.parse(diaBr(agora)); t += DIA) linhas.set(`${c}|${new Date(t).toISOString().slice(0, 10)}`, nova())
  }
  const linha = (visitantes: Iterable<string>, quando: string) => {
    if (quando < desde) return
    const c = anuncio(visitantes, quando)
    return c ? linhas.get(`${c}|${diaBr(quando)}`) : undefined
  }
  for (const e of eventos) {
    const l = linha([e.visitante], e.created_at)
    if (!l) continue
    l.visitantes.add(e.visitante)
    if (e.pagina === '/desafio/comecou') l.comecou.add(e.visitante)
    if (e.pagina === '/desafio/terminou') l.terminou.add(e.visitante)
    if (String(e.pagina || '').startsWith('/checkout')) l.checkout.add(e.visitante)
  }
  for (const p of contas) { const l = linha(daConta.get(p.id) || [], p.created_at); if (l) l.contas++ }
  for (const p of vendas) { const l = linha(daConta.get(p.user_id) || [], p.created_at); if (l) { l.vendas++; l.receita += Number(p.meta?.valor || 0) } }
  return [...linhas].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, l]) => {
    const [campanha, dia] = k.split('|')
    return { campanha, dia, visitantes: l.visitantes.size, comecou: l.comecou.size, terminou: l.terminou.size, checkout: l.checkout.size, contas: l.contas, vendas: l.vendas, receita: Math.round(l.receita * 100) / 100 }
  })
}

/**
 * Onde as pessoas param entre o botão ASSINAR e o Pix. O checkout registra a página aberta mesmo sem conta e, em
 * seguida, manda para o cadastro: por isso "assinar" (clicou) é diferente de "viuPagamento" (abriu já com a conta ou com o cadastro na própria tela, evento checkout_aberto).
 */
export function caminhoDaCompra(eventos: Evento[]) {
  const quem = (f: (e: Evento) => boolean) => new Set(eventos.filter(f).map(e => e.visitante))
  const noCheckout = (e: Evento) => String(e.pagina || '').startsWith('/checkout')
  const assinar = quem(noCheckout)
  const cadastrou = quem(e => e.evento === 'cadastro_enviado' && assinar.has(e.visitante))
  const viuPagamento = quem(e => noCheckout(e) && (!!e.user_id || e.evento === 'checkout_aberto'))
  const gerouPix = quem(e => e.evento === 'pix_gerado')
  return { assinar: assinar.size, cadastrou: cadastrou.size, viuPagamento: viuPagamento.size, gerouPix: gerouPix.size }
}

/** Monta o resumo. Sem acesso ao banco, para poder ser conferido com dados de exemplo. */
export function montarResumo({ perfis, assin, jornada, pagos, envios, agentes, agora, toques }: DadosDoResumo) {
  const equipe = new Set(perfis.filter(ehEquipe).map(p => p.id))
  const alunos = new Set(perfis.filter(p => !ehEquipe(p)).map(p => p.id))
  const navEquipe = new Set(jornada.filter(e => e.user_id && equipe.has(e.user_id)).map(e => e.visitante))
  const publico = jornada.filter(e => !navEquipe.has(e.visitante))
  const deAluno = assin.filter(a => alunos.has(a.user_id))
  const pagosDeAluno = pagos.filter(p => alunos.has(p.user_id))
  const ehPix = (a: Assinatura) => !!a.mp_payment_id && !String(a.mp_payment_id).startsWith('credito-')

  const periodo = (de: string) => {
    const eventos = publico.filter(e => e.created_at >= de)
    const vendas = pagosDeAluno.filter(p => p.created_at >= de)
    const m = lerMarketing(eventos)
    return {
      visitantes: new Set(eventos.map(e => e.visitante)).size,
      contas: perfis.filter(p => alunos.has(p.id) && p.created_at >= de).length,
      pix: deAluno.filter(a => a.created_at >= de && ehPix(a)).length,
      vendas: vendas.length,
      receita: Math.round(vendas.reduce((s, p) => s + Number(p.meta?.valor || 0), 0) * 100) / 100,
      desafio: { comecou: m.comecou, terminou: m.terminou, convidou: m.convidou },
      checkout: m.checkout,
      compra: caminhoDaCompra(eventos),
      canais: m.canais.slice(0, 6),
    }
  }

  const t = Date.parse(agora)
  const hoje = new Date(Date.parse(new Date(t - UTC3).toISOString().slice(0, 10) + 'T00:00:00Z') + UTC3).toISOString()
  const seteDias = new Date(Date.parse(hoje) - 6 * DIA).toISOString()
  const pagantes = new Set(deAluno.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && a.fim > agora).map(a => a.user_id))
  const limitePix = new Date(t - 3 * DIA).toISOString()
  const pixAberto = new Set(deAluno.filter(a => a.status === 'pendente' && a.created_at >= limitePix && !pagantes.has(a.user_id)).map(a => a.user_id)).size

  // Se a leitura dos anúncios falhar, o campo não vai: a Central entende "não lido", nunca "zero".
  const campanhas = toques ? porCampanha({
    toques, eventos: publico, contas: perfis.filter(p => alunos.has(p.id)), vendas: pagosDeAluno,
    desde: new Date(Date.parse(hoje) - 7 * DIA).toISOString(), agora,
  }) : undefined

  return {
    lidoEm: agora, metaDiaria: META_DIARIA,
    hoje: periodo(hoje), seteDias: periodo(seteDias),
    alunos: alunos.size, pagantes: pagantes.size, pixAberto,
    agentes: agentes.map(a => ({ slug: a.slug, ativo: !!a.ativo, ultima: a.ultima_execucao || null, enviados7d: envios.filter(e => e.agente === a.slug && e.created_at >= seteDias).length })),
    ...(campanhas && { campanhas }),
  }
}

export async function lerResumo(agora = new Date()) {
  const db = supabaseAdmin()
  const desde = new Date(agora.getTime() - 8 * DIA).toISOString()
  const [perfis, assin, jornada, pagos, envios, ag, toques] = await Promise.all([
    buscarTudo<Perfil>((a, b) => db.from('profiles').select('id, role, created_at').order('id').range(a, b)),
    buscarTudo<Assinatura>((a, b) => db.from('assinaturas').select('id, user_id, status, valor, inicio, fim, created_at, mp_payment_id').order('id').range(a, b)),
    buscarTudo<Evento>((a, b) => db.from('jornada_eventos').select('id, visitante, user_id, evento, pagina, meta, created_at').neq('visitante', 'servidor').gte('created_at', desde).order('id').range(a, b)),
    buscarTudo<Pagamento>((a, b) => db.from('jornada_eventos').select('id, user_id, meta, created_at').eq('evento', 'pagamento_aprovado').gte('created_at', desde).order('id').range(a, b)),
    buscarTudo<Envio>((a, b) => db.from('email_envios').select('id, agente, created_at').eq('status', 'enviado').not('agente', 'is', null).not('tipo', 'in', '(teste,previa)').gte('created_at', desde).order('id').range(a, b)),
    db.from('toca_agentes').select('slug, ativo, ultima_execucao'),
    buscarTudo<Toque>((a, b) => db.from('jornada_eventos').select('id, visitante, meta, created_at').neq('visitante', 'servidor').like('meta->>utm_campaign', 'ct-%').gte('created_at', new Date(agora.getTime() - (DIAS_ANUNCIO + 8) * DIA).toISOString()).order('id').range(a, b))
      .catch(e => { console.error('[central] anúncios', e); return null }),
  ])
  if (ag.error) throw new Error('resumo: ' + ag.error.message)
  return montarResumo({ perfis, assin, jornada, pagos, envios, agentes: (ag.data || []) as Agente[], toques, agora: agora.toISOString() })
}
