'use client'
import { useEffect, useRef, useState } from 'react'

// Abertura da landing (3,2 s) — só na 1ª visita, só ≥768px, sem bloquear clique/rolagem.
const CHAVE = 'tigerjus-hero-anim-v1'

export default function HeroAnimacao() {
  const [fase, setFase] = useState<'off' | 'on' | 'saindo'>('off')
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    try {
      if (localStorage.getItem(CHAVE)) return
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (window.innerWidth < 768) return
      const c = (navigator as any).connection
      if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return
      localStorage.setItem(CHAVE, '1')
    } catch { return }
    setFase('on')
  }, [])

  useEffect(() => {
    if (fase !== 'on') return
    let feito = false
    const encerrar = () => {
      if (feito) return; feito = true
      setFase('saindo'); setTimeout(() => setFase('off'), 300)
    }
    const v = ref.current
    v?.play().catch(encerrar)
    v?.addEventListener('ended', encerrar)
    v?.addEventListener('error', encerrar)
    const opts = { passive: true, capture: true } as AddEventListenerOptions
    const evs = ['wheel', 'scroll', 'touchmove', 'pointerdown', 'keydown']
    evs.forEach(e => window.addEventListener(e, encerrar, opts))
    const foco = (e: FocusEvent) => { if ((e.target as HTMLElement)?.closest?.('a,button')) encerrar() }
    window.addEventListener('focusin', foco)
    const t = setTimeout(encerrar, 3600)
    return () => {
      clearTimeout(t); evs.forEach(e => window.removeEventListener(e, encerrar, opts))
      window.removeEventListener('focusin', foco)
      v?.removeEventListener('ended', encerrar); v?.removeEventListener('error', encerrar)
    }
  }, [fase])

  if (fase === 'off') return null
  return (
    <div className={`tj-hero-anim${fase === 'saindo' ? ' saindo' : ''}`} aria-hidden="true">
      <video ref={ref} muted playsInline autoPlay preload="auto" poster="/animacao/poster-landing.jpg" disablePictureInPicture>
        <source src="/animacao/animacao-landing-hero.webm" type="video/webm" />
        <source src="/animacao/animacao-landing-hero.mp4" type="video/mp4" />
      </video>
    </div>
  )
}
