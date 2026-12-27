// Placar comercial: relatório de vendas ao administrador (pedido do Jomar, 23/12/2026).
// Sai a cada DIAS_PLACAR dias, no cron da manhã, com os dias completos anteriores (Brasília).
// Para receber com mais frequência quando as vendas crescerem, basta diminuir DIAS_PLACAR.
// Não usa IA: são só consultas ao banco. Nenhum aluno recebe.
// Só entra como venda o pagamento confirmado pelo Mercado Pago. Cadastro, Pix gerado e
// cortesia aparecem separados. Se uma consulta falhar, o relatório não sai com número errado.
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'
import { enviarEmail, urlBase } from '@/lib/email'
import { nomeOrigem, ORIGEM_DIRETA } from '@/lib/origem'

export const META_DIARIA = 5
export const DIAS_PLACAR = 3
const DIA = 86_400_000
const UTC3 = 3 * 3_600_000 // Brasília: UTC-3, sem horário de verão
const brl = (v: number) => 'R$ ' + v.toFixed(2).replace('.', ',')
const pl = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export type NumerosDoPeriodo = { visitantes: number; contas: number; pix: number; vendas: number }

/** Onde o funil parou no período, pela primeira etapa que não andou. */
export function gargalo(n: NumerosDoPeriodo, meta = META_DIARIA * DIAS_PLACAR, minVisitantes = 50 * DIAS_PLACAR): string {
  if (n.vendas >= meta) return 'Meta batida.'
  if (n.visitantes < minVisitantes) return `Gargalo: pouca gente chegando ao site (${pl(n.visitantes, 'visitante', 'visitantes')}). Com esse volume, melhorar página ou e-mail não alcança ${meta} vendas; a prioridade é divulgação.`
  if (n.contas === 0 && n.pix === 0) return 'Gargalo: as pessoas visitam e não criam conta. A prioridade é a página inicial e o cadastro.'
  if (n.pix === 0) return 'Gargalo: há contas novas, mas ninguém chegou a gerar Pix. A prioridade é a oferta dentro da plataforma.'
  if (n.vendas === 0) return 'Gargalo: há Pix gerado e não pago. A prioridade é falar com quem está na lista abaixo.'
  return `Houve venda, mas faltaram ${meta - n.vendas} para a meta.`
}

export type LeituraMarketing = { canais: [string, number][]; comecou: number; terminou: number; convidou: number; porConvite: number; checkout: number }

/** Lê a jornada do período: de onde veio cada visitante, o Desafio OAB e quem chegou à tela de pagamento. */
export function lerMarketing(eventos: { visitante: string; pagina?: string | null; meta?: any; created_at: string }[]): LeituraMarketing {
  const canal = new Map<string, string>()
  const etapa = (p: string) => new Set(eventos.filter(e => e.pagina === p).map(e => e.visitante)).size
  for (const e of [...eventos].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))) {
    const o = nomeOrigem(e.meta)
    if (!canal.has(e.visitante) || (canal.get(e.visitante) === ORIGEM_DIRETA && o)) canal.set(e.visitante, o || ORIGEM_DIRETA)
  }
  const soma: Record<string, number> = {}
  for (const c of canal.values()) soma[c] = (soma[c] || 0) + 1
  return {
    canais: Object.entries(soma).sort((a, b) => b[1] - a[1]),
    comecou: etapa('/desafio/comecou'), terminou: etapa('/desafio/terminou'), convidou: etapa('/desafio/convidou'),
    porConvite: soma['Desafio OAB · convite de amigo'] || 0,
    checkout: new Set(eventos.filter(e => String(e.pagina || '').startsWith('/checkout')).map(e => e.visitante)).size,
  }
}

/** Cérebro: regras fixas (sem IA) que dizem o que fazer agora. No máximo 3 ações, a mais urgente primeiro. */
export function decidir(m: LeituraMarketing, n: NumerosDoPeriodo, pixAberto: number): string[] {
  const acoes: string[] = []
  if (pixAberto) acoes.push(`Falar com ${pl(pixAberto, 'pessoa que gerou', 'pessoas que geraram')} Pix e não ${pixAberto === 1 ? 'pagou' : 'pagaram'}. O Lobo-guará já manda o lembrete por e-mail; um WhatsApp seu ajuda.`)
  if (m.comecou >= 20 && m.terminou < m.comecou / 2) acoes.push('Encurtar ou simplificar o Desafio: menos da metade chega ao fim.')
  if (m.terminou >= 20 && m.checkout === 0) acoes.push('Mudar a oferta que aparece junto da nota do Desafio: ninguém foi ao pagamento.')
  if (m.checkout >= 10 && n.pix === 0) acoes.push('Rever a tela de pagamento: há gente chegando e ninguém gera o Pix.')
  if (m.terminou >= 20 && m.convidou < m.terminou / 10) acoes.push('Dar mais destaque ao convite por WhatsApp: pouca gente que termina está chamando os amigos.')
  if (n.visitantes < 50 * DIAS_PLACAR) acoes.push('Trazer mais gente: manter os posts e vídeos e compartilhar o Desafio nos grupos de WhatsApp.')
  if (m.comecou >= 100 && n.vendas > 0) acoes.push('Já há número para decidir um teste pequeno de anúncio, com valor aprovado por você.')
  const melhor = m.canais.find(([c]) => c !== ORIGEM_DIRETA)
  if (acoes.length < 3 && melhor && melhor[1] >= 5) acoes.push(`Repetir o que funcionou em ${melhor[0]}, o canal que mais trouxe gente.`)
  return acoes.slice(0, 3)
}

