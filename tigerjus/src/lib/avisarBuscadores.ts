// Avisa os buscadores que aceitam o IndexNow (Bing e outros) quando o mapa do site ganha ou perde páginas.
// O Google não usa esse aviso: ele lê o /sitemap.xml por conta própria.
// Só envia endereços públicos. Se a lista for a mesma do último aviso aceito, não envia de novo.
import crypto from 'crypto'
import sitemap from '@/app/sitemap'
import { SITE } from '@/lib/questoesPublicas'
import { supabaseAdmin } from '@/lib/supabase'

const CHAVE = 'b386b57476f922c13460593d253a8c45' // pública por natureza: é o nome do arquivo em /public que prova que o site é nosso
const EVENTO = 'buscadores_avisados'

export async function avisarBuscadores() {
  const urls = (await sitemap()).map(p => p.url)
  const lista = crypto.createHash('sha256').update([...urls].sort().join('\n')).digest('hex').slice(0, 16)
  const db = supabaseAdmin()
  const { data, error } = await db.from('jornada_eventos').select('meta').eq('visitante', 'servidor').eq('evento', EVENTO).order('created_at', { ascending: false }).limit(1)
  if (error) throw new Error(error.message)
  if (data?.[0]?.meta?.lista === lista) return { enviado: false, motivo: 'sem página nova' }
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ host: new URL(SITE).host, key: CHAVE, keyLocation: `${SITE}/${CHAVE}.txt`, urlList: urls }),
  })
  if (!r.ok) throw new Error(`IndexNow respondeu ${r.status}`)
  await db.from('jornada_eventos').insert({ visitante: 'servidor', evento: EVENTO, pagina: '/sitemap.xml', meta: { lista, paginas: urls.length, resposta: r.status } })
  return { enviado: true, paginas: urls.length, resposta: r.status }
}

/** Último aviso aceito, para a Central conferir. */
export async function ultimoAviso() {
  const { data } = await supabaseAdmin().from('jornada_eventos').select('meta, created_at').eq('visitante', 'servidor').eq('evento', EVENTO).order('created_at', { ascending: false }).limit(1)
  return data?.[0] ? { em: data[0].created_at, paginas: data[0].meta?.paginas, resposta: data[0].meta?.resposta } : null
}
