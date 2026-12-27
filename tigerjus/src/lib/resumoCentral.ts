// Resumo comercial do TigerJus para a Central Tiger (painel interno da Foco), pedido do Jomar em 25/12/2026.
// Só devolve números somados: nenhum nome, e-mail, telefone ou identificador de aluno sai daqui.
// As contas são as mesmas do placar comercial: só entra como venda o pagamento confirmado pelo Mercado Pago.
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'
import { robosEmLote } from '@/lib/robosEmLote'
import { lerMarketing, META_DIARIA } from '@/lib/placarComercial'

const DIA = 86_400_000
const UTC3 = 3 * 3_600_000 // Brasília

type Perfil = { id: string; role?: string | null; created_at: string; ultimo_acesso?: string | null }
type Assinatura = { user_id: string; status: string; valor: number | string | null; inicio: string; fim: string; created_at: string; mp_payment_id?: string | null }
type Evento = { visitante: string; user_id?: string | null; evento?: string | null; pagina?: string | null; meta?: any; created_at: string }
type Pagamento = { user_id: string; meta?: any; created_at: string }
type Envio = { agente: string; created_at: string; user_id?: string | null }
type Agente = { slug: string; ativo: boolean; ultima_execucao?: string | null }
export type DadosDoResumo = { perfis: Perfil[]; assin: Assinatura[]; jornada: Evento[]; pagos: Pagamento[]; envios: Envio[]; agentes: Agente[]; agora: string }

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
export function montarResumo({ perfis, assin, jornada, pagos, envios, agentes, agora }: DadosDoResumo) {
  const equipe = new Set(perfis.filter(ehEquipe).map(p => p.id))
  const alunos = new Set(perfis.filter(p => !ehEquipe(p)).map(p => p.id))
  const navEquipe = new Set(jornada.filter(e => e.user_id && equipe.has(e.user_id)).map(e => e.visitante))
  const publico = jornada.filter(e => !navEquipe.has(e.visitante))
  const lote = robosEmLote(publico)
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
      compra: caminhoDaCompra(eventos.filter(e => !lote.has(e.visitante))),
      canais: m.canais.slice(0, 6),
    }
  }

  const t = Date.parse(agora)
  const hoje = new Date(Date.parse(new Date(t - UTC3).toISOString().slice(0, 10) + 'T00:00:00Z') + UTC3).toISOString()
  const seteDias = new Date(Date.parse(hoje) - 6 * DIA).toISOString()
  const pagantes = new Set(deAluno.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && a.fim > agora).map(a => a.user_id))
  const limitePix = new Date(t - 3 * DIA).toISOString()
  const pixAberto = new Set(deAluno.filter(a => a.status === 'pendente' && a.created_at >= limitePix && !pagantes.has(a.user_id)).map(a => a.user_id)).size

  // Resultado de cada agente: das pessoas que receberam e-mail, quantas treinaram no mesmo dia ou depois
  // (ultimo_acesso é a data, em UTC, do último treino gravado pelo /api/xp). Só alunos, sem a equipe.
  const acesso = new Map(perfis.map(p => [p.id, String(p.ultimo_acesso || '').slice(0, 10)]))
  const resultado = (slug: string) => {
    const primeiro = new Map<string, string>()
    for (const e of envios) if (e.agente === slug && e.created_at >= seteDias && e.user_id && alunos.has(e.user_id)) {
      const dia = e.created_at.slice(0, 10)
      if (dia < (primeiro.get(e.user_id) || '9')) primeiro.set(e.user_id, dia)
    }
    return { pessoas7d: primeiro.size, treinaram7d: Array.from(primeiro).filter(([id, dia]) => (acesso.get(id) || '') >= dia).length }
  }

  return {
    lidoEm: agora, metaDiaria: META_DIARIA,
    hoje: periodo(hoje), seteDias: periodo(seteDias),
    alunos: alunos.size, pagantes: pagantes.size, pixAberto,
    agentes: agentes.map(a => ({ slug: a.slug, ativo: !!a.ativo, ultima: a.ultima_execucao || null, enviados7d: envios.filter(e => e.agente === a.slug && e.created_at >= seteDias).length, ...resultado(a.slug) })),
  }
}

export async function lerResumo(agora = new Date()) {
  const db = supabaseAdmin()
  const desde = new Date(agora.getTime() - 8 * DIA).toISOString()
  const [perfis, assin, jornada, pagos, envios, ag] = await Promise.all([
    buscarTudo<Perfil>((a, b) => db.from('profiles').select('id, role, created_at, ultimo_acesso').order('id').range(a, b)),
    buscarTudo<Assinatura>((a, b) => db.from('assinaturas').select('id, user_id, status, valor, inicio, fim, created_at, mp_payment_id').order('id').range(a, b)),
    buscarTudo<Evento>((a, b) => db.from('jornada_eventos').select('id, visitante, user_id, evento, pagina, meta, created_at').neq('visitante', 'servidor').not('visitante', 'like', 'testecentral%').gte('created_at', desde).order('id').range(a, b)),
    buscarTudo<Pagamento>((a, b) => db.from('jornada_eventos').select('id, user_id, meta, created_at').eq('evento', 'pagamento_aprovado').gte('created_at', desde).order('id').range(a, b)),
    buscarTudo<Envio>((a, b) => db.from('email_envios').select('id, agente, user_id, created_at').eq('status', 'enviado').not('agente', 'is', null).not('tipo', 'in', '(teste,previa)').gte('created_at', desde).order('id').range(a, b)),
    db.from('toca_agentes').select('slug, ativo, ultima_execucao'),
  ])
  if (ag.error) throw new Error('resumo: ' + ag.error.message)
  return montarResumo({ perfis, assin, jornada, pagos, envios, agentes: (ag.data || []) as Agente[], agora: agora.toISOString() })
}
