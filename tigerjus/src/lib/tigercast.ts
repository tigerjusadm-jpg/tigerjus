// TigerCast, só do Elite. O navegador nunca recebe o áudio sem passar por aqui:
// a pasta é fechada e cada questão sai com um endereço que vence sozinho.
import type { SupabaseClient } from '@supabase/supabase-js'
import { isAdmin, normalizePlano } from './planos'

export interface QuestaoAudio { id: string; materia: string; duracao: number; resposta: number }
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

export async function proximas(db: SupabaseClient, userId: string): Promise<Fila> {
  const { data, error } = await db.rpc('tigercast_fila', { p_user: userId, p_n: TAMANHO_DA_FILA })
  if (error || !data) throw new Error('tigercast: fila não consultada')
  const fila = await Promise.all((data.fila as QuestaoAudio[]).map(async q => {
    const r = await db.storage.from(PASTA).createSignedUrl(`${q.id}.m4a`, VALE_SEGUNDOS)
    if (r.error || !r.data?.signedUrl) throw new Error('tigercast: endereço não criado')
    return { ...q, url: r.data.signedUrl }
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
