import { metaPublica } from '@/lib/metaPublica'
import PaginaLegal from '@/components/publico/PaginaLegal'
import { TERMOS } from '@/lib/textosLegais'

export const metadata = metaPublica('/termos', 'Termos de Uso — TigerJus', 'Regras de uso do TigerJus, plataforma de estudos para a 1ª fase da OAB.')
export default function TermosPage() { return <PaginaLegal md={TERMOS} /> }
