import type { Metadata } from 'next'
import PaginaQuestoes from '@/components/publico/PaginaQuestoes'
import ConfiraSuaNota from '@/components/publico/ConfiraSuaNota'
import { PROVA, gabaritoValido, provaDeEnsaio } from '@/lib/gabaritoProva'

const title = `Confira sua nota na 1ª fase do ${PROVA.exame}º Exame da OAB — TigerJus`
const description = `Marque as suas respostas da prova de ${PROVA.data} e veja sua nota preliminar com o gabarito oficial da FGV. Grátis, sem login.`
export const metadata: Metadata = {
  title, description, alternates: { canonical: '/confira-sua-nota' },
  openGraph: { images: ['/opengraph-image'], title, description, url: '/confira-sua-nota', siteName: 'TigerJus', type: 'website', locale: 'pt_BR' },
}
export const dynamic = 'force-dynamic'

export default async function NotaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ensaio = process.env.NOTA_ENSAIO === '1' ? (await searchParams).ensaio : undefined
  const prova = ensaio ? provaDeEnsaio(ensaio === 'gabarito') : PROVA
  // Gabarito com erro de digitação não vai para a tela: a página segue em "aguardando".
  const gabarito = prova.gabarito && gabaritoValido(prova.gabarito) ? prova.gabarito : null
  return (
    <PaginaQuestoes trilha={[{ nome: 'Início', href: '/' }, { nome: 'Confira sua nota', href: '/confira-sua-nota' }]}>
      <ConfiraSuaNota exame={prova.exame} data={prova.data} aberta={Date.now() >= Date.parse(prova.abre)} gabarito={gabarito} />
    </PaginaQuestoes>
  )
}
