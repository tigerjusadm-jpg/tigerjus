// /api/track — grava um passo da jornada do visitante (site público e etapas de compra).
// Só aceita eventos conhecidos, com campos curtos. Robôs são ignorados.
// Se vier o token do Supabase, liga o visitante à conta do aluno.
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const EVENTOS = new Set(['page_view', 'login_ok', 'login_google', 'cadastro_enviado', 'pix_gerado', 'pix_copiado', 'checkout_aberto', 'checkout_preencheu', 'checkout_tentou', 'pix_falhou', 'interagiu', 'ficou', 'planos_vistos', 'plano_clicado', 'desafio_questao', 'trilha_parada'])
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|vercel|compatible;|google-|googleother|inspectiontool|meta-external/i

// Os aplicativos abrem o link num navegador próprio e nem sempre dizem de onde a pessoa veio. O nome do aplicativo fica no navegador.
function aplicativo(ua: string) {
  if (/Instagram/i.test(ua)) return 'instagram'
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok'
  if (/FBAN|FBAV/i.test(ua)) return 'facebook'
  return null
}

function aparelho(ua: string) {
  if (/iPad|Tablet/i.test(ua)) return 'Tablet'
  if (/Mobi|Android|iPhone/i.test(ua)) return 'Celular'
  return 'Computador'
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get('user-agent') || ''
    if (!ua || BOT.test(ua)) return NextResponse.json({ ok: true })
    const b = await req.json().catch(() => null)
    const visitante = String(b?.visitante || '')
    const evento = String(b?.evento || '')
    if (!/^[a-z0-9]{8,40}$/.test(visitante) || !EVENTOS.has(evento)) return NextResponse.json({ ok: false }, { status: 400 })
    const pagina = String(b?.pagina || '').split('?')[0].slice(0, 120) || null

    // meta: só textos curtos, booleanos e números, no máximo 10 campos
    const meta: Record<string, unknown> = { aparelho: aparelho(ua) }
    for (const [k, v] of Object.entries(b?.meta || {}).slice(0, 10)) {
      if (!/^[a-z_]{1,24}$/.test(k)) continue
      if (typeof v === 'string') meta[k] = v.slice(0, 80)
      else if (typeof v === 'number' || typeof v === 'boolean' || v === null) meta[k] = v
    }

    const app = aplicativo(ua)
    if (app && meta.inicio_visita && !meta.utm_source && !meta.origem) meta.origem = app
    // Só a sigla do país, dada pela hospedagem: ajuda a separar robô de fora. O endereço de internet não é guardado.
    const pais = req.headers.get('x-vercel-ip-country')
    if (meta.inicio_visita && pais && /^[A-Z]{2}$/.test(pais)) meta.pais = pais

    let userId: string | null = null
    const token = (req.headers.get('authorization') || '').replace('Bearer ', '').trim()
    if (token) {
      const c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
        global: { headers: { Authorization: `Bearer ${token}` } }, auth: { autoRefreshToken: false, persistSession: false },
      })
      const { data } = await c.auth.getUser()
      userId = data?.user?.id || null
    }

    const db = supabaseAdmin()
    // Cadastro por e-mail: a pessoa ainda não está logada. Liga o visitante à conta recém-criada,
    // só se ela existir e ainda não tiver o e-mail confirmado.
    if (!userId && evento === 'cadastro_enviado' && /^[0-9a-f-]{36}$/i.test(String(b?.meta?.conta || ''))) {
      const { data: nova } = await db.auth.admin.getUserById(String(b.meta.conta))
      if (nova?.user && !nova.user.email_confirmed_at) userId = nova.user.id
    }
    delete meta.conta
    if (userId) {
      // admin não entra na jornada de marketing
      const { data: p } = await db.from('profiles').select('role').eq('id', userId).maybeSingle()
      if (p?.role === 'admin') return NextResponse.json({ ok: true })
    }
    await db.from('jornada_eventos').insert({ visitante, user_id: userId, evento, pagina, meta })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: true })
  }
}
