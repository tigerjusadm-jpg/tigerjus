// POST { email, numero, site } → guarda o aceite de quem quer treino por e-mail e manda o primeiro na hora.
// A resposta é a mesma para e-mail novo ou já inscrito, para ninguém descobrir quem está na lista.
import { NextRequest, NextResponse } from 'next/server'
import { numeroValido } from '@/lib/desafio'
import { ACEITE, TEXTO_ACEITE, anotar, cabeHoje, enviadosHoje, estaNaVez, lerPessoas, limparEmail, mandarTreino } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const email = limparEmail(b?.email)
  if (!email) return NextResponse.json({ error: 'e-mail inválido' }, { status: 400 })
  if (b.site) return NextResponse.json({ ok: true }) // campo escondido: só robô preenche
  try {
    const antes = (await lerPessoas(email))[0]
    if (!antes?.ativo) await anotar(email, ACEITE, TEXTO_ACEITE)
    const p = { email, envios: antes?.envios ?? 0, ultimo: antes?.ultimo ?? 0, falhas: antes?.falhas ?? 0, ativo: true }
    // Passou do limite do dia ou falhou? A rodada diária da Central manda no dia seguinte.
    if (estaNaVez(p) && cabeHoje(await enviadosHoje())) await mandarTreino(email, p.envios, { feito: numeroValido(b.numero) })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[treino]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
