// TigerCast, só do Elite. O navegador nunca recebe o áudio sem passar por aqui:
// a pasta é fechada e cada questão sai com um endereço que vence sozinho.
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmin, normalizePlano } from './planos'

export interface QuestaoAudio { id: string; materia: string; duracao: number; resposta: number; letra?: string }
export interface Fila { total: number; ouvidas: number; rodada: number; segundo: number; fila: (QuestaoAudio & { url: string })[] }
export const PASTA = 'tigercast'
/** Quantas questões vão de uma vez, para seguir tocando com a tela bloqueada ou sem sinal. */
export const TAMANHO_DA_FILA = 6
export const VALE_SEGUNDOS = 2 * 60 * 60

export async function podeOuvir(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await db.from('profiles').select('plano, role').eq('id', userId).maybeSingle()
  if (error) throw new Error('tigercast: perfil não consultado')
  return !!data && (isAdmin(data.role) || normalizePlano(data.plano) === 'elite')
}

/** A letra certa vem sempre do banco de questões, para a tela nunca discordar do site. Chave: exame-número. */
export async function letrasCertas(db: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  const pares = ids.map(i => i.split('-').map(Number))
  const { data, error } = await db.from('questoes_oab').select('numero_questao, resposta_correta, provas_oab!inner(numero_exame)')
    .in('numero_questao', [...new Set(pares.map(p => p[1]))]).in('provas_oab.numero_exame', [...new Set(pares.map(p => p[0]))])
  if (error) throw new Error('tigercast: gabarito não consultado')
  return new Map((data as any[]).map(q => [`${[q.provas_oab].flat()[0]?.numero_exame}-${q.numero_questao}`, String(q.resposta_correta || '').trim().toUpperCase()]))
}

export async function proximas(db: SupabaseClient, userId: string): Promise<Fila> {
  const { data, error } = await db.rpc('tigercast_fila', { p_user: userId, p_n: TAMANHO_DA_FILA })
  if (error || !data) throw new Error('tigercast: fila não consultada')
  if (!data.fila.length) return data
  // sem a letra, a tela só diz "Ouça a resposta": o áudio não para por isso
  const letras = await letrasCertas(db, (data.fila as QuestaoAudio[]).map(q => q.id)).catch(e => { console.error(e); return new Map<string, string>() })
  const fila = await Promise.all((data.fila as QuestaoAudio[]).map(async q => {
    const r = await db.storage.from(PASTA).createSignedUrl(`${q.id}.m4a`, VALE_SEGUNDOS)
    if (r.error || !r.data?.signedUrl) throw new Error('tigercast: endereço não criado')
    return { ...q, letra: letras.get(q.id), url: r.data.signedUrl }
  }))
  return { ...data, fila }
}

/** Confere o que o navegador mandou. Devolve null se não fizer sentido. */
export function marcaValida(b: any): { questao: string; segundo: number; terminou: boolean } | null {
  if (typeof b?.questao !== 'string' || !/^\d{1,3}-\d{1,3}$/.test(b.questao)) return null
  if (b.terminou === true) return { questao: b.questao, segundo: 0, terminou: true }
  if (typeof b.segundo !== 'number' || !(b.segundo >= 0 && b.segundo < 1e6)) return null
  return { questao: b.questao, segundo: b.segundo, terminou: false }
}

export async function marcar(db: SupabaseClient, userId: string, m: { questao: string; segundo: number; terminou: boolean }): Promise<boolean> {
  const { data, error } = await db.rpc('tigercast_marcar', { p_user: userId, p_questao: m.questao, p_segundo: m.segundo, p_terminou: m.terminou })
  if (error) throw new Error('tigercast: ' + error.message)
  return data === true
}
