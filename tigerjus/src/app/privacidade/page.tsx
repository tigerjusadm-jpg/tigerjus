import { metaPublica } from '@/lib/metaPublica'
import PaginaLegal from '@/components/publico/PaginaLegal'
import { PRIVACIDADE } from '@/lib/textosLegais'

export const metadata = metaPublica('/privacidade', 'Política de Privacidade — TigerJus', 'Quais dados o TigerJus usa, para quê e como pedir acesso ou exclusão, conforme a LGPD.')
export default function PrivacidadePage() { return <PaginaLegal md={PRIVACIDADE} /> }
