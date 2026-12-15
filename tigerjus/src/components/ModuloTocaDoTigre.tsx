'use client'
// Toca do Tigre — central dos agentes de e-mail do TigerJus (admin).
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { AGENTES_TOCA, TIGRE_CENTRAL, type AgenteToca } from '@/lib/tocaAgentes'

type Envio = {
  id: string; created_at: string; destinatario: string; assunto: string
  tipo: string; agente: string | null; status: 'enviado' | 'erro' | 'ignorado'; erro: string | null
}

const VERDE = '#34d399'
const OURO = '#D4A843'

const STATUS_INFO: Record<AgenteToca['status'], { txt: string; cor: string }> = {
  ativo:     { txt: 'Ativo',     cor: VERDE },
  em_breve:  { txt: 'Em breve',  cor: '#f59e0b' },
  desligado: { txt: 'Desligado', cor: '#6b7280' },
}

function quando(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Porto_Velho', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function Avatar({ src, alt, size, cor }: { src: string; alt: string; size: number; cor: string }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%', padding: 3, flexShrink: 0,
      background: `radial-gradient(circle, ${cor}55, ${cor}11)`,
      boxShadow: `0 0 ${size / 6}px ${cor}66, inset 0 0 0 2px ${cor}`,
    }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={size - 6} height={size - 6} style={{ width: '100%', height: '100%', borderRadius: '50%', display: 'block', objectFit: 'cover' }} />
    </div>
  )
}

