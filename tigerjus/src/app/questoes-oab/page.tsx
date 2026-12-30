import type { Metadata } from 'next'
import Link from 'next/link'
import PaginaQuestoes, { Convite } from '@/components/publico/PaginaQuestoes'
import CountdownOAB from '@/components/CountdownOAB'
import { DISCIPLINAS } from '@/lib/questoesPublicas'

const titulo = 'Questões da OAB comentadas por disciplina — TigerJus'
const descricao = 'Questões de provas anteriores da 1ª fase da OAB (FGV), com gabarito oficial e comentário que aponta o artigo de lei. Escolha a disciplina e estude grátis.'
export const metadata: Metadata = {
  title: titulo, description: descricao, alternates: { canonical: '/questoes-oab' },
  openGraph: { images: ['/opengraph-image'], title: titulo, description: descricao, url: '/questoes-oab', siteName: 'TigerJus', type: 'website', locale: 'pt_BR' },
}

export default function QuestoesOabPage() {
  return (
    <PaginaQuestoes trilha={[{ nome: 'Início', href: '/' }, { nome: 'Questões da OAB', href: '/questoes-oab' }]}>
      <h1 className="qo-h1">Questões da OAB comentadas</h1>
      <p className="qo-lead">Questões de provas anteriores da 1ª fase, com o gabarito oficial da FGV e um comentário que mostra o fundamento na lei. Sem cadastro para ler: escolha uma disciplina.</p>
      <p className="ds-outro" style={{ textAlign: 'left' }}><Link href="/trilha">Prefere testar o que já sabe? Faça a trilha da OAB: 5 questões reais e a explicação na hora ›</Link></p>
      <CountdownOAB />
      <ul className="qo-grade">
        {DISCIPLINAS.map(d => <li key={d.slug}><Link href={`/questoes-oab/${d.slug}`}>{d.nome}</Link></li>)}
      </ul>
      <section className="qo-bloco">
        <h2>Como é a 1ª fase da OAB</h2>
        <p>A prova tem 80 questões objetivas, com quatro alternativas cada, e dura 5 horas. Quem acerta 40 ou mais passa para a 2ª fase.</p>
        <h2>Como estudar por questões</h2>
        <p>Responda antes de abrir o gabarito. Depois leia o comentário e confira na lei o artigo citado, inclusive quando acertar. Anote a disciplina em que você mais erra e volte a ela no dia seguinte.</p>
      </section>
      <Convite titulo="Treine com correção na hora" texto="No TigerJus você responde, vê o comentário e acompanha seu desempenho por disciplina. Plano grátis: 15 questões para experimentar, sem renovação e sem cartão." />
    </PaginaQuestoes>
  )
}
