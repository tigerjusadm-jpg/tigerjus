// GET  ?u&e&t → página com botão (robôs de antivírus abrem links de e-mail; abrir não confirma).
// POST ?u&e&t → confirma o e-mail da conta.
// POST sem parâmetros, com a pessoa logada → reenvia o link (1 por minuto, 5 por dia).
import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import { supabaseAdmin } from '@/lib/supabase'
import { enviarConfirmacao, lerLink, liberar, TIPO_CONFIRMACAO } from '@/lib/confirmarEmail'

export const dynamic = 'force-dynamic'

function pagina(titulo: string, corpo: string, status = 200) {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>${titulo} · TigerJus</title></head>
<body style="margin:0;background:#0b0b0b;font-family:Arial,Helvetica,sans-serif;color:#e5e5e5;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;">
<div style="max-width:440px;width:100%;background:#141414;border:1px solid #262626;border-radius:16px;padding:32px;text-align:center;box-sizing:border-box;">
<div style="font-size:22px;font-weight:900;letter-spacing:2px;color:#D4A843;margin-bottom:18px;">TIGERJUS</div>
<h1 style="font-size:20px;color:#fff;margin:0 0 12px;">${titulo}</h1>${corpo}</div></body></html>`
  return new NextResponse(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}
const BOTAO = 'display:inline-block;background:#D4A843;color:#111;border:0;border-radius:10px;padding:14px 26px;font-weight:800;font-size:15px;cursor:pointer;text-decoration:none;'
const texto = (t: string) => `<p style="color:#aaa;line-height:1.5;margin:0 0 20px;">${t}</p>`
const invalido = () => pagina('Link inválido ou vencido', `${texto('Entre na sua conta e peça um novo link.')}<a href="/login" style="${BOTAO}">ENTRAR</a>`, 400)
const params = (req: NextRequest) => ['u', 'e', 't'].map(k => req.nextUrl.searchParams.get(k) || '') as [string, string, string]

export async function GET(req: NextRequest) {
  const [u, e, t] = params(req)
  if (!(await lerLink(u, e, t))) return invalido()
  return pagina('Confirmar seu e-mail?', `${texto('Toque no botão para confirmar que este e-mail é seu.')}
<form method="POST" action="/api/auth/confirmar-email?u=${u}&amp;e=${e}&amp;t=${t}"><button type="submit" style="${BOTAO}">CONFIRMAR MEU E-MAIL</button></form>`)
}

export async function POST(req: NextRequest) {
  const [u, e, t] = params(req)
  if (u || t) {
    if (!(await lerLink(u, e, t))) return invalido()
    const { error } = await liberar(u, { email_pendente: false, compra_pendente: false })
    if (error) return pagina('Algo deu errado', texto('Tente de novo em alguns minutos.'), 500)
    return pagina('E-mail confirmado', `${texto('Tudo certo com a sua conta. Bons estudos!')}<a href="/plataforma" style="${BOTAO}">IR PARA A PLATAFORMA</a>`)
  }

  const sessao = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => req.cookies.getAll(), setAll: () => { /* quem renova a sessão é o middleware */ } } })
  const { data: { user } } = await sessao.auth.getUser()
  if (!user?.email) return NextResponse.json({ error: 'sessao' }, { status: 401 })
  if (!user.app_metadata?.email_pendente) return NextResponse.json({ ok: true, confirmado: true })

  const envios = (desdeMs: number) => supabaseAdmin().from('email_envios').select('id', { count: 'exact', head: true })
    .eq('user_id', user.id).eq('tipo', TIPO_CONFIRMACAO).gte('created_at', new Date(Date.now() - desdeMs).toISOString())
  const [minuto, dia] = await Promise.all([envios(60_000), envios(24 * 3600_000)])
  if (minuto.error || dia.error) return NextResponse.json({ error: 'falha' }, { status: 500 })
  if ((minuto.count || 0) >= 1 || (dia.count || 0) >= 5) return NextResponse.json({ error: 'limite' }, { status: 429 })
  const r = await enviarConfirmacao({ id: user.id, email: user.email, nome: user.user_metadata?.nome })
  return r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'falha' }, { status: 502 })
}
