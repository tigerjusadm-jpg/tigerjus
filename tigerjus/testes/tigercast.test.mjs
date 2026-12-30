// TigerCast: só Elite e admin, sorteio sem repetir até ouvir todas, continua de onde parou, questão nova entra sozinha.
import './carregar.mjs'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mundo, zerar, q, pool, aluno, silencio } from './mundo.mjs'
mundo.sql.push('sql/tigercast.sql')
const { NextRequest } = await import('next/server')
const { GET, POST } = await import('../src/app/api/tigercast/route.ts')
const central = await import('../src/app/api/central/tigercast/route.ts')
silencio()
const pedir = (a, corpo) => (corpo ? POST : GET)(new NextRequest('http://site.teste/api/tigercast', { method: corpo ? 'POST' : 'GET', headers: a ? { authorization: 'Bearer ' + a.token } : {}, ...(corpo && { body: JSON.stringify(corpo) }) }))
const ver = async a => { const r = await pedir(a); assert.equal(r.status, 200); return r.json() }
const elite = () => aluno({ perfil: { plano: 'elite' } })
const por = (n, exame = 46, ativa = true) => q("insert into tigercast_questoes (id, materia, duracao, resposta, ativa) select $1 || '-' || i, 'Direito Penal', 90, 60, $3 from generate_series(1, $2::int) i", [String(exame), n, ativa])
const ouvirTodas = async (a, n) => { const o = []; for (let i = 0; i < n; i++) { const c = await ver(a); o.push(c.fila[0].id); assert.equal((await pedir(a, { questao: c.fila[0].id, terminou: true })).status, 200) } return o }
beforeEach(async () => { await zerar(); mundo.assinados = []; mundo.oab = Array.from({ length: 20 }, (_, i) => [46, i + 1, 'ABCD'[i % 4]]) }); after(() => pool.end())

