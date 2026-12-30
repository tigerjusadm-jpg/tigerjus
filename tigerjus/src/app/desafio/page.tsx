import type { Metadata } from 'next'
import PaginaQuestoes from '@/components/publico/PaginaQuestoes'
import DesafioOAB from '@/components/publico/DesafioOAB'
import { MAX_DESAFIO, montarDesafio, notaValida, numeroValido } from '@/lib/desafio'

type P = { searchParams: Promise<Record<string, string | string[] | undefined>> }
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export async function generateMetadata({ searchParams }: P): Promise<Metadata> {
  const nota = notaValida(um((await searchParams).n))
  const title = 'Desafio OAB grátis: você acerta quantas de 10? — TigerJus'
  const description = 'Responda 10 questões reais da 1ª fase da OAB (FGV), veja sua nota na hora e desafie os amigos. Grátis, resultado na hora.'
  return {
    title, description, alternates: { canonical: '/desafio' },
    openGraph: {
      title: nota === null ? title : `Acertei ${nota} de 10 no Desafio OAB. E você?`, description, url: '/desafio', siteName: 'TigerJus', type: 'website', locale: 'pt_BR',
      images: [{ url: nota === null ? '/desafio/imagem' : `/desafio/imagem?n=${nota}`, width: 1200, height: 630 }],
    },
  }
}

export default async function DesafioPage({ searchParams }: P) {
  const sp = await searchParams
  const convite = numeroValido(um(sp.s))
  const numero = convite ?? 1 + Math.floor(Math.random() * MAX_DESAFIO)
  return (
    <PaginaQuestoes trilha={[{ nome: 'Início', href: '/' }, { nome: 'Desafio OAB', href: '/desafio' }]}>
      <DesafioOAB key={numero} numero={numero} questoes={await montarDesafio(numero)} notaAmigo={convite ? notaValida(um(sp.n)) : null} />
    </PaginaQuestoes>
  )
}
