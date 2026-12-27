// POST { email, numero, site } → guarda o pedido de quem quer mais um treino. A Central envia em até 2 minutos.
// A resposta é a mesma para e-mail novo ou já inscrito, para ninguém descobrir quem está na lista.
import { NextRequest, NextResponse } from 'next/server'
import { numeroValido } from '@/lib/desafio'
import { ACEITE, TEXTO_ACEITE, anotar, lerPessoas, limparEmail } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const email = limparEmail(b?.email)
  if (!email) return NextResponse.json({ error: 'e-mail inválido' }, { status: 400 })
  if (b.site) return NextResponse.json({ ok: true }) // campo escondido: só robô preenche
  try {
    const feito = numeroValido(b.numero)
    if (!(await lerPessoas(email))[0]?.ativo) await anotar(email, ACEITE, feito ? `${TEXTO_ACEITE} [desafio ${feito}]` : TEXTO_ACEITE)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[treino]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
