import './carregar.mjs'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { mundo, zerar, q, pool, aluno, silencio } from './mundo.mjs'
silencio()
const { NextRequest } = await import('next/server')
const { POST } = await import('../src/app/api/payment/create/route.ts')
// A sessão vem em cookie, no formato do Supabase.
const cookie = a => 'sb-banco-auth-token=base64-' + Buffer.from(JSON.stringify({ access_token: a.token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: a.id } })).toString('base64url')
const criar = (a, corpo) => POST(new NextRequest('http://site.teste/api/payment/create', { method: 'POST', headers: a ? { cookie: cookie(a) } : {}, body: JSON.stringify(corpo) }))
const linhas = () => q('select * from assinaturas')
beforeEach(zerar); after(() => pool.end())

test('o pedido nasce antes da cobrança e o número dele vai nela', async () => {
  const a = await aluno(); const r = await criar(a, { plan: 'pro', method: 'pix', ciclo: 'anual', valor: 1 }); assert.equal(r.status, 200)
  const [p] = await linhas(); const c = mundo.cobrancas[0]
  assert.equal(c.corpo.external_reference, p.id); assert.equal(c.chave, p.id); assert.equal(c.corpo.transaction_amount, p.valor)
  assert.equal(p.status, 'pendente'); assert.equal(p.mp_payment_id, String((await r.json()).payment_id)); assert.equal(p.user_id, a.id)
})
test('sem conseguir gravar o pedido, não cobra', async () => {
  const a = await aluno(); mundo.falhar = (t, m) => t === 'assinaturas' && m === 'POST'
  assert.equal((await criar(a, { plan: 'pro', method: 'pix' })).status, 500); assert.equal(mundo.cobrancas.length, 0)
})
test('se o Mercado Pago recusa, o pedido é desfeito e o erro interno não vai para a tela', async () => {
  const a = await aluno(); mundo.mp = () => new Response(JSON.stringify({ message: 'interno' }), { status: 400 })
  const r = await criar(a, { plan: 'pro', method: 'pix' }); assert.equal(r.status, 500); assert.ok(!('details' in await r.json())); assert.equal((await linhas()).length, 0)
})
test('cartão, que cobrava sem pedido, não é mais aceito', async () => {
  const a = await aluno(); assert.equal((await criar(a, { plan: 'pro', method: 'credit_card' })).status, 400); assert.equal(mundo.cobrancas.length, 0)
})
test('sem sessão, não cria nada', async () => { assert.equal((await criar(null, { plan: 'pro', method: 'pix' })).status, 401) })
test('valor do Pix de cada plano, no mensal e no anual, com o painel nos preços de 30/12/2026', async () => {
  const { TABELAS } = await import('../src/lib/trocaPrecos.ts')
  const linhasPainel = { ...TABELAS.novos, desconto_anual_ativo: 'true', desconto_anual_percent: '20' }
  for (const [k, v] of Object.entries(linhasPainel)) await q('insert into app_settings (key, value) values ($1, $2)', [k, v])
  const certo = { start: [12.99, 124.7], pro: [17.99, 172.7], elite: [43.99, 422.3] }
  for (const [plan, [mes, ano]] of Object.entries(certo)) for (const [ciclo, valor] of [['mensal', mes], ['anual', ano]]) {
    await criar(await aluno(), { plan, method: 'pix', ciclo })
    assert.equal(mundo.cobrancas.at(-1).corpo.transaction_amount, valor, `${plan} ${ciclo}`)
  }
  await q('delete from app_settings')
})
