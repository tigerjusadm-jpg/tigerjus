import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import PaginaQuestoes, { Convite } from '@/components/publico/PaginaQuestoes'
import { DISCIPLINAS, acharDisciplina, questoesDaDisciplina, resumir } from '@/lib/questoesPublicas'

// Gerada na primeira visita e renovada uma vez por dia (não consulta o banco a cada acesso).
export const revalidate = 86400
export const generateStaticParams = () => []
type P = { params: Promise<{ disciplina: string }> }

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = acharDisciplina((await params).disciplina)
  if (!d) return {}
  const title = `Questões de ${d.nome} da OAB comentadas — TigerJus`
  const description = `Questões de ${d.nome} da 1ª fase da OAB (FGV) com gabarito oficial e comentário com o fundamento na lei. Leia grátis, sem cadastro.`
  const url = `/questoes-oab/${d.slug}`
  return { title, description, alternates: { canonical: url }, openGraph: { images: ['/opengraph-image'], title, description, url, siteName: 'TigerJus', type: 'website', locale: 'pt_BR' } }
}

export default async function DisciplinaPage({ params }: P) {
  const d = acharDisciplina((await params).disciplina)
  if (!d) notFound()
  const lista = await questoesDaDisciplina(d)
  if (!lista.length) notFound()
  const i = DISCIPLINAS.indexOf(d)
  const outras = [1, 2, 3, 4].map(n => DISCIPLINAS[(i + n) % DISCIPLINAS.length])
  return (
    <PaginaQuestoes trilha={[{ nome: 'Início', href: '/' }, { nome: 'Questões da OAB', href: '/questoes-oab' }, { nome: d.nome, href: `/questoes-oab/${d.slug}` }]}>
      <h1 className="qo-h1">Questões de {d.nome} da OAB</h1>
      <p className="qo-lead">{lista.length === 1 ? 'Uma questão' : `${lista.length} questões`} de provas anteriores da 1ª fase, com gabarito oficial e comentário. Tente responder antes de abrir a solução.</p>
      <ol className="qo-lista">
        {lista.map(q => (
          <li key={q.id}>
            <Link href={`/questoes-oab/${d.slug}/${q.slug}`}>
              <small>{q.exame}º Exame · Questão {q.numero}</small>
              <span>{resumir(q.enunciado, 190)}</span>
              <b>Responder e ver o comentário ›</b>
            </Link>
          </li>
        ))}
      </ol>
      <Convite titulo={`Continue treinando ${d.nome}`} texto="Na plataforma há mais questões, simulados no formato da prova e o seu aproveitamento por disciplina. Comece no plano grátis, sem cartão." />
      <nav className="qo-bloco" aria-label="Outras disciplinas">
        <h2>Outras disciplinas</h2>
        <ul className="qo-grade">{outras.map(o => <li key={o.slug}><Link href={`/questoes-oab/${o.slug}`}>{o.nome}</Link></li>)}</ul>
      </nav>
    </PaginaQuestoes>
  )
}
