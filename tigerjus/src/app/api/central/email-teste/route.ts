// Prova de como o e-mail de compra chega de verdade. Só o Supervisor da Central chama, com a chave dele.
// O destino é um só, a caixa da própria equipe (aqui fica o sha256 do endereço). Nunca vai a aluno.
import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { supervisorAutorizado } from '@/lib/cronAuth'
import { enviarEmail } from '@/lib/email'
import { conteudoCompra } from '@/lib/emailCompra'

export const dynamic = 'force-dynamic'

const CAIXA_DA_EQUIPE = 'fafcb4fa5fe1e262dfa38f63d3d836719dc865d540a067f16d5164134b09c50c'

export async function POST(req: NextRequest) {
  if (!supervisorAutorizado(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const corpo = (await req.json().catch(() => null)) as { para?: string; renovacao?: boolean } | null
  const para = String(corpo?.para || '').trim().toLowerCase()
  if (createHash('sha256').update(para).digest('hex') !== CAIXA_DA_EQUIPE)
    return NextResponse.json({ error: 'O teste só vai para a caixa da equipe' }, { status: 400 })

  const DIA = 86_400_000
  const inicio = new Date(Date.now() + (corpo?.renovacao ? 30 * DIA : 0))
  const { assunto, conteudo } = conteudoCompra({
    plano: 'pro', valor: 14.99, inicio, fim: new Date(inicio.getTime() + 30 * DIA), agendada: !!corpo?.renovacao,
  })
  const r = await enviarEmail({
    para, assunto: `[Teste] ${assunto}`, conteudo, tipo: 'teste_compra', marketing: false, responderPara: 'tigerjusadm@gmail.com',
  })
  return NextResponse.json(r, { status: r.ok ? 200 : 502 })
}
