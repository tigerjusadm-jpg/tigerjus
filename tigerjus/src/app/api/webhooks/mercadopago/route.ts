import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { calcularPeriodo, rank } from '@/lib/trocaPlano'
import { enviarCompraConfirmada } from '@/lib/emailCompra'
import { conferirAssinatura, diasDoPedido, motivoRecusa, pedidoDaCobranca, type Pedido } from '@/lib/pagamento'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Regras deste aviso:
//   • sem assinatura válida do Mercado Pago, é recusado (401), sempre;
//   • o pagamento ativa SÓ o pedido dele, com aluno, plano, valor, moeda e prazo conferidos (lib/pagamento.ts);
//   • se algo falhar no meio, responde 500 para o Mercado Pago avisar de novo, e o novo aviso termina o que faltou.
const COLUNAS = 'id, user_id, plano, status, valor, inicio, fim, agendada, mp_payment_id'
const REPARO_MS = 3 * 24 * 60 * 60 * 1000

function exigir<T extends { error: any }>(r: T, oque: string): T {
  if (r.error) throw new Error(`${oque}: ${r.error.message}`)
  return r
}

// Pagamento aprovado que não bate com pedido nenhum: não libera nada e fica registrado para uma pessoa conferir.
async function registrarRecusa(paymentId: string, motivo: string, pedido?: Pedido | null) {
  console.error(`Pagamento ${paymentId} aprovado, mas não liberado: ${motivo}`)
  const { error } = await supabase.from('admin_audit_logs').insert({
    user_id: pedido?.user_id || null, action_type: 'pagamento_nao_liberado', target_type: 'payment', target_id: paymentId,
    metadata: { motivo, pedido: pedido?.id || null },
  })
  if (error) console.error('Recusa sem registro:', error.message)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)

    // 0) O número assinado e o número processado têm de ser o mesmo.
    const daUrl = req.nextUrl.searchParams.get('data.id') || ''
    const doCorpo = String(body?.data?.id || body?.resource || '')
    const paymentId = daUrl || doCorpo
    const sig = conferirAssinatura({
      segredo: process.env.MERCADOPAGO_WEBHOOK_SECRET, assinatura: req.headers.get('x-signature'),
      requisicao: req.headers.get('x-request-id'), dataId: paymentId,
    })
    if (!sig.ok) {
      console.error(`Aviso do Mercado Pago recusado: ${sig.motivo}`)
      return NextResponse.json({ error: 'invalid signature' }, { status: 401 })
    }
    if (daUrl && doCorpo && daUrl.toLowerCase() !== doCorpo.toLowerCase()) {
      return NextResponse.json({ error: 'id mismatch' }, { status: 400 })
    }

    // 1) Filtrar apenas eventos de pagamento
    const tipo = String(body?.type || body?.action || '')
    if (!tipo.includes('payment') || !/^\d{1,30}$/.test(paymentId)) return NextResponse.json({ ok: true })

    // 2) Confirmar status real do pagamento no Mercado Pago
    const mpResponse = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { 'Authorization': `Bearer ${process.env.MERCADOPAGO_ACCESS_TOKEN}` },
    })
    if (mpResponse.status === 404) return NextResponse.json({ ok: true })
    if (!mpResponse.ok) throw new Error(`Mercado Pago respondeu ${mpResponse.status}`)
    const payment = await mpResponse.json()
    if (String(payment?.id) !== paymentId) throw new Error('Mercado Pago devolveu outro pagamento')
    if (payment.status !== 'approved') return NextResponse.json({ ok: true })

    // 3) Achar o pedido DESTE pagamento: pelo número da cobrança ou pelo número do pedido que foi nela.
    let { data: assinatura } = exigir(await supabase
      .from('assinaturas').select(COLUNAS).eq('mp_payment_id', paymentId).maybeSingle(), 'pedido') as { data: Pedido | null; error: any }
    const ref = pedidoDaCobranca(payment)
    if (!assinatura && ref) {
      ({ data: assinatura } = exigir(await supabase
        .from('assinaturas').select(COLUNAS).eq('id', ref).eq('status', 'pendente').maybeSingle(), 'pedido') as { data: Pedido | null; error: any })
    }
    if (!assinatura) { await registrarRecusa(paymentId, 'sem_pedido'); return NextResponse.json({ ok: true }) }
    const motivo = motivoRecusa(payment, assinatura)
    if (motivo) { await registrarRecusa(paymentId, motivo, assinatura); return NextResponse.json({ ok: true }) }

    const userId = assinatura.user_id
    const plano = assinatura.plano
    const valorPago = Number(assinatura.valor)
    const pedidoId = assinatura.id

    const { data: vigentes } = exigir(await supabase
      .from('assinaturas')
      .select('id, plano, valor, inicio, fim')
      .eq('user_id', userId).eq('status', 'ativo')
      .gt('fim', new Date().toISOString()), 'períodos em vigor')
    const outras = (vigentes || []).filter((a: any) => a.id !== pedidoId)

    let troca: { tipo: string; inicio: Date; fim: Date; creditoDias: number; agendada: boolean }
    if (assinatura.status === 'pendente') {
      // 4) Regra de troca de plano. Referência: o plano mais alto em vigor; empate → o que termina por último.
      const atual = [...outras].sort((a: any, b: any) =>
        (rank(b.plano) - rank(a.plano)) || (new Date(b.fim).getTime() - new Date(a.fim).getTime()))[0] || null
      troca = calcularPeriodo({ plano, valor: valorPago, dias: diasDoPedido(assinatura) }, atual as any)

      // Só um aviso consegue passar o pedido de 'pendente' para 'ativo'; o repetido não acha mais a linha.
      const { data: ganhou } = exigir(await supabase.from('assinaturas').update({
        status: 'ativo', mp_payment_id: paymentId,
        inicio: troca.inicio.toISOString(), fim: troca.fim.toISOString(), agendada: troca.agendada,
      }).eq('id', pedidoId).eq('status', 'pendente').select('id'), 'ativação')
      if (!ganhou?.length) return NextResponse.json({ ok: true })
    } else if (assinatura.status === 'ativo' && Date.now() - new Date(assinatura.inicio).getTime() < REPARO_MS && new Date(assinatura.fim).getTime() > Date.now()) {
      // Aviso repetido de um pagamento recém-ativado: refaz só os passos seguintes, que não se repetem se já foram feitos.
      troca = { tipo: 'repetido', inicio: new Date(assinatura.inicio), fim: new Date(assinatura.fim), creditoDias: 0, agendada: !!assinatura.agendada }
    } else {
      return NextResponse.json({ ok: true })
    }

    // 5) Upgrade: os períodos menores em vigor terminam agora (o saldo virou crédito de dias). E o perfil recebe o plano.
    //    Renovação antecipada só muda o plano quando o período começar.
    if (!troca.agendada) {
      const menores = outras.filter((a: any) => rank(a.plano) < rank(plano)).map((a: any) => a.id)
      if (menores.length) {
        exigir(await supabase.from('assinaturas')
          .update({ fim: new Date().toISOString(), agendada: false }).in('id', menores), 'fim do período anterior')
      }
      if (!outras.some((a: any) => rank(a.plano) > rank(plano))) {
        exigir(await supabase.from('profiles').update({ plano }).eq('id', userId), 'plano no perfil')
      }
    }

    // Jornada do visitante: registra a etapa final (pagou) — vista no Admin › Marketing
    if (troca.tipo !== 'repetido') await supabase.from('jornada_eventos').insert({
      visitante: 'servidor', user_id: userId, evento: 'pagamento_aprovado', pagina: null,
      meta: { plano, valor: valorPago, tipo: troca.tipo },
    }).then(() => {}, () => {})

    console.log(`✅ Plano "${plano}" (${troca.tipo}${troca.creditoDias ? `, +${troca.creditoDias} dias de crédito` : ''}) para ${userId} (pagamento ${paymentId})`)

    // Confirmação da compra por e-mail. Falha aqui não afeta a ativação do plano.
    await enviarCompraConfirmada(userId, String(paymentId), { plano, valor: valorPago, inicio: troca.inicio, fim: troca.fim, agendada: troca.agendada })
      .then(r => { if (!r.ok) console.error('E-mail da compra não saiu:', r.erro) }, e => console.error('E-mail da compra não saiu:', e))

    // ── 6) COMISSÃO DE INDICAÇÃO — Programa Tigre Embaixador 2.0 ──────────
    // A cada pagamento aprovado do indicado, credita comissão em R$ na
    // carteira do indicador. % dinâmico pela qtd de indicados ATIVOS no mês
    // (1=3% · 2-4=5% · 5-9=7% · 10+=10%), sobre o líquido (valor − taxa MP).
    // Bloco isolado: se falhar, não afeta a ativação do plano.
    try {
      const { data: perfilPagador } = await supabase
        .from('profiles').select('id, referred_by').eq('id', userId).maybeSingle()

      if (perfilPagador?.referred_by) {
        const { data: indicador } = await supabase
          .from('profiles').select('id, referral_code')
          .eq('referral_code', perfilPagador.referred_by).maybeSingle()

        // Antifraude: mesma pessoa com e-mail "variante" ou mesmo WhatsApp não gera comissão.
        let motivoSuspeita: string | null = null
        if (indicador?.id) {
          const { data: m } = await supabase.rpc('indicacao_suspeita', { p_indicado: userId, p_indicador: indicador.id })
          motivoSuspeita = (m as string | null) || null
          if (motivoSuspeita) {
            await supabase.from('admin_audit_logs').insert({
              user_id: userId, action_type: 'indicacao_suspeita', target_type: 'payment', target_id: String(paymentId),
              metadata: { motivo: motivoSuspeita, indicador_id: indicador.id, valor: Number(payment?.transaction_amount) || 0 },
            })
            console.warn('Comissão NÃO creditada (indicação suspeita):', motivoSuspeita)
          }
        }

        if (indicador?.id && indicador.id !== userId && !motivoSuspeita) {
          const valorPago = Number(payment?.transaction_amount) || 0
          if (valorPago > 0) {
            const { data: cfgTaxa } = await supabase
              .from('app_settings').select('value').eq('key', 'comissao_taxa_mp_percent').maybeSingle()
            const taxaMp = Number(cfgTaxa?.value) || 1.0
            const liquido = valorPago * (1 - taxaMp / 100)

            const { count: ativos } = await supabase
              .from('profiles').select('id', { count: 'exact', head: true })
              .eq('referred_by', indicador.referral_code).neq('plano', 'gratuito')
            const nAtivos = ativos || 0
            const pct = nAtivos >= 10 ? 10 : nAtivos >= 5 ? 7 : nAtivos >= 2 ? 5 : 3
            const comissao = Math.round(liquido * (pct / 100) * 10000) / 10000

            const { error: txErr } = await supabase.from('carteira_transacoes').insert({
              user_id: indicador.id,
              tipo: 'comissao',
              valor: comissao,
              descricao: `Comissao ${pct}% - indicado pagou R$ ${valorPago.toFixed(2)}`,
              referred_id: userId,
              payment_id: String(paymentId),
              valor_bruto: valorPago,
              valor_liquido: Math.round(liquido * 100) / 100,
              percentual_aplicado: pct,
              ativos_no_mes: nAtivos,
            })

            if (txErr && (txErr as any).code === '23505') {
              console.log('Comissao ja creditada para este pagamento (idempotencia).')
            } else if (txErr) {
              console.error('Erro ao creditar comissao:', txErr.message)
            } else {
              console.log(`Comissao R$ ${comissao.toFixed(4)} (${pct}%, ${nAtivos} ativos) para indicador ${indicador.id}`)
            }
          }
        }
      }
    } catch (refErr) {
      console.error('Comissao de indicacao (nao-critico):', refErr)
    }
    // ── FIM DA COMISSÃO DE INDICAÇÃO ─────────────────────────────────────

    return NextResponse.json({ ok: true })

  } catch (error) {
    console.error('Webhook Error:', error)
    // 500 de propósito: o Mercado Pago avisa de novo. Antes a falha respondia 200 e o pagamento podia se perder.
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}

export async function GET() {
  return NextResponse.json({ status: 'Webhook TigerJus ativo' })
}
