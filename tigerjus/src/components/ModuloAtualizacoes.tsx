'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

// Admin — Motor de Atualização Jurídica.
// Rascunhos (manuais ou do monitor diário das leis) → revisão → aprovação → tarja abaixo da resposta das questões vinculadas.
type Item = { id: string; tipo: string; titulo: string; entendimento: string; fonte_nome: string | null; fonte_url: string | null; disciplina: string | null; vigencia: string | null; status: string; origem: string; questoes: number; criado_em: string; aprovado_em: string | null; detalhe_monitor?: any }
type Q = { id: string; numero?: number; exame?: number; disciplina?: string; tema?: string; trecho: string }

const TIPOS = [['lei', 'Lei alterada'], ['sumula', 'Súmula'], ['jurisprudencia', 'Jurisprudência'], ['tese', 'Tese fixada'], ['outro', 'Outro']]
const VAZIO = { id: '', tipo: 'jurisprudencia', titulo: '', entendimento: '', fonte_nome: '', fonte_url: '', disciplina: '', vigencia: '' }
const card: React.CSSProperties = { background: '#0d0f12', border: '1px solid rgba(212,168,67,0.18)', borderRadius: 12, padding: 16 }
const inp: React.CSSProperties = { width: '100%', background: '#08090b', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, color: '#eee', padding: '9px 11px', fontSize: 13, fontFamily: 'inherit' }
const btn = (cor = '#D4A843'): React.CSSProperties => ({ background: cor === '#D4A843' ? 'linear-gradient(180deg,#F5B921,#D4A843)' : 'transparent', color: cor === '#D4A843' ? '#111' : cor, border: `1px solid ${cor}`, borderRadius: 8, padding: '7px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' })
const dt = (s?: string | null) => s ? new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('pt-BR') : '—'

async function api(corpo: any) {
  const { data: { session } } = await supabase.auth.getSession()
  const r = await fetch('/api/admin/atualizacoes', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify(corpo) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || 'Erro')
  return d
}

