// Ícones de linha da identidade Tigre (traço dourado, como nos skins aprovados).
// SVG próprio, sem dependências. Herdam a cor do texto (currentColor).
import type { CSSProperties } from 'react'

export type NomeIcone =
  | 'inicio' | 'quiz' | 'simulados' | 'flashcards' | 'disciplinas' | 'resumos' | 'indice'
  | 'leis' | 'trilhas' | 'ia' | 'radar' | 'ranking' | 'comunidade' | 'perfil' | 'indicar'
  | 'admin' | 'sair' | 'sol' | 'lua' | 'coroa' | 'seta' | 'busca' | 'livro' | 'bussola'
  | 'balanca' | 'cadeado' | 'fogo' | 'raio' | 'alvo' | 'grafico' | 'trofeu' | 'calendario'
  | 'link' | 'compartilhar' | 'carteira' | 'presente' | 'escudo' | 'info' | 'enviar' | 'sino'
  | 'diamante' | 'infinito' | 'moedas' | 'historico' | 'editar' | 'engrenagem' | 'ajuda' | 'cartao' | 'flecha' | 'olho' | 'curtir' | 'comentar' | 'mais' | 'copiar' | 'usuarios' | 'estrela' | 'medalha' | 'relogio' | 'check' | 'fone'

const P: Record<NomeIcone, string> = {
  inicio: 'M3 10.5 12 3l9 7.5M5.5 8.6V20a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V8.6',
  quiz: 'M12 21a9 9 0 1 1 9-9M12 17a5 5 0 1 1 5-5M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0-1 9-9m-3 0h3v3',
  simulados: 'M9 4h6v3H9zM8 5.5H6a1 1 0 0 0-1 1V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6.5a1 1 0 0 0-1-1h-2M8.5 11.5h7M8.5 15h7M8.5 18h4',
  flashcards: 'M7 3h11a1 1 0 0 1 1 1v13M4 7h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Zm3.5 7.5 2 2 3-4',
  disciplinas: 'm12 3 9 4.5-9 4.5-9-4.5L12 3Zm-9 9 9 4.5 9-4.5M3 16.5 12 21l9-4.5',
  resumos: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8l-5-5Zm0 0v5h5M8.5 12.5h7M8.5 16h7',
  indice: 'M12 6.5C10 5 7 4.5 3 5v14c4-.5 7 0 9 1.5M12 6.5C14 5 17 4.5 21 5v14c-4-.5-7 0-9 1.5M12 6.5v14',
  leis: 'M12 3v18M7 21h10M4 7h16M6.5 7 3.5 13.5a3 3 0 0 0 6 0L6.5 7Zm11 0-3 6.5a3 3 0 0 0 6 0l-3-6.5ZM12 3.5a1 1 0 1 0 0 .01',
  trilhas: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12-10a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15c0-4 3-4 6-4s6 0 6-4M18 9v.01',
  ia: 'M9.5 4A2.5 2.5 0 0 0 7 6.5v.2A3 3 0 0 0 5 9.5a3 3 0 0 0 .8 2A3 3 0 0 0 5 13.5 3 3 0 0 0 7.5 16.4V17a3 3 0 0 0 4.5 2.6V5.3A2.5 2.5 0 0 0 9.5 4Zm5 0A2.5 2.5 0 0 1 17 6.5v.2a3 3 0 0 1 2 2.8 3 3 0 0 1-.8 2 3 3 0 0 1 .8 2 3 3 0 0 1-2.5 2.9V17a3 3 0 0 1-4.5 2.6M9 9.5h1.5M13.5 13H15',
  radar: 'M12 21a9 9 0 1 1 9-9M12 17a5 5 0 1 1 5-5M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  ranking: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11',
  comunidade: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.6 3 5.2',
  perfil: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9Zm-7.5 9c0-4 3.4-6.5 7.5-6.5s7.5 2.5 7.5 6.5',
  indicar: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-5.5 6-5.5 1.2 0 2.3.3 3.2.8M19 14v6m-3-3h6',
  admin: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  sair: 'M15 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M10 16l-4-4 4-4M6 12h10',
  sol: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  lua: 'M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z',
  coroa: 'M3 8l4 4 5-7 5 7 4-4-2 11H5L3 8Zm2 14h14',
  seta: 'M9 5l7 7-7 7',
  flecha: 'M4 12h15m-6-6 6 6-6 6',
  olho: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  curtir: 'M12 20.5s-8-4.6-8-10.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 3.3c0 5.6-8 10.2-8 10.2Z',
  comentar: 'M4 5h16v11H9l-5 4V5Z',
  mais: 'M12 5v14M5 12h14',
  copiar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  usuarios: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.6 3 2.4 3 5.2',
  estrela: 'm12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z',
  medalha: 'M8 3h8l-2 6h-4L8 3Zm4 18a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-7 1 2h2l-1.5 1.3.5 2-2-1.2-2 1.2.5-2L9 16h2l1-2Z',
  relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  fone: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v6H5a1 1 0 0 1-1-1v-5Zm16 0h-3v6h2a1 1 0 0 0 1-1v-5Z',
  busca: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  livro: 'M4 19.5V5a2 2 0 0 1 2-2h13v15H6.5a2.5 2.5 0 0 0 0 5H19v-5M8 7h7',
  bussola: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm3.5-12.5-2 5-5 2 2-5 5-2Z',
  balanca: 'M12 3v18M7 21h10M4 7h16M6.5 7 3.5 13.5a3 3 0 0 0 6 0L6.5 7Zm11 0-3 6.5a3 3 0 0 0 6 0l-3-6.5Z',
  cadeado: 'M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Zm2 0V7.5a4 4 0 0 1 8 0V11',
  fogo: 'M12 21c3.9 0 7-2.8 7-6.8 0-3.7-2.6-5.6-3.6-8.7-.3-.9-1.6-.9-1.9 0-.5 1.6-1.4 2.7-2.5 3.3C10 7.2 9.4 4.9 9.7 3c-3.7 2-6.7 6.2-6.7 11.2C3 18.2 7.1 21 12 21Z',
  raio: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  alvo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  grafico: 'M4 20V10m5.5 10V4M15 20v-7m5.5 7V8',
  trofeu: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5A3.5 3.5 0 0 1 16.5 11',
  calendario: 'M5 5h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm-1 5h16M8 3v4m8-4v4m-8 7h2m4 0h2m-8 3h2',
  link: 'M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1',
  compartilhar: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  carteira: 'M4 7h15a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7Zm0 0V5.5A1.5 1.5 0 0 1 5.5 4H17v3m-1 6.5h4',
  presente: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1.5-3-6-4-6-1.5S10 7 12 7Zm0 0c1.5-3 6-4 6-1.5S14 7 12 7Z',
  escudo: 'M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6L12 3Zm-3 9 2 2 4-4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v6m0-9v.01',
  enviar: 'M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z',
  sino: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9Zm4 11a2 2 0 0 0 4 0',
  diamante: 'M6 3h12l3 6-9 12L3 9l3-6Zm-3 6h18M12 21 8.5 9 10 3m2 18 3.5-12L14 3',
  infinito: 'M7 8.5c-2 0-3.5 1.6-3.5 3.5S5 15.5 7 15.5c3.5 0 6.5-7 10-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.5 0-6.5-7-10-7Z',
  moedas: 'M9 10c3.3 0 6-1.1 6-2.5S12.3 5 9 5 3 6.1 3 7.5 5.7 10 9 10Zm-6-2.5v4C3 12.9 5.7 14 9 14s6-1.1 6-2.5v-4M3 11.5v4C3 16.9 5.7 18 9 18c1.2 0 2.3-.1 3.2-.4M15 14c3.3 0 6-1.1 6-2.5S18.3 9 15 9m6 2.5v4c0 1.4-2.7 2.5-6 2.5s-6-1.1-6-2.5',
  historico: 'M3.5 12a8.5 8.5 0 1 0 2.5-6M3 3.5V8h4.5M12 7.5V12l3 2',
  editar: 'M4 20h4L19 9l-4-4L4 16v4Zm9.5-13.5 4 4',
  engrenagem: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
  ajuda: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.01',
  cartao: 'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm-1 4h20M6 15h4',
}

export default function TjIcon({ nome, size = 20, style, className, strokeWidth = 1.6 }: {
  nome: NomeIcone; size?: number; style?: CSSProperties; className?: string; strokeWidth?: number
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}>
      <path d={P[nome]} />
    </svg>
  )
}
