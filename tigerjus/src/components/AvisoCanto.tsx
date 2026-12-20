'use client'
// Aviso no canto da tela (site e plataforma). Some sozinho na data de "ate" ou quando a pessoa fecha.
// Para um aviso novo: troque id, ate e os textos.
import { useEffect, useState } from 'react'

const AVISO = {
  id: 'pix_resolvido_dez2026',
  ate: '2026-12-27T23:59:59-03:00',
  titulo: 'Pagamento por Pix resolvido',
  texto: 'O QR Code já está funcionando. Assine, pague e o acesso é liberado.',
  botao: 'VER PLANOS',
}
const CHAVE = `tj_aviso_${AVISO.id}`

export default function AvisoCanto({ onAbrir, app }: { onAbrir: () => void; app?: boolean }) {
  const [ver, setVer] = useState(false)
  useEffect(() => {
    if (Date.now() > Date.parse(AVISO.ate)) return
    try { if (localStorage.getItem(CHAVE)) return } catch {}
    const t = setTimeout(() => setVer(true), 1200)
    return () => clearTimeout(t)
  }, [])
  if (!ver) return null
  const fechar = () => { setVer(false); try { localStorage.setItem(CHAVE, '1') } catch {} }
  return (
    <aside className={`tj-aviso-canto${app ? ' no-app' : ''}`} role="status">
      <button className="tj-aviso-x" onClick={fechar} aria-label="Fechar aviso">✕</button>
      <strong>✅ {AVISO.titulo}</strong>
      <p>{AVISO.texto}</p>
      <button className="tj-aviso-cta" onClick={() => { fechar(); onAbrir() }}>{AVISO.botao}</button>
    </aside>
  )
}
