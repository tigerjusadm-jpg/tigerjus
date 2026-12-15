'use client'
import { useEffect, useRef, useState } from 'react'

// Abertura da landing (3,2 s) — só na 1ª visita, sem bloquear clique/rolagem.
// Abaixo de 768 px usa a versão vertical (720×1280); a partir daí, a horizontal (1280×720).
// Só UM dos vídeos é baixado: as <source> são montadas apenas para a variante escolhida.
// Banner promocional da landing (quando for habilitado): fica OCULTO enquanto a animação toca
// e entra com fade depois que ela termina ou é pulada (html[data-hero-anim] no globals.css).
const CHAVE = 'tigerjus-hero-anim-v1'
const VARIANTES = {
  // poster = 1º frame do próprio vídeo (preto com partículas): nada pisca antes de o vídeo começar
  mobile: { base: '/animacao/animacao-landing-mobile', poster: '/animacao/inicio-landing-mobile-v1.jpg' },
  desktop: { base: '/animacao/animacao-landing-hero', poster: '/animacao/inicio-landing-desktop-v1.jpg' },
}

export default function HeroAnimacao() {
  const [fase, setFase] = useState<'off' | 'on' | 'saindo'>('off')
  const [variante, setVariante] = useState<'mobile' | 'desktop'>('desktop')
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const html = document.documentElement
    const naoToca = () => { if (document.getElementById('lp-anim-on')) html.dataset.heroAnim = 'fim' }
    try {
      if (localStorage.getItem(CHAVE)) return naoToca()
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return naoToca()
      const c = (navigator as any).connection
      if (c && (c.saveData || /2g/.test(c.effectiveType || ''))) return naoToca()
      localStorage.setItem(CHAVE, '1')
    } catch { return naoToca() }
    setVariante(window.innerWidth < 768 ? 'mobile' : 'desktop')
    document.documentElement.dataset.heroAnim = '1'
    setFase('on')
  }, [])

  useEffect(() => {
    if (fase !== 'on') return
    let feito = false
    const encerrar = () => {
      if (feito) return; feito = true
      setFase('saindo'); setTimeout(() => setFase('off'), 300)
      document.documentElement.dataset.heroAnim = 'fim'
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
  const v = VARIANTES[variante]
  return (
    <div className={`tj-hero-anim${fase === 'saindo' ? ' saindo' : ''}`} aria-hidden="true">
      <video key={variante} ref={ref} muted playsInline autoPlay preload="none" poster={v.poster} disablePictureInPicture>
        <source src={`${v.base}.webm`} type="video/webm" />
        <source src={`${v.base}.mp4`} type="video/mp4" />
      </video>
    </div>
  )
}