export default function ModuloTocaDoTigre() {
  const [envios, setEnvios] = useState<Envio[]>([])
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; txt: string } | null>(null)

  const carregar = async () => {
    setCarregando(true)
    const { data } = await supabase
      .from('email_envios')
      .select('id, created_at, destinatario, assunto, tipo, agente, status, erro')
      .order('created_at', { ascending: false })
      .limit(30)
    setEnvios((data as Envio[]) || [])
    setCarregando(false)
  }
  useEffect(() => { carregar() }, [])

  const enviarTeste = async () => {
    setEnviando(true); setMsg(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/admin/email-teste', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session?.access_token || ''}` },
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setMsg({ ok: false, txt: d.error || 'Falha ao enviar.' })
      else setMsg({ ok: true, txt: `E-mail de teste enviado para ${d.para}. Confira a caixa de entrada (e o spam).` })
    } catch {
      setMsg({ ok: false, txt: 'Erro de conexão.' })
    } finally {
      setEnviando(false)
      carregar()
    }
  }

  const enviados = envios.filter(e => e.status === 'enviado').length
  const erros = envios.filter(e => e.status === 'erro').length
  const ativos = AGENTES_TOCA.filter(a => a.status === 'ativo').length

  return (
    <div>
      {/* ── Cabeçalho na selva ── */}
      <div style={{
        position: 'relative', borderRadius: 18, overflow: 'hidden', marginBottom: 24,
        border: `1px solid ${VERDE}33`,
        background: `linear-gradient(180deg, rgba(5,15,10,.72), rgba(5,10,8,.94)), url(/toca/selva.jpg) center/cover`,
        padding: '28px 24px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <Avatar src={TIGRE_CENTRAL.imagem} alt="Tigre" size={110} cor={OURO} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, color: VERDE, marginBottom: 6 }}>CENTRO DE COMANDO</div>
            <h1 style={{ fontSize: 28, fontWeight: 900, color: '#fff', margin: '0 0 6px' }}>Toca do Tigre</h1>
            <p style={{ fontSize: 13, color: '#b5b5b5', margin: 0, maxWidth: 560 }}>{TIGRE_CENTRAL.missao}</p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {[
              { n: ativos, l: 'agentes ativos', c: VERDE },
              { n: enviados, l: 'enviados (últimos 30)', c: OURO },
              { n: erros, l: 'erros', c: erros ? '#f87171' : '#6b7280' },
            ].map(k => (
              <div key={k.l} style={{ background: 'rgba(0,0,0,.45)', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12, padding: '10px 14px', minWidth: 96 }}>
                <div style={{ fontSize: 22, fontWeight: 900, color: k.c }}>{k.n}</div>
                <div style={{ fontSize: 11, color: '#888' }}>{k.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Teste de envio ── */}
      <div style={{ background: '#1a1a1a', border: '1px solid rgba(212,168,67,.15)', borderRadius: 14, padding: 18, marginBottom: 24, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#fff', marginBottom: 4 }}>✉️ E-mail de teste</div>
          <div style={{ fontSize: 12, color: '#777' }}>Envia um e-mail real pelo Resend para o e-mail do administrador, para conferir se está chegando.</div>
        </div>
        <button onClick={enviarTeste} disabled={enviando} style={{
          background: enviando ? '#555' : OURO, color: '#111', border: 0, borderRadius: 10,
          padding: '11px 20px', fontWeight: 800, fontSize: 13, cursor: enviando ? 'wait' : 'pointer',
        }}>
          {enviando ? 'Enviando…' : 'Enviar e-mail de teste'}
        </button>
        {msg && (
          <div style={{ width: '100%', fontSize: 13, color: msg.ok ? VERDE : '#f87171' }}>{msg.ok ? '✅ ' : '⚠️ '}{msg.txt}</div>
        )}
      </div>

      {/* ── Agentes ── */}
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, color: '#555', marginBottom: 12 }}>AGENTES DA SELVA</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 14, marginBottom: 32 }}>
        {AGENTES_TOCA.map(a => {
          const st = STATUS_INFO[a.status]
          return (
            <div key={a.slug} style={{ background: '#151515', border: `1px solid ${a.status === 'ativo' ? VERDE + '55' : 'rgba(255,255,255,.07)'}`, borderRadius: 14, padding: 16, display: 'flex', gap: 14, alignItems: 'flex-start' }}>
              <Avatar src={a.imagem} alt={a.nome} size={64} cor={a.status === 'desligado' ? '#4b5563' : VERDE} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>{a.emoji} {a.nome}</span>
                  <span style={{ fontSize: 10, fontWeight: 700, color: st.cor, border: `1px solid ${st.cor}66`, borderRadius: 20, padding: '2px 8px', whiteSpace: 'nowrap' }}>● {st.txt}</span>
                </div>
                <div style={{ fontSize: 12, color: '#bbb', lineHeight: 1.45, marginBottom: 6 }}>{a.missao}</div>
                <div style={{ fontSize: 11, color: '#666' }}>⏱ {a.quando}</div>
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Últimos envios ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 2, color: '#555' }}>ÚLTIMOS ENVIOS</div>
        <button onClick={carregar} style={{ background: 'none', border: '1px solid rgba(255,255,255,.1)', color: '#888', borderRadius: 8, padding: '5px 10px', fontSize: 12, cursor: 'pointer' }}>↻ Atualizar</button>
      </div>
      <div style={{ background: '#151515', border: '1px solid rgba(255,255,255,.07)', borderRadius: 14, overflow: 'hidden' }}>
        {carregando ? (
          <div style={{ padding: 20, fontSize: 13, color: '#666' }}>Carregando…</div>
        ) : envios.length === 0 ? (
          <div style={{ padding: 20, fontSize: 13, color: '#666' }}>Nenhum e-mail enviado ainda. Use o botão de teste acima.</div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ color: '#666', textAlign: 'left' }}>
                  {['Quando', 'Agente', 'Para', 'Assunto', 'Status'].map(h => <th key={h} style={{ padding: '10px 14px', fontWeight: 600, borderBottom: '1px solid rgba(255,255,255,.06)' }}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {envios.map(e => (
                  <tr key={e.id} style={{ color: '#ccc' }}>
                    <td style={{ padding: '9px 14px', whiteSpace: 'nowrap', color: '#888' }}>{quando(e.created_at)}</td>
                    <td style={{ padding: '9px 14px' }}>{e.agente || '—'}</td>
                    <td style={{ padding: '9px 14px' }}>{e.destinatario}</td>
                    <td style={{ padding: '9px 14px', maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.assunto}</td>
                    <td style={{ padding: '9px 14px', whiteSpace: 'nowrap', color: e.status === 'enviado' ? VERDE : e.status === 'erro' ? '#f87171' : '#9ca3af' }} title={e.erro || ''}>
                      {e.status === 'enviado' ? '✅ enviado' : e.status === 'erro' ? '⚠️ erro' : '⏸ ignorado'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
