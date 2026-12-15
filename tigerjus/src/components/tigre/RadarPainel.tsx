'use client'
// Painel "Radar Jurídico" (skin aprovado do Radar).
// Só LÊ dados que já existem: quiz_resultados do próprio aluno (RLS) e calendario_oab (público).
// Não grava nada e não muda regra de negócio.
import { useEffect, useMemo, useState } from 'react'
import { supabase, supabasePublic } from '@/lib/supabase'
import RadarOAB from '@/components/RadarOAB'
import TjIcon from './TjIcon'

type Linha = { disciplina: string; acertos: number; total: number; created_at: string }
type Periodo = 7 | 30 | 90 | 0

const DIA = 86400000
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

function taxa(l: Linha[]) {
  const t = l.reduce((s, x) => s + (x.total || 0), 0)
  const a = l.reduce((s, x) => s + (x.acertos || 0), 0)
  return { total: t, acertos: a, pct: t ? Math.round((100 * a) / t) : 0 }
}

export default function RadarPainel({ streak, nomeCard }: { streak?: number; nomeCard?: (raw: string) => string }) {
  const [linhas, setLinhas] = useState<Linha[] | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>(7)
  const [exame, setExame] = useState<{ numero_exame: number } | null>(null)
  const [verOAB, setVerOAB] = useState(false)

  useEffect(() => {
    ;(async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { setLinhas([]); return }
        const { data } = await supabase.from('quiz_resultados')
          .select('disciplina,acertos,total,created_at').eq('user_id', user.id)
          .order('created_at', { ascending: false }).limit(5000)
        setLinhas((data as Linha[]) || [])
      } catch { setLinhas([]) }
    })()
    ;(async () => {
      try {
        const { data } = await supabasePublic.from('calendario_oab').select('numero_exame')
          .eq('status', 'ativo').order('numero_exame').limit(1)
        if (data && data[0]) setExame(data[0] as { numero_exame: number })
      } catch { /* silencioso */ }
    })()
  }, [])

  const d = useMemo(() => {
    const todas = linhas || []
    const agora = Date.now()
    const noPeriodo = periodo ? todas.filter(l => agora - new Date(l.created_at).getTime() < periodo * DIA) : todas
    const anterior = periodo ? todas.filter(l => { const t = agora - new Date(l.created_at).getTime(); return t >= periodo * DIA && t < 2 * periodo * DIA }) : []
    const atual = taxa(noPeriodo)
    const ant = taxa(anterior)
    const evolucao = periodo && ant.total ? atual.pct - ant.pct : null

    // dias seguidos com estudo (fallback quando o perfil não traz streak)
    const dias = new Set(todas.map(l => new Date(l.created_at).toDateString()))
    let seq = 0
    for (let i = 0; i < 400; i++) { if (dias.has(new Date(agora - i * DIA).toDateString())) seq++; else if (i > 0) break }

    // curva: últimos 7 dias (ou 7 fatias do período)
    const fatias = 7
    const tam = (periodo || 90) / fatias
    const pontos = Array.from({ length: fatias }, (_, i) => {
      const ini = agora - (fatias - i) * tam * DIA, fim = ini + tam * DIA
      const r = taxa(todas.filter(l => { const t = new Date(l.created_at).getTime(); return t >= ini && t < fim }))
      const rot = periodo === 7 ? SEMANA[new Date(fim - 1).getDay()] : new Date(fim - 1).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
      return { rot, pct: r.total ? r.pct : null }
    })

    // por disciplina
    const mapa = new Map<string, Linha[]>()
    noPeriodo.forEach(l => { const k = nomeCard ? nomeCard(l.disciplina) : l.disciplina; mapa.set(k, [...(mapa.get(k) || []), l]) })
    const disc = [...mapa.entries()].map(([nome, ls]) => ({ nome, ...taxa(ls) })).filter(x => x.total >= 3)
    const fortes = [...disc].sort((a, b) => b.pct - a.pct).slice(0, 3)
    const atencao = [...disc].sort((a, b) => a.pct - b.pct).filter(x => !fortes.slice(0, Math.max(0, disc.length - 3)).includes(x)).slice(0, 3)
    return { atual, evolucao, seq, pontos, fortes, atencao }
  }, [linhas, periodo, nomeCard])

  const sk = streak ?? d.seq
  const pts = d.pontos.filter(p => p.pct !== null) as { rot: string; pct: number }[]
  const minY = Math.max(0, Math.min(60, ...pts.map(p => p.pct)) - (pts.length ? 0 : 0))
  const escalaY = (v: number) => 100 - ((v - minY) / (100 - minY || 1)) * 100
  const passo = 100 / (d.pontos.length - 1)
  const caminho = d.pontos.map((p, i) => (p.pct === null ? null : `${i * passo},${escalaY(p.pct)}`)).filter(Boolean) as string[]
  const anel = 2 * Math.PI * 52
  const foco = d.atencao.slice(0, 2).map(x => x.nome)

  return (
    <div className="tj-radar">
      <header className="tj-radar-topo">
        <div className="tj-radar-justica" aria-hidden="true" />
        <div className="tj-radar-tigre" aria-hidden="true" />
        <span className="tj-radar-alvo"><TjIcon nome="radar" size={54} strokeWidth={1.8} /></span>
        <div>
          <h2 className="tj-radar-titulo">Radar <span>Jurídico</span></h2>
          <p className="tj-radar-sub">Seu desempenho, evolução e foco estratégico.</p>
        </div>
      </header>

      <div className="tj-radar-periodos" role="tablist">
        {([[7, '7 dias'], [30, '30 dias'], [90, '90 dias'], [0, 'Geral']] as const).map(([v, r]) => (
          <button key={r} role="tab" aria-selected={periodo === v} className={periodo === v ? 'ativo' : ''} onClick={() => setPeriodo(v)}>{r}</button>
        ))}
      </div>

      <div className="tj-radar-stats">
        <div className="tj-radar-stat"><TjIcon nome="livro" size={30} /><b>{d.atual.total}</b><span>Questões<br />resolvidas</span></div>
        <div className="tj-radar-stat"><TjIcon nome="alvo" size={30} /><b>{d.atual.pct}%</b><span>Taxa de<br />acertos</span></div>
        <div className="tj-radar-stat"><TjIcon nome="grafico" size={30} /><b className={d.evolucao !== null && d.evolucao < 0 ? 'neg' : 'pos'}>{d.evolucao === null ? '—' : `${d.evolucao > 0 ? '+' : ''}${d.evolucao}%`}</b><span>Evolução<br />no período</span></div>
        <div className="tj-radar-stat"><TjIcon nome="fogo" size={30} /><b>{sk} {sk === 1 ? 'dia' : 'dias'}</b><span>Streak<br />de estudos</span></div>
      </div>

      <div className="tj-radar-meio">
        <div className="tj-radar-card tj-radar-anel">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" className="trilho" />
            <circle cx="60" cy="60" r="52" className="brilho" strokeDasharray={anel} strokeDashoffset={anel * (1 - d.atual.pct / 100)} />
            <circle cx="60" cy="60" r="52" className="valor" strokeDasharray={anel} strokeDashoffset={anel * (1 - d.atual.pct / 100)} />
          </svg>
          <div className="tj-radar-anel-txt">
            <span>Evolução<br />de Estudos</span>
            <b>{d.atual.pct}%</b>
            {d.evolucao !== null && <em className={d.evolucao < 0 ? 'neg' : ''}>{d.evolucao < 0 ? '▼' : '▲'} {d.evolucao > 0 ? '+' : ''}{d.evolucao}%</em>}
          </div>
        </div>
        <div className="tj-radar-card tj-radar-grafico">
          <div className="tj-radar-card-tit"><TjIcon nome="grafico" size={22} /> Evolução de Desempenho</div>
          <div className="tj-radar-plot">
            <div className="eixo">{[100, 90, 80, 70, 60].map(v => <span key={v}>{Math.round(minY + ((v - 60) / 40) * (100 - minY))}%</span>)}</div>
            <div className="area">
              <svg viewBox="-2 -4 104 108" preserveAspectRatio="none" aria-hidden="true">
                <defs><linearGradient id="tjRadarFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F5A623" stopOpacity=".45" /><stop offset="1" stopColor="#F5A623" stopOpacity="0" /></linearGradient></defs>
                {[0, 25, 50, 75, 100].map(y => <line key={y} x1="0" x2="100" y1={y} y2={y} className="grade" />)}
                {caminho.length > 1 && <polygon points={`${caminho[0].split(',')[0]},100 ${caminho.join(' ')} ${caminho[caminho.length - 1].split(',')[0]},100`} fill="url(#tjRadarFill)" />}
                {caminho.length > 1 && <polyline points={caminho.join(' ')} className="linha" />}
              </svg>
              {d.pontos.map((p, i) => p.pct === null ? null : <i key={i} className="ponto" style={{ left: `${i * passo}%`, top: `${escalaY(p.pct)}%` }} title={`${p.pct}%`} />)}
              {!pts.length && <div className="vazio">Responda questões para ver sua curva.</div>}
            </div>
            <div className="rotulos">{d.pontos.map((p, i) => <span key={i}>{p.rot}</span>)}</div>
          </div>
        </div>
      </div>

      <div className="tj-radar-pontos">
        <div className="tj-radar-card forte">
          <div className="tj-radar-card-tit"><TjIcon nome="trofeu" size={24} /> Pontos Fortes</div>
          {d.fortes.length ? d.fortes.map(x => (
            <div key={x.nome} className="tj-radar-barra"><div><span>{x.nome}</span><b>{x.pct}%</b></div><i><s style={{ width: `${x.pct}%` }} /></i></div>
          )) : <p className="tj-radar-vazio">Resolva ao menos 3 questões por disciplina.</p>}
        </div>
        <div className="tj-radar-card atencao">
          <div className="tj-radar-card-tit"><TjIcon nome="alvo" size={24} /> Pontos de Atenção</div>
          {d.atencao.length ? d.atencao.map(x => (
            <div key={x.nome} className="tj-radar-barra"><div><span>{x.nome}</span><b>{x.pct}%</b></div><i><s style={{ width: `${x.pct}%` }} /></i></div>
          )) : <p className="tj-radar-vazio">Sem dados suficientes no período.</p>}
        </div>
      </div>

      <div className="tj-radar-card tj-radar-oab">
        <TjIcon nome="calendario" size={46} strokeWidth={1.7} />
        <div className="txt"><b>Radar OAB{exame ? <> – <span>{exame.numero_exame}º Exame</span></> : null}</b><span>Acompanhe prazos, editais e novidades.</span></div>
        <button onClick={() => setVerOAB(v => !v)}>{verOAB ? 'Ocultar' : 'Ver detalhes'} <TjIcon nome="flecha" size={18} strokeWidth={2.3} /></button>
      </div>
      {verOAB && <div className="tj-radar-oab-det"><RadarOAB /></div>}

      <div className="tj-radar-card tj-radar-foco">
        <TjIcon nome="alvo" size={46} strokeWidth={1.7} />
        <div className="txt">
          <b>Foco da Semana</b>
          <span>{foco.length ? <>Reforce {foco.join(' e ')}<br />para elevar sua taxa de aprovação.</> : <>Resolva questões em várias disciplinas<br />para o Radar indicar seu foco.</>}</span>
        </div>
        <div className="arte" aria-hidden="true" />
      </div>
    </div>
  )
}
