import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import PaginaQuestoes, { Convite, Texto } from '@/components/publico/PaginaQuestoes'
import { acharDisciplina, questoesDaDisciplina, resumir } from '@/lib/questoesPublicas'

export const revalidate = 86400
export const generateStaticParams = () => []
type P = { params: Promise<{ disciplina: string; questao: string }> }

async function carregar(p: P['params']) {
  const { disciplina, questao } = await p
  const d = acharDisciplina(disciplina)
  if (!d || !/^exame-\d{1,3}-questao-\d{1,3}$/.test(questao)) return null
  const lista = await questoesDaDisciplina(d)
  const i = lista.findIndex(q => q.slug === questao)
  return i < 0 ? null : { d, q: lista[i], proxima: lista.length > 1 ? lista[(i + 1) % lista.length] : null }
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const r = await carregar(params)
  if (!r) return {}
  const title = `Questão ${r.q.numero} do ${r.q.exame}º Exame da OAB: ${r.d.nome} comentada`
  const description = resumir(r.q.enunciado, 155)
  const url = `/questoes-oab/${r.d.slug}/${r.q.slug}`
  return { title, description, alternates: { canonical: url }, openGraph: { images: ['/opengraph-image'], title, description, url, siteName: 'TigerJus', type: 'article', locale: 'pt_BR' } }
}

export default async function QuestaoPage({ params }: P) {
  const r = await carregar(params)
  if (!r) notFound()
  const { d, q, proxima } = r
  const limpo = (t: string) => t.replace(/\*\*/g, '').trim()
  const certa = q.opcoes.find(o => o.letra === q.correta)
  // Dados de "perguntas e respostas de educação" do Google: só o que já está escrito na página.
  const quiz = certa && {
    '@context': 'https://schema.org/', '@type': 'Quiz',
    about: { '@type': 'Thing', name: d.nome },
    educationalAlignment: [{ '@type': 'AlignmentObject', alignmentType: 'educationalSubject', targetName: d.nome }],
    hasPart: [{
      '@type': 'Question', eduQuestionType: 'Flashcard', text: limpo(q.enunciado),
      acceptedAnswer: { '@type': 'Answer', text: `Alternativa ${certa.letra}: ${limpo(certa.texto)}` },
    }],
  }
  return (
    <PaginaQuestoes trilha={[{ nome: 'Início', href: '/' }, { nome: 'Questões da OAB', href: '/questoes-oab' }, { nome: d.nome, href: `/questoes-oab/${d.slug}` }, { nome: `${q.exame}º Exame, questão ${q.numero}`, href: `/questoes-oab/${d.slug}/${q.slug}` }]}>
      {quiz && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(quiz).replace(/</g, '\\u003c') }} />}
      <article className="qo-questao">
        <h1 className="qo-h1 menor">Questão {q.numero} do {q.exame}º Exame da OAB: {d.nome}</h1>
        <div className="qo-enunciado"><Texto t={q.enunciado} /></div>
        <ol className="qo-opcoes">{q.opcoes.map(o => <li key={o.letra}><b>{o.letra}</b><span>{o.texto}</span></li>)}</ol>
        <details className="qo-gabarito">
          <summary>Ver gabarito e comentário</summary>
          <p className="qo-certa">Gabarito oficial: <strong>alternativa {q.correta}</strong></p>
          <Texto t={q.comentario} />
        </details>
        <p className="qo-fonte">Questão da 1ª fase do {q.exame}º Exame de Ordem Unificado (FGV). Comentário do TigerJus, de caráter educativo.</p>
      </article>
      {proxima && <Link className="qo-proxima" href={`/questoes-oab/${d.slug}/${proxima.slug}`}><small>Próxima questão de {d.nome}</small><span>{resumir(proxima.enunciado, 120)}</span></Link>}
      <Convite titulo="Acertou? Teste mais 15 grátis" texto="Crie sua conta e responda com correção na hora, XP e desempenho por disciplina. Sem cartão." />
    </PaginaQuestoes>
  )
}
