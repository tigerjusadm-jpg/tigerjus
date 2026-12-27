// Balanço da campanha da reta final (23/12/2026 a 10/01/2027), pedido do Jomar em 25/12/2026.
// Sai uma única vez, por e-mail ao administrador, no cron da manhã de 11/01/2027 (dia seguinte à prova).
// Se o envio falhar, tenta de novo nas manhãs seguintes, até 14/01. Não usa IA e nenhum aluno recebe.
// As contas são as mesmas do placar comercial: só entra como venda o pagamento confirmado pelo Mercado Pago.
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'
import { enviarEmail, urlBase } from '@/lib/email'
import { nomeOrigem, ORIGEM_DIRETA } from '@/lib/origem'
import { lerMarketing } from '@/lib/placarComercial'

const TIPO = 'balanco_campanha_prova_2027_01'
const INICIO = '2026-12-23T03:00:00.000Z' // 23/12 à meia-noite de Brasília
const FIM = '2027-01-11T03:00:00.000Z' // fim de 10/01 em Brasília
const ULTIMA_TENTATIVA = '2027-01-15T03:00:00.000Z'
const brl = (v: number) => 'R$ ' + v.toFixed(2).replace('.', ',')
const pl = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const lista = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).map(([c, q]) => `${c}: ${q}`).join(', ')

type Perfil = { id: string; role?: string | null; created_at: string }
type Assinatura = { user_id: string; status: string; valor: number | string | null; fim: string; created_at: string; mp_payment_id?: string | null }
type Evento = { visitante: string; user_id?: string | null; pagina?: string | null; meta?: any; created_at: string }
type Pagamento = { user_id: string; meta?: any }
export type DadosDoBalanco = { perfis: Perfil[]; assin: Assinatura[]; jornada: Evento[]; pagos: Pagamento[]; agora: string }

/** Monta os parágrafos do balanço. Sem acesso ao banco, para poder ser conferida com dados de exemplo. */
export function montarBalanco({ perfis, assin, jornada, pagos, agora }: DadosDoBalanco): { paragrafos: string[]; vendas: number; receita: number } {
  const equipe = new Set(perfis.filter(ehEquipe).map(p => p.id))
  const alunos = new Set(perfis.filter(p => !ehEquipe(p)).map(p => p.id))
  const navEquipe = new Set(jornada.filter(e => e.user_id && equipe.has(e.user_id)).map(e => e.visitante))
  const publico = jornada.filter(e => !navEquipe.has(e.visitante))
  const visitantes = new Set(publico.map(e => e.visitante)).size
  const mkt = lerMarketing(publico)
  const contas = perfis.filter(p => alunos.has(p.id) && p.created_at >= INICIO && p.created_at < FIM).length
  const deAluno = assin.filter(a => alunos.has(a.user_id))
  const pix = deAluno.filter(a => a.created_at >= INICIO && a.created_at < FIM && a.mp_payment_id && !String(a.mp_payment_id).startsWith('credito-')).length
  const vendas = pagos.filter(p => alunos.has(p.user_id))
  const receita = vendas.reduce((s, p) => s + Number(p.meta?.valor || 0), 0)

  // Canal de quem comprou: a primeira origem conhecida nas visitas ligadas à conta da pessoa.
  const visitantesDaConta = new Map<string, Set<string>>()
  for (const e of publico) if (e.user_id) visitantesDaConta.set(e.user_id, (visitantesDaConta.get(e.user_id) || new Set()).add(e.visitante))
  const ordenada = [...publico].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const compradores = new Map<string, number>()
  for (const id of new Set(vendas.map(v => v.user_id))) {
    const dele = visitantesDaConta.get(id)
    let canal: string | null = null
    if (dele) for (const e of ordenada) if (dele.has(e.visitante) && (canal = nomeOrigem(e.meta))) break
    compradores.set(canal || ORIGEM_DIRETA, (compradores.get(canal || ORIGEM_DIRETA) || 0) + 1)
  }

  const conhecidos = mkt.canais.filter(([c]) => c !== ORIGEM_DIRETA)
  const comVenda = [...compradores.entries()].filter(([c]) => c !== ORIGEM_DIRETA).sort((a, b) => b[1] - a[1])
  const semVenda = conhecidos.filter(([c, q]) => q >= 20 && !compradores.has(c)).map(([c]) => c)
  const repetir = comVenda.length ? `${comVenda[0][0]}, o canal identificado que mais trouxe compradores.`
    : conhecidos.length ? `${conhecidos[0][0]}, o canal identificado que mais trouxe visitantes. Nenhuma compra teve o canal identificado.`
      : 'nenhum canal foi identificado, então não há base para escolher.'
  const pagantes = new Set(deAluno.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && a.fim > agora).map(a => a.user_id))
  const semPlano = [...alunos].filter(id => !pagantes.has(id)).length

  return {
    vendas: vendas.length, receita,
    paragrafos: [
      `Vendas confirmadas de 23/12 a 10/01: ${vendas.length}. Receita: ${brl(receita)}.`,
      `Funil: ${pl(visitantes, 'visitante', 'visitantes')} → ${pl(contas, 'conta nova', 'contas novas')} → ${pix} Pix ${pix === 1 ? 'gerado' : 'gerados'} → ${pl(vendas.length, 'venda', 'vendas')}.`,
      `De onde vieram os visitantes: ${mkt.canais.length ? lista(new Map(mkt.canais.slice(0, 8))) : 'nenhum visitante'}.`,
      `De onde vieram os compradores: ${compradores.size ? lista(compradores) : 'nenhuma compra no período'}.`,
      `Desafio OAB: ${mkt.comecou} começaram → ${mkt.terminou} terminaram → ${mkt.convidou} convidaram amigos (${pl(mkt.porConvite, 'pessoa chegou', 'pessoas chegaram')} por convite). Tela de pagamento: ${pl(mkt.checkout, 'pessoa', 'pessoas')}.`,
      `Repetir: ${repetir}`,
      `Rever ou parar: ${semVenda.length ? `${semVenda.join(', ')}. Cada um trouxe 20 visitantes ou mais e nenhuma compra identificada.` : 'nenhum canal teve 20 visitantes ou mais sem compra. Não há base para cortar canal.'}`,
      `Próximo passo sugerido: oferecer o plano anual a quem vai fazer o exame seguinte. Hoje, ${pl(semPlano, 'conta está', 'contas estão')} sem plano pago. Nada foi enviado aos alunos: a oferta e o preço dependem da sua aprovação.`,
    ],
  }
}

