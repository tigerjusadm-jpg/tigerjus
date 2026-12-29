import './carregar.mjs'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { mundo, zerar, q, pool, aluno, pedido, pagar, assinar, silencio } from './mundo.mjs'
silencio()
const { NextRequest } = await import('next/server')
const { POST } = await import('../src/app/api/webhooks/mercadopago/route.ts')
const avisar = (num, { cab = assinar(num), corpo = { type: 'payment', data: { id: String(num) } }, url = `?data.id=${num}&type=payment` } = {}) =>
  POST(new NextRequest('http://site.teste/api/webhooks/mercadopago' + url, { method: 'POST', headers: cab, body: JSON.stringify(corpo) }))
const ver = async p => (await q('select * from assinaturas where id=$1', [p.id]))[0]
const plano = async a => (await q('select plano from profiles where id=$1', [a.id]))[0].plano
const recusas = () => q("select metadata->>'motivo' m from admin_audit_logs where action_type='pagamento_nao_liberado'").then(r => r.map(x => x.m))
const dias = p => Math.round((new Date(p.fim) - new Date(p.inicio)) / 864e5)
beforeEach(zerar); after(() => pool.end())

test('TJ-03: mensalidade paga não libera o pedido anual pendente', async () => {
  const a = await aluno(); const anual = await pedido(a.id, { valor: 143.9, dias: 365, mp: '111' })
  pagar(222, { metadata: { user_id: a.id, plan: 'pro', ciclo: 'mensal' } })
  assert.equal((await avisar(222)).status, 200)
  assert.equal((await ver(anual)).status, 'pendente'); assert.equal(await plano(a), 'gratuito')
  assert.deepEqual(await recusas(), ['sem_pedido'])
})
test('pagamento certo libera só o próprio pedido, por 30 dias', async () => {
  const a = await aluno(); const anual = await pedido(a.id, { valor: 143.9, dias: 365, mp: '111' }); const mes = await pedido(a.id, { mp: '222' })
  pagar(222, { external_reference: mes.id, metadata: { user_id: a.id, plan: 'pro', ciclo: 'mensal' } })
  assert.equal((await avisar(222)).status, 200)
  const m = await ver(mes); assert.equal(m.status, 'ativo'); assert.equal(dias(m), 30)
  assert.equal((await ver(anual)).status, 'pendente'); assert.equal(await plano(a), 'pro')
})
test('Pix gerado antes desta mudança, sem número de pedido, continua funcionando', async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: '222' }); pagar(222, { metadata: { user_id: a.id, plan: 'pro', ciclo: 'mensal' } })
  await avisar(222); assert.equal((await ver(p)).status, 'ativo')
})
test('acha o pedido pelo número da cobrança quando o número do pagamento não foi gravado', async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: 'pedido-x' }); pagar(222, { external_reference: p.id })
  await avisar(222); const r = await ver(p); assert.equal(r.status, 'ativo'); assert.equal(r.mp_payment_id, '222')
})
for (const [nome, x, motivo] of [
  ['valor menor', { transaction_amount: 9.99 }, 'valor'], ['outra moeda', { currency_id: 'USD' }, 'moeda'], ['sem moeda', { currency_id: undefined }, 'moeda'],
  ['outro plano', { metadata: { plan: 'elite' } }, 'plano'], ['outro prazo', { metadata: { ciclo: 'anual' } }, 'ciclo'],
  ['outro aluno', { metadata: { user_id: '00000000-0000-4000-8000-000000000000' } }, 'aluno'],
  ['outro pedido', { external_reference: '00000000-0000-4000-8000-000000000000' }, 'pedido'], ['já devolvido', { transaction_amount_refunded: 14.99 }, 'devolvido'],
]) test(`recusa pagamento com ${nome}`, async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: '222' }); pagar(222, x)
  await avisar(222); assert.equal((await ver(p)).status, 'pendente'); assert.equal(await plano(a), 'gratuito'); assert.deepEqual(await recusas(), [motivo])
})
test('pagamento ainda não aprovado não libera nada', async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: '222' }); pagar(222, { status: 'pending' })
  await avisar(222); assert.equal((await ver(p)).status, 'pendente'); assert.deepEqual(await recusas(), [])
})

