// Medição própria de abertura e clique dos e-mails de relacionamento (sem serviço de terceiros).
//   abertura → imagem de 1 pixel em /api/email/abrir?e=<id do envio>
//   clique   → /api/email/clique?e=<id>&u=<destino>&s=<assinatura> → registra e redireciona
// O destino vai assinado: ninguém consegue usar o link do TigerJus para mandar alguém a outro site.
// Os eventos ficam em public.jornada_eventos (visitante 'servidor', evento 'email_aberto' / 'email_clique').
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabase'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const ROBO = /bot|crawl|spider|scan|headless|preview|curl|python|wget/i

function assinar(envio: string, destino: string): string {
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  return crypto.createHmac('sha256', chave).update(`email-clique|${envio}|${destino}`).digest('base64url').slice(0, 24)
}

/** Marca os links do próprio site com a origem "e-mail" (aparece em Admin › Marketing). */
function comOrigem(destino: string, base: string, tipo: string, agente?: string | null): string {
  try {
    const u = new URL(destino)
    if (u.hostname.replace(/^www\./, '') !== new URL(base).hostname.replace(/^www\./, '')) return destino
    if (u.pathname.startsWith('/api') || u.searchParams.has('utm_source')) return destino
    u.searchParams.set('utm_source', 'email')
    u.searchParams.set('utm_medium', agente || 'campanha')
    u.searchParams.set('utm_campaign', tipo.slice(0, 60))
    return u.toString()
  } catch { return destino }
}

export function linkRastreado(base: string, envio: string, destino: string, tipo: string, agente?: string | null): string {
  const d = comOrigem(destino, base, tipo, agente)
  return `${base}/api/email/clique?e=${envio}&u=${Buffer.from(d).toString('base64url')}&s=${assinar(envio, d)}`
}

export function pixelAbertura(base: string, envio: string): string {
  return `<img src="${base}/api/email/abrir?e=${envio}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;">`
}

/** Devolve o destino se a assinatura conferir; senão, null. */
export function destinoValido(envio: string, u: string, s: string): string | null {
  if (!UUID.test(envio) || !u || !s) return null
  try {
    const destino = Buffer.from(u, 'base64url').toString('utf8')
    const certo = Buffer.from(assinar(envio, destino)), veio = Buffer.from(s)
    if (certo.length !== veio.length || !crypto.timingSafeEqual(certo, veio)) return null
    return /^https?:\/\//.test(destino) ? destino : null
  } catch { return null }
}

/** Registra a primeira abertura / o primeiro clique de cada envio. Nunca lança erro. */
export async function registrarEventoEmail(envio: string, evento: 'email_aberto' | 'email_clique', ua: string) {
  try {
    if (!UUID.test(envio) || ROBO.test(ua)) return
    const db = supabaseAdmin()
    const { data: env } = await db.from('email_envios').select('id, user_id, tipo, agente').eq('id', envio).maybeSingle()
    if (!env) return
    const { data: ja } = await db.from('jornada_eventos').select('id').eq('evento', evento).eq('meta->>envio', envio).limit(1)
    if (ja?.length) return
    await db.from('jornada_eventos').insert({
      visitante: 'servidor', user_id: env.user_id, evento, pagina: null, meta: { envio, tipo: env.tipo, agente: env.agente },
    })
  } catch { /* a medição nunca atrapalha o leitor */ }
}
