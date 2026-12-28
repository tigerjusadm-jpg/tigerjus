'use client'
// Registra cada página aberta (exceto o admin) na jornada do visitante.
// Na primeira página da visita, guarda de onde a pessoa veio (site de origem e UTM).
import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { rastrear } from '@/lib/jornada'

export default function RastreioPublico() {
  const pathname = usePathname() || '/'
  const params = useSearchParams()
  useEffect(() => {
    if (pathname.startsWith('/admin') || pathname.startsWith('/api')) return
    // Indicação (Tigre Embaixador): o código vale em qualquer página, não só no login. Fica guardado até a pessoa criar a conta.
    try { const ref = params?.get('ref'); if (ref && /^TJ-[A-Z0-9]{6,12}$/.test(ref)) localStorage.setItem('tj_ref', ref) } catch {}
    const meta: Record<string, unknown> = {}
    try {
      if (!sessionStorage.getItem('tj-visita')) {
        sessionStorage.setItem('tj-visita', '1')
        meta.inicio_visita = true
        meta.janela = `${window.innerWidth}x${window.innerHeight}` // janela impossível para o aparelho denuncia robô
        const ref = document.referrer ? new URL(document.referrer).hostname : ''
        if (ref && ref !== window.location.hostname) meta.origem = ref
        for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) { const v = params?.get(k); if (v) meta[k] = v.slice(0, 80) }
        if (params?.get('ref')) meta.indicacao = params.get('ref')!.slice(0, 40)
      }
      if (pathname === '/checkout') { meta.plano = params?.get('plan') || null; meta.ciclo = params?.get('ciclo') || 'mensal' }
    } catch {}
    rastrear('page_view', meta, pathname)
  }, [pathname, params])
  // Primeiro toque, clique ou tecla da visita: separa gente de robô que só abre a página. Uma vez por visita, sem dizer onde tocou.
  useEffect(() => {
    if (pathname.startsWith('/admin')) return
    try { if (sessionStorage.getItem('tj-gente')) return } catch { return }
    const sinais = ['pointerdown', 'keydown', 'touchmove', 'wheel'] as const
    const tira = () => sinais.forEach(s => window.removeEventListener(s, viu))
    const viu = (e: Event) => {
      if (!e.isTrusted) return
      tira()
      try { if (sessionStorage.getItem('tj-gente')) return; sessionStorage.setItem('tj-gente', '1') } catch {}
      rastrear('interagiu', {}, pathname)
    }
    sinais.forEach(s => window.addEventListener(s, viu, { passive: true }))
    return tira
  }, [pathname])
  // Ficou 10 segundos com a página à vista. Uma vez por visita.
  useEffect(() => {
    if (pathname.startsWith('/admin')) return
    const t = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      clearInterval(t)
      try { if (sessionStorage.getItem('tj-ficou')) return; sessionStorage.setItem('tj-ficou', '1') } catch { return }
      rastrear('ficou', {}, pathname)
    }, 10_000)
    return () => clearInterval(t)
  }, [pathname])
  // Chegou a ver os preços da página inicial: a seção de planos na tela e pelo menos um toque na visita.
  // Sem o toque não conta: robô com janela muito alta "vê" a página inteira sem rolar. Uma vez por visita.
  useEffect(() => {
    if (pathname !== '/') return
    const secao = document.getElementById('planos')
    if (!secao || typeof IntersectionObserver === 'undefined') return
    let t: ReturnType<typeof setInterval> | undefined
    const olho = new IntersectionObserver(([e]) => {
      clearInterval(t)
      if (!e.isIntersecting) return
      t = setInterval(() => {
        try { if (!sessionStorage.getItem('tj-gente')) return } catch { return }
        clearInterval(t); olho.disconnect()
        try { if (sessionStorage.getItem('tj-planos')) return; sessionStorage.setItem('tj-planos', '1') } catch { return }
        rastrear('planos_vistos', {}, pathname)
      }, 1000)
    }, { rootMargin: '-40% 0px -40% 0px' })
    olho.observe(secao)
    return () => { clearInterval(t); olho.disconnect() }
  }, [pathname])
  return null
}
