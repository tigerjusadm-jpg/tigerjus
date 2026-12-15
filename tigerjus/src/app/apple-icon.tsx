import { iconeTigerJus } from '@/lib/iconeApp'

// Ícone que o iPhone usa ao "Adicionar à Tela de Início".
export const runtime = 'edge'
export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return iconeTigerJus(180)
}
