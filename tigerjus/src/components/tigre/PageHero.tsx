// Cabeçalho padrão das páginas do TigerJus (identidade Tigre).
// Título em serifa, emoji, subtítulo e a arte do tigre à direita.
// Estilos em globals.css (bloco "IDENTIDADE TIGRE", classes .tj-hero*).
import type { ReactNode } from 'react'

export type ArteHero = 'perfil' | 'rugido' | 'justica' | 'nenhuma'

export default function PageHero({
  titulo, emoji, subtitulo, arte = 'perfil', children,
}: {
  titulo: ReactNode
  emoji?: string
  subtitulo?: ReactNode
  arte?: ArteHero
  children?: ReactNode
}) {
  return (
    <header className="tj-hero">
      {arte !== 'nenhuma' && <div className={`tj-hero-arte ${arte}`} aria-hidden="true" />}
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
