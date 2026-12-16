'use client'
import { useEffect } from 'react'

// Abertura da landing — v2 (auditoria 15/12/2026): 5,5 s, montada no PRÓPRIO hero publicado.
//  0,2–1,0 s  tigre entra no card + faixa de luz
//  0,8 s      selo "1ª FASE DA OAB • IA + GAMIFICAÇÃO"
//  1,0–2,25 s headline surge linha a linha (4 linhas)
//  1,95–2,6 s subtexto, botões e fileira de estatísticas
//  2,6–5,2 s  quadro final parado e legível (≈3 s)
//  5,2–5,5 s  fade da capa → página completa
// Como a animação É o hero publicado, o quadro final é idêntico ao hero: nenhum texto ou layout troca.
// O CSS da animação é injetado ANTES do primeiro paint (script em app/page.tsx), então não há "flash" da
// página antes da abertura. Este componente só cuida de: marcar a visita, pular (rolar/tocar/tecla) e encerrar.
// Só na 1ª visita (chave v2 → quem viu a abertura antiga vê a nova uma vez). Sem bloquear clique nem rolagem.
// Movimento reduzido: não anima.
export const CHAVE_ABERTURA = 'tigerjus-hero-anim-v2'

export default function HeroAnimacao() {
  useEffect(() => {
    const html = document.documentElement
    if (!document.getElementById('lp-anim-on')) return
    try { localStorage.setItem(CHAVE_ABERTURA, '1') } catch {}
    let feito = false
    const encerrar = () => {
      if (feito) return; feito = true
      html.dataset.heroAnim = 'fim'
      limpar()
    }
    const opts = { passive: true, capture: true } as AddEventListenerOptions
    const evs = ['wheel', 'touchmove', 'pointerdown', 'keydown', 'scroll']
    evs.forEach(e => window.addEventListener(e, encerrar, opts))
    const foco = (e: FocusEvent) => { if ((e.target as HTMLElement)?.closest?.('a,button')) encerrar() }
    window.addEventListener('focusin', foco)
    const t = setTimeout(encerrar, 5500)
    function limpar() {
      clearTimeout(t)
      evs.forEach(e => window.removeEventListener(e, encerrar, opts))
      window.removeEventListener('focusin', foco)
    }
    return limpar
  }, [])
  return null
}
