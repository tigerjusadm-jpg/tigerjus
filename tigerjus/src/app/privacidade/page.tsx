import type { Metadata } from 'next'
import PaginaLegal from '@/components/publico/PaginaLegal'
import { PRIVACIDADE } from '@/lib/textosLegais'

export const metadata: Metadata = { title: 'Política de Privacidade — TigerJus', description: 'Política de Privacidade (LGPD) do TigerJus.' }
export default function PrivacidadePage() { return <PaginaLegal md={PRIVACIDADE} /> }
