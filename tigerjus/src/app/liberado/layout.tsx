import type { Metadata } from 'next'

// Link para mandar no WhatsApp: tigerjus.com.br/liberado. A imagem vira o cartão tocável da conversa.
const titulo = 'Seu acesso ao TigerJus está liberado 🐯'
const descricao = 'Toque para entrar e começar a estudar.'
const imagem = { url: 'https://www.tigerjus.com.br/compartilhar/acesso-liberado-v1.jpg', width: 1200, height: 630, alt: 'TigerJus: seu acesso está liberado. Entrar agora.' }

export const metadata: Metadata = {
  title: titulo,
  description: descricao,
  robots: { index: false, follow: false },
  openGraph: { title: titulo, description: descricao, url: 'https://www.tigerjus.com.br/liberado', siteName: 'TigerJus', type: 'website', locale: 'pt_BR', images: [imagem] },
  twitter: { card: 'summary_large_image', title: titulo, description: descricao, images: [imagem.url] },
}

export default function Layout({ children }: { children: React.ReactNode }) { return children }
