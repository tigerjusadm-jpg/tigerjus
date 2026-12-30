'use client'
// Pergunta, nas páginas públicas, se pode guardar o código que conta visitas (LGPD). Recusar não muda nada no site.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { escolhaMedicao, escolherMedicao } from '@/lib/jornada'

// Fora de quem já está estudando, do painel e das telas de entrar e pagar (lá nada pode cobrir o botão).
const FORA = /^\/(admin|plataforma|dashboard|checkout|login|auth|reset-password|confirmar-email|bem-vindo|liberado)(\/|$)/

export default function AvisoMedicao() {
  const caminho = usePathname() || '/'
  const [abrir, setAbrir] = useState(false)
  useEffect(() => {
    if (escolhaMedicao()) return
    // Aparece depois do primeiro movimento, para não cobrir a primeira tela.
    const viu = () => setAbrir(true)
    const sinais = ['scroll', 'pointerdown', 'keydown'] as const
    sinais.forEach(s => window.addEventListener(s, viu, { passive: true, once: true }))
    return () => sinais.forEach(s => window.removeEventListener(s, viu))
  }, [])
  if (!abrir || FORA.test(caminho)) return null
  const responder = (sim: boolean) => { escolherMedicao(sim); setAbrir(false) }
  return (
    <section className="av-med" aria-label="Medição de visitas">
      <p>Podemos guardar um código neste aparelho para contar visitas? Sem publicidade. <Link href="/privacidade">Privacidade</Link></p>
      <div><button type="button" onClick={() => responder(false)}>Recusar</button><button type="button" onClick={() => responder(true)}>Aceitar</button></div>
    </section>
  )
}
