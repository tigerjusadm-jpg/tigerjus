import Link from 'next/link'
import type { ReactNode } from 'react'
import RodapePublico from './RodapePublico'
import { SITE } from '@/lib/questoesPublicas'

// Moldura das páginas públicas de questões (/questoes-oab): topo, trilha de navegação, conteúdo e convite.
type Passo = { nome: string; href: string }
export const CADASTRO = '/login?modo=cadastro'

export default function PaginaQuestoes({ trilha, children }: { trilha: Passo[]; children: ReactNode }) {
  const dados = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: trilha.map((p, i) => ({ '@type': 'ListItem', position: i + 1, name: p.nome, item: SITE + p.href })),
  }
  return (
    <div className="pl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, '\\u003c') }} />
      <header className="pl-topo">
        <div className="pl-topo-in">
          <Link href="/" className="pl-marca">TIGERJUS</Link>
          <Link href={CADASTRO} className="qo-entrar">Criar conta grátis</Link>
        </div>
      </header>
      <main className="pl-main">
        <nav className="qo-trilha" aria-label="Você está em">
          {trilha.map((p, i) => i < trilha.length - 1
            ? <span key={p.href}><Link href={p.href}>{p.nome}</Link> › </span>
            : <span key={p.href} aria-current="page">{p.nome}</span>)}
        </nav>
        {children}
      </main>
      <RodapePublico />
    </div>
  )
}

export function Convite({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <aside className="qo-convite">
      <h2>{titulo}</h2>
      <p>{texto}</p>
      <div>
        <Link href={CADASTRO} className="qo-btn">COMEÇAR GRÁTIS</Link>
        <Link href="/desafio" className="qo-btn linha">FAZER O DESAFIO OAB</Link>
      </div>
    </aside>
  )
}

export function Texto({ t }: { t: string }) {
  return <>{t.replace(/\*\*/g, '').split(/\n+/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)}</>
}
