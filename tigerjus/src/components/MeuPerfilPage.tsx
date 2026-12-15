'use client'
import Ico3D from '@/components/tigre/Ico3D'
import TjIcon from '@/components/tigre/TjIcon'
import { useEffect, useRef, useState } from 'react'
import { getNivelByXp } from '@/lib/planos'
import { conquistasDe } from '@/lib/conquistas'
import { supabase } from '@/lib/supabase'
import { TigerAvatar, TIGER_IDS, isTigerId, isAvatarValido, isFotoUrl, AV3D_DISPONIVEIS, AV3D_GRUPOS } from '@/components/TigerAvatars'

/**
 * Página "Meu Perfil": escolher avatar de tigre + editar nome, faculdade,
 * período, cidade/UF e bio. Salva em profiles (só o próprio, protegido por RLS).
 *
 * Props: profile, onUpdate(novosCampos) -> atualiza o profile no app.
 */

const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']
const PERIODOS = ['1º', '2º', '3º', '4º', '5º', '6º', '7º', '8º', '9º', '10º', 'Formado(a)']

export default function MeuPerfilPage(props: any) {
  const profile = props?.profile
  const onUpdate = props?.onUpdate
  const onXp = props?.onXp
  const onNav: ((k: string) => void) | undefined = props?.onNav
  const showUpgrade: (() => void) | undefined = props?.showUpgrade
  const suporteUrl: string | undefined = props?.suporteUrl
  const nomeCard: ((raw: string) => string) | undefined = props?.nomeCard
  const discIcone: ((nome: string) => string) | undefined = props?.discIcone
  const [avatar, setAvatar] = useState<string>(isAvatarValido(profile?.avatar_url) ? profile.avatar_url : (AV3D_DISPONIVEIS ? AV3D_GRUPOS[2].ids[0] : TIGER_IDS[0]))
  const [enviandoFoto, setEnviandoFoto] = useState(false)
  const fotoInput = useRef<HTMLInputElement>(null)
  const [nome, setNome] = useState<string>(profile?.nome || '')
  const [faculdade, setFaculdade] = useState<string>(profile?.faculdade || '')
  const [periodo, setPeriodo] = useState<string>(profile?.periodo || '')
  const [cidade, setCidade] = useState<string>(profile?.cidade || '')
  const [uf, setUf] = useState<string>(profile?.uf || '')
  const [bio, setBio] = useState<string>(profile?.bio || '')
  const [telefone, setTelefone] = useState<string>(profile?.telefone || '')
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<{ tipo: 'ok' | 'erro'; txt: string } | null>(null)
  const [bonusGanho, setBonusGanho] = useState(false)

  const checklist = [
    { ok: !!nome.trim(), l: 'Nome' },
    { ok: !!telefone.replace(/\D/g, ''), l: 'WhatsApp' },
    { ok: !!faculdade.trim(), l: 'Faculdade' },
    { ok: !!cidade.trim(), l: 'Cidade' },
    { ok: !!uf, l: 'UF' },
    { ok: !!periodo, l: 'Período' },
  ]
  const preenchidos = checklist.filter(c => c.ok).length
  const pct = Math.round(preenchidos / checklist.length * 100)
  const completo = preenchidos === checklist.length
  const jaGanhou = profile?.perfil_xp_dado === true || bonusGanho
  const [editando, setEditando] = useState<boolean>(!completo)
  const formRef = useRef<HTMLDivElement>(null)
  const [discs, setDiscs] = useState<{ nome: string; pct: number; total: number }[] | null>(null)
  useEffect(() => {
    if (!profile?.id) return
    ;(async () => {
      try {
        const { data } = await supabase.from('quiz_resultados').select('disciplina,acertos,total').eq('user_id', profile.id).limit(5000)
        const m = new Map<string, { a: number; t: number }>()
        ;(data || []).forEach((r: any) => { const k = nomeCard ? nomeCard(r.disciplina) : r.disciplina; const v = m.get(k) || { a: 0, t: 0 }; v.a += r.acertos || 0; v.t += r.total || 0; m.set(k, v) })
        setDiscs([...m.entries()].map(([nome, v]) => ({ nome, total: v.t, pct: v.t ? Math.round(100 * v.a / v.t) : 0 })).sort((a, b) => b.total - a.total).slice(0, 3))
      } catch { setDiscs([]) }
    })()
  }, [profile?.id, nomeCard])
  const abrirEdicao = () => { setEditando(true); setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }

  if (!profile?.id) {
    return <div style={{ flex: 1, padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>Faça login para editar seu perfil.</div>
  }

  // Foto pessoal: recorta no centro, reduz para 512×512 WEBP (fica leve) e envia para avatars/<uid>/
  async function enviarFoto(arq: File | undefined) {
    if (!arq || !profile?.id) return
    if (!/^image\/(jpeg|png|webp)$/.test(arq.type)) { setMsg({ tipo: 'erro', txt: 'Use uma foto JPG, PNG ou WEBP.' }); return }
    if (arq.size > 10 * 1024 * 1024) { setMsg({ tipo: 'erro', txt: 'Foto muito grande (máx. 10 MB).' }); return }
    setEnviandoFoto(true); setMsg(null)
    try {
      const bmp = await createImageBitmap(arq)
      const lado = Math.min(bmp.width, bmp.height)
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512
      cv.getContext('2d')!.drawImage(bmp, (bmp.width - lado) / 2, (bmp.height - lado) / 2, lado, lado, 0, 0, 512, 512)
      const blob: Blob | null = await new Promise(r => cv.toBlob(r, 'image/webp', 0.85))
      if (!blob || blob.size > 2 * 1024 * 1024) throw new Error('grande')
      const caminho = `avatars/${profile.id}/foto-${Date.now()}.webp`
      const { error } = await supabase.storage.from('tigerjus-assets').upload(caminho, blob, { contentType: 'image/webp', upsert: false })
      if (error) throw error
      const { data } = supabase.storage.from('tigerjus-assets').getPublicUrl(caminho)
      setAvatar(data.publicUrl)
      setMsg({ tipo: 'ok', txt: 'Foto carregada! Clique em "Salvar perfil" para confirmar.' })
    } catch { setMsg({ tipo: 'erro', txt: 'Não foi possível enviar a foto. Tente outra imagem.' }) }
    finally { setEnviandoFoto(false); if (fotoInput.current) fotoInput.current.value = '' }
  }

  // apaga fotos antigas do aluno que não estão mais em uso (só na pasta dele)
  async function limparFotosAntigas(atual: string) {
    try {
      const { data } = await supabase.storage.from('tigerjus-assets').list(`avatars/${profile.id}`)
      const velhos = (data || []).map((f: any) => `avatars/${profile.id}/${f.name}`).filter((c: string) => !atual.endsWith(c))
      if (velhos.length) await supabase.storage.from('tigerjus-assets').remove(velhos)
    } catch { /* silencioso */ }
  }

  async function salvar() {
    if (salvando) return
    if (!nome.trim()) { setMsg({ tipo: 'erro', txt: 'Coloque seu nome.' }); return }
    setSalvando(true); setMsg(null)
    const tel = telefone.replace(/\D/g, '')
    if (tel && (tel.length < 10 || tel.length > 11)) { setMsg({ tipo: 'erro', txt: 'WhatsApp inválido. Use DDD + número (ex.: 11987654321).' }); setSalvando(false); return }
    const campos = { nome: nome.trim(), avatar_url: avatar, telefone: tel || null, faculdade: faculdade.trim() || null, periodo: periodo || null, cidade: cidade.trim() || null, uf: uf || null, bio: bio.trim() || null }
    const { error } = await supabase.from('profiles').update(campos).eq('id', profile.id)
    if (error) { setMsg({ tipo: 'erro', txt: 'Não foi possível salvar. Tente novamente.' }) }
    else {
      if (onUpdate) onUpdate(campos)
      limparFotosAntigas(isFotoUrl(avatar) ? avatar : '')
      const estaCompleto = !!(campos.nome && campos.telefone && campos.faculdade && campos.cidade && campos.uf && campos.periodo)
      if (estaCompleto && !jaGanhou && onXp) {
        onXp('perfil_completo')
        setBonusGanho(true)
        setMsg({ tipo: 'ok', txt: 'Perfil completo! 🎉 +300 XP creditados.' })
      } else {
        setMsg({ tipo: 'ok', txt: 'Perfil salvo! ✓' })
      }
    }
    setSalvando(false)
  }

  const label: React.CSSProperties = { fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6, display: 'block' }
  const input: React.CSSProperties = { width: '100%', background: 'var(--gray)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: '11px 13px', color: 'var(--white)', fontSize: 14, fontFamily: 'var(--font-body)', outline: 'none' }

  return (
    <div style={{ flex: 1, padding: '24px 20px', overflowY: 'auto' }}>
      <div style={{ maxWidth: 860, margin: '0 auto' }}>
        <VisaoPerfil profile={profile} avatar={avatar} nome={nome} discs={discs} discIcone={discIcone}
          onEditar={abrirEdicao} onNav={onNav} showUpgrade={showUpgrade} suporteUrl={suporteUrl} />

        <div ref={formRef} />
        {editando && <div className="tj-glass tj-perfil-form">
        <h2 className="tj-perfil-h2"><TjIcon nome="engrenagem" size={22} /> Configurações do perfil</h2>
        {/* bônus de perfil completo */}
        {!jaGanhou && (
          <div style={{ marginBottom: 22, padding: 16, borderRadius: 16, background: completo ? 'linear-gradient(135deg,rgba(76,175,125,0.14),rgba(76,175,125,0.05))' : 'linear-gradient(135deg,rgba(212,168,67,0.12),rgba(232,98,26,0.05))', border: `1px solid ${completo ? 'rgba(76,175,125,0.35)' : 'rgba(212,168,67,0.3)'}` }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: completo ? 'var(--success)' : 'var(--gold)' }}>
                {completo ? '✅ Perfil completo — salve e ganhe +300 XP!' : '🎁 Complete seu perfil e ganhe +300 XP'}
              </div>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-muted)' }}>{preenchidos}/{checklist.length}</div>
            </div>
            <div style={{ height: 8, borderRadius: 100, background: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: 10 }}>
              <div style={{ height: '100%', width: pct + '%', borderRadius: 100, background: completo ? 'var(--success)' : 'linear-gradient(90deg,var(--gold),var(--orange))', transition: 'width .3s' }} />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {checklist.map(c => (
                <span key={c.l} style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px', borderRadius: 100, background: c.ok ? 'rgba(76,175,125,0.15)' : 'rgba(255,255,255,0.05)', color: c.ok ? 'var(--success)' : 'var(--text-muted)' }}>
                  {c.ok ? '✓' : '○'} {c.l}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* foto pessoal ou avatar */}
        <label style={label}>Sua foto ou avatar</label>
        <div className="tj-perfil-foto-acoes">
          <input ref={fotoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => enviarFoto(e.target.files?.[0])} />
          <button type="button" className="btn-secondary" onClick={() => fotoInput.current?.click()} disabled={enviandoFoto}>
            {enviandoFoto ? 'Enviando…' : '📷 Enviar minha foto'}
          </button>
          {isFotoUrl(avatar) && <span className="tj-perfil-foto-ok">✓ Usando sua foto</span>}
        </div>
        {AV3D_DISPONIVEIS ? AV3D_GRUPOS.map(g => (
          <div key={g.titulo} style={{ marginBottom: 14 }}>
            <div className="tj-perfil-galeria-tit">{g.titulo}</div>
            <div className="tj-perfil-galeria">
              {g.ids.map(aid => (
                <button key={aid} onClick={() => setAvatar(aid)} title="Escolher este avatar" className={avatar === aid ? 'ativo' : ''}>
                  <TigerAvatar id={aid} size={64} />
                </button>
              ))}
            </div>
          </div>
        )) : (
          <div className="tj-perfil-galeria" style={{ marginBottom: 24 }}>
            {TIGER_IDS.map(tid => (
              <button key={tid} onClick={() => setAvatar(tid)} title="Escolher este avatar" className={avatar === tid ? 'ativo' : ''}>
                <TigerAvatar id={tid} size={54} />
              </button>
            ))}
          </div>
        )}
        {AV3D_DISPONIVEIS && isTigerId(avatar) && <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '-4px 0 20px' }}>Você está usando um avatar da coleção anterior — ele continua disponível para você.</p>}

        {/* campos */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label}>Nome</label>
            <input style={input} value={nome} maxLength={60} onChange={e => setNome(e.target.value)} placeholder="Seu nome" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label}>Faculdade</label>
            <input style={input} value={faculdade} maxLength={80} onChange={e => setFaculdade(e.target.value)} placeholder="Ex.: Universidade de São Paulo" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label}>WhatsApp <span style={{ color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none' }}>(com DDD — usamos só para avisos importantes)</span></label>
            <input style={input} value={telefone} maxLength={15} onChange={e => setTelefone(e.target.value)} placeholder="Ex.: 11987654321" inputMode="numeric" />
          </div>
          <div>
            <label style={label}>Período</label>
            <select style={input} value={periodo} onChange={e => setPeriodo(e.target.value)}>
              <option value="">—</option>
              {PERIODOS.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label style={label}>UF</label>
            <select style={input} value={uf} onChange={e => setUf(e.target.value)}>
              <option value="">—</option>
              {UFS.map(u => <option key={u} value={u}>{u}</option>)}
            </select>
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label}>Cidade</label>
            <input style={input} value={cidade} maxLength={60} onChange={e => setCidade(e.target.value)} placeholder="Sua cidade" />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={label}>Bio <span style={{ color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none' }}>({bio.length}/300)</span></label>
            <textarea style={{ ...input, resize: 'vertical', minHeight: 70 }} value={bio} maxLength={300} onChange={e => setBio(e.target.value)} placeholder="Uma frase sobre você e seus objetivos na OAB…" />
          </div>
        </div>

        {msg && <div style={{ marginTop: 14, fontSize: 13, fontWeight: 700, color: msg.tipo === 'ok' ? 'var(--success)' : 'var(--danger)' }}>{msg.txt}</div>}

        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn-primary" onClick={salvar} disabled={salvando} style={{ fontSize: 14, padding: '12px 28px' }}>{salvando ? 'Salvando…' : '💾 Salvar perfil'}</button>
        </div>
        </div>}
      </div>
    </div>
  )
}

/* ── Visão geral do perfil (skin "Meu Perfil") ─────────────────────────── */
function tempoFmt(seg: number) {
  const m = Math.floor(seg / 60)
  if (m < 60) return `${m}min`
  const h = Math.floor(m / 60)
  return h < 100 ? `${h}h${String(m % 60).padStart(2, '0')}` : `${h}h`
}


function VisaoPerfil({ profile, avatar, nome, discs, discIcone, onEditar, onNav, showUpgrade, suporteUrl }: {
  profile: any; avatar: string; nome: string; discs: { nome: string; pct: number }[] | null; discIcone?: (n: string) => string
  onEditar: () => void; onNav?: (k: string) => void; showUpgrade?: () => void; suporteUrl?: string
}) {
  const xp = profile?.xp || 0
  const nv = getNivelByXp(xp)
  const fim = nv.xp_max ?? xp
  const pctNv = nv.xp_max ? Math.min(100, Math.round(100 * (xp - nv.xp_min) / (nv.xp_max + 1 - nv.xp_min))) : 100
  const q = profile?.questoes_respondidas || 0
  const c = profile?.questoes_corretas || 0
  const taxa = q ? Math.round(100 * c / q) : 0
  const streak = profile?.streak || 0
  const plano = String(profile?.plano || 'free').toUpperCase()
  const todas = conquistasDe(profile)
  const [verTodas, setVerTodas] = useState(false)
  return (
    <section className="tj-perfil">
      <div className="tj-perfil-justica" aria-hidden="true" />
      <div className="tj-perfil-tigre" aria-hidden="true" />
      <header className="tj-perfil-topo">
        <h1><TjIcon nome="perfil" size={30} /> Meu Perfil</h1>
        <p>Seu espaço, sua evolução, sua OAB.</p>
      </header>

      <div className="tj-perfil-id">
        <div className="tj-perfil-foto">
          <span className="aro"><TigerAvatar id={avatar} size={140} /></span>
          <span className="coroa"><TjIcon nome="coroa" size={20} /></span>
        </div>
        <div className="tj-perfil-nome">
          <h2>{nome || 'Seu nome'}</h2>
          <div className="papel"><TjIcon nome="livro" size={18} /> {profile?.faculdade ? `Estudante · ${profile.faculdade}` : 'Estudante OAB'}</div>
          <span className="plano"><TjIcon nome="coroa" size={15} /> {plano}</span>
        </div>
        <button className="tj-perfil-editar" onClick={onEditar} aria-label="Editar perfil"><TjIcon nome="editar" size={22} /></button>
      </div>

      <div className="tj-perfil-nivel">
        <div className="escudo" aria-label={`Nível ${nv.nivel}`}>
          <svg viewBox="0 0 100 112" aria-hidden="true"><defs><linearGradient id="tjEsc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#FFE3A3" /><stop offset=".55" stopColor="#E8A43A" /><stop offset="1" stopColor="#8A5512" /></linearGradient></defs>
            <path d="M50 3 92 18v34c0 27-19 47-42 57C27 99 8 79 8 52V18L50 3Z" fill="#141210" stroke="url(#tjEsc)" strokeWidth="5" /></svg>
          <span><small>NÍVEL</small><b>{nv.nivel}</b></span>
        </div>
        <div className="info">
          <h3>{nv.nome.includes(' ') ? nv.nome : `${nv.nome} Jurídico`}</h3>
          <div className="xp">{nv.xp_max ? <>{xp.toLocaleString('pt-BR')} XP / {(fim + 1).toLocaleString('pt-BR')} XP</> : <>{xp.toLocaleString('pt-BR')} XP · nível máximo 👑</>}</div>
          <div className="barra"><i><s style={{ width: `${pctNv}%` }} /></i><b>{pctNv}%</b></div>
        </div>
      </div>

      <div className="tj-perfil-stats">
        <div><Ico3D nome="alvo" size={34} /><b>{q.toLocaleString('pt-BR')}</b><span>Questões respondidas</span></div>
        <div><span className="tj-moeda" aria-hidden="true"><TjIcon nome="check" size={18} strokeWidth={3} /></span><b>{taxa}%</b><span>Taxa de acerto</span></div>
        <div><span className="tj-moeda" aria-hidden="true"><TjIcon nome="relogio" size={18} strokeWidth={2.6} /></span><b>{tempoFmt(profile?.tempo_estudado || 0)}</b><span>Tempo de estudo</span></div>
        <div className="destaque"><Ico3D nome="fogo" size={34} /><b>{streak}</b><span>Dias de streak</span></div>
      </div>

      <div className="tj-perfil-sec">
        <h3><Ico3D nome="trofeu" size={28} /> Conquistas <small className="tj-conq-cont">{todas.filter(c => c.ok).length}/{todas.length}</small></h3>
        <button onClick={() => setVerTodas(v => !v)} aria-expanded={verTodas}>{verTodas ? 'Ver menos' : 'Ver todas'} <TjIcon nome="flecha" size={16} style={{ transform: verTodas ? 'rotate(-90deg)' : 'rotate(90deg)', transition: 'transform .2s ease' }} /></button>
      </div>
      {!verTodas ? (
        <div className="tj-perfil-conq">
          {todas.filter(c => c.destaque).map(c => (
            <div key={c.nome} className={c.ok ? '' : 'bloq'} title={c.ok ? 'Conquistada' : `${c.desc} · ${c.prog}`}>
              <img src={c.img} alt="" width={82} height={95} loading="lazy" />
              <span>{c.nome}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="tj-conq-todas">
          {todas.map(c => (
            <div key={c.nome} className={`tj-conq-card${c.ok ? ' ok' : ''}`}>
              {c.img ? <img src={c.img} alt="" width={58} height={67} loading="lazy" />
                : <span className="tj-conq-hex"><span>{c.icon}</span></span>}
              <div className="txt">
                <b>{c.nome}</b>
                <span>{c.desc}</span>
                <em>{c.ok ? '✓ Conquistada' : c.prog}</em>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="tj-perfil-sec">
        <h3><TjIcon nome="disciplinas" size={24} /> Minhas Disciplinas</h3>
        {onNav && <button onClick={() => onNav('trilhas')}>Ver evolução <TjIcon nome="flecha" size={16} /></button>}
      </div>
      <div className="tj-perfil-discs">
        {discs === null ? <p className="vazio">Carregando…</p> : discs.length === 0 ? <p className="vazio">Responda questões para ver seu desempenho por disciplina.</p> :
          discs.map(d => (
            <div key={d.nome} className={d.pct >= 80 ? 'alto' : ''}>
              <div className="topo"><span className="ico">{discIcone ? discIcone(d.nome) : '📚'}</span><div><b>{d.nome}</b><em>{d.pct}%</em></div></div>
              <i><s style={{ width: `${d.pct}%` }} /></i>
            </div>
          ))}
      </div>

      <nav className="tj-perfil-menu">
        <button onClick={onEditar}><TjIcon nome="engrenagem" size={24} /><span>Configurações</span><TjIcon nome="seta" size={20} /></button>
        <button onClick={() => showUpgrade && showUpgrade()}><TjIcon nome="cartao" size={24} /><span>Meu Plano <em><TjIcon nome="coroa" size={13} /> {plano}</em></span><TjIcon nome="seta" size={20} /></button>
        <button onClick={() => onNav && onNav('referral')}><TjIcon nome="presente" size={24} /><span>Programa Tigre Embaixador</span><TjIcon nome="seta" size={20} /></button>
        {suporteUrl ? <a href={suporteUrl} target="_blank" rel="noopener noreferrer"><TjIcon nome="ajuda" size={24} /><span>Ajuda e Suporte</span><TjIcon nome="seta" size={20} /></a> : null}
      </nav>
    </section>
  )
}
