'use client'
// Quem toca no cartão do WhatsApp vai direto para o login (ou para a plataforma, se já estiver logado).
import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

export default function LiberadoPage() {
  const router = useRouter()
  useEffect(() => {
    supabase.auth.getSession()
      .then(({ data }) => router.replace(data.session ? '/plataforma' : '/login'))
      .catch(() => router.replace('/login'))
  }, [router])
  return (
    <div style={{ minHeight: '100vh', background: 'var(--deep-black)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 24, padding: 24, textAlign: 'center' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 900 }}>Seu acesso está <span style={{ color: 'var(--gold)' }}>liberado</span></h1>
      <Link href="/login" className="btn-primary" style={{ textDecoration: 'none', padding: '16px 36px', fontSize: 15 }}>ENTRAR AGORA</Link>
    </div>
  )
}
