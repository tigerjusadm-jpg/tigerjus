// Monitor diário das leis da Lei Seca (sem custo de IA).
// Lê a página oficial de cada lei e coleta os atos que a alteraram
// ("Redação dada pela Lei nº…", "Incluído pela…", "Revogado pela…") com os artigos afetados.
// Ato novo em relação à última leitura → cria um RASCUNHO em atualizacoes_juridicas
// para o admin revisar. Nada aparece para o aluno sem aprovação.
import { supabaseAdmin } from '@/lib/supabase'

type Mapa = Record<string, string[]> // ato → artigos

const RE_ATO = /(Reda[çc][ãa]o\s+dada|Inclu[íi]d[oa]|Revogad[oa]|Acrescid[oa]|Renumerad[oa])\s+(?:pel[ao]s?|por)?\s*(Lei\s+Complementar|Lei|Emenda\s+Constitucional|Medida\s+Provis[óo]ria|Decreto-Lei)\s+n[º°o]?\.?\s*(\d[\d.]*\d|\d)(?:\s*,\s*de\s+(?:[\d.º]+\s+de\s+\w+\s+de\s+|\d{1,2}\.\d{1,2}\.)?(\d{4}))?/gi
const RE_ART = /\bArt\.?\s*(\d{1,4}(?:\.\d{3})?)\s*[º°o]?\s*(?:[-–]\s?([A-Z]{1,2})\b)?/g

function textoLimpo(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&ordm;/gi, 'º').replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
}

function nomeAto(tipo: string, num: string) {
  const t = tipo.replace(/\s+/g, ' ').replace(/^lei complementar$/i, 'Lei Complementar').replace(/^lei$/i, 'Lei')
    .replace(/^emenda constitucional$/i, 'Emenda Constitucional').replace(/^medida provis[óo]ria$/i, 'Medida Provisória').replace(/^decreto-lei$/i, 'Decreto-Lei')
  return `${t} nº ${num}`
}

export function extrairAlteradoras(html: string): Mapa {
  const txt = textoLimpo(html)
  // posições dos artigos, para saber em qual artigo cada anotação aparece
  const arts: { pos: number; art: string }[] = []
  for (const m of txt.matchAll(RE_ART)) arts.push({ pos: m.index || 0, art: m[1] + (m[2] ? `-${m[2]}` : '') })
  const mapa: Mapa = {}
  let k = 0
  for (const m of txt.matchAll(RE_ATO)) {
    const pos = m.index || 0
    while (k + 1 < arts.length && arts[k + 1].pos < pos) k++
    const ato = nomeAto(m[2], m[3])
    const art = arts.length && arts[k].pos < pos ? `art. ${arts[k].art}` : ''
    const lista = (mapa[ato] ||= [])
    if (art && !lista.includes(art) && lista.length < 40) lista.push(art)
  }
  return mapa
}

async function baixar(url: string, ms = 20000) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (TigerJus monitor de legislação)' }, cache: 'no-store' })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const buf = await r.arrayBuffer()
    const ct = r.headers.get('content-type') || ''
    const enc = /utf-?8/i.test(ct) ? 'utf-8' : 'windows-1252'
    return new TextDecoder(enc).decode(buf)
  } finally { clearTimeout(t) }
}

export type ResultadoMonitor = { lei: string; novos: number; erro?: string; base?: boolean }

// Verifica as leis mais "antigas" primeiro, dentro de um orçamento de tempo.
export async function rodarMonitor(orcamentoMs = 45000, soLei?: string): Promise<ResultadoMonitor[]> {
  const db = supabaseAdmin()
  const inicio = Date.now()
  const { data: leis } = await db.rpc('leis_secas_fontes')
  const fontes: { lei_slug: string; lei_nome: string; fonte_url: string }[] = (leis || []).filter((l: any) => l.fonte_url && (!soLei || l.lei_slug === soLei))
  const { data: estados } = await db.from('monitor_fontes').select('*')
  const est = new Map<string, any>((estados || []).map((e: any) => [e.lei_slug, e]))
  fontes.sort((a, b) => (Date.parse(est.get(a.lei_slug)?.verificado_em || 0) || 0) - (Date.parse(est.get(b.lei_slug)?.verificado_em || 0) || 0))

  const out: ResultadoMonitor[] = []
  for (const f of fontes) {
    if (Date.now() - inicio > orcamentoMs) break
    const anterior = est.get(f.lei_slug)
    try {
      const html = await baixar(f.fonte_url)
      const mapa = extrairAlteradoras(html)
      if (Object.keys(mapa).length === 0) throw new Error('nenhuma anotação encontrada (página mudou de formato?)')
      const base = !anterior || anterior.url !== f.fonte_url || !anterior.alteradoras || Object.keys(anterior.alteradoras).length === 0
      const novos = base ? [] : Object.keys(mapa).filter(a => !(a in anterior.alteradoras))
      if (novos.length) {
        const rascunhos = novos.slice(0, 10).map(ato => ({
          tipo: 'lei', origem: 'monitor', status: 'rascunho', lei_slug: f.lei_slug,
          titulo: `${f.lei_nome.slice(0, 110)} — alteração pela ${ato}`.slice(0, 160),
          entendimento: `O texto oficial passou a citar a ${ato}${mapa[ato].length ? ` nos dispositivos: ${mapa[ato].slice(0, 12).join(', ')}` : ''}. Revise o conteúdo, escreva o entendimento atual e vincule as questões afetadas antes de aprovar.`.slice(0, 1500),
          fonte_nome: 'Planalto — texto compilado', fonte_url: f.fonte_url.startsWith('https://') ? f.fonte_url : null,
          detalhe_monitor: { ato, artigos: mapa[ato] },
        }))
        await db.from('atualizacoes_juridicas').insert(rascunhos)
      }
      await db.from('monitor_fontes').upsert({
        lei_slug: f.lei_slug, url: f.fonte_url, alteradoras: mapa, verificado_em: new Date().toISOString(),
        alterado_em: novos.length ? new Date().toISOString() : anterior?.alterado_em ?? null, erro: null,
      })
      out.push({ lei: f.lei_slug, novos: novos.length, base })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'erro'
      await db.from('monitor_fontes').upsert({
        lei_slug: f.lei_slug, url: f.fonte_url, alteradoras: anterior?.alteradoras ?? {}, verificado_em: new Date().toISOString(),
        alterado_em: anterior?.alterado_em ?? null, erro: msg.slice(0, 200),
      })
      out.push({ lei: f.lei_slug, novos: 0, erro: msg })
    }
  }
  return out
}
