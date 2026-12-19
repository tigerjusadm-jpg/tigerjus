'use client'
// Página de boas-vindas para quem teve o acesso liberado: uma mensagem curta e um botão.
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function LiberadoPage() {
  const [nome, setNome] = useState('')
  const [destino, setDestino] = useState('/login')
  useEffect(() => {
    // Só letras, no máximo 20: o nome vem do link e não pode virar outra mensagem.
    const n = (new URLSearchParams(window.location.search).get('n') || '').trim()
    if (/^[A-Za-zÀ-ÿ]{2,20}$/.test(n)) setNome(n.charAt(0).toUpperCase() + n.slice(1))
    supabase.auth.getSession().then(({ data }) => { if (data.session) setDestino('/plataforma') }).catch(() => {})
  }, [])

  return (
    <main className="lib-pag">
      <div className="lib-caixa">
        <div className="lib-marca"><img src="/app-icon?s=192" alt="" width={40} height={40} /><span>TIGERJUS</span></div>
        <h1>{nome ? `${nome}, seu acesso está liberado.` : 'Seu acesso está liberado.'}</h1>
        <p>Entre com o seu e-mail e a senha que você criou no cadastro.</p>
        <Link href={destino} className="lib-botao">Acessar a plataforma</Link>
        <small>Não lembra a senha? Na tela de login, toque em “Esqueci minha senha”.</small>
      </div>
      <style>{`
        .lib-pag{min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:32px 24px;background:#0b0b0b;color:#f3efe6;font-family:var(--font-body)}
        .lib-caixa{width:100%;max-width:400px}
        .lib-marca{display:flex;align-items:center;gap:12px;margin-bottom:44px}
        .lib-marca img{border-radius:10px;display:block}
        .lib-marca span{font-size:14px;font-weight:700;letter-spacing:3px;color:#c9a55a}
        .lib-pag h1{font-family:var(--font-display);font-size:34px;line-height:1.18;font-weight:700;letter-spacing:-.3px;margin:0 0 14px;color:#f3efe6;text-wrap:balance}
        .lib-pag p{font-size:16px;line-height:1.6;color:#a9a397;margin:0 0 32px}
        .lib-botao{display:block;text-align:center;text-decoration:none;background:#d4a843;color:#17120a;font-size:16px;font-weight:700;padding:17px 24px;border-radius:12px;transition:background .15s}
        .lib-botao:hover{background:#e0b757}
        .lib-botao:focus-visible{outline:2px solid #f3efe6;outline-offset:3px}
        .lib-pag small{display:block;margin-top:20px;font-size:13px;line-height:1.55;color:#8d877c}
      `}</style>
    </main>
  )
}