test('TJ-01: sem assinatura, com assinatura errada ou sem chave no servidor, recusa', async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: '222' }); pagar(222, {})
  assert.equal((await avisar(222, { cab: {} })).status, 401)
  assert.equal((await avisar(222, { cab: assinar(222, 'outra') })).status, 401)
  const s = process.env.MERCADOPAGO_WEBHOOK_SECRET; delete process.env.MERCADOPAGO_WEBHOOK_SECRET
  try { assert.equal((await avisar(222)).status, 401) } finally { process.env.MERCADOPAGO_WEBHOOK_SECRET = s }
  assert.equal((await ver(p)).status, 'pendente')
})
test('TJ-02: número assinado diferente do número no corpo é recusado', async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: '222' }); pagar(222, {})
  assert.equal((await avisar(111, { corpo: { type: 'payment', data: { id: '222' } } })).status, 400)
  assert.equal((await avisar(222, { cab: assinar(111), url: '' })).status, 401)
  assert.equal((await ver(p)).status, 'pendente')
})
test('TJ-02: dez avisos ao mesmo tempo ativam uma vez só', async () => {
  const quem = await aluno({ perfil: { referral_code: 'TJ-ENSAIO1' } }); const a = await aluno({ perfil: { referred_by: 'TJ-ENSAIO1' } })
  const velho = await pedido(a.id, { plano: 'start', status: 'ativo', valor: 9.99, desde: -15, mp: '1' })
  const p = await pedido(a.id, { mp: '222' }); pagar(222, { external_reference: p.id })
  const r = await Promise.all(Array.from({ length: 10 }, () => avisar(222)))
  assert.ok(r.every(x => x.status === 200))
  const n = await ver(p); assert.equal(n.status, 'ativo'); assert.equal(dias(n), 39) // 30 + crédito de 9 dias do Start
  assert.ok(new Date((await ver(velho)).fim) <= new Date())
  assert.equal((await q("select 1 from jornada_eventos where evento='pagamento_aprovado'")).length, 1)
  assert.equal((await q('select 1 from carteira_transacoes where user_id=$1', [quem.id])).length, 1)
})
test('se cair no meio, responde erro e o novo aviso termina o que faltou', async () => {
  const a = await aluno(); const p = await pedido(a.id, { mp: '222' }); pagar(222, {})
  mundo.falhar = (t, m) => t === 'profiles' && m === 'PATCH'
  assert.equal((await avisar(222)).status, 500); assert.equal(await plano(a), 'gratuito')
  mundo.falhar = null
  assert.equal((await avisar(222)).status, 200); assert.equal(await plano(a), 'pro'); assert.equal(dias(await ver(p)), 30)
})
test('Mercado Pago fora do ar: responde erro para ser avisado de novo', async () => {
  mundo.mp = () => new Response('{}', { status: 503 }); assert.equal((await avisar(222)).status, 500)
})
test('aviso antigo repetido não devolve plano já encerrado', async () => {
  const a = await aluno(); await pedido(a.id, { status: 'ativo', mp: '222', desde: -40 }); pagar(222, {})
  await avisar(222); assert.equal(await plano(a), 'gratuito')
})
test('renovação antecipada começa quando a atual termina', async () => {
  const a = await aluno({ perfil: { plano: 'pro' } }); const v = await pedido(a.id, { status: 'ativo', desde: -20, mp: '1' }); const p = await pedido(a.id, { mp: '222' }); pagar(222, {})
  await avisar(222); const n = await ver(p); assert.equal(n.agendada, true); assert.equal(+new Date(n.inicio), +new Date(v.fim)); assert.equal(dias(n), 30)
})
