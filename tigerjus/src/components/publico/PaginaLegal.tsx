'use client'
import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'
import RodapePublico from './RodapePublico'
import TemaClaroPublico from './TemaClaroPublico'

// Página legal pública: renderiza o texto (markdown simples: #, ##, listas, tabelas, **negrito**, ---).
function inline(t: string): ReactNode {
  // **negrito** e ~~riscado~~ (preço normal riscado em vermelho)
  return t.split(/(\*\*[^*]+\*\*|~~[^~]+~~)/g).map((p, i) => p.startsWith('**') && p.endsWith('**')
    ? <strong key={i}>{p.slice(2, -2)}</strong>
    : p.startsWith('~~') && p.endsWith('~~')
      ? <s key={i} style={{ textDecorationColor: '#ef4444', textDecorationThickness: 2 }}>{p.slice(2, -2)}</s>
      : <Fragment key={i}>{p}</Fragment>)
}

function Documento({ md }: { md: string }) {
  const linhas = md.split('\n')
  const out: ReactNode[] = []
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
    if (!l.trim()) continue
    if (l.startsWith('# ')) { out.push(<h1 key={i}>{inline(l.slice(2))}</h1>); continue }
    if (l.startsWith('## ')) { out.push(<h2 key={i}>{inline(l.slice(3))}</h2>); continue }
    if (l.trim() === '---') { out.push(<hr key={i} />); continue }
    if (/^Última atualização/.test(l)) { out.push(<p key={i} className="pl-data">{l}</p>); continue }
    if (l.startsWith('- ')) {
      const itens: string[] = []
      while (i < linhas.length && linhas[i].startsWith('- ')) { itens.push(linhas[i].slice(2)); i++ }
      i--; out.push(<ul key={i}>{itens.map((t, k) => <li key={k}>{inline(t)}</li>)}</ul>); continue
    }
    if (l.startsWith('|')) {
      const rows: string[][] = []
      while (i < linhas.length && linhas[i].startsWith('|')) {
        const cells = linhas[i].split('|').slice(1, -1).map(c => c.trim())
        if (!cells.every(c => /^-+$/.test(c))) rows.push(cells)
        i++
      }
      i--
      const [cab, ...corpo] = rows
      out.push(<div key={i} className="pl-tabela"><table><thead><tr>{cab.map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead>
        <tbody>{corpo.map((r, k) => <tr key={k}>{r.map((c, m) => <td key={m}>{inline(c)}</td>)}</tr>)}</tbody></table></div>)
      continue
    }
    out.push(<p key={i}>{inline(l)}</p>)
  }
  return <>{out}</>
}

export default function PaginaLegal({ md }: { md: string }) {
  return (
    <div className="pl">
      <TemaClaroPublico />
      <header className="pl-topo">
        <div className="pl-topo-in">
          <Link href="/" className="pl-marca">TIGERJUS</Link>
          <Link href="/" className="pl-voltar">← Voltar ao início</Link>
        </div>
      </header>
      <main className="pl-main">
        <article className="pl-doc"><Documento md={md} /></article>
      </main>
      <RodapePublico />
    </div>
  )
}
