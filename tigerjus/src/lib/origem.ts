// Traduz a origem gravada na jornada (UTM, indicação ou site de onde a pessoa veio) para um nome simples.
export const ORIGEM_DIRETA = 'Direto ou não identificado'

export function nomeOrigem(m: Record<string, any> | null | undefined): string | null {
  if (!m) return null
  const s = String(m.utm_source || '').toLowerCase()
  const md = String(m.utm_medium || '').toLowerCase()
  const o = String(m.origem || '').toLowerCase()
  if (m.indicacao) return 'Indicação de aluno'
  if (s === 'instagram' || s === 'ig') return md === 'bio' ? 'Instagram · bio' : md === 'stories' ? 'Instagram · stories' : 'Instagram'
  if (s === 'whatsapp') return 'WhatsApp'
  if (s === 'email') return 'E-mail'
  if (s === 'tiktok') return 'TikTok'
  if (s === 'youtube') return 'YouTube'
  if (s === 'desafio') return 'Desafio OAB · convite de amigo'
  if (s) return s.charAt(0).toUpperCase() + s.slice(1)
  if (!o) return null
  if (o.includes('accounts.google') || o.includes('mercadopago')) return null // volta do login/pagamento, não é origem
  if (o.includes('instagram')) return 'Instagram'
  if (o.includes('whatsapp') || o === 'wa.me') return 'WhatsApp'
  if (o.startsWith('com.google.android.gm') || o.startsWith('mail.') || o.includes('outlook')) return 'E-mail'
  if (/(^|\.)google\./.test(o)) return 'Google'
  if (/(^|\.)bing\.|duckduckgo|yahoo/.test(o)) return 'Outros buscadores'
  if (o.includes('facebook')) return 'Facebook'
  if (o.includes('tiktok')) return 'TikTok'
  return o
}