test('sem conta não abre; quem não é Elite não ouve nem grava', async () => {
  await por(3)
  for (const a of [null, { token: 'falsa' }]) for (const c of [undefined, { questao: '46-1', segundo: 5 }]) assert.equal((await pedir(a, c)).status, 401)
  for (const plano of ['gratuito', 'start', 'pro', 'elite-falso', null]) {
    const a = await aluno({ perfil: { plano } })
    for (const c of [undefined, { questao: '46-1', segundo: 5 }, { questao: '46-1', terminou: true }]) { const r = await pedir(a, c); assert.equal(r.status, 403); assert.deepEqual(await r.json(), { error: 'SO_ELITE' }) }
  }
  assert.equal(mundo.assinados.length, 0); assert.equal((await q('select 1 from tigercast_estado')).length, 0)
})
test('Elite e admin recebem a fila com endereços temporários; saiu do Elite, perde na hora', async () => {
  await por(10)
  for (const a of [await elite(), await aluno({ perfil: { plano: 'gratuito', role: 'admin' } })]) {
    const c = await ver(a); assert.equal(c.fila.length, 6); assert.equal(c.total, 10); assert.equal(c.ouvidas, 0); assert.equal(c.vale_segundos, 7200)
    for (const x of c.fila) assert.equal(x.letra, 'ABCD'[(+x.id.split('-')[1] - 1) % 4])
    for (const x of c.fila) assert.match(x.url, new RegExp(`/tigercast/${x.id}\\.m4a\\?token=`))
  }
  assert.ok(mundo.assinados.every(x => x.expiresIn === 7200))
  const a = await elite(); await ver(a); await q("update profiles set plano='pro' where id=$1", [a.id]); assert.equal((await pedir(a)).status, 403)
})
test('não repete até ouvir todas; depois recomeça em outra ordem e sem repetir a última em seguida', async () => {
  await por(20); const a = await elite()
  const r1 = await ouvirTodas(a, 20); assert.equal(new Set(r1).size, 20)
  assert.equal((await ver(a)).rodada, 2)
  const r2 = await ouvirTodas(a, 20); assert.equal(new Set(r2).size, 20); assert.notDeepEqual(r1, r2); assert.notEqual(r2[0], r1.at(-1))
})
test('a fila entregue é a ordem em que as questões vão tocar, e cada aluno tem a sua', async () => {
  await por(20); const a = await elite(), b = await elite()
  const f = (await ver(a)).fila.map(x => x.id); assert.deepEqual(await ouvirTodas(a, 6), f)
  assert.notDeepEqual((await ver(b)).fila.map(x => x.id), f); assert.equal((await ver(b)).ouvidas, 0); assert.equal((await ver(a)).ouvidas, 6)
})
test('continua de onde parou, mesmo em questão que não é a primeira da fila', async () => {
  await por(10); const a = await elite(), id = (await ver(a)).fila[3].id
  await pedir(a, { questao: id, segundo: 33.44 }); let c = await ver(a); assert.equal(c.fila[0].id, id); assert.equal(c.segundo, 33.4)
  await pedir(a, { questao: id, segundo: 5000 }); assert.equal((await ver(a)).segundo, 90)
  await pedir(a, { questao: id, terminou: true }); c = await ver(a); assert.equal(c.segundo, 0); assert.ok(!c.fila.some(x => x.id === id))
  await pedir(a, { questao: id, segundo: 12 }); c = await ver(a); assert.notEqual(c.fila[0].id, id) // aviso atrasado não ressuscita a questão
  await pedir(a, { questao: id, terminou: true }); assert.equal((await ver(a)).ouvidas, 1) // marcar duas vezes conta uma
})
test('questão nova entra sozinha na rodada; a desativada sai; a não conferida não aparece', async () => {
  await por(3); const a = await elite(); await ouvirTodas(a, 2)
  await por(2, 45); await por(4, 44, false)
  let c = await ver(a); assert.equal(c.total, 5); assert.equal(c.rodada, 1); assert.equal(c.fila.length, 3); assert.ok(!c.fila.some(x => x.id.startsWith('44-')))
  await q("update tigercast_questoes set ativa=false where id like '45-%'"); c = await ver(a); assert.equal(c.total, 3); assert.equal(c.fila.length, 1)
})
test('banco vazio devolve fila vazia; pedido sem sentido é recusado; ninguém grava por outro', async () => {
  const a = await elite(), b = await elite(); const c = await ver(a); assert.deepEqual([c.total, c.fila, c.rodada], [0, [], 1])
  await por(2)
  for (const x of [{}, { questao: 46, segundo: 1 }, { questao: '46-1' }, { questao: '46-1', segundo: -1 }, { questao: '46-1', segundo: '5' }, { questao: '../x', terminou: true }]) assert.equal((await pedir(a, x)).status, 400, JSON.stringify(x))
  assert.equal((await pedir(a, { questao: '46-99', segundo: 1 })).status, 404)
  await pedir(a, { questao: '46-1', segundo: 5, user_id: b.id }); assert.equal((await q('select 1 from tigercast_estado where user_id=$1', [b.id])).length, 0)
})
test('gabarito fora do ar não para o áudio: a fila vai sem a letra', async () => {
  await por(2); mundo.falhar = t => t === 'questoes_oab'; const c = await ver(await elite()); assert.equal(c.fila.length, 2); assert.equal(c.fila[0].letra, undefined)
})
test('falha no banco não abre o áudio', async () => {
  await por(2); const a = await elite()
  for (const t of ['profiles', 'rpc/tigercast_fila']) { mundo.falhar = x => x === t; assert.equal((await pedir(a)).status, 500, t) }
  assert.equal(mundo.assinados.length, 0)
})
test('o navegador não lê as tabelas nem chama as funções; o SQL roda duas vezes', async () => {
  await pool.query(readFileSync(new URL('../sql/tigercast.sql', import.meta.url), 'utf8'))
  for (const papel of ['anon', 'authenticated']) for (const s of ['select * from tigercast_questoes', 'select * from tigercast_ouvidas', 'select * from tigercast_estado', "select tigercast_fila('00000000-0000-0000-0000-000000000000', 5)", "select tigercast_marcar('00000000-0000-0000-0000-000000000000', '46-1', 1, true)"]) {
    const c = await pool.connect(); try { await c.query('set role ' + papel); await assert.rejects(c.query(s), /permission denied/, s) } finally { await c.query('reset role'); c.release() }
  }
})
test('entrada dos áudios: só com a chave do Supervisor', async () => {
  for (const h of [{}, { authorization: 'Bearer errada' }]) for (const c of [{}, { enviar: ['46-1'] }, { gravar: [{ id: '46-1', materia: 'Penal', duracao: 90, resposta: 60, letra: 'A', ativa: false }] }]) {
    const r = await central.POST(new NextRequest('http://site.teste/api/central/tigercast', { method: 'POST', headers: h, body: JSON.stringify(c) })); assert.equal(r.status, 401)
  }
  assert.equal((await q('select 1 from tigercast_questoes')).length, 0)
})
test('entrada dos áudios: com a chave, só ativa o que já está na pasta e recusa o que não faz sentido', async () => {
  const crypto = await import('node:crypto'), original = crypto.default.createHash
  // a chave real não existe aqui: o ensaio troca só o cálculo da chave de ensaio pelo resumo esperado
  const esperado = readFileSync(new URL('../src/lib/cronAuth.ts', import.meta.url), 'utf8').match(/SUPERVISOR_SHA256 = '([0-9a-f]{64})'/)[1]
  crypto.default.createHash = (...a) => { const h = original(...a), u = h.update.bind(h); h.update = x => (x === 'chave-de-ensaio' ? { digest: () => Buffer.from(esperado, 'hex') } : u(x)); return h }
  const { syncBuiltinESMExports } = await import('node:module'); syncBuiltinESMExports()
  try {
    const mandar = async c => { const r = await central.POST(new NextRequest('http://site.teste/api/central/tigercast', { method: 'POST', headers: { authorization: 'Bearer chave-de-ensaio' }, body: JSON.stringify(c) })); return [r.status, await r.json()] }
    const x = { id: '46-1', materia: 'Penal', duracao: 90, resposta: 60, letra: 'A', ativa: true }
    mundo.pasta.clear()
    let [s, c] = await mandar({}); assert.equal(s, 200); assert.deepEqual([c.tabelas, c.pasta, c.ativas], [true, true, []]);
    [s, c] = await mandar({ enviar: ['46-1'] }); assert.equal(s, 200); assert.match(c.enderecos[0].url, /upload\/sign\/tigercast\/46-1\.m4a\?token=envio/)
    assert.deepEqual((await mandar({ gravar: [{ ...x, letra: 'B' }] })), [409, { error: 'letra diferente do gabarito', ids: ['46-1'] }])
    assert.deepEqual((await mandar({ gravar: [x] })), [409, { error: 'sem áudio', ids: ['46-1'] }])
    mundo.pasta.add('46-1.m4a'); assert.equal((await mandar({ gravar: [x] }))[0], 200); assert.equal((await mandar({ gravar: [{ ...x, duracao: 95 }] }))[0], 200)
    assert.deepEqual((await q('select id, ativa, duracao from tigercast_questoes')), [{ id: '46-1', ativa: true, duracao: 95 }])
    for (const ruim of [{ enviar: ['../x'] }, { enviar: [] }, { gravar: [{ ...x, resposta: 91 }] }, { gravar: [{ ...x, id: 'a' }] }, { gravar: 'x' }]) assert.equal((await mandar(ruim))[0], 400, JSON.stringify(ruim))
  } finally { crypto.default.createHash = original; syncBuiltinESMExports() }
})
