// Treino por e-mail do Desafio OAB: quem deixa o e-mail no fim do Desafio recebe 10 questões na hora e um treino por semana.
// Só entra quem pediu. Cada aceite, envio e saída é uma linha em email_envios; vale sempre o aceite ou a saída mais recente.
// O link de saída leva um código calculado do próprio e-mail, então não há senha nem conta para guardar.
import { createHmac, timingSafeEqual } from 'crypto'
import { enviarEmail, urlBase } from '@/lib/email'
import { montarTreino } from '@/lib/emailParceria'
import { MAX_DESAFIO, desafioDiferente } from '@/lib/desafio'
import { supabaseAdmin } from '@/lib/supabase'

export const ACEITE = 'treino_aceite'
export const SAIDA = 'treino_saida'
export const ENVIO = 'treino_email'
export const TEXTO_ACEITE = 'Ao enviar, você aceita receber e-mails do TigerJus. Pode sair quando quiser.'
const ASSUNTO = 'Seu treino da 1ª fase da OAB: mais 10 questões'
const MAX_DIA = 40 // o Resend grátis manda 100 por dia, somando todos os agentes
const SEMANA = 7 * 86_400_000

type Linha = { destinatario: string; tipo: string; status: string; created_at: string }
export type Pessoa = { email: string; ativo: boolean; envios: number; ultimo: number; falhas: number }

export const limparEmail = (v: unknown): string | null => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  return e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(e) ? e : null
}

function resumo(email: string): Buffer {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!chave) throw new Error('SUPABASE_SERVICE_ROLE_KEY ausente')
  return createHmac('sha256', chave).update(`treino-por-email:${email}`).digest()
}
export const codigoSaida = (email: string) => resumo(email).toString('hex').slice(0, 32)
export const codigoConfere = (email: string, codigo: string) =>
  /^[0-9a-f]{32}$/.test(codigo) && timingSafeEqual(Buffer.from(codigo), Buffer.from(codigoSaida(email)))
export const linkSaida = (email: string) => `${urlBase()}/api/desafio/treino/sair?e=${encodeURIComponent(email)}&c=${codigoSaida(email)}`

/** Um desafio a cada envio, sem repetir as questões do anterior quando dá. */
async function desafioDoEnvio(email: string, envios: number, feito: number | null): Promise<number> {
  const semente = (n: number) => ((resumo(email).readUInt32BE(0) + n * 7) % MAX_DESAFIO) + 1
  return desafioDiferente(semente(envios), envios ? semente(envios - 1) : feito)
}

/** Junta as linhas de cada pessoa. As linhas chegam da mais antiga para a mais nova. */
export function agrupar(linhas: Linha[]): Pessoa[] {
  const m = new Map<string, Pessoa>()
  for (const l of linhas) {
    const p = m.get(l.destinatario) ?? { email: l.destinatario, ativo: false, envios: 0, ultimo: 0, falhas: 0 }
    if (l.tipo === ACEITE) p.ativo = true
    else if (l.tipo === SAIDA) p.ativo = false
    else if (l.tipo === ENVIO && l.status === 'enviado') { p.envios++; p.ultimo = Date.parse(l.created_at); p.falhas = 0 }
    else if (l.tipo === ENVIO) p.falhas++
    m.set(l.destinatario, p)
  }
  return [...m.values()]
}

export async function lerPessoas(email?: string): Promise<Pessoa[]> {
  const linhas: Linha[] = []
  for (let de = 0; ; de += 1000) {
    let q = supabaseAdmin().from('email_envios').select('destinatario, tipo, status, created_at').in('tipo', [ACEITE, SAIDA, ENVIO])
    if (email) q = q.eq('destinatario', email)
    const { data, error } = await q.order('created_at').order('id').range(de, de + 999)
    if (error) throw new Error(error.message)
    linhas.push(...(data as Linha[]))
    if (data.length < 1000) return agrupar(linhas)
  }
}

export async function anotar(email: string, tipo: typeof ACEITE | typeof SAIDA, texto: string) {
  const { error } = await supabaseAdmin().from('email_envios').insert({ destinatario: email, tipo, assunto: texto, status: 'ignorado' })
  if (error) throw new Error(error.message)
}

export async function enviadosHoje(): Promise<number> {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const { count, error } = await supabaseAdmin().from('email_envios').select('id', { count: 'exact', head: true })
    .eq('tipo', ENVIO).eq('status', 'enviado').gte('created_at', `${hoje}T00:00:00-04:00`)
  if (error) throw new Error(error.message)
  return count ?? 0
}

export const cabeHoje = (enviados: number) => enviados < MAX_DIA
/** Três falhas seguidas: o endereço não recebe, para de tentar. */
export const estaNaVez = (p: Pessoa, agora = Date.now()) => p.ativo && p.falhas < 3 && agora - p.ultimo >= SEMANA

export async function mandarTreino(email: string, envios: number, { feito = null, teste = false }: { feito?: number | null; teste?: boolean } = {}) {
  const link = `${urlBase()}/desafio?s=${await desafioDoEnvio(email, envios, feito)}&utm_source=treino&utm_medium=email`
  const sair = linkSaida(email)
  const p = (t: string, fim = 14) => `<p style="margin:0 0 ${fim}px;font-size:17px;line-height:1.6;color:#2b3d34;">${t}</p>`
  const titulo = envios ? 'Seu treino da semana chegou' : 'Aqui está o treino que você pediu'
  const corpo = ['São 10 questões de provas anteriores da 1ª fase, com a nota na hora. Leva poucos minutos.', 'Toda semana chega outro treino.']
  const rodape = 'Você recebeu este e-mail porque pediu treino no fim do Desafio OAB. Se não foi você ou não quer mais, saia por este link'
  return enviarEmail({
    para: email, tipo: teste ? 'teste_treino' : ENVIO, marketing: false, linkSair: sair, responderPara: 'tigerjusadm@gmail.com',
    chaveUnica: teste ? undefined : `${ENVIO}/${codigoSaida(email)}/${envios}`,
    assunto: teste ? `[Teste] ${ASSUNTO}` : ASSUNTO,
    conteudo: { titulo, paragrafos: [] },
    pronto: {
      html: montarTreino({
        assunto: ASSUNTO, previa: corpo[0], link,
        miolo: `<h2 class="t2" style="margin:0 0 16px;font-size:30px;line-height:1.18;letter-spacing:-.4px;font-weight:bold;color:#0b2a1d;">${titulo}</h2>\n${p(corpo[0])}\n${p(corpo[1], 26)}`,
        rodape: `${rodape}: <a href="${sair.replace(/&/g, '&amp;')}" style="color:#f9b62c;">não quero mais receber</a>.`,
      }),
      text: `${titulo}\n\n${corpo.join('\n\n')}\n\nFazer o Desafio OAB: ${link}\n\n---\n${rodape}: ${sair}\nTigerJus é da FOCO Consultoria e Marketing - E. da Rocha · CNPJ 01.631.077/0001-22`,
    },
  })
}
