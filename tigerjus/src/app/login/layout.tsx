import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Entrar ou criar conta grátis — TigerJus',
  description: 'Acesse o TigerJus ou crie sua conta grátis para estudar questões da 1ª fase da OAB. Sem cartão.',
}
export default function LoginLayout({ children }: { children: React.ReactNode }) { return children }
