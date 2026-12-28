// Números diários de venda do TigerJus para a Central Tiger (pedido do Jomar, 27/12/2026): caminho visita → cadastro →
// Desafio → pagamento → venda por dia, receita recorrente, renovação e indicação. Só números somados saem daqui.
// Venda = pagamento confirmado pelo Mercado Pago. Crédito de indicação e cortesia não são venda.
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'
import { robosEmLote } from '@/lib/robosEmLote'
import { gargalo, META_DIARIA } from '@/lib/placarComercial'

const DIA = 86_400_000
const UTC3 = 3 * 3_600_000 // Brasília
export const DIAS_SERIE = 30
const diaBr = (iso: string) => new Date(Date.parse(iso) - UTC3).toISOString().slice(0, 10)
// Teste nosso no site no ar usa visitante "testecentral...": prova que o registro grava e não conta como gente.
const ehTeste = (v: string) => v.startsWith('testecentral')
const cent = (n: number) => Math.round(n * 100) / 100

type Perfil = { id: string; role?: string | null; plano?: string | null; referred_by?: string | null; created_at: string }
type Assinatura = { user_id: string; status: string; valor: number | string | null; inicio: string; fim: string; created_at: string; mp_payment_id?: string | null }
type Evento = { visitante: string; user_id?: string | null; evento?: string | null; pagina?: string | null; meta?: any; created_at: string }
type Pagamento = { user_id: string; meta?: any; created_at: string }
type NoApp = { user_id: string; evento: string; aba?: string | null; created_at: string }
export type DadosDeVendas = { perfis: Perfil[]; assin: Assinatura[]; jornada: Evento[]; pagos: Pagamento[]; noApp?: NoApp[] | null; agora: string }

