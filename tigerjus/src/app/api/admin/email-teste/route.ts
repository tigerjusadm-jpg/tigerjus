// POST /api/admin/email-teste — envia um e-mail de teste da Toca do Tigre
// para o EMAIL_ADMIN (ou para o e-mail do admin logado, se EMAIL_ADMIN faltar).

import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { enviarEmail, urlBase } from '@/lib/email'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })

  const para = process.env.EMAIL_ADMIN || admin.email
  if (!para) return NextResponse.json({ error: 'Nenhum e-mail de destino configurado.' }, { status: 400 })

  const r = await enviarEmail({
    para,
    assunto: '🐯 Teste da Toca do Tigre: os e-mails do TigerJus estão funcionando',
    tipo: 'teste',
    agente: 'tigre',
    userId: admin.userId,
    marketing: false,
    conteudo: {
      nome: 'Admin',
      titulo: 'A Toca do Tigre está conectada!',
      paragrafos: [
        'Este é um e-mail de teste enviado pelo painel administrativo do TigerJus, usando o Resend com o domínio mail.tigerjus.com.br.',
        'Se ele chegou na sua caixa de entrada (e não no spam), o envio está pronto para os agentes da selva: Arara, Onça, Coruja, Águia, Elefante e os demais.',
        'Se algum aluno responder um e-mail do TigerJus, a resposta cai aqui neste endereço.',
      ],
      botao: { texto: 'ABRIR O PAINEL ADMIN', url: `${urlBase()}/admin` },
      agente: { emoji: '🐯', nome: 'Tigre' },
    },
  })

  if (!r.ok) return NextResponse.json({ error: r.erro }, { status: 502 })
  return NextResponse.json({ ok: true, id: r.id, para })
}
