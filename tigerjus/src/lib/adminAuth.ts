// Confere, no servidor, se quem chamou a rota é admin do TigerJus.
// Mesmo padrão das rotas /api/admin/*: token do Supabase no header
// Authorization, e o papel 'admin' lido do banco (nunca do frontend).

import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { supabaseAdmin } from '@/lib/supabase'

export type AdminOk = { ok: true; userId: string; email: string | null }
export type AdminErro = { ok: false; status: number; erro: string }

export async function exigirAdmin(req: NextRequest): Promise<AdminOk | AdminErro> {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '').trim()
  if (!token) return { ok: false, status: 401, erro: 'Não autenticado' }

  const authClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: { user }, error } = await authClient.auth.getUser()
  if (error || !user) return { ok: false, status: 401, erro: 'Sessão inválida' }

  const { data: perfil } = await supabaseAdmin().from('profiles').select('role, email').eq('id', user.id).single()
  if (perfil?.role !== 'admin') return { ok: false, status: 403, erro: 'Acesso negado: você não é admin.' }

  return { ok: true, userId: user.id, email: perfil?.email ?? user.email ?? null }
}
