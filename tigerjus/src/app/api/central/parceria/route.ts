// Envio do e-mail de parceria aos leads que a Central Tiger achou (contatos públicos de entidades de Direito).
// Só o Supervisor da Central chama, com a chave dele. O texto é fixo e aprovado (lib/emailParceria): quem chama escolhe só os destinos.
// Travas: um e-mail por endereço, para sempre; no máximo 10 por dia; nunca a quem já tem conta (esses têm os próprios e-mails).
// { teste: true } manda uma única cópia ao administrador e não conta como envio.
import { NextRequest, NextResponse } from 'next/server'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { enviarEmail } from '@/lib/email'
import { ASSUNTO_PARCERIA, HTML_PARCERIA, TEXTO_PARCERIA } from '@/lib/emailParceria'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const TIPO = 'parceria_lead'
const MAX_DIA = 10
// Os agentes da Central leem esta caixa: a resposta entra no funil e segue para o dono; SAIR tira da lista.
const CAIXA_RESPOSTAS = 'tigerjus@focomkt.com.br'

const mandar = (para: string, tipo: string) =>
  enviarEmail({
    para, tipo, agente: tipo === TIPO ? 'lobo-guara' : undefined, marketing: false,
    responderPara: CAIXA_RESPOSTAS,
    chaveUnica: tipo === TIPO ? `${TIPO}/${para}` : undefined, // se a chamada for repetida, o Resend não manda de novo
    assunto: tipo === TIPO ? ASSUNTO_PARCERIA : `[Teste] ${ASSUNTO_PARCERIA}`,
    conteudo: { titulo: ASSUNTO_PARCERIA, paragrafos: [] },
    pronto: { html: HTML_PARCERIA, text: TEXTO_PARCERIA },
  })

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const corpo = (await req.json().catch(() => null)) as { teste?: boolean; leads?: { id: number; para: string }[] } | null

  if (corpo?.teste === true) {
    const admin = process.env.EMAIL_ADMIN
    if (!admin) return NextResponse.json({ error: 'EMAIL_ADMIN ausente' }, { status: 500 })
    return NextResponse.json({ teste: await mandar(admin, 'teste_parceria') })
  }

  const leads = corpo?.leads
  if (!Array.isArray(leads) || !leads.length || leads.length > MAX_DIA || leads.some(l => !Number.isInteger(l?.id) || typeof l?.para !== 'string'))
    return NextResponse.json({ error: `Envie de 1 a ${MAX_DIA} leads com id e para` }, { status: 400 })

  const db = supabaseAdmin()
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Porto_Velho', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const { count, error } = await db.from('email_envios').select('*', { count: 'exact', head: true })
    .eq('tipo', TIPO).eq('status', 'enviado').gte('created_at', `${hoje}T00:00:00-04:00`)
  if (error) return NextResponse.json({ error: 'Não consegui conferir os envios de hoje' }, { status: 500 })

  let livres = MAX_DIA - (count ?? 0)
  const vistos = new Set<string>()
  const resultados: { id: number; estado: 'enviado' | 'pulado' | 'falhou'; porque?: string; envio?: string }[] = []
  for (const l of leads) {
    const para = l.para.trim().toLowerCase()
    const pular = (porque: string) => resultados.push({ id: l.id, estado: 'pulado', porque })
    if (vistos.has(para)) { pular('repetido no pedido'); continue }
    vistos.add(para)
    if (livres <= 0) { pular('limite do dia'); continue }
    const { data: antes, error: e1 } = await db.from('email_envios').select('tipo').eq('destinatario', para).neq('status', 'erro').limit(1)
    if (e1) { resultados.push({ id: l.id, estado: 'falhou', porque: 'não consegui conferir envios antigos' }); continue }
    if (antes?.length) { pular(antes[0].tipo === TIPO ? 'já recebeu' : 'já recebe e-mails do TigerJus'); continue }
    const r = await mandar(para, TIPO)
    if (r.ok) { livres--; resultados.push({ id: l.id, estado: 'enviado', envio: r.id }) }
    else resultados.push({ id: l.id, estado: 'falhou', porque: r.erro.slice(0, 200) })
  }
  console.log('[parceria]', JSON.stringify(resultados))
  return NextResponse.json({ resultados })
}
