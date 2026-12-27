// Treino por e-mail do Desafio, para a Central enviar pelo Gmail da empresa. Só com a chave do Supervisor.
// {} devolve os números e as cartas prontas de quem pediu e ainda não recebeu. { contar: true } devolve só os números.
// { para, envio } ou { para, erro } anota o que aconteceu com uma carta.
import { NextRequest, NextResponse } from 'next/server'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { anotarEnvio, cartaDoTreino, enviadosHoje, faltaMandar, lerPessoas, limparEmail, vagasHoje } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'

const POR_VEZ = 5

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const b = (await req.json().catch(() => null)) as { contar?: boolean; para?: unknown; envio?: unknown; erro?: unknown } | null
  try {
    if (b?.para !== undefined) {
      const email = limparEmail(b.para)
      const envio = typeof b.envio === 'string' && b.envio ? b.envio.slice(0, 200) : null
      const p = email ? (await lerPessoas(email))[0] : undefined
      if (!p || (!envio && typeof b.erro !== 'string')) return NextResponse.json({ error: 'pedido inválido' }, { status: 400 })
      if (!p.envios) await anotarEnvio(p.email, envio, envio ? null : String(b.erro).slice(0, 200))
      return NextResponse.json({ ok: true })
    }
    const pessoas = await lerPessoas()
    const fila = b?.contar === true ? [] : pessoas.filter(p => faltaMandar(p))
    const cartas = fila.length ? await Promise.all(fila.slice(0, Math.min(POR_VEZ, vagasHoje(await enviadosHoje()))).map(cartaDoTreino)) : []
    return NextResponse.json({ ativos: pessoas.filter(p => p.ativo).length, sairam: pessoas.filter(p => !p.ativo).length, cartas })
  } catch (e) {
    console.error('[central/treino]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
