import { metaPublica } from '@/lib/metaPublica'

export const metadata = metaPublica('/login', 'Entrar ou criar conta grátis — TigerJus', 'Acesse o TigerJus ou crie sua conta grátis para estudar questões da 1ª fase da OAB. Sem cartão.')
export default function LoginLayout({ children }: { children: React.ReactNode }) { return children }
