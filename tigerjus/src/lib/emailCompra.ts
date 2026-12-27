// E-mail de confirmação da compra: sai uma vez por pagamento aprovado, chamado pelo webhook do Mercado Pago.
import { supabaseAdmin } from '@/lib/supabase'
import { enviarEmail, primeiroNome, urlBase, type ConteudoEmail } from '@/lib/email'

export type CompraConfirmada = { plano: string; valor: number; inicio: Date; fim: Date; agendada: boolean }

const reais = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const dia = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
const nomeDoPlano = (p: string) => {
  const s = String(p || 'pro').toLowerCase()
  return s === 'plus' ? 'Pro' : s.charAt(0).toUpperCase() + s.slice(1)
}

export function conteudoCompra(c: CompraConfirmada, nome?: string | null): { assunto: string; conteudo: ConteudoEmail } {
  const plano = nomeDoPlano(c.plano)
  return {
    assunto: `Pagamento confirmado: plano ${plano} do TigerJus`,
    conteudo: {
      nome: primeiroNome(nome),
      titulo: c.agendada ? `Seu plano ${plano} está garantido` : `Seu plano ${plano} está ativo`,
      paragrafos: [
        `Recebemos o seu pagamento de ${reais(c.valor)}. Obrigado por estudar com o TigerJus.`,
        c.agendada
          ? `O novo período começa em ${dia(c.inicio)}, quando o atual terminar, e vale até ${dia(c.fim)}. Você não perde nenhum dia.`
          : `Seu acesso já está liberado e vale até ${dia(c.fim)}.`,
        'A assinatura não renova sozinha: nada é cobrado sem você pedir.',
        'Se algo não abrir, responda este e-mail.',
      ],
      botao: { texto: 'COMEÇAR A TREINAR', url: `${urlBase()}/plataforma` },
    },
  }
}

export async function enviarCompraConfirmada(userId: string, paymentId: string, c: CompraConfirmada) {
  const { data } = await supabaseAdmin().auth.admin.getUserById(userId)
  const para = data?.user?.email
  if (!para) return { ok: false, erro: 'Conta sem e-mail' }
  const { assunto, conteudo } = conteudoCompra(c, data.user?.user_metadata?.nome || data.user?.user_metadata?.full_name)
  return enviarEmail({
    para, userId, assunto, conteudo, tipo: 'compra_confirmada', marketing: false,
    responderPara: 'tigerjusadm@gmail.com', // atendimento do TigerJus
    chaveUnica: `compra-${paymentId}`,
  })
}
