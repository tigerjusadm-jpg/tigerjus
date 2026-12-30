'use client'
// Leads do Desafio OAB: quem deixou o contato no fim do Desafio, com exportação em CSV.
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import { supabase } from '@/lib/supabase'
import { csvDosLeads, dataHora, mascaraCelular, type LeadPainel } from '@/lib/leadCampos'

const th: CSSProperties = { textAlign: 'left', padding: '12px 14px', fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: '#888', whiteSpace: 'nowrap' }
const td: CSSProperties = { padding: '12px 14px', fontSize: 13, color: '#ccc', borderTop: '1px solid rgba(255,255,255,0.06)', whiteSpace: 'nowrap' }
const POR_VEZ = 100

export default function ModuloLeads() {
  const [leads, setLeads] = useState<LeadPainel[] | null>(null)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [mostrar, setMostrar] = useState(POR_VEZ)

  const carregar = useCallback(async () => {
    setErro('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const r = await fetch('/api/admin/leads', { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error)
      setLeads(j.leads)
    } catch (e) { setErro(e instanceof Error && e.message ? e.message : 'Não deu para ler os leads agora.') }
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const b = busca.trim().toLowerCase(), n = b.replace(/\D/g, '')
  const lista = (leads || []).filter(l => !b || `${l.nome} ${l.email} ${l.origem}`.toLowerCase().includes(b) || (n.length > 2 && l.whatsapp?.includes(n)))
  const exportar = () => {
    const url = URL.createObjectURL(new Blob([csvDosLeads(lista)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `leads-desafio-${new Date().toLocaleDateString('en-CA')}.csv`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, margin: '0 0 4px', color: '#fff' }}>Leads do Desafio OAB</h1>
          <p style={{ fontSize: 13, color: '#888', margin: 0 }}>{leads ? `${leads.length} ${leads.length === 1 ? 'pessoa deixou' : 'pessoas deixaram'} o contato` : erro ? '' : 'Carregando...'}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input value={busca} onChange={e => { setBusca(e.target.value); setMostrar(POR_VEZ) }} placeholder="Buscar" aria-label="Buscar nos leads"
            style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: '10px 14px', color: '#fff', fontSize: 14, minWidth: 180 }} />
          <button onClick={exportar} disabled={!lista.length}
            style={{ background: '#D4A843', color: '#111', border: 0, borderRadius: 10, padding: '10px 18px', fontWeight: 800, fontSize: 14, cursor: lista.length ? 'pointer' : 'default', opacity: lista.length ? 1 : .5 }}>Exportar CSV</button>
        </div>
      </div>
      {erro && <p role="alert" style={{ color: '#F87171', fontSize: 14 }}>{erro} <button onClick={carregar} style={{ background: 'none', border: 0, color: '#D4A843', cursor: 'pointer', fontSize: 14, textDecoration: 'underline' }}>Tentar de novo</button></p>}
      {leads && (
        <div style={{ background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 14, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr>{['Nome', 'E-mail', 'WhatsApp', 'Nota', 'Origem', 'Data'].map(t => <th key={t} style={th}>{t}</th>)}</tr></thead>
            <tbody>
              {lista.slice(0, mostrar).map(l => (
                <tr key={l.id}>
                  <td style={{ ...td, color: '#fff', fontWeight: 600 }}>{l.nome}{l.saiu_em && <span title="Não enviar e-mail nem WhatsApp" style={{ marginLeft: 8, fontSize: 11, color: '#F87171', background: 'rgba(248,113,113,0.12)', borderRadius: 6, padding: '2px 7px' }}>Saiu da lista</span>}{!l.aceite_em && !l.saiu_em && <span title="Recebe só o resultado. Não enviar ofertas" style={{ marginLeft: 8, fontSize: 11, color: '#bbb', background: 'rgba(255,255,255,0.08)', borderRadius: 6, padding: '2px 7px' }}>Não aceitou ofertas</span>}</td>
                  <td style={td}>{l.email}</td>
                  <td style={td}>{l.whatsapp ? mascaraCelular(l.whatsapp) : '—'}</td>
                  <td style={{ ...td, color: '#D4A843', fontWeight: 700 }}>{l.acertos} de {l.total}</td>
                  <td style={td}>{l.origem}</td>
                  <td style={td}>{dataHora(l.atualizado_em)}</td>
                </tr>
              ))}
              {!lista.length && <tr><td colSpan={6} style={{ ...td, textAlign: 'center', padding: 32, color: '#888' }}>{busca ? 'Nenhum lead com essa busca.' : 'Nenhum lead ainda.'}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {lista.length > mostrar && <button onClick={() => setMostrar(mostrar + POR_VEZ)} style={{ marginTop: 14, background: 'none', border: '1px solid rgba(212,168,67,0.4)', borderRadius: 10, color: '#D4A843', padding: '10px 18px', cursor: 'pointer', fontSize: 14 }}>Mostrar mais</button>}
    </div>
  )
}
