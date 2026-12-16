'use client'
import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import InstalarApp from '@/components/tigre/InstalarApp'
import RodapePublico from '@/components/publico/RodapePublico'
import TemaClaroPublico from '@/components/publico/TemaClaroPublico'

// Link do app para compartilhar: tigerjus.com.br/app — mostra como colocar o TigerJus na tela do celular.
export default function PaginaApp() {
  const router = useRouter()
  // Aberto pelo ícone já instalado: vai direto para a plataforma (ou para o login).
  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
    if (!standalone) return
    supabase.auth.getSession().then(({ data }) => router.replace(data.session ? '/plataforma' : '/login')).catch(() => {})
  }, [router])

  return (
    <div className="tj-app-pagina">
      <TemaClaroPublico />
      <main>
        <img src="/app-icon?s=512" alt="Ícone do app TigerJus" width={112} height={112} className="tj-app-logo" />
        <h1>O TigerJus na <span>tela do seu celular</span></h1>
        <p>Instale o app em segundos: o tigre fica na sua tela inicial e abre a plataforma direto, em tela cheia e já logado.</p>
        <InstalarApp variante="card" />
        <Link href="/login" className="tj-app-entrar">Entrar na plataforma →</Link>
      </main>
      <RodapePublico compacto />
    </div>
  )
}
