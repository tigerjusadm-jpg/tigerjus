// Confirmação de e-mail DEPOIS da compra. Só vale para contas criadas a caminho do checkout.
// app_metadata (só o servidor altera):
//   email_pendente  → o e-mail ainda não foi confirmado pelo link
//   compra_pendente → sem pagamento e sem confirmação: a plataforma fica fechada (só checkout)
import crypto from 'crypto'
import { supabaseAdmin } from '@/lib/supabase'
import { enviarEmail, urlBase, primeiroNome } from '@/lib/email'

const VALIDADE_MS = 7 * 24 * 3600_000
export const TIPO_CONFIRMACAO = 'confirmar_email'

const assinar = (id: string, email: string, exp: number) =>
  crypto.createHmac('sha256', process.env.SUPABASE_SERVICE_ROLE_KEY || '').update(`confirmar-email|${id}|${email}|${exp}`).digest('hex')

export async function enviarConfirmacao(u: { id: string; email: string; nome?: string | null }) {
  const exp = Date.now() + VALIDADE_MS
  const t = assinar(u.id, u.email.toLowerCase(), exp)
  return enviarEmail({
    para: u.email, userId: u.id, tipo: TIPO_CONFIRMACAO, marketing: false,
    assunto: 'Confirme seu e-mail no TigerJus',
    conteudo: {
      nome: primeiroNome(u.nome),
      titulo: 'Confirme seu e-mail',
      paragrafos: [
        'Sua conta no TigerJus foi criada. Toque no botão para confirmar que este e-mail é seu.',
        'Se você está assinando um plano, pode pagar primeiro e confirmar depois. O link vale por 7 dias.',
        'Não foi você? Ignore esta mensagem.',
      ],
      botao: { texto: 'CONFIRMAR MEU E-MAIL', url: `${urlBase()}/api/auth/confirmar-email?u=${u.id}&e=${exp}&t=${t}` },
    },
  })
}

/** Confere o link. Devolve o usuário só se a assinatura bater com o e-mail atual da conta. */
export async function lerLink(id: string, exp: string, t: string) {
  const validade = Number(exp)
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{64}$/.test(t) || !Number.isFinite(validade) || validade < Date.now()) return null
  const { data } = await supabaseAdmin().auth.admin.getUserById(id)
  const email = data?.user?.email?.toLowerCase()
  if (!email) return null
  return crypto.timingSafeEqual(Buffer.from(assinar(id, email, validade)), Buffer.from(t)) ? data!.user! : null
}

export async function liberar(id: string, campos: { email_pendente?: false; compra_pendente?: false }) {
  return supabaseAdmin().auth.admin.updateUserById(id, { app_metadata: campos })
}
