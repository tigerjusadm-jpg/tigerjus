'use client'
import { useEffect, useRef, useState } from 'react'
import { getNivelByXp, getNextNivel } from '@/lib/planos'

// Abertura da área logada (4,2 s) montada em DOM com os dados REAIS do aluno.
// Uma vez por sessão · pulável (toque/clique/tecla) · failsafe 4,6 s · respeita reduced-motion.
const CHAVE = 'tigerjus-abertura-v1'

type Props = { nome?: string | null; xp?: number | null }

export default function AberturaLogada({ nome, xp }: Props) {
  const [fase, setFase] = useState<'off' | 'on' | 'saindo'>('off')
  const [prog, setProg] = useState(0)
  const fechado = useRef(false)

  useEffect(() => {
    try {
      if (sessionStorage.getItem(CHAVE)) return
      sessionStorage.setItem(CHAVE, '1')
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    } catch { return }
    setFase('on')
  }, [])

  const xpReal = Math.max(0, Math.floor(Number(xp) || 0))
  const niv = getNivelByXp(xpReal)
  const prox = getNextNivel(xpReal)
  const max = niv.xp_max == null
  const pct = max ? 100 : Math.max(0, Math.min(100, Math.round(((xpReal - niv.xp_min) / ((niv.xp_max as number) + 1 - niv.xp_min)) * 100)))
  const falta = max ? 0 : (niv.xp_max as number) + 1 - xpReal
  const primeiro = (nome || '').trim().split(/\s+/)[0] || 'Tigre'

  useEffect(() => {
    if (fase !== 'on') return
    const fechar = () => {
      if (fechado.current) return; fechado.current = true
      setFase('saindo'); setTimeout(() => setFase('off'), 260)
    }
    // contador de XP: 2,45 s → 3,7 s
    let raf = 0; const t0 = performance.now()
    const passo = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - t0 - 2450) / 1250))
      setProg(1 - Math.pow(1 - k, 3))
      if (k < 1) raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    const fim = setTimeout(fechar, 4200)
    const failsafe = setTimeout(() => setFase('off'), 4600)
    const tecla = (e: KeyboardEvent) => { if (['Escape', 'Enter', ' '].includes(e.key)) fechar() }
    window.addEventListener('keydown', tecla)
    const ov = document.querySelector('.tj-abertura') as HTMLElement | null
    ov?.addEventListener('pointerdown', fechar)
    return () => {
      cancelAnimationFrame(raf); clearTimeout(fim); clearTimeout(failsafe)
      window.removeEventListener('keydown', tecla); ov?.removeEventListener('pointerdown', fechar)
    }
  }, [fase, xpReal])

  if (fase === 'off') return null
  return (
    <div className={`tj-abertura${fase === 'saindo' ? ' saindo' : ''}`} role="presentation" aria-hidden="true">
      <div className="tj-ab-quadro">
        <div className="tj-ab-particulas">{Array.from({ length: 18 }).map((_, i) => <i key={i} style={{ ['--i' as any]: i, left: `${(i * 37) % 97}%`, bottom: `${(i * 23) % 40}%` }} />)}</div>
        <div className="tj-ab-escudo">
          <svg viewBox="0 0 200 220" className="tj-ab-hex"><polygon points="100,6 192,58 192,162 100,214 8,162 8,58" /></svg>
          <img src="/icones3d/tigre-hero.webp" alt="" width={360} height={360} />
          <span className="tj-ab-brilho" />
        </div>
        <div className="tj-ab-marca">TIGERJUS</div>
        <div className="tj-ab-ola">Olá, {primeiro}!</div>
        <div className="tj-ab-frase">
          Você é um <b>{niv.nome}</b>{max ? <> — você chegou ao topo da selva!</> : prox ? <> — faltam <b>{falta.toLocaleString('pt-BR')} XP</b> pra virar {prox.nome}</> : null}
        </div>
        <div className="tj-ab-badge">NÍVEL • {niv.nome.toUpperCase()}</div>
        <div className="tj-ab-xp">
          <div className="tj-ab-xp-num">{Math.round(xpReal * prog).toLocaleString('pt-BR')} <small>XP</small></div>
          <div className="tj-ab-barra"><span style={{ width: `${pct * prog}%` }} /></div>
          <div className="tj-ab-pct">{Math.round(pct * prog)}%</div>
        </div>
        <div className="tj-ab-final">{max ? 'Nível máximo alcançado • topo da selva' : `Próximo nível • ${prox?.nome ?? ''}`}</div>
        <div className="tj-ab-toque">Toque para continuar</div>
      </div>
    </div>
  )
}
