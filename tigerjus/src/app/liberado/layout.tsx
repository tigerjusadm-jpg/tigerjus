import type { Metadata } from 'next'

// Link para mandar no WhatsApp: tigerjus.com.br/liberado (ou /liberado?n=Nelson para aparecer o nome).
// Prévia discreta de propósito: só o ícone pequeno, o nome e uma linha.
const titulo = 'TigerJus'
const descricao = 'Seu acesso está liberado.'
const icone = { url: 'https://www.tigerjus.com.br/app-icon?s=192', width: 192, height: 192, alt: 'TigerJus' }

export const metadata: Metadata = {
  title: 'Acesso liberado — TigerJus',
  description: descricao,
  robots: { index: false, follow: false },
  openGraph: { title: titulo, description: descricao, siteName: 'TigerJus', type: 'website', locale: 'pt_BR', images: [icone] },
  twitter: { card: 'summary', title: titulo, description: descricao, images: [icone.url] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
