// Confere se o comentário de cada questão fala da própria questão, e troca um comentário errado por vez.
// Nasceu em 30/12/2026: a questão 24 do 42º Exame mostrava o comentário de outra.
import { supabaseAdmin } from './supabase'

type Linha = { id: string; numero_questao: number; disciplina: string; enunciado: string; opcao_a: string; opcao_b: string; opcao_c: string; opcao_d: string; resposta_correta: string; comentario: string | null; status: string | null; provas_oab: { numero_exame: number } | null }

const raizes = (s: string) => new Set((s.toLowerCase().match(/[a-zà-ú]{5,}/g) || []).map(p => p.slice(0, 6)))

/** Parte das palavras do comentário (ou do enunciado, o menor) que aparece nos dois. Perto de zero: assunto diferente. */
export function semelhanca(questao: string, comentario: string): number {
  const a = raizes(questao), b = raizes(comentario)
  let n = 0
  b.forEach(p => { if (a.has(p)) n++ })
  return n / Math.max(1, Math.min(a.size, b.size))
}

/** A letra que o comentário diz ser a certa, quando diz. */
export const letraDoComentario = (c: string) => /gabarito(?: oficial)?\s*:\s*(?:alternativa |letra )?([A-D])\b/i.exec(c)?.[1]?.toUpperCase() || null

export async function conferirComentarios(quantas = 40) {
  const db = supabaseAdmin(), linhas: Linha[] = []
  for (let de = 0; ; de += 500) {
    const { data, error } = await db.from('questoes_oab')
      .select('id, numero_questao, disciplina, enunciado, opcao_a, opcao_b, opcao_c, opcao_d, resposta_correta, comentario, status, provas_oab(numero_exame)').order('id').range(de, de + 499)
    if (error) throw new Error(error.message)
    linhas.push(...(data as unknown as Linha[]))
    if ((data || []).length < 500) break
  }
  const vistos = new Map<string, number>()
  linhas.forEach(l => { const c = (l.comentario || '').trim(); if (c) vistos.set(c, (vistos.get(c) || 0) + 1) })
  const lista = linhas.map(l => {
    const c = (l.comentario || '').trim(), letra = letraDoComentario(c)
    return { exame: l.provas_oab?.numero_exame ?? null, numero: l.numero_questao, disciplina: l.disciplina, status: l.status, certa: l.resposta_correta,
      semelhanca: Math.round(semelhanca([l.enunciado, l.opcao_a, l.opcao_b, l.opcao_c, l.opcao_d].join(' '), c) * 100) / 100,
      semComentario: !c, outraLetra: !!letra && letra !== String(l.resposta_correta || '').trim().toUpperCase(), repetido: (vistos.get(c) || 0) > 1,
      enunciado: String(l.enunciado || '').slice(0, 450), comentario: c.slice(0, 350) }
  })
  const n = Math.min(80, Math.max(1, Number(quantas) || 40))
  const comTexto = lista.filter(l => !l.semComentario)
  const marca = (l: typeof lista[number]) => `${l.exame}/${l.numero}`
  return { total: lista.length, semComentario: lista.filter(l => l.semComentario).map(marca), outraLetra: comTexto.filter(l => l.outraLetra).map(marca), repetidos: comTexto.filter(l => l.repetido).map(marca),
    menores: [...comTexto].sort((a, b) => a.semelhanca - b.semelhanca).slice(0, n) }
}

/** Troca o comentário de uma questão só, e só se o atual começar como o esperado. Devolve o antigo, para poder voltar. */
export async function corrigirComentario(p: { exame?: unknown; numero?: unknown; comeca?: unknown; novo?: unknown }) {
  const exame = Number(p.exame), numero = Number(p.numero), comeca = String(p.comeca || ''), novo = String(p.novo || '').trim()
  if (!(exame > 0) || !(numero > 0) || comeca.length < 20 || novo.length < 80 || novo.length > 6000) return null
  const db = supabaseAdmin()
  const { data, error } = await db.from('questoes_oab').select('id, resposta_correta, comentario, provas_oab!inner(numero_exame)').eq('numero_questao', numero).eq('provas_oab.numero_exame', exame)
  if (error) throw new Error(error.message)
  const q = (data || []).filter(l => String(l.comentario || '').trim().startsWith(comeca))
  if (q.length !== 1) return { ok: false, achadas: (data || []).length, combinam: q.length }
  if (letraDoComentario(novo) !== String(q[0].resposta_correta || '').trim().toUpperCase()) return { ok: false, motivo: 'a letra do comentário novo não é a do gabarito' }
  const { data: feito, error: e2 } = await db.from('questoes_oab').update({ comentario: novo }).eq('id', q[0].id).select('comentario')
  if (e2) throw new Error(e2.message)
  return { ok: feito?.length === 1 && feito[0].comentario === novo, antes: q[0].comentario }
}
