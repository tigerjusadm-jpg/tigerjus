// Treino da semana para quem deixou o e-mail no fim do Desafio. A Central chama uma vez por dia, com a chave do Supervisor.
// Recebe quem está há 7 dias sem treino, ou quem pediu e ainda não recebeu. Devolve só números, sem e-mail de ninguém.
// { teste: true } manda uma única cópia ao administrador. { contar: true } só conta.
import { NextRequest, NextResponse } from 'next/server'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { cabeHoje, enviadosHoje, estaNaVez, lerPessoas, mandarTreino } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const corpo = (await req.json().catch(() => null)) as { teste?: boolean; contar?: boolean } | null
  if (corpo?.teste === true) {
    const admin = process.env.EMAIL_ADMIN
    if (!admin) return NextResponse.json({ error: 'EMAIL_ADMIN ausente' }, { status: 500 })
    return NextResponse.json({ teste: await mandarTreino(admin.trim().toLowerCase(), 0, { teste: true }) })
  }
  try {
    const pessoas = await lerPessoas()
    let enviados = 0, falharam = 0
    if (corpo?.contar !== true) {
      let hoje = await enviadosHoje()
      const fim = Date.now() + 45_000
      for (const p of pessoas.filter(x => estaNaVez(x)).sort((a, b) => a.ultimo - b.ultimo)) {
        if (!cabeHoje(hoje) || Date.now() > fim) break
        if ((await mandarTreino(p.email, p.envios)).ok) { enviados++; hoje++ } else falharam++
      }
    }
    return NextResponse.json({ ativos: pessoas.filter(p => p.ativo).length, sairam: pessoas.filter(p => !p.ativo).length, enviados, falharam })
  } catch (e) {
    console.error('[central/treino]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
