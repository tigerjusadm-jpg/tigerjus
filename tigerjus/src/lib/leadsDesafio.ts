// Leads do Desafio OAB (tabela leads_desafio). Só servidor.
// Boas-vindas: um e-mail por pessoa, com o resultado. Sai pelo mesmo caminho do treino (a Central busca e envia pelo Gmail do TigerJus).
import { montarEmail, urlBase, type ConteudoEmail } from '@/lib/email'
import { supabaseAdmin } from '@/lib/supabase'

export const BOAS_VINDAS = 'desafio_boas_vindas'
const HORA = 3_600_000
export type LeadCarta = { email: string; acertos: number; total: number; reforcar: string[]; aceite_em: string | null }

export async function gravarLead(p: Record<string, unknown>) {
  const { error } = await supabaseAdmin().rpc('gravar_lead_desafio', { p })
  if (error) throw new Error(error.message)
}

/** Quem deixou o contato, não saiu e ainda não recebeu o resultado. Três falhas: o endereço não recebe, para de tentar. */
export async function leadsSemBoasVindas(limite: number, agora = Date.now()): Promise<LeadCarta[]> {
  if (limite <= 0) return []
  const { data, error } = await supabaseAdmin().from('leads_desafio').select('email, acertos, total, reforcar, aceite_em, boas_vindas_tentou')
    .is('boas_vindas_em', null).is('saiu_em', null).lt('boas_vindas_falhas', 3).order('criado_em').limit(200)
  if (error) throw new Error(error.message)
  return (data || []).filter(l => !l.boas_vindas_tentou || agora - Date.parse(l.boas_vindas_tentou) >= HORA).slice(0, limite)
}

export const assuntoBoasVindas = (l: LeadCarta) => `Seu resultado no Desafio OAB: ${l.acertos} de ${l.total}`

export function cartaBoasVindas(l: LeadCarta, sair: string, agora = new Date()) {
  const errou = l.reforcar.slice(0, 3)
  const conteudo: ConteudoEmail = {
    titulo: `Você acertou ${l.acertos}\u00a0de\u00a0${l.total}`,
    paragrafos: [
      `${l.aceite_em ? 'Boas-vindas ao TigerJus. ' : ''}Este é o seu resultado no Desafio OAB, com questões de provas anteriores da 1ª fase.`,
      errou.length ? `Para reforçar no próximo treino: ${errou.join(', ')}.` : 'Você acertou todas. Agora é manter o ritmo de treino até a prova.',
      // Sem o aceite, vai só o resultado: nenhum convite.
      ...(l.aceite_em ? ['Com a conta grátis você responde mais 15 questões, com correção na hora e desempenho por disciplina.'] : []),
    ],
    botao: !l.aceite_em ? undefined : { texto: 'Criar minha conta grátis', url: `${urlBase()}/login?modo=cadastro&utm_source=email&utm_medium=boas_vindas&utm_campaign=desafio` },
    motivo: `Você recebeu este e-mail porque pediu o resultado do Desafio OAB.${l.aceite_em ? '' : ' Não vamos enviar ofertas.'} Se não foi você, saia pelo link abaixo.`,
    linkDescadastro: sair,
  }
  return { para: l.email, assunto: assuntoBoasVindas(l), sair, tipo: BOAS_VINDAS, ...montarEmail(conteudo, agora) }
}

export async function anotarBoasVindas(email: string, envio: string | null, erro: string | null) {
  const db = supabaseAdmin()
  const { data: l, error } = await db.from('leads_desafio').select('email, acertos, total, reforcar, aceite_em, boas_vindas_em, boas_vindas_falhas').eq('email', email).maybeSingle()
  if (error) throw new Error(error.message)
  if (!l) return false
  if (l.boas_vindas_em) return true
  const agora = new Date().toISOString()
  const r = await db.from('leads_desafio').update(envio ? { boas_vindas_em: agora, boas_vindas_tentou: agora } : { boas_vindas_falhas: l.boas_vindas_falhas + 1, boas_vindas_tentou: agora }).eq('email', email)
  if (r.error) throw new Error(r.error.message)
  const reg = await db.from('email_envios').insert({ destinatario: email, tipo: BOAS_VINDAS, assunto: assuntoBoasVindas(l), status: envio ? 'enviado' : 'erro', resend_id: envio, erro })
  if (reg.error) console.error('[boas-vindas] registro', reg.error.message)
  return true
}

/** Saiu pelo link: vale para e-mail e WhatsApp. */
export async function sairDosLeads(email: string) {
  const { error } = await supabaseAdmin().from('leads_desafio').update({ saiu_em: new Date().toISOString() }).eq('email', email).is('saiu_em', null)
  if (error) throw new Error(error.message)
}
