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
        const ref = document.referrer ? new URL(document.referrer).hostname : ''
        if (ref && ref !== window.location.hostname) meta.origem = ref
        for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) { const v = params?.get(k); if (v) meta[k] = v.slice(0, 80) }
        if (params?.get('ref')) meta.indicacao = params.get('ref')!.slice(0, 40)
      }
      if (pathname === '/checkout') { meta.plano = params?.get('plan') || null; meta.ciclo = params?.get('ciclo') || 'mensal' }
    } catch {}
    rastrear('page_view', meta, pathname)
  }, [pathname, params])
  return null
}
