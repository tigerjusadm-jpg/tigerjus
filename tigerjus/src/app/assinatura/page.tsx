import type { Metadata } from 'next'
import PaginaLegal from '@/components/publico/PaginaLegal'
import { ASSINATURA } from '@/lib/textosLegais'

export const metadata: Metadata = { title: 'Assinatura, Renovação, Cancelamento e Arrependimento — TigerJus', description: 'Regras de assinatura, cancelamento e arrependimento do TigerJus.' }
export default function AssinaturaPage() { return <PaginaLegal md={ASSINATURA} /> }
