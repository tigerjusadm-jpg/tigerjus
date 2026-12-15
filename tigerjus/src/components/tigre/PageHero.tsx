// Cabeçalho padrão das páginas do TigerJus (identidade Tigre).
// Título em serifa, emoji, subtítulo e a arte do tigre à direita.
// Estilos em globals.css (bloco "IDENTIDADE TIGRE", classes .tj-hero*).
import type { ReactNode } from 'react'

export type ArteHero = 'perfil' | 'tigre' | 'rugido' | 'justica' | 'nenhuma'

export default function PageHero({
  titulo, emoji, subtitulo, arte = 'perfil', justicaCentro = false, compacto = false, sublinhado = false, children,
}: {
  titulo: ReactNode
  emoji?: string
  subtitulo?: ReactNode
  arte?: ArteHero
  /** Estátua da Justiça ao centro, atrás do título (skin do Quiz). */
  justicaCentro?: boolean
  /** Título menor e menos espaço (skins de Simulados e listas). */
  compacto?: boolean
  /** Traço âmbar sob o título (skin de Flashcards). */
  sublinhado?: boolean
  children?: ReactNode
}) {
  return (
    <header className={`tj-hero${compacto ? ' compacto' : ''}${sublinhado ? ' sublinhado' : ''}`}>
      {arte === 'justica' && <div className="tj-hero-arte perfil" aria-hidden="true" />}
      {arte !== 'nenhuma' && <div className={`tj-hero-arte ${arte}`} aria-hidden="true" />}
      {justicaCentro && <div className="tj-hero-arte justica-centro" aria-hidden="true" />}
      <div className="tj-hero-texto">
        <h1 className="tj-hero-titulo">
          <span>{titulo}</span>
          {emoji && <span className="tj-hero-emoji" aria-hidden="true">{emoji}</span>}
        </h1>
        {subtitulo && <p className="tj-hero-sub">{subtitulo}</p>}
      </div>
      {children && <div className="tj-hero-extra">{children}</div>}
    </header>
  )
}
