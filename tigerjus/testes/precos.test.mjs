import './carregar.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
const { DESCONTO_ANUAL_PADRAO, PRECOS_PADRAO, brl, carregarDescontoAnual, carregarPrecos, descontoAnual, precoAnual, precoVigente, tabelaDeMapa } = await import('../src/lib/precos.ts')
const banco = r => ({ from: () => ({ select: () => ({ in: async () => { if (r instanceof Error) throw r; return r } }) }) })
const PLANOS = ['start', 'pro', 'elite']

test('preço único: com o painel fora do ar, a tela mostra o mesmo preço definido', async () => {
  for (const t of [tabelaDeMapa({}), await carregarPrecos(banco(new Error('fora'))), await carregarPrecos(banco({ data: null, error: {} }))])
    assert.deepEqual(PLANOS.map(p => brl(precoVigente(t, p))), ['12,99', '17,99', '43,99'])
})
test('anual: antes do painel carregar vale o mesmo desconto, na tela e na cobrança', async () => {
  assert.equal(descontoAnual({}), DESCONTO_ANUAL_PADRAO)
  assert.equal(await carregarDescontoAnual(banco(new Error('fora'))), DESCONTO_ANUAL_PADRAO)
  assert.equal(await carregarDescontoAnual(banco({ data: null, error: {} })), DESCONTO_ANUAL_PADRAO)
  assert.deepEqual(PLANOS.map(p => brl(precoAnual(PRECOS_PADRAO.lancamento[p], descontoAnual({})))), ['124,70', '172,70', '422,30'])
})
test('anual: o painel continua mandando no desconto', async () => {
  const p = (ativo, pct) => carregarDescontoAnual(banco({ data: [{ key: 'desconto_anual_ativo', value: ativo }, { key: 'desconto_anual_percent', value: pct }] }))
  assert.equal(await p('true', '20'), 20); assert.equal(await p('false', '20'), 0); assert.equal(await p('1', '90'), 50); assert.equal(await p('true', 'x'), 0)
  assert.equal(await carregarDescontoAnual(banco({ data: [] })), 0)
})
