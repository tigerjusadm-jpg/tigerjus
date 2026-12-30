// Simulado em áudio, só do Elite. O navegador nunca recebe o áudio sem passar por aqui:
// a pasta é fechada e cada parte sai com um endereço que vence sozinho.
import type { SupabaseClient } from '@supabase/supabase-js'
import partes from '../data/simuladoAudio.json' with { type: 'json' }
import { isAdmin, normalizePlano } from './planos'

export interface ParteAudio { simulado: number; bloco: number; duracao: number; marcas: { q: number; inicio: number; resposta: number }[] }
export const PARTES = partes as ParteAudio[]
export const PASTA = 'simulado-audio'
export const VALE_SEGUNDOS = 2 * 60 * 60

export const arquivoDaParte = (p: ParteAudio) => `simulado-${p.simulado}/parte-${p.bloco}.m4a`

export async function podeOuvir(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await db.from('profiles').select('plano, role').eq('id', userId).maybeSingle()
  if (error) throw new Error('simulado-audio: perfil não consultado')
  return !!data && (isAdmin(data.role) || normalizePlano(data.plano) === 'elite')
}

export async function ondeParou(db: SupabaseClient, userId: string, simulado: number) {
  const { data, error } = await db.from('simulado_audio_progresso').select('bloco, segundo').eq('user_id', userId).eq('simulado', simulado).maybeSingle()
  if (error) throw new Error('simulado-audio: ' + error.message)
  return data ? { bloco: Number(data.bloco), segundo: Number(data.segundo) } : null
}

/** Confere a posição enviada contra as partes que existem. Devolve null se não fizer sentido. */
export function posicaoValida(lista: ParteAudio[], b: any): { simulado: number; bloco: number; segundo: number } | null {
  if (typeof b?.segundo !== 'number' || !Number.isFinite(b.segundo) || b.segundo < 0) return null
  const p = lista.find(x => x.simulado === b.simulado && x.bloco === b.bloco)
  return p ? { simulado: p.simulado, bloco: p.bloco, segundo: Math.min(Math.round(b.segundo * 10) / 10, p.duracao) } : null
}

export async function guardarPosicao(db: SupabaseClient, userId: string, p: { simulado: number; bloco: number; segundo: number }) {
  const { error } = await db.from('simulado_audio_progresso').upsert({ user_id: userId, ...p, em: new Date().toISOString() }, { onConflict: 'user_id,simulado' })
  if (error) throw new Error('simulado-audio: ' + error.message)
}

export async function enderecoDaParte(db: SupabaseClient, p: ParteAudio): Promise<string> {
  const { data, error } = await db.storage.from(PASTA).createSignedUrl(arquivoDaParte(p), VALE_SEGUNDOS)
  if (error || !data?.signedUrl) throw new Error('simulado-audio: endereço não criado')
  return data.signedUrl
}
