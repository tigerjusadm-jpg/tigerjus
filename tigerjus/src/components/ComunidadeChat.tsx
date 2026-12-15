'use client'
import TjIcon from '@/components/tigre/TjIcon'
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { TigerAvatar, isAvatarValido } from '@/components/TigerAvatars'

/**
 * Comunidade PRO + ELITE — chat em tempo real com:
 *  - lista de membros (🟢 online = usando a plataforma agora / ⚪ offline)
 *  - menção @nome (clicar no membro insere @Nome e notifica ele)
 *  - responder mensagem (reply com citação)
 *
 * Props:
 *  - profile: perfil do usuário logado (id, nome, plano, role, avatar_url)
 *  - showUpgrade(): abre o modal de upgrade
 *  - onlineIds: string[]  -> ids de quem está online na plataforma (presença global, vinda do app)
 */

function iniciais(nome: string) {
  const p = (nome || '?').trim().split(/\s+/)
  return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '?'
}
function hora(iso: string) {
  try { return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) } catch { return '' }
}
// Dúvidas por disciplina (opcional). Mesmos nomes das disciplinas da plataforma.
const DISCIPLINAS_DUVIDA = ['Constitucional', 'Administrativo', 'Penal', 'Processo Penal', 'Civil', 'Processo Civil', 'Trabalho', 'Proc. Trabalho', 'Tributário', 'Empresarial', 'Ética OAB', 'Consumidor', 'Direitos Humanos', 'Ambiental', 'Filosofia', 'Internacional', 'ECA', 'Eleitoral', 'Financeiro', 'Previdenciário']

function primeiroNome(nome: string) { return (nome || 'Usuário').trim().split(/\s+/)[0] }