export default function ModuloAtualizacoes({ adminId }: { adminId?: string }) {
  const [aba, setAba] = useState<'rascunho' | 'aprovado' | 'arquivado' | 'monitor'>('rascunho')
  const [itens, setItens] = useState<Item[]>([])
  const [msg, setMsg] = useState('')
  const [form, setForm] = useState<any>(null)
  const [vinc, setVinc] = useState<Q[]>([])
  const [busca, setBusca] = useState({ texto: '', disciplina: '', exame: '' })
  const [achadas, setAchadas] = useState<Q[]>([])
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [fontes, setFontes] = useState<any[]>([])
  const [ocupado, setOcupado] = useState(false)

  const carregar = async () => { try { setItens((await api({ acao: 'listar' })).itens) } catch (e: any) { setMsg(e.message) } }
  const carregarMonitor = async () => { try { setFontes((await api({ acao: 'monitor_status' })).fontes) } catch (e: any) { setMsg(e.message) } }
  useEffect(() => { carregar() }, [])
  useEffect(() => { if (aba === 'monitor') carregarMonitor() }, [aba])

  const abrir = async (it?: Item) => {
    setMsg(''); setAchadas([]); setMarcadas(new Set())
    setForm(it ? { ...VAZIO, ...Object.fromEntries(Object.entries(it).map(([k, v]) => [k, v ?? ''])) } : { ...VAZIO })
    setVinc(it ? (await api({ acao: 'vinculadas', id: it.id }).catch(() => ({ questoes: [] }))).questoes : [])
  }

  const salvar = async () => {
    setOcupado(true); setMsg('')
    try { const d = await api({ acao: 'salvar', ...form, id: form.id || undefined }); setForm({ ...form, id: d.item.id, status: d.item.status }); setMsg('Salvo.'); carregar() }
    catch (e: any) { setMsg(e.message) } finally { setOcupado(false) }
  }
  const mudarStatus = async (acao: 'aprovar' | 'arquivar' | 'reabrir', avisar = false) => {
    if (!form?.id) return
    if (acao === 'aprovar' && !vinc.length && !confirm('Nenhuma questão vinculada: a atualização vai aparecer só em Novidades jurídicas. Aprovar mesmo assim?')) return
    setOcupado(true); setMsg('')
    try { const d = await api({ acao, id: form.id, avisar }); setForm({ ...form, status: d.item.status }); setMsg(acao === 'aprovar' ? `Aprovada.${avisar ? ` Aviso enviado a ${d.avisados} alunos.` : ''}` : 'Status alterado.'); carregar() }
    catch (e: any) { setMsg(e.message) } finally { setOcupado(false) }
  }
  const buscar = async () => {
    setOcupado(true); setMsg('')
    try { setAchadas((await api({ acao: 'buscar_questoes', ...busca })).questoes); setMarcadas(new Set()) }
    catch (e: any) { setMsg(e.message) } finally { setOcupado(false) }
  }
  const vincular = async () => {
    if (!form?.id) { setMsg('Salve a atualização antes de vincular questões.'); return }
    const ids = [...marcadas]; if (!ids.length) return
    setOcupado(true)
    try { await api({ acao: 'vincular', id: form.id, questao_ids: ids }); setVinc((await api({ acao: 'vinculadas', id: form.id })).questoes); setMarcadas(new Set()); carregar() }
    catch (e: any) { setMsg(e.message) } finally { setOcupado(false) }
  }
  const desvincular = async (qid: string) => {
    try { await api({ acao: 'desvincular', id: form.id, questao_id: qid }); setVinc(v => v.filter(q => q.id !== qid)); carregar() } catch (e: any) { setMsg(e.message) }
  }
  const rodarMonitor = async () => {
    setOcupado(true); setMsg('Conferindo as leis… (até 1 minuto)')
    try { const d = await api({ acao: 'monitor_rodar' }); const novos = d.resultados.reduce((a: number, r: any) => a + r.novos, 0); setMsg(`${d.resultados.length} leis conferidas · ${novos} novo(s) rascunho(s).`); carregarMonitor(); carregar() }
    catch (e: any) { setMsg(e.message) } finally { setOcupado(false) }
  }

  const lista = itens.filter(i => i.status === aba)
  const QLinha = ({ q, acao }: { q: Q; acao: React.ReactNode }) => (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
      {acao}
      <div style={{ fontSize: 12, color: '#bbb', lineHeight: 1.5 }}>
        <b style={{ color: '#D4A843' }}>{q.exame ? `${q.exame}º exame` : ''}{q.numero ? ` · Q${q.numero}` : ''}</b> · {q.disciplina}{q.tema ? ` · ${q.tema}` : ''}<br />{q.trecho}…
      </div>
    </div>
  )

  return (
    <div style={{ display: 'grid', gap: 16, color: '#eee' }}>
      <div>
        <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>⚖️ Atualizações jurídicas</h2>
        <p style={{ fontSize: 12.5, color: '#888', margin: '6px 0 0', lineHeight: 1.6 }}>A questão e o gabarito da FGV nunca mudam. Uma atualização aprovada aparece como tarja abaixo da resposta das questões vinculadas e na página Novidades jurídicas. O monitor confere as leis da Lei Seca todo dia e cria rascunhos quando o Planalto registra uma alteração nova.</p>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {([['rascunho', 'Para revisar'], ['aprovado', 'Aprovadas'], ['arquivado', 'Arquivadas'], ['monitor', 'Monitor das leis']] as const).map(([k, l]) => (
          <button key={k} onClick={() => { setAba(k); setForm(null) }} style={{ ...btn(aba === k ? '#D4A843' : '#888'), ...(aba === k ? {} : { background: 'transparent' }) }}>
            {l}{k !== 'monitor' ? ` (${itens.filter(i => i.status === k).length})` : ''}
          </button>
        ))}
        <button onClick={() => abrir()} style={{ ...btn('#38BDF8'), marginLeft: 'auto' }}>+ Nova atualização</button>
      </div>
      {msg && <div style={{ fontSize: 12.5, color: '#7DD3FC' }}>{msg}</div>}

      {form ? (
        <div style={{ ...card, display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <b>{form.id ? 'Editar atualização' : 'Nova atualização'}{form.status ? ` · ${form.status}` : ''}{form.origem === 'monitor' ? ' · criada pelo monitor' : ''}</b>
            <button onClick={() => setForm(null)} style={btn('#888')}>Fechar</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
            <label style={{ fontSize: 11, color: '#999' }}>Tipo<select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} style={inp}>{TIPOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <label style={{ fontSize: 11, color: '#999' }}>Disciplina<input value={form.disciplina} onChange={e => setForm({ ...form, disciplina: e.target.value })} style={inp} placeholder="Ex.: Direito Civil" /></label>
            <label style={{ fontSize: 11, color: '#999' }}>Data da mudança<input type="date" value={form.vigencia} onChange={e => setForm({ ...form, vigencia: e.target.value })} style={inp} /></label>
          </div>
          <label style={{ fontSize: 11, color: '#999' }}>Título (o que mudou)<input value={form.titulo} maxLength={160} onChange={e => setForm({ ...form, titulo: e.target.value })} style={inp} placeholder="Ex.: STJ cancela a Súmula X e passa a entender…" /></label>
          <label style={{ fontSize: 11, color: '#999' }}>Entendimento atual (aparece para o aluno)<textarea value={form.entendimento} maxLength={1500} rows={5} onChange={e => setForm({ ...form, entendimento: e.target.value })} style={{ ...inp, resize: 'vertical' }} placeholder="Essa jurisprudência mudou. O entendimento agora é…" /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 10 }}>
            <label style={{ fontSize: 11, color: '#999' }}>Nome da fonte<input value={form.fonte_nome} onChange={e => setForm({ ...form, fonte_nome: e.target.value })} style={inp} placeholder="Ex.: STJ — Informativo 820" /></label>
            <label style={{ fontSize: 11, color: '#999' }}>Link oficial (https://)<input value={form.fonte_url} onChange={e => setForm({ ...form, fonte_url: e.target.value })} style={inp} placeholder="https://" /></label>
          </div>
          {form.detalhe_monitor?.artigos?.length > 0 && <div style={{ fontSize: 12, color: '#bbb' }}>Dispositivos citados pelo Planalto: {form.detalhe_monitor.artigos.join(', ')}. Depois de revisar, reimporte a lei em Lei Seca para atualizar o texto.</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button disabled={ocupado} onClick={salvar} style={btn()}>Salvar</button>
            {form.id && form.status !== 'aprovado' && <>
              <button disabled={ocupado} onClick={() => mudarStatus('aprovar', true)} style={btn('#34d399')}>Aprovar e avisar no sino</button>
              <button disabled={ocupado} onClick={() => mudarStatus('aprovar', false)} style={btn('#34d399')}>Aprovar sem aviso</button>
            </>}
            {form.id && form.status !== 'arquivado' && <button disabled={ocupado} onClick={() => mudarStatus('arquivar')} style={btn('#f87171')}>Arquivar</button>}
            {form.id && form.status !== 'rascunho' && <button disabled={ocupado} onClick={() => mudarStatus('reabrir')} style={btn('#888')}>Voltar para revisão</button>}
          </div>

          <div style={{ borderTop: '1px solid rgba(212,168,67,0.18)', paddingTop: 12 }}>
            <b style={{ fontSize: 13 }}>Questões vinculadas ({vinc.length})</b>
            {vinc.map(q => <QLinha key={q.id} q={q} acao={<button onClick={() => desvincular(q.id)} style={btn('#f87171')}>Tirar</button>} />)}
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr .7fr auto', gap: 8, marginTop: 10 }}>
              <input value={busca.texto} onChange={e => setBusca({ ...busca, texto: e.target.value })} onKeyDown={e => e.key === 'Enter' && buscar()} style={inp} placeholder="Termo (enunciado, comentário ou tema)" />
              <input value={busca.disciplina} onChange={e => setBusca({ ...busca, disciplina: e.target.value })} style={inp} placeholder="Disciplina" />
              <input value={busca.exame} onChange={e => setBusca({ ...busca, exame: e.target.value.replace(/\D/g, '') })} style={inp} placeholder="Exame nº" />
              <button disabled={ocupado} onClick={buscar} style={btn()}>Buscar</button>
            </div>
            {achadas.length > 0 && <div style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#999' }}>
                <span>{achadas.length} questões encontradas · {marcadas.size} marcadas</span>
                <button disabled={ocupado || !marcadas.size} onClick={vincular} style={btn('#38BDF8')}>Vincular marcadas</button>
              </div>
              {achadas.map(q => <QLinha key={q.id} q={q} acao={<input type="checkbox" disabled={vinc.some(v => v.id === q.id)} checked={marcadas.has(q.id) || vinc.some(v => v.id === q.id)} onChange={e => setMarcadas(m => { const n = new Set(m); e.target.checked ? n.add(q.id) : n.delete(q.id); return n })} style={{ marginTop: 3 }} />} />)}
            </div>}
          </div>
        </div>
      ) : aba === 'monitor' ? (
        <div style={{ ...card, display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: '#999' }}>Conferência automática todo dia às 6h30 (Brasília). A primeira leitura de cada lei só registra a base, sem criar rascunhos.</span>
            <button disabled={ocupado} onClick={rodarMonitor} style={btn()}>Conferir agora</button>
          </div>
          {fontes.length === 0 ? <div style={{ fontSize: 13, color: '#888' }}>Nenhuma lei conferida ainda.</div> :
            <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
              <thead><tr style={{ color: '#888', textAlign: 'left' }}><th>Lei</th><th>Conferida em</th><th>Última alteração nova</th><th>Situação</th></tr></thead>
              <tbody>{fontes.map(f => (
                <tr key={f.lei_slug} style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <td style={{ padding: '6px 4px' }}><a href={f.url} target="_blank" rel="noopener noreferrer" style={{ color: '#D4A843' }}>{f.lei_slug}</a></td>
                  <td>{dt(f.verificado_em)}</td><td>{dt(f.alterado_em)}</td>
                  <td style={{ color: f.erro ? '#f87171' : '#34d399' }}>{f.erro ? `Falhou: ${f.erro}` : 'OK'}</td>
                </tr>))}</tbody>
            </table>}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {lista.length === 0 && <div style={{ ...card, fontSize: 13, color: '#888' }}>Nada aqui.</div>}
          {lista.map(it => (
            <button key={it.id} onClick={() => abrir(it)} style={{ ...card, textAlign: 'left', cursor: 'pointer', color: '#eee' }}>
              <div style={{ fontSize: 11, color: '#888', marginBottom: 4 }}>{TIPOS.find(t => t[0] === it.tipo)?.[1]} · {it.origem === 'monitor' ? 'monitor' : 'manual'} · {it.questoes} questões · criada {dt(it.criado_em)}{it.aprovado_em ? ` · aprovada ${dt(it.aprovado_em)}` : ''}</div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{it.titulo}</div>
              <div style={{ fontSize: 12.5, color: '#aaa', marginTop: 4 }}>{it.entendimento.slice(0, 180)}{it.entendimento.length > 180 ? '…' : ''}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
