// Descadastro de e-mails de relacionamento (LGPD).
// GET  /api/email/descadastrar?t=TOKEN  → página com botão de confirmação
//      (não descadastra sozinho: robôs de antivírus abrem links de e-mail).
// POST /api/email/descadastrar?t=TOKEN  → descadastra. Também atende o
//      "List-Unsubscribe-Post: One-Click" do Gmail/Outlook (RFC 8058).

import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function pagina(titulo: string, corpo: string, status = 200) {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo} · TigerJus</title></head>
<body style="margin:0;background:#0b0b0b;font-family:Arial,Helvetica,sans-serif;color:#e5e5e5;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px;">
<div style="max-width:440px;width:100%;background:#141414;border:1px solid #262626;border-radius:16px;padding:32px;text-align:center;">
<div style="font-size:22px;font-weight:900;letter-spacing:2px;color:#D4A843;margin-bottom:18px;">🐯 TIGERJUS</div>
<h1 style="font-size:20px;color:#fff;margin:0 0 12px;">${titulo}</h1>
${corpo}
</div></body></html>`
  return new NextResponse(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })
}

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') || ''
  if (!UUID.test(t)) return pagina('Link inválido', '<p style="color:#aaa;">Este link de descadastro não é válido.</p>', 400)
  return pagina(
    'Parar de receber e-mails?',
    `<p style="color:#aaa;line-height:1.5;margin:0 0 20px;">Você deixará de receber dicas, lembretes e novidades do TigerJus. E-mails essenciais da sua conta (como redefinição de senha) continuam chegando.</p>
<form method="POST" action="/api/email/descadastrar?t=${t}">
<button type="submit" style="background:#D4A843;color:#111;border:0;border-radius:10px;padding:13px 24px;font-weight:800;font-size:15px;cursor:pointer;">Sim, quero parar de receber</button>
</form>`
  )
}

export async function POST(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') || ''
  if (!UUID.test(t)) return pagina('Link inválido', '<p style="color:#aaa;">Este link de descadastro não é válido.</p>', 400)

  const { data, error } = await supabaseAdmin()
    .from('email_preferencias')
    .update({ optout: true, optout_em: new Date().toISOString() })
    .eq('token', t)
    .select('user_id')

  if (error) return pagina('Algo deu errado', '<p style="color:#aaa;">Tente novamente em alguns minutos.</p>', 500)
  if (!data || data.length === 0) return pagina('Link inválido', '<p style="color:#aaa;">Este link de descadastro não é válido.</p>', 404)

  return pagina('Pronto, descadastrado ✅', '<p style="color:#aaa;line-height:1.5;margin:0;">Você não vai mais receber e-mails de relacionamento do TigerJus. Bons estudos!</p>')
}
