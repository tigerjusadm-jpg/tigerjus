import Link from 'next/link'
import Planos from '@/components/publico/Planos'
import RodapePublico from '@/components/publico/RodapePublico'
import { metaPublica } from '@/lib/metaPublica'

export const metadata = metaPublica('/planos', 'Planos e preços — TigerJus', 'Compare os planos do TigerJus para a 1ª fase da OAB. Pagamento por Pix, sem renovação automática e com reembolso integral em até 7 dias.')
export default function PlanosPage() {
  return (
    <div className="lp">
      <header className="pl-topo"><div className="pl-topo-in"><Link href="/" className="pl-marca">TIGERJUS</Link><Link href="/login?modo=cadastro" className="qo-entrar">Criar conta grátis</Link></div></header>
      <main><Planos titulo="h1" /></main>
      <RodapePublico />
    </div>
  )
}
