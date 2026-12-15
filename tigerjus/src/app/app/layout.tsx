import type { Metadata } from 'next'
export const metadata: Metadata = {
  title: 'Instale o app TigerJus',
  description: 'Coloque o TigerJus na tela do seu celular e estude como um tigre.',
}
export default function Layout({ children }: { children: React.ReactNode }) { return children }
