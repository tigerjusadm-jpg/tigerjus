// Confira sua nota: conta, gabarito com erro, aviso por e-mail.
import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import './carregar.mjs'
import { zerar, q, pool, silencio } from './mundo.mjs'
const G = await import('../src/lib/gabaritoProva.ts')
const A = await import('../src/lib/avisoGabarito.ts')
const T = await import('../src/lib/treinoEmail.ts')
const rota = await import('../src/app/api/nota/aviso/route.ts')
const sair = await import('../src/app/api/desafio/treino/sair/route.ts')
const { NextRequest } = await import('next/server.js')
silencio(); beforeEach(zerar); after(() => pool.end())
const E = G.provaDeEnsaio(true), g = E.gabarito, r1 = g.tipos[1].split('')
const pedir = b => rota.POST(new NextRequest('http://site.teste/api/nota/aviso', { method: 'POST', body: JSON.stringify(b) }))

test('conta: anulada vale para todos, branco não pontua, cada tipo com o seu gabarito', () => {
  let n = G.calcularNota(r1, 1, g); assert.deepEqual([n.nota, n.acertos, n.erros, n.brancos, n.anuladas], [80, 79, 0, 0, 1])
  n = G.calcularNota(Array(80).fill(''), 1, g); assert.deepEqual([n.nota, n.acertos, n.erros, n.brancos, n.anuladas], [1, 0, 0, 79, 1])
  n = G.calcularNota(r1, 2, g); assert.ok(n.nota < 80); assert.equal(n.acertos + n.erros + n.brancos + n.anuladas, 80)
  n = G.calcularNota(r1.map((x, i) => (i < 8 ? 'ABCD'.replace(x, '')[0] : x)), 1, g)
  assert.equal(n.nota, 72); assert.equal(n.materias[0].acertos, 0); assert.equal(n.materias.reduce((s, m) => s + m.total, 0), 80); assert.equal(n.materias.reduce((s, m) => s + m.acertos, 0), n.nota)
})
test('gabarito com letra faltando, letra errada ou matéria fora de ordem não é aceito', () => {
  assert.ok(G.gabaritoValido(g))
  for (const x of [{ ...g, tipos: { ...g.tipos, 3: g.tipos[3].slice(1) } }, { ...g, tipos: { ...g.tipos, 4: 'E' + g.tipos[4].slice(1) } }, { ...g, materias: g.materias.slice(1) }, { ...g, materias: g.materias.slice(0, 5) }]) assert.equal(G.gabaritoValido(x), false)
  assert.equal(G.PROVA.gabarito, null) // o site só sai com gabarito oficial conferido
})
test('aviso: pede aceite, não repete, só sai com gabarito, uma vez por pessoa, e a saída vale', async () => {
  assert.equal((await pedir({ email: 'ana@ensaio.test' })).status, 400); assert.equal((await pedir({ email: 'ana', aceite: true })).status, 400)
  await pedir({ email: 'Ana@ensaio.test', aceite: true }); await pedir({ email: 'ana@ensaio.test', aceite: true }); await pedir({ email: 'bia@ensaio.test', aceite: true }); await pedir({ email: 'robo@ensaio.test', aceite: true, site: 'x' })
  const l = await q('select * from email_envios'); assert.equal(l.length, 2); assert.doesNotMatch(JSON.stringify(l), /ana@|bia@/)
  assert.deepEqual(await A.avisosAMandar(5), []); assert.deepEqual(await A.avisosAMandar(5, E), ['ana@ensaio.test', 'bia@ensaio.test'])
  await sair.POST(new NextRequest(T.linkSaida('bia@ensaio.test'), { method: 'POST' })); assert.deepEqual(await A.avisosAMandar(5, E), ['ana@ensaio.test'])
  await A.anotarAviso('ana@ensaio.test', null, 'x'); assert.deepEqual(await A.avisosAMandar(5, E), []); assert.equal((await A.avisosAMandar(5, E, Date.now() + 4e6)).length, 1)
  await A.anotarAviso('ana@ensaio.test', 'id', null); assert.deepEqual(await A.avisosAMandar(5, E, Date.now() + 9e9), []); assert.equal(await T.enviadosHoje(), 1)
  const c = A.cartaAviso('ana@ensaio.test', T.linkSaida('ana@ensaio.test')); assert.match(c.text, /preliminar/); assert.match(c.html, /treino\/sair/); assert.doesNotMatch(c.text, /aprova/i)
})
