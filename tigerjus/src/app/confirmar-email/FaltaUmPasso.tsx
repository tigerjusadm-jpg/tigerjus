'use client'
import { useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

export default function FaltaUmPasso({ email, checkout }: { email: string; checkout: string }) {
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState('')

  const reenviar = async () => {
    setEnviando(true); setMsg('')
    const res = await fetch('/api/auth/confirmar-email', { method: 'POST' }).catch(() => null)
    setEnviando(false)
    setMsg(res?.ok ? 'Enviamos um novo link. Olhe também o Spam e o Lixo Eletrônico.'
      : res?.status === 429 ? 'Já enviamos há pouco. Olhe o Spam ou tente de novo mais tarde.'
      : 'Não foi possível enviar agora. Tente de novo em um minuto.')
  }
  const sair = async () => { await supabase.auth.signOut(); window.location.href = '/login' }

  return (
    <div className="tj-auth" style={{minHeight:'100vh',background:'var(--deep-black)',display:'flex',alignItems:'center',justifyContent:'center',padding:24}}>
      <div style={{width:'100%',maxWidth:440,background:'var(--gray)',border:'1px solid rgba(212,168,67,0.15)',borderRadius:24,padding:32,textAlign:'center'}}>
        <h1 style={{fontFamily:'var(--font-display)',fontSize:26,fontWeight:900,marginBottom:10}}>Falta um passo</h1>
        <p style={{fontSize:14,color:'var(--text-muted)',lineHeight:1.6,marginBottom:24}}>
          Conclua o pagamento para liberar o plano. Se preferir começar no gratuito, confirme o e-mail <strong style={{color:'var(--gold)',wordBreak:'break-word'}}>{email}</strong> pelo link que enviamos.
        </p>
        <Link href={checkout} className="btn-primary" style={{display:'block',width:'100%',textAlign:'center',padding:16,fontSize:15,marginBottom:12,textDecoration:'none',boxSizing:'border-box'}}>IR PARA O PAGAMENTO</Link>
        <button type="button" className="btn-secondary" onClick={reenviar} disabled={enviando} style={{width:'100%',padding:14,fontSize:14,opacity:enviando?0.6:1}}>
          {enviando ? 'Enviando...' : 'Reenviar e-mail de confirmação'}
        </button>
        {msg && <p role="status" style={{fontSize:13,color:'var(--gold)',marginTop:14,lineHeight:1.5}}>{msg}</p>}
        <p style={{fontSize:12,color:'var(--text-muted)',marginTop:18,lineHeight:1.6}}>Já confirmou ou pagou? <a href="/plataforma" style={{color:'var(--gold)'}}>Atualizar</a></p>
        <button type="button" onClick={sair} style={{background:'none',border:'none',color:'var(--text-muted)',fontSize:12,cursor:'pointer',padding:8}}>Sair desta conta</button>
      </div>
    </div>
  )
}
