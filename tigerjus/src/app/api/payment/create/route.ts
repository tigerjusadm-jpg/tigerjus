import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { rank } from '@/lib/trocaPlano'
import { carregarPrecos, precoVigente } from '@/lib/precos'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)


export async function POST(req: NextRequest) {
  try {
    // Quem compra é sempre a pessoa logada, lida da sessão. O corpo do pedido não decide para quem é a assinatura.
    const sessao = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { cookies: { getAll: () => req.cookies.getAll(), setAll: () => { /* quem renova a sessão é o middleware */ } } }
    )
    const { data: { user } } = await sessao.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Sua sessão expirou. Entre de novo para concluir a assinatura.' }, { status: 401 })
    const userId = user.id
    const email = user.email

    const { plan, method, name, ciclo } = await req.json()

    // Preço vigente lido do banco (lançamento ligado → cobra o de lançamento). Nunca vem do cliente.
    const precoMensal = precoVigente(await carregarPrecos(supabase), plan)
    if (!precoMensal) return NextResponse.json({ error: 'Plano inválido' }, { status: 400 })

    // Ciclo: 'mensal' (padrão) ou 'anual' (12x o mensal, pagamento único via PIX).
    // Validação estrita — qualquer outro valor cai para mensal.
    const ehAnual = ciclo === 'anual'

    // Desconto promocional — SÓ no anual. Lido do banco (app_settings), nunca do cliente.
    // Trava de segurança: o percentual é forçado a ficar entre 0 e 50 no servidor.
    let descontoPercent = 0
    if (ehAnual) {
      const { data: cfg } = await supabase
        .from('app_settings')
        .select('key, value')
        .in('key', ['desconto_anual_ativo', 'desconto_anual_percent'])
      const map: Record<string, string> = {}
      for (const c of (cfg || []) as { key: string; value: string }[]) map[c.key] = c.value
      const ativo = map['desconto_anual_ativo'] === 'true' || map['desconto_anual_ativo'] === '1'
      if (ativo) {
        const bruto = Number(map['desconto_anual_percent'] || '0')
        // Trava: ignora valores inválidos; limita a faixa 0–50.
        descontoPercent = Number.isFinite(bruto) ? Math.min(50, Math.max(0, bruto)) : 0
      }
    }

    const precoAnualCheio = Math.round(precoMensal * 12 * 100) / 100
    const precoAnualComDesconto = Math.round(precoAnualCheio * (1 - descontoPercent / 100) * 100) / 100
    const amount = ehAnual ? precoAnualComDesconto : precoMensal
    const rotuloCiclo = ehAnual
      ? (descontoPercent > 0 ? `Plano anual (12 meses) - ${descontoPercent}% OFF` : 'Plano anual (12 meses)')
      : 'Assinatura mensal'
    const diasAcesso = ehAnual ? 365 : 30

    // Regra de troca de plano: não dá para comprar um plano menor enquanto um maior está em vigor.
    // (Upgrade e renovação do mesmo plano são liberados; o período é calculado na confirmação do pagamento.)
    if (userId) {
      const { data: vigentes } = await supabase
        .from('assinaturas')
        .select('plano, fim')
        .eq('user_id', userId).eq('status', 'ativo')
        .gt('fim', new Date().toISOString())
      const maior = (vigentes || []).sort((a: any, b: any) => rank(b.plano) - rank(a.plano))[0]
      if (maior && rank(maior.plano) > rank(plan)) {
        const ate = new Date(maior.fim).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
        return NextResponse.json({
          error: `Seu plano atual vale até ${ate}. A troca para um plano menor só pode ser feita depois dessa data.`,
          code: 'downgrade_bloqueado',
        }, { status: 409 })
      }
    }

    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN
    if (!accessToken) return NextResponse.json({ error: 'Mercado Pago não configurado' }, { status: 500 })

    if (method === 'pix') {
      const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
          'X-Idempotency-Key': `${userId}-${plan}-${Date.now()}`,
        },
        body: JSON.stringify({
          transaction_amount: amount,
          description: `TigerJus ${plan} - ${rotuloCiclo}`,
          payment_method_id: 'pix',
          payer: {
            email: email || 'usuario@tigerjus.com.br',
            first_name: name?.split(' ')[0] || 'Usuario',
            last_name: name?.split(' ').slice(1).join(' ') || 'TigerJus',
          },
          notification_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/mercadopago`,
          metadata: { user_id: userId, plan, ciclo: ehAnual ? 'anual' : 'mensal' },
        }),
      })

      const mpData = await mpResponse.json()

      if (!mpResponse.ok) {
        console.error('MP Error:', mpData)
        return NextResponse.json({ error: 'Erro ao gerar PIX', details: mpData }, { status: 500 })
      }

      await supabase.from('assinaturas').insert({
        user_id: userId,
        plano: plan,
        status: 'pendente',
        mp_payment_id: String(mpData.id),
        valor: amount,
        inicio: new Date().toISOString(),
        fim: new Date(Date.now() + diasAcesso * 24 * 60 * 60 * 1000).toISOString(),
      })

      return NextResponse.json({
        payment_id: mpData.id,
        status: mpData.status,
        pix: {
          expira_em: mpData.date_of_expiration || null,
          qr_code: mpData.point_of_interaction?.transaction_data?.qr_code,
          qr_code_base64: mpData.point_of_interaction?.transaction_data?.qr_code_base64,
          copy_paste: mpData.point_of_interaction?.transaction_data?.qr_code,
        },
      })

    } else if (method === 'credit_card') {
      const prefResponse = await fetch('https://api.mercadopago.com/checkout/preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          items: [{
            title: `TigerJus ${plan} - ${rotuloCiclo}`,
            quantity: 1,
            unit_price: amount,
            currency_id: 'BRL',
          }],
          payer: { email },
          back_urls: {
            success: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard?payment=success`,
            failure: `${process.env.NEXT_PUBLIC_APP_URL}/checkout?plan=${plan}&payment=error`,
            pending: `${process.env.NEXT_PUBLIC_APP_URL}/checkout?plan=${plan}&payment=pending`,
          },
          auto_return: 'approved',
          notification_url: `${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/mercadopago`,
          metadata: { user_id: userId, plan, ciclo: ehAnual ? 'anual' : 'mensal' },
        }),
      })

      const prefData = await prefResponse.json()

      return NextResponse.json({
        checkout_url: prefData.init_point,
        payment_id: prefData.id,
        status: 'redirect',
      })
    }

    return NextResponse.json({ error: 'Método inválido' }, { status: 400 })

  } catch (error) {
    console.error('Payment Error:', error)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
