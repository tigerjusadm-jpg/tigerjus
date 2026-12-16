import type { Metadata } from 'next'
import PaginaLegal from '@/components/publico/PaginaLegal'
import { TERMOS } from '@/lib/textosLegais'

export const metadata: Metadata = { title: 'Termos de Uso — TigerJus', description: 'Termos de Uso do TigerJus.' }
export default function TermosPage() { return <PaginaLegal md={TERMOS} /> }