export async function enviarPlacarComercial(): Promise<{ enviado: boolean; motivo?: string }> {
  const db = supabaseAdmin()
  const hojeBr = new Date(Date.now() - UTC3).toISOString().slice(0, 10)
  const fim = new Date(Date.parse(hojeBr + 'T00:00:00Z') + UTC3)
  const inicio = new Date(fim.getTime() - DIAS_PLACAR * DIA)
  const dia = new Date(fim.getTime() - DIA - UTC3).toISOString().slice(0, 10) // último dia completo
  const primeiro = new Date(inicio.getTime() - UTC3).toISOString().slice(0, 10)
  const ddmm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`
  const periodo = primeiro === dia ? ddmm(dia) : `${ddmm(primeiro)} a ${ddmm(dia)}`
  const meta = META_DIARIA * DIAS_PLACAR
  const de = inicio.toISOString(), ate = fim.toISOString(), agora = new Date().toISOString()
  const mes = new Date(Date.parse(dia.slice(0, 8) + '01T00:00:00Z') + UTC3).toISOString()
  const tipo = `placar_comercial_${dia}`

  const { count, error } = await db.from('email_envios').select('id', { count: 'exact', head: true }).like('tipo', 'placar_comercial_%').eq('status', 'enviado')
    .gte('created_at', new Date(Date.now() - DIAS_PLACAR * DIA + DIA / 2).toISOString()) // meio dia de folga: o horário do cron varia
  if (error) throw new Error('placar: ' + error.message)
  if (count) return { enviado: false, motivo: 'ainda não é dia' }

  const [perfis, assin, jornada, pagos, envios] = await Promise.all([
    buscarTudo((a, b) => db.from('profiles').select('id, nome, email, telefone, role, created_at').order('id').range(a, b)),
    buscarTudo((a, b) => db.from('assinaturas').select('id, user_id, plano, status, valor, inicio, fim, created_at, mp_payment_id').order('id').range(a, b)),
    buscarTudo((a, b) => db.from('jornada_eventos').select('id, visitante, user_id, pagina, meta, created_at').neq('visitante', 'servidor').not('visitante', 'like', 'testecentral%').gte('created_at', de).lt('created_at', ate).order('id').range(a, b)),
    buscarTudo((a, b) => db.from('jornada_eventos').select('id, user_id, meta, created_at').eq('evento', 'pagamento_aprovado').gte('created_at', de).lt('created_at', ate).order('id').range(a, b)),
    buscarTudo((a, b) => db.from('email_envios').select('id, agente').eq('status', 'enviado').not('agente', 'is', null).not('tipo', 'in', '(teste,previa)').gte('created_at', de).lt('created_at', ate).order('id').range(a, b)),
  ])

  const equipe = new Set(perfis.filter(ehEquipe).map(p => p.id))
  const alunos = new Map(perfis.filter(p => !ehEquipe(p)).map(p => [p.id, p]))
  const navEquipe = new Set(jornada.filter(e => e.user_id && equipe.has(e.user_id)).map(e => e.visitante))
  const doPublico = jornada.filter(e => !navEquipe.has(e.visitante))
  const visitantes = new Set(doPublico.map(e => e.visitante)).size
  const mkt = lerMarketing(doPublico as any)
  const vendasDia = pagos.filter(p => alunos.has(p.user_id))
  const soma = (l: typeof pagos) => l.reduce((s, p) => s + Number(p.meta?.valor || 0), 0)
  const contas = [...alunos.values()].filter(p => p.created_at >= de && p.created_at < ate).length
  const deAluno = assin.filter(a => alunos.has(a.user_id))
  const pix = deAluno.filter(a => a.created_at >= de && a.created_at < ate && a.mp_payment_id && !String(a.mp_payment_id).startsWith('credito-')).length

  // Mês: mesma conta do painel de Marketing (crédito de indicação não é dinheiro novo).
  const vendasMes = deAluno.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && !String(a.mp_payment_id || '').startsWith('credito-') && a.created_at >= mes && a.created_at < ate)

  // Receita recorrente: o que os planos pagos em vigor valem por mês (anual ÷ 12).
  const emVigor = deAluno.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && a.fim > agora)
  const correntes = emVigor.filter(a => !(a.inicio > agora))
  const mrr = correntes.reduce((s, a) => s + Number(a.valor) / (Date.parse(a.fim) - Date.parse(a.inicio) > 300 * DIA ? 12 : 1), 0)
  const pagantes = new Set(emVigor.map(a => a.user_id))
  const sairam = new Set(deAluno.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && a.fim >= de && a.fim < ate && !pagantes.has(a.user_id)).map(a => a.user_id)).size

  // Quem gerou Pix nos últimos 3 dias e segue sem plano pago: a lista de contato do dia.
  const limite = new Date(Date.now() - 3 * DIA).toISOString()
  const quentes = new Map<string, string>()
  for (const a of deAluno.filter(a => a.status === 'pendente' && a.created_at >= limite && !pagantes.has(a.user_id)).sort((x, y) => (x.created_at < y.created_at ? 1 : -1))) {
    if (quentes.has(a.user_id)) continue
    const p = alunos.get(a.user_id)!
    const tel = String(p.telefone || '').replace(/\D/g, '')
    quentes.set(a.user_id, `${(p.nome || p.email || '').trim()} · ${a.plano} · ${brl(Number(a.valor) || 0)}${tel ? ` · WhatsApp ${tel}` : ` · ${p.email}`}`)
  }

  const porAgente: Record<string, number> = {}
  for (const e of envios) porAgente[e.agente] = (porAgente[e.agente] || 0) + 1
  const agentes = Object.entries(porAgente).map(([a, n]) => `${a}: ${n}`).join(', ')
  const numeros = { visitantes, contas, pix, vendas: vendasDia.length }

  const paragrafos = [
    `Vendas confirmadas: ${vendasDia.length} de ${meta} (${Math.round((vendasDia.length / meta) * 100)}% da meta de ${META_DIARIA} por dia). Receita do período: ${brl(soma(vendasDia))}.`,
    `No mês, até ${ddmm(dia)}: ${pl(vendasMes.length, 'venda', 'vendas')} e ${brl(vendasMes.reduce((s, a) => s + Number(a.valor), 0))}.`,
    `Funil do período: ${pl(visitantes, 'visitante', 'visitantes')} → ${pl(contas, 'conta nova', 'contas novas')} → ${pix} Pix ${pix === 1 ? 'gerado' : 'gerados'} → ${pl(vendasDia.length, 'venda', 'vendas')}.`,
    `Hoje: ${pl(pagantes.size, 'aluno pagante', 'alunos pagantes')}, receita recorrente de ${brl(mrr)} por mês. ${sairam ? `${pl(sairam, 'aluno deixou', 'alunos deixaram')} de renovar no período.` : 'Ninguém deixou de renovar no período.'}`,
    `De onde vieram: ${mkt.canais.length ? mkt.canais.slice(0, 6).map(([c, q]) => `${c}: ${q}`).join(', ') : 'nenhuma visita'}.`,
    `Desafio OAB: ${mkt.comecou} começaram → ${mkt.terminou} terminaram → ${mkt.convidou} convidaram amigos (${pl(mkt.porConvite, 'pessoa chegou', 'pessoas chegaram')} por convite). Tela de pagamento: ${pl(mkt.checkout, 'pessoa', 'pessoas')}.`,
    gargalo(numeros),
    ...decidir(mkt, numeros, quentes.size).map((a, i) => `Ação ${i + 1}: ${a}`),
    quentes.size ? `Gerou Pix e não pagou (últimos 3 dias): ${[...quentes.values()].slice(0, 15).join(' | ')}` : 'Nenhum Pix em aberto nos últimos 3 dias.',
    agentes ? `E-mails enviados pela Toca no período: ${agentes}.` : 'A Toca não enviou e-mail no período.',
  ]
  const r = await enviarEmail({
    para: (process.env.EMAIL_ADMIN || 'tigerjusadm@gmail.com').trim(), tipo, marketing: false, userId: null,
    assunto: `🐯 Placar de vendas ${periodo}: ${vendasDia.length} de ${meta} · ${brl(soma(vendasDia))}`,
    conteudo: { nome: 'Administrador', titulo: `Vendas de ${periodo}`, paragrafos, botao: { texto: 'Abrir o painel', url: urlBase() + '/admin' } },
  })
  return r.ok ? { enviado: true } : { enviado: false, motivo: r.erro }
}
