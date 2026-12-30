import { metaPublica } from '@/lib/metaPublica'
import PaginaLegal from '@/components/publico/PaginaLegal'
import { ASSINATURA } from '@/lib/textosLegais'

export const metadata = metaPublica('/assinatura', 'Assinatura, Renovação, Cancelamento e Arrependimento — TigerJus', 'Pix, sem renovação automática e reembolso integral em até 7 dias: as regras de assinatura do TigerJus.')
export default function AssinaturaPage() { return <PaginaLegal md={ASSINATURA} /> }
