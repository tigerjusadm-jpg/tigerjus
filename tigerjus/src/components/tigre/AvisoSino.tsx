'use client'
// Painel admin: enviar um aviso para o sino de notificações dos alunos.
import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function AvisoSino() {
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [link, setLink] = useState('')
  const [destino, setDestino] = useState('todos')
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; txt: string } | null>(null)
  const inp: React.CSSProperties = { width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: '10px 12px', color: '#fff', fontSize: 13, marginBottom: 8 }

  const enviar = async () => {
    if (!titulo.trim()) { setMsg({ ok: false, txt: 'Informe o título.' }); return }
    if (destino === 'todos' && !window.confirm('Enviar este aviso para TODOS os alunos?')) return
    setEnviando(true); setMsg(null)
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token || ''
      const res = await fetch('/api/admin/notificar', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ titulo, texto, link, destino }) })
      const d = await res.json().catch(() => ({}))
      if (res.ok) { setMsg({ ok: true, txt: `Aviso enviado para ${d.total} aluno(s).` }); setTitulo(''); setTexto(''); setLink('') }
      else setMsg({ ok: false, txt: d.error || 'Falha ao enviar.' })
    } catch { setMsg({ ok: false, txt: 'Erro de conexão.' }) }
    finally { setEnviando(false) }
  }

  return (
    <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(212,168,67,0.25)', borderRadius: 16, padding: 18, marginBottom: 24 }}>
      <div style={{ fontSize: 15, fontWeight: 800, color: '#fff', marginBottom: 4 }}>🔔 Aviso no sino dos alunos</div>
      <p style={{ fontSize: 12, color: '#999', margin: '0 0 12px' }}>Aparece no sino de notificações da plataforma (sem e-mail e sem custo de IA).</p>
      <input style={inp} placeholder="Título (obrigatório)" maxLength={80} value={titulo} onChange={e => setTitulo(e.target.value)} />
      <textarea style={{ ...inp, minHeight: 60, resize: 'vertical' }} placeholder="Texto (opcional)" maxLength={280} value={texto} onChange={e => setTexto(e.target.value)} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input style={{ ...inp, flex: '1 1 200px' }} placeholder="Link (opcional): simulados, quiz… ou https://" value={link} onChange={e => setLink(e.target.value)} />
        <input style={{ ...inp, flex: '1 1 200px' }} placeholder="Destino: todos ou e-mail do aluno" value={destino} onChange={e => setDestino(e.target.value)} />
      </div>
      <button onClick={enviar} disabled={enviando} style={{ background: '#D4A843', color: '#000', border: 'none', borderRadius: 10, padding: '10px 18px', fontWeight: 800, cursor: 'pointer', opacity: enviando ? 0.6 : 1 }}>{enviando ? 'Enviando…' : 'Enviar aviso'}</button>
      {msg && <span style={{ marginLeft: 12, fontSize: 13, color: msg.ok ? '#4caf7d' : '#e8621a' }}>{msg.txt}</span>}
    </div>
  )
}
