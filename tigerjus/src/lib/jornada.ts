// Jornada dos visitantes: grava, pelo servidor (/api/track), as páginas que cada visitante
// abre no site e as etapas que ele cumpre (login, checkout, Pix). O visitante é um código
// aleatório guardado no navegador (sem cookie de terceiros, sem dado pessoal). Quando a
// pessoa está logada, o token vai junto e o servidor liga o visitante à conta do aluno.
'use client'
import { supabase } from '@/lib/supabase'

const CHAVE = 'tj-visitante'

export function idVisitante(): string {
  try {
    let v = localStorage.getItem(CHAVE)
    if (!v || !/^[a-z0-9]{8,40}$/.test(v)) {
      v = (Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 24)
      localStorage.setItem(CHAVE, v)
    }
    return v
  } catch {
    return 'semstorage' + Math.random().toString(36).slice(2, 10)
  }
}

export async function rastrear(evento: string, meta: Record<string, unknown> = {}, pagina?: string) {
  if (typeof navigator !== 'undefined' && navigator.webdriver) return // navegador automático não é visitante
  try {
    if (typeof window === 'undefined') return
    let token = ''
    try { token = (await supabase.auth.getSession()).data.session?.access_token || '' } catch {}
    await fetch('/api/track', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ visitante: idVisitante(), evento, pagina: pagina ?? window.location.pathname, meta }),
    })
  } catch {}
}
