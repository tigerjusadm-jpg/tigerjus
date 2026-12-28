import type { Metadata } from 'next'
import TrilhaOAB from '@/components/publico/TrilhaOAB'
import { MAX_TRILHA, montarTrilha } from '@/lib/trilha'

const title = 'A trilha da OAB: 5 questões reais para saber por onde começar — TigerJus'
const description = 'Responda 5 questões reais da 1ª fase da OAB (FGV), veja a explicação de cada uma na hora e descubra por onde começar a estudar. Grátis e sem cadastro.'
export const metadata: Metadata = {
  title, description, alternates: { canonical: '/trilha' },
  openGraph: { images: ['/opengraph-image'], title, description, url: '/trilha', siteName: 'TigerJus', type: 'website', locale: 'pt_BR' },
}
export const dynamic = 'force-dynamic'

export default async function TrilhaPage() {
  return <TrilhaOAB questoes={await montarTrilha(1 + Math.floor(Math.random() * MAX_TRILHA))} />
}
