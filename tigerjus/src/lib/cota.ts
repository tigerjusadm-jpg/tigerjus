// Cota de questões por plano — regra única, usada pelo servidor (decisão do Jomar, 19/12/2026).
//   Grátis  15 no total, não renova.
//   Start   50 · Pro 100: quem PAGA tem por dia (renova à meia-noite de Brasília);
//           quem ganhou de cortesia tem no total, não renova.
//   Elite, sócio e admin: sem limite.
import type { SupabaseClient } from '@supabase/supabase-js'
import { getLimites, isAdmin, normalizePlano, type Plano } from './planos'

export type ModoCota = 'livre' | 'dia' | 'total'
export interface Cota { plano: Plano; modo: ModoCota; limite: number | null; usadas: number; restantes: number | null }

export async function regraDoAluno(db: SupabaseClient, userId: string): Promise<{ plano: Plano; modo: ModoCota; limite: number }> {
  const { data: prof, error } = await db.from('profiles').select('plano, role').eq('id', userId).maybeSingle()
  if (error || !prof) throw new Error('cota: perfil não encontrado')
  const plano = normalizePlano(prof.plano)
  const limite = getLimites(plano).questoes
  if (isAdmin(prof.role) || !Number.isFinite(limite)) return { plano, modo: 'livre', limite: Infinity }
  if (plano === 'gratuito') return { plano, modo: 'total', limite }
  const { data: pago, error: e2 } = await db.from('assinaturas').select('id')
    .eq('user_id', userId).eq('status', 'ativo').gt('valor', 0).gt('fim', new Date().toISOString()).limit(1)
  if (e2) throw new Error('cota: falha ao consultar assinatura')
  return { plano, modo: pago?.length ? 'dia' : 'total', limite }
}

export async function cotaDoAluno(db: SupabaseClient, userId: string): Promise<Cota> {
  const r = await regraDoAluno(db, userId)
  if (r.modo === 'livre') return { plano: r.plano, modo: 'livre', limite: null, usadas: 0, restantes: null }
  const { data, error } = await db.rpc('questoes_usadas_qtd', { p_user: userId, p_modo: r.modo })
  if (error) throw new Error('cota: ' + error.message)
  const usadas = Number(data) || 0
  return { plano: r.plano, modo: r.modo, limite: r.limite, usadas, restantes: Math.max(0, r.limite - usadas) }
}
