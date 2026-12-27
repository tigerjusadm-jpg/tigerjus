// Reserva do treino por e-mail do Desafio. A Central chama uma vez por dia, com a chave do Supervisor.
// Manda só a quem pediu e ainda não recebeu (limite do dia ou falha no envio); cada pessoa recebe um e-mail só. Devolve só números, sem e-mail de ninguém.
// { teste: true } manda uma única cópia ao administrador. { contar: true } só conta.
import { NextRequest, NextResponse } from 'next/server'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { cabeHoje, enviadosHoje, faltaMandar, lerPessoas, mandarTreino } from '@/lib/treinoEmail'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const corpo = (await req.json().catch(() => null)) as { teste?: boolean; contar?: boolean } | null
  if (corpo?.teste === true) {
    const admin = process.env.EMAIL_ADMIN
    if (!admin) return NextResponse.json({ error: 'EMAIL_ADMIN ausente' }, { status: 500 })
    return NextResponse.json({ teste: await mandarTreino(admin.trim().toLowerCase(), { teste: true }) })
  }
  try {
    const pessoas = await lerPessoas()
    let enviados = 0, falharam = 0
    if (corpo?.contar !== true) {
      let hoje = await enviadosHoje()
      const fim = Date.now() + 45_000
      for (const p of pessoas.filter(faltaMandar)) {
        if (!cabeHoje(hoje) || Date.now() > fim) break
        if ((await mandarTreino(p.email)).ok) { enviados++; hoje++ } else falharam++
      }
    }
    return NextResponse.json({ ativos: pessoas.filter(p => p.ativo).length, sairam: pessoas.filter(p => !p.ativo).length, enviados, falharam })
  } catch (e) {
    console.error('[central/treino]', e)
    return NextResponse.json({ error: 'falha' }, { status: 500 })
  }
}
