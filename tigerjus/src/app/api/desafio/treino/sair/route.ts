// Saída do treino por e-mail (LGPD). GET mostra a confirmação, porque antivírus abre links sozinho.
// POST tira a pessoa da lista e atende também o "cancelar inscrição" do Gmail e do Outlook (RFC 8058).
import { NextRequest, NextResponse } from 'next/server'
import { sairDoAviso } from '@/lib/avisoGabarito'
import { sairDosLeads } from '@/lib/leadsDesafio'
import { SAIDA, anotar, codigoConfere, lerPessoas, limparEmail } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'

function pagina(titulo: string, corpo: string, status = 200) {
  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${titulo} · TigerJus</title></head>
<body style="margin:0;background:#0b0b0b;font-family:Arial,Helvetica,sans-serif;color:#e5e5e5;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:20px;">
<div style="max-width:440px;width:100%;background:#141414;border:1px solid #262626;border-radius:16px;padding:32px;text-align:center;">
<div style="font-size:22px;font-weight:900;letter-spacing:2px;color:#D4A843;margin-bottom:18px;">TIGERJUS</div>
<h1 style="font-size:20px;color:#fff;margin:0 0 12px;">${titulo}</h1>
<div style="color:#aaa;line-height:1.5;">${corpo}</div>
</div></body></html>`
  return new NextResponse(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}

function quem(req: NextRequest): string | null {
  const email = limparEmail(req.nextUrl.searchParams.get('e'))
  return email && codigoConfere(email, req.nextUrl.searchParams.get('c') || '') ? email : null
}
const invalido = () => pagina('Link inválido', 'Este link não é válido. Responda ao e-mail com a palavra SAIR.', 400)

export async function GET(req: NextRequest) {
  if (!quem(req)) return invalido()
  return pagina('Parar de receber e-mails?', `<p style="margin:0 0 20px;">Você não vai mais receber e-mails nem WhatsApp do Desafio OAB.</p>
<form method="POST"><button type="submit" style="background:#D4A843;color:#111;border:0;border-radius:10px;padding:13px 24px;font-weight:800;font-size:15px;cursor:pointer;">Sim, quero parar</button></form>`)
}

export async function POST(req: NextRequest) {
  const email = quem(req)
  if (!email) return invalido()
  try {
    await sairDosLeads(email)
    await sairDoAviso(email)
    if ((await lerPessoas(email))[0]?.ativo) await anotar(email, SAIDA, 'Saiu pelo link do e-mail')
    return pagina('Pronto', 'Você não vai mais receber e-mails nem WhatsApp do Desafio OAB. Bons estudos!')
  } catch (e) {
    console.error('[treino/sair]', e)
    return pagina('Algo deu errado', 'Tente de novo em alguns minutos.', 500)
  }
}
