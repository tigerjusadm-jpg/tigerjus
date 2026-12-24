import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import { supabaseAdmin } from '@/lib/supabase'

export const metadata: Metadata = {
  title: 'TigerJus Control Center',
  description: 'Painel administrativo TigerJus',
  robots: 'noindex, nofollow',
}

// Nunca guardar em cache: a permissão é conferida a cada abertura.
export const dynamic = 'force-dynamic'

// Trava no SERVIDOR: o painel só é montado para quem tem papel 'admin' no banco.
// Quem não é admin nem recebe a tela (antes a conferência era só no navegador).
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const jarra = await cookies()
  const sessao = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => jarra.getAll(), setAll: () => { /* quem renova a sessão é o middleware */ } } }
  )
  const { data: { user } } = await sessao.auth.getUser()
  if (!user) redirect('/login')

  const { data: perfil } = await supabaseAdmin().from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (perfil?.role !== 'admin') redirect('/plataforma')

  return <>{children}</>
}
