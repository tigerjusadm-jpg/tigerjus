import { metaPublica } from '@/lib/metaPublica'

export const metadata = { ...metaPublica('/checkout', 'Finalizar assinatura — TigerJus', 'Assine o TigerJus por Pix, sem renovação automática e com reembolso integral em até 7 dias.'), robots: { index: false, follow: true } }
export default function CheckoutLayout({ children }: { children: React.ReactNode }) { return children }
