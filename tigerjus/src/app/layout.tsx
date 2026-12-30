import type { Metadata, Viewport } from 'next'
import { Playfair_Display, DM_Sans, DM_Mono } from 'next/font/google'
import './globals.css'
import ClientProviders from '@/components/ClientProviders'
import { Analytics } from '@vercel/analytics/next'
import { Suspense } from 'react'
import AvisoMedicao from '@/components/publico/AvisoMedicao'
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
  title: 'TigerJus: questões da OAB comentadas e simulados da 1ª fase',
  description: 'Plataforma de estudos para a 1ª fase da OAB: questões de provas anteriores da FGV comentadas com a lei, simulados, resumos e flashcards. Comece grátis, sem cartão.',
  openGraph: {
    title: 'TigerJus: questões da OAB comentadas e simulados da 1ª fase',
    description: 'Questões da FGV comentadas, simulados e resumos para a 1ª fase da OAB. Comece grátis.',
    url: 'https://www.tigerjus.com.br',
    siteName: 'TigerJus',
    type: 'website',
    locale: 'pt_BR',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TigerJus: questões da OAB comentadas e simulados da 1ª fase',
    description: 'Questões da FGV comentadas, simulados e resumos para a 1ª fase da OAB. Comece grátis.',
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

// Quem é o TigerJus, no formato que os buscadores leem (nome, logotipo e Instagram oficial).
const DADOS = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': 'https://www.tigerjus.com.br/#empresa', name: 'TigerJus', url: 'https://www.tigerjus.com.br/',
      logo: 'https://www.tigerjus.com.br/app-icon?s=512', email: 'tigerjusadm@gmail.com', sameAs: ['https://www.instagram.com/tiger.jus/', 'https://www.youtube.com/@TigerJus'] },
    { '@type': 'WebSite', '@id': 'https://www.tigerjus.com.br/#site', name: 'TigerJus', alternateName: ['Tiger Jus', 'tigerjus.com.br'],
      url: 'https://www.tigerjus.com.br/', inLanguage: 'pt-BR', publisher: { '@id': 'https://www.tigerjus.com.br/#empresa' } },
  ],
})

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${playfair.variable} ${dmSans.variable} ${dmMono.variable}`}>
      <body className="bg-deep-black text-app-white font-body antialiased">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: DADOS }} />
        <ClientProviders>
          {children}
        </ClientProviders>
        {/* Vercel Web Analytics: visitantes, páginas, origem e aparelho (sem cookies, sem dados pessoais) */}
        <Analytics />
        {/* Jornada dos visitantes (páginas e etapas até o pagamento) — dados próprios, ver /admin › Marketing */}
        <Suspense fallback={null}><RastreioPublico /></Suspense>
        <AvisoMedicao />
      </body>
    </html>
  )
}