/** Sem acesso ao banco, para poder ser conferido com dados de exemplo. */
export function montarVendas({ perfis, assin, jornada, pagos, noApp = null, agora }: DadosDeVendas) {
  const equipe = new Set(perfis.filter(ehEquipe).map(p => p.id))
  const alunos = perfis.filter(p => !ehEquipe(p))
  const ids = new Set(alunos.map(p => p.id))
  const navEquipe = new Set(jornada.filter(e => e.user_id && equipe.has(e.user_id)).map(e => e.visitante))
  const publico = jornada.filter(e => !navEquipe.has(e.visitante) && !ehTeste(e.visitante))
  const lote = robosEmLote(publico) // contam como visita, mas não como gente que abriu o Desafio ou o pagamento
  const vendas = pagos.filter(p => ids.has(p.user_id))

  // Série por dia de Brasília. Dia sem movimento aparece com zero.
  const hoje = diaBr(agora)
  const nova = () => ({ v: new Set<string>(), engajou: new Set<string>(), interagiu: new Set<string>(), abriu: new Set<string>(), desafio: new Set<string>(), terminou: new Set<string>(), checkout: new Set<string>(), pix: new Set<string>(), contas: 0, vendas: 0, receita: 0 })
  const dias = new Map<string, ReturnType<typeof nova>>()
  for (let i = DIAS_SERIE - 1; i >= 0; i--) dias.set(new Date(Date.parse(hoje) - i * DIA).toISOString().slice(0, 10), nova())
  const paginas = new Map<string, Set<string>>()
  for (const e of publico) {
    const d = dias.get(diaBr(e.created_at))
    if (!d) continue
    d.v.add(e.visitante)
    if (e.evento === 'interagiu' || e.evento === 'ficou' || e.evento === 'planos_vistos') { d.interagiu.add(e.visitante); continue } // sinal de gente, não é etapa
    // Qualificado = passou da primeira página ou fez algo. Quem abre uma página só pode ser curioso ou robô.
    const k = `${diaBr(e.created_at)}|${e.visitante}`
    const vistas = (paginas.get(k) || new Set()).add(`${e.evento}|${e.pagina}`)
    paginas.set(k, vistas)
    if (vistas.size > 1) d.engajou.add(e.visitante)
    if (e.pagina === '/desafio' && !lote.has(e.visitante)) d.abriu.add(e.visitante)
    if (e.pagina === '/desafio/comecou') d.desafio.add(e.visitante)
    if (e.pagina === '/desafio/terminou') d.terminou.add(e.visitante)
    if (String(e.pagina || '').startsWith('/checkout') && !lote.has(e.visitante)) d.checkout.add(e.visitante)
    if (e.evento === 'pix_gerado') d.pix.add(e.visitante)
  }
  for (const p of alunos) { const d = dias.get(diaBr(p.created_at)); if (d) d.contas++ }
  for (const p of vendas) { const d = dias.get(diaBr(p.created_at)); if (d) { d.vendas++; d.receita += Number(p.meta?.valor || 0) } }
  const porDia = [...dias].map(([dia, d]) => ({
    dia, visitantes: d.v.size, qualificados: d.engajou.size, interagiram: d.interagiu.size, cadastros: d.contas, desafioAbriu: d.abriu.size, desafioComecou: d.desafio.size, desafioTerminou: d.terminou.size,
    checkout: d.checkout.size, pix: d.pix.size, vendas: d.vendas, receita: cent(d.receita),
  }))

  // Assinaturas pagas: o fim que vale é o mais distante de cada aluno (inclui renovação já paga).
  const pagas = assin.filter(a => ids.has(a.user_id) && a.status === 'ativo' && Number(a.valor) > 0)
  const fim = new Map<string, string>()
  for (const a of pagas) if (a.fim > (fim.get(a.user_id) || '')) fim.set(a.user_id, a.fim)
  const vigentes = new Set([...fim].filter(([, f]) => f > agora).map(([id]) => id))
  const ha30 = new Date(Date.parse(agora) - 30 * DIA).toISOString()
  const em7 = new Date(Date.parse(agora) + 7 * DIA).toISOString()
  const sairam = [...fim].filter(([, f]) => f <= agora && f >= ha30).length
  const renovaram = new Set(pagas.filter(a => a.created_at >= ha30 && pagas.some(b => b.user_id === a.user_id && b.created_at < a.created_at)).map(a => a.user_id)).size
  const mrr = pagas.filter(a => a.fim > agora && a.inicio <= agora)
    .reduce((s, a) => s + Number(a.valor) / (Date.parse(a.fim) - Date.parse(a.inicio) > 300 * DIA ? 12 : 1), 0)

  const indicados = alunos.filter(p => p.referred_by)
  const ult7 = porDia.slice(-7).reduce((s, d) => ({ contas: s.contas + d.cadastros, pix: s.pix + d.pix, vendas: s.vendas + d.vendas }), { contas: 0, pix: 0, vendas: 0 })
  const de7 = porDia[porDia.length - 7].dia
  const semana = publico.filter(e => diaBr(e.created_at) >= de7)
  const visitantes7 = new Set(semana.map(e => e.visitante)).size
  const contar = (chave: (e: Evento) => string | null | undefined) => {
    const m = new Map<string, Set<string>>()
    for (const e of semana) { const k = chave(e); if (k) m.set(k, (m.get(k) || new Set()).add(e.visitante)) }
    return [...m].map(([nome, v]) => [nome, v.size] as [string, number]).sort((a, b) => b[1] - a[1]).slice(0, 8)
  }

  // Caminho de quem abriu o pagamento ou o Desafio na semana, sem dizer quem é: serve para achar onde a pessoa para.
  const alvo = new Set(semana.filter(e => /^\/(checkout|desafio|trilha)/.test(String(e.pagina || ''))).map(e => e.visitante))
  const caminhos7d = [...alvo].map(v => {
    const l = publico.filter(e => e.visitante === v).sort((a, b) => a.created_at.localeCompare(b.created_at))
    const ini = Date.parse(l[0].created_at)
    const de = l.map(e => e.meta).find(m => m?.utm_source || m?.origem)
    return {
      lote: lote.has(v), inicio: l[0].created_at.slice(0, 16), aparelho: l[0].meta?.aparelho || null, origem: de?.utm_source || de?.origem || null, conta: l.some(e => !!e.user_id),
      passos: l.slice(0, 40).map(e => [e.evento === 'page_view' ? e.pagina : `${e.evento} ${e.meta?.n || e.pagina || ''}`.trim(), Math.round((Date.parse(e.created_at) - ini) / 1000)] as [string, number]),
    }
  }).sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(-40)

  // As outras visitas da semana, uma linha cada, também sem dizer quem é: quando, aparelho, origem, tem conta, país, páginas, segundos e tamanho da janela.
  const passagens7d = [...new Set(semana.map(e => e.visitante))].filter(v => !alvo.has(v)).map(v => {
    const l = semana.filter(e => e.visitante === v).sort((a, b) => a.created_at.localeCompare(b.created_at))
    const m = l.map(e => e.meta).find(x => x?.utm_source || x?.origem)
    return [l[0].created_at.slice(0, 16), l[0].meta?.aparelho || null, m?.utm_source || m?.origem || null, l.some(e => !!e.user_id), l.find(e => e.meta?.pais)?.meta.pais || null,
      l.slice(0, 6).map(e => (e.evento === 'page_view' ? e.pagina : e.evento)).join(' '), Math.round((Date.parse(l[l.length - 1].created_at) - Date.parse(l[0].created_at)) / 1000), l.find(e => e.meta?.janela)?.meta.janela || null] as const
  }).sort((a, b) => a[0].localeCompare(b[0])).slice(-120)

  // Até que questão do Desafio as pessoas chegaram na semana, e quantas viram os preços da página inicial.
  const maiorQuestao = new Map<string, number>()
  for (const e of semana) if (e.evento === 'desafio_questao') maiorQuestao.set(e.visitante, Math.max(maiorQuestao.get(e.visitante) || 0, Number(e.meta?.n) || 0))
  const desafioPorQuestao7d = Array.from({ length: 10 }, (_, i) => [...maiorQuestao.values()].filter(n => n > i).length)
  // Trilha da OAB: quantos começaram, passaram por cada parada, terminaram e escolheram assinar ou seguir grátis.
  const quantos = (f: (e: Evento) => boolean) => new Set(semana.filter(f).map(e => e.visitante)).size
  const trilha7d = {
    abriu: quantos(e => e.pagina === '/trilha' && !lote.has(e.visitante)), comecou: quantos(e => e.pagina === '/trilha/comecou'),
    paradas: [1, 2, 3, 4, 5].map(n => quantos(e => e.evento === 'trilha_parada' && Number(e.meta?.n) === n)),
    terminou: quantos(e => e.pagina === '/trilha/terminou'), assinar: quantos(e => e.pagina === '/trilha/assinar'), gratis: quantos(e => e.pagina === '/trilha/gratis'), convidou: quantos(e => e.pagina === '/trilha/convidou'),
  }
  const viramPlanos7d = new Set(semana.filter(e => e.evento === 'planos_vistos').map(e => e.visitante)).size

  // Quem já tem conta e usa a plataforma: por tipo de aluno, quantos entraram, esgotaram as questões, abriram os planos e tocaram em assinar.
  const tipo = (p: Perfil) => vigentes.has(p.id) ? 'pagante' : String(p.plano || 'gratuito') === 'gratuito' ? 'gratuito' : 'cortesia'
  const dentroDoApp = noApp && [7, 30].map(d => {
    const de = new Date(Date.parse(agora) - d * DIA).toISOString()
    const l = noApp.filter(e => ids.has(e.user_id) && e.created_at >= de)
    return { dias: d, grupos: ['gratuito', 'cortesia', 'pagante'].map(g => {
      const do_ = new Set(alunos.filter(p => tipo(p) === g).map(p => p.id))
      const n = (ev?: string) => new Set(l.filter(e => do_.has(e.user_id) && (!ev || e.evento === ev)).map(e => e.user_id)).size
      return { tipo: g, contas: do_.size, entraram: n(), esgotaram: n('limite_questoes'), abriramPlanos: n('upgrade_click'), tocaramAssinar: n('checkout_start') }
    }) }
  })

  return {
    metaDiaria: META_DIARIA, porDia, caminhos7d, passagens7d, desafioPorQuestao7d, trilha7d, viramPlanos7d, dentroDoApp,
    robosEmLote7d: [...new Set(semana.map(e => e.visitante))].filter(v => lote.has(v)).length,
    receitaRecorrente: cent(mrr), pagantes: vigentes.size,
    gratuitos: alunos.filter(p => !vigentes.has(p.id) && String(p.plano || 'gratuito') === 'gratuito').length,
    cortesias: alunos.filter(p => !vigentes.has(p.id) && String(p.plano || 'gratuito') !== 'gratuito').length,
    renovacao: {
      vencemEm7Dias: [...fim].filter(([, f]) => f > agora && f <= em7).length,
      renovaram30d: renovaram, sairam30d: sairam,
      // Sem ninguém que pudesse sair, não há taxa: nulo é diferente de zero.
      taxaSaida30d: sairam + vigentes.size ? cent((sairam / (sairam + vigentes.size)) * 100) : null,
      exAssinantes: [...fim].filter(([, f]) => f <= agora).length,
    },
    indicacao: { indicados: indicados.length, indicadosPagantes: indicados.filter(p => vigentes.has(p.id)).length },
    testes7d: [...new Set(jornada.filter(e => ehTeste(e.visitante) && diaBr(e.created_at) >= de7).map(e => String(e.pagina)))],
    paginas7d: contar(e => e.evento === 'page_view' ? e.pagina : null), aparelhos7d: contar(e => e.meta?.aparelho),
    gargalo7d: gargalo({ visitantes: visitantes7, contas: ult7.contas, pix: ult7.pix, vendas: ult7.vendas }, META_DIARIA * 7, 50 * 7),
  }
}