export async function enviarBalancoCampanha(agora = new Date()): Promise<{ enviado: boolean; motivo?: string }> {
  const iso = agora.toISOString()
  if (iso < FIM || iso >= ULTIMA_TENTATIVA) return { enviado: false, motivo: 'fora da data' }
  const db = supabaseAdmin()
  const { count, error } = await db.from('email_envios').select('id', { count: 'exact', head: true }).eq('tipo', TIPO).eq('status', 'enviado')
  if (error) throw new Error('balanço: ' + error.message)
  if (count) return { enviado: false, motivo: 'já enviado' }

  const [perfis, assin, jornada, pagos] = await Promise.all([
    buscarTudo<Perfil>((a, b) => db.from('profiles').select('id, role, created_at').order('id').range(a, b)),
    buscarTudo<Assinatura>((a, b) => db.from('assinaturas').select('id, user_id, status, valor, fim, created_at, mp_payment_id').order('id').range(a, b)),
    buscarTudo<Evento>((a, b) => db.from('jornada_eventos').select('id, visitante, user_id, pagina, meta, created_at').neq('visitante', 'servidor').not('visitante', 'like', 'testecentral%').gte('created_at', INICIO).lt('created_at', FIM).order('id').range(a, b)),
    buscarTudo<Pagamento>((a, b) => db.from('jornada_eventos').select('id, user_id, meta').eq('evento', 'pagamento_aprovado').gte('created_at', INICIO).lt('created_at', FIM).order('id').range(a, b)),
  ])
  const { paragrafos, vendas, receita } = montarBalanco({ perfis, assin, jornada, pagos, agora: iso })
  const r = await enviarEmail({
    para: (process.env.EMAIL_ADMIN || 'tigerjusadm@gmail.com').trim(), tipo: TIPO, marketing: false, userId: null,
    assunto: `🐯 Balanço da campanha 23/12 a 10/01: ${pl(vendas, 'venda', 'vendas')} · ${brl(receita)}`,
    conteudo: { nome: 'Administrador', titulo: 'Balanço da reta final', paragrafos, botao: { texto: 'Abrir o painel', url: urlBase() + '/admin' } },
  })
  return r.ok ? { enviado: true } : { enviado: false, motivo: r.erro }
}
