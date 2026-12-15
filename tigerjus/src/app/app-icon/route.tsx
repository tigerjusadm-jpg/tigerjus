import { iconeTigerJus } from '@/lib/iconeApp'

export const runtime = 'edge'

export async function GET(req: Request) {
  const u = new URL(req.url)
  const s = Math.min(1024, Math.max(48, parseInt(u.searchParams.get('s') || '512', 10) || 512))
  return iconeTigerJus(s, u.searchParams.get('m') === '1')
}
