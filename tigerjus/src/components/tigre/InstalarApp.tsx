'use client'
import { useEffect, useState } from 'react'

// "Instalar o app TigerJus": coloca o ícone do TigerJus na tela inicial do celular (PWA).
// Android/Chrome/Edge: usa o pedido nativo de instalação. iPhone/iPad: o Safari não tem botão
// automático, então mostramos o passo a passo. Já instalado (aberto pelo ícone): não aparece.

type Plataforma = 'ios' | 'ios-outro' | 'android' | 'desktop'
let pedidoNativo: any = null
const ouvintes = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); pedidoNativo = e; ouvintes.forEach(f => f()) })
  window.addEventListener('appinstalled', () => { pedidoNativo = null; ouvintes.forEach(f => f()) })
}

function detectar(): Plataforma {
  const ua = navigator.userAgent || ''
  const ios = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1)
  if (ios) return /Instagram|FBAN|FBAV|Line\/|TikTok|WhatsApp/i.test(ua) ? 'ios-outro' : 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}
function instalado() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
}

export default function InstalarApp({ variante = 'card', className = '' }: { variante?: 'card' | 'botao'; className?: string }) {
  const [pronto, setPronto] = useState(false)
  const [oculto, setOculto] = useState(true)
  const [plat, setPlat] = useState<Plataforma>('desktop')
  const [nativo, setNativo] = useState(false)
  const [aberto, setAberto] = useState(false)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    setPlat(detectar()); setOculto(instalado()); setNativo(!!pedidoNativo); setPronto(true)
    const f = () => { setNativo(!!pedidoNativo); setOculto(instalado()) }
    ouvintes.add(f); return () => { ouvintes.delete(f) }
  }, [])

  if (!pronto || oculto) return null
  const link = `${location.origin}/app`

  const instalar = async () => {
    if (pedidoNativo) {
      try { pedidoNativo.prompt(); await pedidoNativo.userChoice } catch {}
      pedidoNativo = null; setNativo(false); return
    }
    setAberto(true)
  }
  const copiar = async () => {
    try {
      if (navigator.share && plat !== 'desktop') { await navigator.share({ title: 'TigerJus', text: 'Instale o app TigerJus no seu celular', url: link }); return }
      await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000)
    } catch {}
  }

  const icone = <img src="/app-icon?s=192" alt="" width={56} height={56} className="tj-inst-ico" />

  return (
    <>
      {variante === 'botao' ? (
        <button type="button" className={`tj-inst-botao ${className}`} onClick={instalar}>
          {icone}<span><b>Instalar o app TigerJus</b><small>Ícone na tela do celular</small></span>
        </button>
      ) : (
        <div className={`tj-inst-card ${className}`}>
          {icone}
          <div className="tj-inst-txt">
            <b>Instale o app TigerJus</b>
            <span>Coloque o tigre na tela do seu celular e abra a plataforma com um toque, já logado.</span>
          </div>
          <div className="tj-inst-acoes">
            <button type="button" className="tj-inst-btn ouro" onClick={instalar}>{nativo ? 'INSTALAR AGORA' : 'COMO INSTALAR'}</button>
            <button type="button" className="tj-inst-btn linha" onClick={copiar}>{copiado ? 'LINK COPIADO ✓' : 'ENVIAR LINK DO APP'}</button>
          </div>
        </div>
      )}

      {aberto && (
        <div className="tj-inst-fundo" role="dialog" aria-modal="true" aria-label="Como instalar o app TigerJus" onClick={() => setAberto(false)}>
          <div className="tj-inst-modal" onClick={e => e.stopPropagation()}>
            <div className="tj-inst-modal-topo">{icone}<div><b>Instalar o TigerJus</b><small>Leva 10 segundos</small></div>
              <button type="button" className="tj-inst-fechar" aria-label="Fechar" onClick={() => setAberto(false)}>✕</button></div>
            {plat === 'ios' && <ol>
              <li>Toque no botão <b>Compartilhar</b> <span className="tj-inst-sinal" aria-hidden="true">⬆︎</span> (na barra do navegador).</li>
              <li>Role a lista e toque em <b>Adicionar à Tela de Início</b>.</li>
              <li>Toque em <b>Adicionar</b>. O tigre aparece na sua tela.</li>
            </ol>}
            {plat === 'ios-outro' && <ol>
              <li>Este navegador de dentro do app não instala atalhos. Toque em <b>⋯</b> e escolha <b>Abrir no Safari</b>.</li>
              <li>No Safari, toque em <b>Compartilhar</b> <span className="tj-inst-sinal" aria-hidden="true">⬆︎</span> e depois em <b>Adicionar à Tela de Início</b>.</li>
            </ol>}
            {plat === 'android' && <ol>
              <li>Toque no menu <b>⋮</b> do navegador (canto de cima).</li>
              <li>Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>
              <li>Confirme. O tigre aparece na sua tela.</li>
            </ol>}
            {plat === 'desktop' && <ol>
              <li>No Chrome ou Edge, clique no ícone de <b>instalar</b> na barra de endereço (ou menu <b>⋮</b> → <b>Instalar TigerJus</b>).</li>
              <li>No celular, abra <b>{link.replace(/^https?:\/\//, '')}</b> e siga o passo a passo.</li>
            </ol>}
            <button type="button" className="tj-inst-btn linha" onClick={copiar}>{copiado ? 'LINK COPIADO ✓' : 'COPIAR LINK DO APP'}</button>
          </div>
        </div>
      )}
    </>
  )
}
