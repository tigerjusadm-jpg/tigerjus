// Treino por e-mail do Desafio, para a Central enviar pelo Gmail da empresa. Só com a chave do Supervisor.
// {} devolve os números e as cartas prontas de quem pediu e ainda não recebeu. { contar: true } devolve só os números.
// Junto vai o e-mail de boas-vindas de quem preencheu o formulário do Desafio (tipo desafio_boas_vindas; a Central devolve o tipo).
// { provarLeads: true } testa a gravação no banco e apaga o teste. { apagarLead: email } apaga um contato (pedido de exclusão).
// { precos: 'novos' } põe no painel os preços de 30/12/2026; { precos: 'volta' } repõe os anteriores.
// { provarAvisoRenovacao: true } manda a carta de renovação com preço novo só ao administrador.
// { conferirComentarios: 40 } lista os comentários que menos combinam com a questão; { corrigirComentario: { exame, numero, comeca, novo } } troca um.
// { para, envio } ou { para, erro } anota o que aconteceu com uma carta.
import { NextRequest, NextResponse } from 'next/server'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { AVISO_ENVIO, anotarAviso, avisosAMandar, cartaAviso } from '@/lib/avisoGabarito'
import { BOAS_VINDAS, anotarBoasVindas, apagarLead, cartaBoasVindas, leadsSemBoasVindas, provarLeads } from '@/lib/leadsDesafio'
import { conferirComentarios, corrigirComentario } from '@/lib/comentarios'
import { provarAvisoRenovacao } from '@/lib/tocaRun'
import { trocarPrecos } from '@/lib/trocaPrecos'
import { anotarEnvio, cartaDoTreino, enviadosHoje, faltaMandar, lerPessoas, limparEmail, linkSaida, vagasHoje } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'

const POR_VEZ = 5

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const b = (await req.json().catch(() => null)) as { contar?: boolean; para?: unknown; tipo?: unknown; envio?: unknown; erro?: unknown; provarLeads?: boolean; provarAvisoRenovacao?: unknown; apagarLead?: unknown; precos?: unknown; conferirComentarios?: unknown; corrigirComentario?: Record<string, unknown> } | null
  try {
    if (b?.precos !== undefined) {
      const r = await trocarPrecos(b.precos)
      return NextResponse.json(r || { error: 'pedido inválido' }, { status: r ? 200 : 400 })
    }
    if (b?.conferirComentarios !== undefined) return NextResponse.json(await conferirComentarios(Number(b.conferirComentarios)))
    if (b?.corrigirComentario) {
      const r = await corrigirComentario(b.corrigirComentario)
      return NextResponse.json(r || { error: 'pedido inválido' }, { status: r ? 200 : 400 })
    }
    if (b?.provarAvisoRenovacao) return NextResponse.json(await provarAvisoRenovacao(b.provarAvisoRenovacao))
    if (b?.provarLeads === true) return NextResponse.json(await provarLeads())
    if (b?.apagarLead !== undefined) {
      const email = limparEmail(b.apagarLead)
      if (!email) return NextResponse.json({ error: 'pedido inválido' }, { status: 400 })
      await apagarLead(email)
      return NextResponse.json({ ok: true })
    }
    if (b?.para !== undefined) {
      const email = limparEmail(b.para)
      const envio = typeof b.envio === 'string' && b.envio ? b.envio.slice(0, 200) : null
      if (email && (b.tipo === BOAS_VINDAS || b.tipo === AVISO_ENVIO)) {
        if (!envio && typeof b.erro !== 'string') return NextResponse.json({ error: 'pedido inválido' }, { status: 400 })
        const achou = await (b.tipo === AVISO_ENVIO ? anotarAviso : anotarBoasVindas)(email, envio, envio ? null : String(b.erro).slice(0, 200))
        return NextResponse.json({ ok: achou }, { status: achou ? 200 : 400 })
      }
      const p = email ? (await lerPessoas(email))[0] : undefined
      if (!p || (!envio && typeof b.erro !== 'string')) return NextResponse.json({ error: 'pedido inválido' }, { status: 400 })
      if (!p.envios) await anotarEnvio(p.email, envio, envio ? null : String(b.erro).slice(0, 200))
      return NextResponse.json({ ok: true })
    }
    const pessoas = await lerPessoas()
    const vagas = b?.contar === true ? 0 : Math.min(POR_VEZ, vagasHoje(await enviadosHoje()))
    // Quem acabou de fazer o Desafio vem primeiro. Falha aqui não para o treino de quem já pediu.
    const novos = await leadsSemBoasVindas(vagas).catch(e => { console.error('[central/treino] leads', e); return [] })
    const avisos = await avisosAMandar(vagas - novos.length).catch(e => { console.error('[central/treino] avisos', e); return [] })
    const usadas = novos.length + avisos.length
    const fila = vagas > usadas ? pessoas.filter(p => faltaMandar(p)).slice(0, vagas - usadas) : []
    const cartas = [...novos.map(l => cartaBoasVindas(l, linkSaida(l.email))), ...avisos.map(e => cartaAviso(e, linkSaida(e))), ...(await Promise.all(fila.map(cartaDoTreino)))]
    return NextResponse.json({ ativos: pessoas.filter(p => p.ativo).length, sairam: pessoas.filter(p => !p.ativo).length, cartas })
  } catch (e) {
    console.error('[central/treino]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