export async function lerVendas(agora = new Date()) {
  const db = supabaseAdmin()
  const desde = new Date(agora.getTime() - (DIAS_SERIE + 1) * DIA).toISOString()
  const [perfis, assin, jornada, pagos, noApp] = await Promise.all([
    buscarTudo<Perfil>((a, b) => db.from('profiles').select('id, role, plano, referred_by, created_at').order('id').range(a, b)),
    buscarTudo<Assinatura>((a, b) => db.from('assinaturas').select('id, user_id, status, valor, inicio, fim, created_at, mp_payment_id').order('id').range(a, b)),
    buscarTudo<Evento>((a, b) => db.from('jornada_eventos').select('id, visitante, user_id, evento, pagina, meta, created_at').neq('visitante', 'servidor').gte('created_at', desde).order('id').range(a, b)),
    buscarTudo<Pagamento>((a, b) => db.from('jornada_eventos').select('id, user_id, meta, created_at').eq('evento', 'pagamento_aprovado').gte('created_at', desde).order('id').range(a, b)),
    // Falhou a leitura: vai nulo, nunca zero.
    buscarTudo<NoApp>((a, b) => db.from('analytics_eventos').select('user_id, evento, aba, created_at').in('evento', ['session_start', 'upgrade_click', 'limite_questoes', 'checkout_start']).gte('created_at', desde).order('created_at').range(a, b)).catch(() => null),
  ])
  // Pago com crédito de indicação não é dinheiro novo: fica fora das assinaturas pagas.
  return montarVendas({ perfis, assin: assin.filter(a => !String(a.mp_payment_id || '').startsWith('credito-')), jornada, pagos, noApp, agora: agora.toISOString() })
}
