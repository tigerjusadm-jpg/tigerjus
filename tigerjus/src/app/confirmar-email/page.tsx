// Para onde vai quem criou a conta a caminho do checkout, não pagou e ainda não confirmou o e-mail.
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { createServerClient } from '@supabase/ssr'
import { supabaseAdmin } from '@/lib/supabase'
import { liberar } from '@/lib/confirmarEmail'
import FaltaUmPasso from './FaltaUmPasso'

export const metadata: Metadata = { title: 'Falta um passo · TigerJus', robots: 'noindex, nofollow' }
export const dynamic = 'force-dynamic'

export default async function ConfirmarEmailPage() {
  const jarra = await cookies()
  const sessao = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => jarra.getAll(), setAll: () => { /* quem renova a sessão é o middleware */ } } })
  const { data: { user } } = await sessao.auth.getUser()
  if (!user) redirect('/login')
  if (!user.app_metadata?.compra_pendente) redirect('/plataforma')

  // Já pagou (ou recebeu um plano): abre a plataforma. O e-mail pode ser confirmado depois.
  const { data: perfil } = await supabaseAdmin().from('profiles').select('plano, role').eq('id', user.id).maybeSingle()
  if (perfil && (perfil.role === 'admin' || (perfil.plano && perfil.plano !== 'gratuito'))) {
    const { error } = await liberar(user.id, { compra_pendente: false })
    if (!error) redirect('/plataforma')
  }

  const destino = String(user.app_metadata?.compra_destino || '')
  return <FaltaUmPasso email={user.email || ''} checkout={destino.startsWith('/checkout?') ? destino : '/checkout?plan=pro'} />
}