export default function ComunidadeChat(props: any) {
  const profile = props?.profile
  const showUpgrade = props?.showUpgrade
  const onlineIds: string[] = props?.onlineIds || []
  const meuId: string | undefined = profile?.id
  const plano = String(profile?.plano || '').toLowerCase()
  const podeEntrar = !!profile && (plano === 'pro' || plano === 'elite' || profile?.role === 'admin')
  const isAdmin = profile?.role === 'admin'
  const onlineSet = new Set(onlineIds)

  const [msgs, setMsgs] = useState<any[]>([])
  const [membros, setMembros] = useState<any[]>([])
  const [texto, setTexto] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [replyTo, setReplyTo] = useState<any | null>(null)
  const [mostrarMembros, setMostrarMembros] = useState(false)
  const fimRef = useRef<HTMLDivElement | null>(null)
  const [discNova, setDiscNova] = useState('')
  const [filtroDisc, setFiltroDisc] = useState('')
  const inputRef = useRef<HTMLTextAreaElement | null>(null)
  const cacheAutor = useRef<Record<string, { nome: string; avatar_url: string | null }>>({})
  const mencoesPend = useRef<Record<string, string>>({}) // "@primeironome" -> id
  const msgPorId = useRef<Record<string, any>>({})

  function rolarFim() { requestAnimationFrame(() => { const el = fimRef.current?.parentElement; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }) }) }

  async function autorDe(userId: string) {
    if (cacheAutor.current[userId]) return cacheAutor.current[userId]
    // resolve pela lista segura de membros (evita bloqueio de RLS ao ler perfis de outros)
    try {
      const { data } = await supabase.rpc('membros_comunidade')
      ;(data as any[] || []).forEach((m: any) => { cacheAutor.current[m.id] = { nome: m.nome, avatar_url: m.avatar_url } })
    } catch { /* ignora */ }
    return cacheAutor.current[userId] || { nome: 'Usuário', avatar_url: null }
  }

  // membros (Pro/Elite) via função segura
  useEffect(() => {
    if (!podeEntrar) return
    ;(async () => {
      try {
        const { data } = await supabase.rpc('membros_comunidade')
        const lista = (data as any[]) || []
        lista.forEach((m: any) => { cacheAutor.current[m.id] = { nome: m.nome, avatar_url: m.avatar_url } })
        if (meuId) cacheAutor.current[meuId] = { nome: profile?.nome || 'Você', avatar_url: profile?.avatar_url || null }
        setMembros(lista)
      } catch { /* ignora */ }
    })()
  }, [podeEntrar])

  // carga inicial + realtime das mensagens
  useEffect(() => {
    if (!podeEntrar) { setCarregando(false); return }
    let vivo = true
    ;(async () => {
      const { data } = await supabase
        .from('chat_mensagens')
        .select('id,user_id,texto,criado_em,deletado,mencionados,reply_a,disciplina, autor:profiles(nome,avatar_url)')
        .eq('deletado', false).order('criado_em', { ascending: true }).limit(120)
      if (!vivo) return
      const linhas = (data || []).map((m: any) => {
        const autor = Array.isArray(m.autor) ? m.autor[0] : m.autor
        if (autor) cacheAutor.current[m.user_id] = { nome: autor.nome, avatar_url: autor.avatar_url }
        msgPorId.current[m.id] = { ...m, autor }
        return { ...m, autor }
      })
      setMsgs(linhas); setCarregando(false); rolarFim()
    })()

    const ch = supabase
      .channel('comunidade-msgs')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_mensagens' }, async (payload: any) => {
        const m = payload.new
        if (m.deletado) return
        const autor = await autorDe(m.user_id)
        const linha = { ...m, autor }
        msgPorId.current[m.id] = linha
        setMsgs(prev => (prev.some(x => x.id === m.id) ? prev : [...prev, linha]))
        rolarFim()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_mensagens' }, (payload: any) => {
        const m = payload.new
        setMsgs(prev => (m.deletado ? prev.filter(x => x.id !== m.id) : prev))
      })
      .subscribe()
    return () => { vivo = false; supabase.removeChannel(ch) }
  }, [podeEntrar])

  function mencionar(membro: any) {
    const tag = '@' + primeiroNome(membro.nome)
    mencoesPend.current[tag.toLowerCase()] = membro.id
    setTexto(t => (t ? t.replace(/\s*$/, '') + ' ' : '') + tag + ' ')
    setMostrarMembros(false)
    inputRef.current?.focus()
  }

  function idsMencionados(txt: string): string[] {
    const ids: string[] = []
    for (const [tag, id] of Object.entries(mencoesPend.current)) {
      if (txt.toLowerCase().includes(tag)) ids.push(id)
    }
    return Array.from(new Set(ids))
  }

  async function enviar() {
    const t = texto.trim()
    if (!t || enviando || !meuId) return
    setEnviando(true); setAviso('')
    const payload: any = { user_id: meuId, texto: t, mencionados: idsMencionados(t) }
    if (discNova) payload.disciplina = discNova
    if (replyTo?.id) payload.reply_a = replyTo.id
    const { error } = await supabase.from('chat_mensagens').insert(payload)
    if (error) {
      setAviso(/rápido demais|aguarde/i.test(error.message) ? 'Você está enviando rápido demais. Aguarde alguns segundos.' : 'Não foi possível enviar. Tente novamente.')
    } else { setTexto(''); setReplyTo(null); mencoesPend.current = {}; setDiscNova(''); if (inputRef.current) inputRef.current.style.height = 'auto' }
    setEnviando(false)
  }

  async function apagar(id: string) {
    if (!isAdmin) return
    await supabase.from('chat_mensagens').update({ deletado: true }).eq('id', id)
    setMsgs(prev => prev.filter(x => x.id !== id))
  }
  async function banir(userId: string, nome: string) {
    if (!isAdmin || userId === meuId) return
    if (!window.confirm(`Banir ${nome} do chat da Comunidade?`)) return
    await supabase.from('chat_banidos').insert({ user_id: userId, banido_por: meuId })
    setAviso(`${nome} foi banido do chat.`)
  }

  if (!podeEntrar) {
    return (
      <div style={{ flex: 1, padding: '24px 20px' }}>
        <div style={{ maxWidth: 560, margin: '40px auto', textAlign: 'center', background: 'var(--gray)', border: '1px solid rgba(212,168,67,0.25)', borderRadius: 20, padding: '40px 28px' }}>
          <div style={{ fontSize: 46, marginBottom: 10 }}>🐯💬</div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 900, marginBottom: 8 }}>Comunidade <span style={{ color: 'var(--gold)' }}>Tiger</span></h2>
          <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.6 }}>Um espaço pra quem é <b>Pro</b> ou <b>Elite</b> trocar ideias, tirar dúvidas e estudar junto. Faça upgrade e entre na sala.</p>
          <button className="btn-primary" onClick={() => showUpgrade && showUpgrade()} style={{ fontSize: 14, padding: '12px 26px' }}>🚀 Fazer upgrade</button>
        </div>
      </div>
    )
  }

  const membrosOrdenados = Array.from(membros).sort((a, b) => {
    const ao = onlineSet.has(a.id) ? 0 : 1, bo = onlineSet.has(b.id) ? 0 : 1
    return ao - bo || String(a.nome).localeCompare(String(b.nome))
  })
  const qtdOnline = membros.filter(m => onlineSet.has(m.id)).length

  const ListaMembros = (
    <div style={{ width: 240, flexShrink: 0, borderLeft: '1px solid rgba(255,255,255,0.06)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '12px 14px', fontSize: 12, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <button className="com-fechar-membros" onClick={() => setMostrarMembros(false)} aria-label="Voltar ao chat"><TjIcon nome="seta" size={18} style={{ transform: 'rotate(180deg)' }} /> Chat</button>
        <span>Membros · <span style={{ color: 'var(--success)' }}>{qtdOnline} online</span></span>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 6px' }}>
        {membrosOrdenados.map(m => {
          const on = onlineSet.has(m.id)
          return (
            <button key={m.id} onClick={() => mencionar(m)} title={`Mencionar @${primeiroNome(m.nome)}`} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '7px 8px', background: 'none', border: 'none', borderRadius: 8, cursor: 'pointer', textAlign: 'left', opacity: on ? 1 : 0.5 }}>
              <span style={{ position: 'relative', flexShrink: 0 }}>
                <span style={{ width: 30, height: 30, borderRadius: '50%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,var(--gold),var(--orange))', fontSize: 11, fontWeight: 800, color: '#241701' }}>
                  {isAvatarValido(m.avatar_url) ? <TigerAvatar id={m.avatar_url} size={30} /> : (m.avatar_url ? <img src={m.avatar_url} alt={m.nome} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : iniciais(m.nome))}
                </span>
                <span style={{ position: 'absolute', right: -1, bottom: -1, width: 10, height: 10, borderRadius: '50%', background: on ? 'var(--success)' : '#6b7280', border: '2px solid var(--tj-bg,#0a0f1e)' }} />
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--white)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.nome}{m.id === meuId ? ' (você)' : ''}</span>
                <span style={{ fontSize: 10, color: on ? 'var(--success)' : 'var(--text-muted)' }}>{on ? 'online' : 'offline'}{String(m.plano).toLowerCase() === 'elite' ? ' · Elite' : ''}</span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )

  // separador de data no estilo de app de conversa
  const rotuloDia = (iso: string) => {
    const d = new Date(iso); const hoje = new Date(); const ontem = new Date(Date.now() - 86400000)
    if (d.toDateString() === hoje.toDateString()) return 'Hoje'
    if (d.toDateString() === ontem.toDateString()) return 'Ontem'
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  }
  const visiveis = msgs.filter((m: any) => !filtroDisc || m.disciplina === filtroDisc)
  const discsUsadas = DISCIPLINAS_DUVIDA.filter(d => msgs.some((m: any) => m.disciplina === d))

  return (
    <div className="tj-chat-raiz">
      <div className="tj-chat-col">
        {/* cabeçalho compacto, como em app de conversa */}
        <div className="tj-chat-head tj-chat-topo">
          <div className="tj-chat-topo-arte" aria-hidden="true" />
          <span className="tj-chat-topo-ico"><TjIcon nome="usuarios" size={24} /></span>
          <div className="tj-chat-topo-txt">
            <b>Comunidade Tiger</b>
            <span><i className="tj-chat-ponto" /> {qtdOnline} online · Pro & Elite</span>
          </div>
          <button onClick={() => setMostrarMembros(v => !v)} className="tj-com-membros"><TjIcon nome="usuarios" size={18} /> <span>Membros</span></button>
        </div>

        {discsUsadas.length > 0 && (
          <div className="tj-com-chips" role="tablist" aria-label="Filtrar por disciplina">
            {['', ...discsUsadas].map(d => (
              <button key={d || 'todas'} role="tab" aria-selected={filtroDisc === d} className={filtroDisc === d ? 'ativo' : ''} onClick={() => setFiltroDisc(d)}>{d || 'Todas'}</button>
            ))}
          </div>
        )}

        {/* conversa: mais antigas em cima, novas embaixo */}
        <div className="tj-chat-msgs">
          {carregando && <div className="tj-chat-vazio">Carregando conversa…</div>}
          {!carregando && visiveis.length === 0 && (
            <div className="tj-chat-vazio">
              <span>🐯</span>
              <b>Comece a conversa!</b>
              Mande uma mensagem para a turma. Toque num nome em <i>Membros</i> para mencionar alguém, ou numa mensagem para responder.
            </div>
          )}
          {visiveis.map((m: any, idx: number) => {
            const meu = m.user_id === meuId
            const membroInfo = membros.find((mm: any) => mm.id === m.user_id)
            const info = meu ? { nome: profile?.nome, avatar_url: profile?.avatar_url } : (membroInfo || m.autor || cacheAutor.current[m.user_id] || {})
            const nome = info?.nome || 'Usuário'
            const avatar = info?.avatar_url || null
            const meMencionou = Array.isArray(m.mencionados) && meuId && m.mencionados.includes(meuId)
            const pai = m.reply_a ? msgPorId.current[m.reply_a] : null
            const ant = visiveis[idx - 1]
            const novoDia = !ant || new Date(ant.criado_em).toDateString() !== new Date(m.criado_em).toDateString()
            const mesmoAutor = !novoDia && ant && ant.user_id === m.user_id
            return (
              <div key={m.id}>
                {novoDia && <div className="tj-chat-dia"><span>{rotuloDia(m.criado_em)}</span></div>}
                <div className={`tj-chat-linha${meu ? ' meu' : ''}${mesmoAutor ? ' seguida' : ''}`}>
                  {!meu && (
                    <span className="tj-chat-av">{mesmoAutor ? null : (isAvatarValido(avatar) ? <TigerAvatar id={avatar} size={34} /> : (avatar ? <img src={avatar} alt={nome} /> : iniciais(nome)))}</span>
                  )}
                  <div className="tj-chat-bloco">
                    <div className={`tj-chat-balao${meu ? ' meu' : ''}${meMencionou ? ' mencao' : ''}`} onClick={() => { setReplyTo(m); inputRef.current?.focus() }} title="Toque para responder">
                      {!meu && !mesmoAutor && <b className="tj-chat-nome">{nome}</b>}
                      {m.disciplina && <span className="tj-chat-disc">#{m.disciplina}</span>}
                      {pai && (
                        <div className="tj-chat-citacao">
                          <b>{(membros.find((mm: any) => mm.id === pai.user_id)?.nome) || (pai.user_id === meuId ? 'Você' : null) || pai.autor?.nome || 'Usuário'}</b>
                          <span>{pai.texto}</span>
                        </div>
                      )}
                      {meMencionou && <span className="tj-chat-mencao">✦ você foi mencionado</span>}
                      <span className="tj-chat-texto">{m.texto}</span>
                      <span className="tj-chat-hora">{hora(m.criado_em)}</span>
                    </div>
                    {isAdmin && (
                      <div className="tj-chat-admin">
                        <button onClick={() => apagar(m.id)}>apagar</button>
                        {!meu && <button onClick={() => banir(m.user_id, nome)}>banir</button>}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
          <div ref={fimRef} />
        </div>

        {/* barra de escrever, fixa embaixo */}
        <div className="tj-chat-rodape">
          {aviso && <div className="tj-chat-aviso">{aviso}</div>}
          {replyTo && (
            <div className="tj-chat-resp">
              <span>Respondendo a <b>{replyTo.user_id === meuId ? 'você' : (replyTo.autor?.nome || membros.find((mm: any) => mm.id === replyTo.user_id)?.nome || 'Usuário')}</b>: {replyTo.texto}</span>
              <button onClick={() => setReplyTo(null)} aria-label="Cancelar resposta">×</button>
            </div>
          )}
          <div className="tj-chat-escrever">
            <select className="tj-chat-disc-sel" value={discNova} onChange={e => setDiscNova(e.target.value)} aria-label="Marcar como dúvida de uma disciplina (opcional)" title="Marcar como dúvida de uma disciplina (opcional)">
              <option value="">#</option>
              {DISCIPLINAS_DUVIDA.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <textarea ref={inputRef} value={texto}
              onChange={e => { setTexto(e.target.value.slice(0, 1000)); const t = e.target; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px' }}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }}
              placeholder={discNova ? `Dúvida de ${discNova}…` : 'Mensagem…'} rows={1} />
            <button className="tj-chat-enviar" onClick={enviar} disabled={enviando || !texto.trim()} aria-label="Enviar">{enviando ? '…' : <TjIcon nome="enviar" size={20} strokeWidth={2.3} />}</button>
          </div>
        </div>
      </div>

      {mostrarMembros && <div className="com-membros-fundo" onClick={() => setMostrarMembros(false)} aria-hidden="true" />}
      <div style={{ display: mostrarMembros ? 'flex' : 'none' }} className="com-membros-mobile">{ListaMembros}</div>
      <div className="com-membros-desk" style={{ display: 'flex' }}>{ListaMembros}</div>

      <style>{`
        @media (max-width: 860px){ .com-membros-desk{ display:none !important } .com-membros-mobile{ position:fixed; right:0; top:60px; bottom:0; z-index:140; background:var(--tj-bg,#0a0f1e); box-shadow:-10px 0 30px rgba(0,0,0,.5); padding-bottom:env(safe-area-inset-bottom,0px) } .com-membros-mobile > div{ width:min(300px,82vw) !important; overflow-y:auto } .com-membros-fundo{ position:fixed; inset:60px 0 0 0; z-index:135; background:rgba(0,0,0,.55) } }
        @media (min-width: 861px){ .com-fechar-membros, .com-membros-fundo{ display:none !important } }
        @media (min-width: 861px){ .com-membros-mobile{ display:none !important } }
      `}</style>
    </div>
  )
}
