// POST { numero, respostas, nome, email, whatsapp, aceite, utm, site } → guarda o contato e só então devolve a nota e o gabarito comentado.
// O aceite é livre: sem ele, o gabarito sai do mesmo jeito, o WhatsApp não é guardado e vai só o e-mail do resultado.
// A nota é calculada aqui, nunca aceita da tela. A resposta é igual para e-mail novo ou repetido.
import { NextRequest, NextResponse } from 'next/server'
import { corrigir, numeroValido } from '@/lib/desafio'
import { TEXTO_ACEITE_LEAD, limparCelular, limparEmail, limparNome } from '@/lib/leadCampos'
import { gravarLead } from '@/lib/leadsDesafio'

export const dynamic = 'force-dynamic'
const curto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[^\p{L}\p{N} ._+-]/gu, '').slice(0, 80) || null : null)

export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const numero = numeroValido(b?.numero)
  if (!numero || typeof b?.respostas !== 'object' || !b.respostas || b.site) return NextResponse.json({ error: 'dados inválidos' }, { status: 400 })
  const nome = limparNome(b.nome), email = limparEmail(b.email), aceite = b.aceite === true, whatsapp = aceite ? limparCelular(b.whatsapp) : null
  const campos = [!nome && 'nome', !email && 'email', aceite && !whatsapp && 'whatsapp'].filter(Boolean)
  if (!nome || !email || campos.length) return NextResponse.json({ error: 'confira os campos', campos }, { status: 400 })
  try {
    const r = await corrigir(numero, b.respostas)
    if (r.itens.some(i => !i.marcada)) return NextResponse.json({ error: 'desafio incompleto' }, { status: 400 })
    await gravarLead({
      nome, email, whatsapp, desafio: numero, acertos: r.acertos, total: r.total,
      reforcar: [...new Set(r.itens.filter(i => !i.certa).map(i => i.disciplina))],
      utm_source: curto(b.utm?.utm_source), utm_medium: curto(b.utm?.utm_medium), utm_campaign: curto(b.utm?.utm_campaign),
      aceite_texto: aceite ? TEXTO_ACEITE_LEAD : null,
    })
    return NextResponse.json(r)
  } catch (e) {
    console.error('[desafio/lead]', e instanceof Error ? e.message : 'falha')
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
