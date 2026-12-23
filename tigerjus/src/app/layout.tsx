import type { Metadata, Viewport } from 'next'
import { Playfair_Display, DM_Sans, DM_Mono } from 'next/font/google'
import './globals.css'
import ClientProviders from '@/components/ClientProviders'
import { Analytics } from '@vercel/analytics/next'
import { Suspense } from 'react'
import RastreioPublico from '@/components/RastreioPublico'

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-display',
  weight: ['700', '900'],
})
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-body',
  weight: ['400', '500', '600', '700', '800'],
})
const dmMono = DM_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['300', '400', '500'],
})

export const metadata: Metadata = {
  title: 'TigerJus — Estude como um Tigre',
  description: 'A plataforma jurídica mais inteligente do Brasil. Estude Direito com IA, gamificação e simulados no estilo OAB. Evolua com método e alta performance.',
  keywords: 'OAB, direito, estudo jurídico, simulado OAB, questões OAB, IA jurídica, aprovação OAB',
  openGraph: {
    title: 'TigerJus — Estude como um Tigre',
    description: 'Plataforma jurídica com IA, gamificação e simulados no estilo OAB. Estude como um Tigre.',
    url: 'https://www.tigerjus.com.br',
    siteName: 'TigerJus',
    type: 'website',
    locale: 'pt_BR',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TigerJus — Estude como um Tigre',
    description: 'Plataforma jurídica com IA, gamificação e simulados OAB.',
  },
  robots: { index: true, follow: true },
  // Google Search Console (conta tigerjusadm@gmail.com). Não remover: sem isto o site perde a verificação.
  verification: { google: 'dY2qauRLQq5n_jEObV5Jxv9RKJhjLYr7-9Cu_rO_SzE' },
  // App na tela inicial (iPhone/Android): abre em tela cheia, sem barra do navegador
  appleWebApp: { capable: true, title: 'TigerJus', statusBarStyle: 'black' },
  applicationName: 'TigerJus',
  metadataBase: new URL('https://www.tigerjus.com.br'),
  alternates: { canonical: './' },
}

export const viewport: Viewport = {
  themeColor: '#07090a',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${playfair.variable} ${dmSans.variable} ${dmMono.variable}`}>
      <body className="bg-deep-black text-app-white font-body antialiased">
        <ClientProviders>
          {children}
        </ClientProviders>
        {/* Vercel Web Analytics: visitantes, páginas, origem e aparelho (sem cookies, sem dados pessoais) */}
        <Analytics />
        {/* Jornada dos visitantes (páginas e etapas até o pagamento) — dados próprios, ver /admin › Marketing */}
        <Suspense fallback={null}><RastreioPublico /></Suspense>
      </body>
    </html>
  )
}
