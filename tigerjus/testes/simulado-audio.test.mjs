// Simulado em áudio: só Elite e admin abrem, a posição é de cada aluno e o navegador não alcança a tabela.
import './carregar.mjs'
import { test, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { mundo, zerar, q, pool, aluno, silencio } from './mundo.mjs'
mundo.sql.push('sql/simulado-audio.sql')
const { NextRequest } = await import('next/server')
const A = await import('../src/lib/simuladoAudio.ts')
const { GET, POST } = await import('../src/app/api/simulado-audio/route.ts')
silencio()
A.PARTES.splice(0, A.PARTES.length, ...[1, 2].map(bloco => ({ simulado: 1, bloco, duracao: 900, marcas: [{ q: bloco, inicio: 0, resposta: 60 }] })))
const pedir = (a, fim = '', corpo) => (corpo ? POST : GET)(new NextRequest('http://site.teste/api/simulado-audio' + fim, { method: corpo ? 'POST' : 'GET', headers: a ? { authorization: 'Bearer ' + a.token } : {}, ...(corpo && { body: JSON.stringify(corpo) }) }))
const elite = () => aluno({ perfil: { plano: 'elite' } })
beforeEach(async () => { await zerar(); mundo.assinados = [] }); after(() => pool.end())

test('sem entrar na conta, ou com sessão falsa, não abre', async () => {
  for (const a of [null, { token: 'falsa' }]) for (const r of [await pedir(a), await pedir(a, '?bloco=1'), await pedir(a, '', { simulado: 1, bloco: 1, segundo: 5 })]) assert.equal(r.status, 401)
  assert.equal(mundo.assinados.length, 0)
})
test('grátis, Start, Pro e plano desconhecido não ouvem nem gravam', async () => {
  for (const plano of ['gratuito', 'start', 'pro', 'elite-falso', null]) {
    const a = await aluno({ perfil: { plano } })
    for (const r of [await pedir(a), await pedir(a, '?bloco=1'), await pedir(a, '', { simulado: 1, bloco: 1, segundo: 5 })]) { assert.equal(r.status, 403, String(plano)); assert.deepEqual(await r.json(), { error: 'SO_ELITE' }) }
  }
  assert.equal(mundo.assinados.length, 0); assert.equal((await q('select * from simulado_audio_progresso')).length, 0)
})
test('Elite e admin recebem endereço temporário só da parte pedida', async () => {
  for (const a of [await elite(), await aluno({ perfil: { plano: 'gratuito', role: 'admin' } })]) {
    const r = await pedir(a, '?simulado=1&bloco=2'); assert.equal(r.status, 200); assert.match(r.headers.get('cache-control'), /no-store/)
    const c = await r.json(); assert.match(c.url, /simulado-1\/parte-2\.m4a\?token=/); assert.equal(c.vale_segundos, 7200)
  }
  assert.deepEqual(mundo.assinados.map(x => x.expiresIn), [7200, 7200])
})
test('quem deixa de ser Elite perde o acesso na hora', async () => {
  const a = await elite(); assert.equal((await pedir(a, '?bloco=1')).status, 200)
  await q("update profiles set plano='pro' where id=$1", [a.id]); assert.equal((await pedir(a, '?bloco=1')).status, 403)
})
test('continua de onde parou, cada aluno no seu ponto', async () => {
  const a = await elite(), b = await elite()
  assert.equal((await (await pedir(a)).json()).parou, null)
  await pedir(a, '', { simulado: 1, bloco: 1, segundo: 100 }); await pedir(a, '', { simulado: 1, bloco: 2, segundo: 33.44 }); await pedir(b, '', { simulado: 1, bloco: 1, segundo: 7 })
  const c = await (await pedir(a)).json(); assert.deepEqual(c.parou, { bloco: 2, segundo: 33.4 }); assert.equal(c.partes.length, 2)
  assert.deepEqual((await (await pedir(b)).json()).parou, { bloco: 1, segundo: 7 })
  assert.equal((await q('select * from simulado_audio_progresso')).length, 2)
})
test('posição impossível é recusada; além do fim vira o fim; ninguém grava por outro', async () => {
  const a = await elite(), b = await elite()
  for (const c of [{}, { simulado: 1, bloco: 9, segundo: 1 }, { simulado: 2, bloco: 1, segundo: 1 }, { simulado: 1, bloco: 1, segundo: -1 }, { simulado: 1, bloco: 1, segundo: '5' }, { simulado: 1, bloco: 1 }]) assert.equal((await pedir(a, '', c)).status, 400, JSON.stringify(c))
  assert.equal((await pedir(a, '', { simulado: 1, bloco: 1, segundo: 1e9, user_id: b.id })).status, 200)
  assert.deepEqual((await q('select user_id, segundo from simulado_audio_progresso')), [{ user_id: a.id, segundo: 900 }])
})
test('parte ou simulado que não existe: não encontrado; falha no banco não abre o áudio', async () => {
  const a = await elite()
  for (const f of ['?simulado=2', '?bloco=9', '?bloco=', '?bloco=../x']) assert.equal((await pedir(a, f)).status, 404, f)
  mundo.falhar = t => t === 'profiles'; assert.equal((await pedir(a, '?bloco=1')).status, 500); assert.equal(mundo.assinados.length, 0)
})
test('o navegador não lê nem grava a tabela; o SQL roda duas vezes', async () => {
  const { readFileSync } = await import('node:fs'); await pool.query(readFileSync(new URL('../sql/simulado-audio.sql', import.meta.url), 'utf8'))
  for (const papel of ['anon', 'authenticated']) { const c = await pool.connect(); try { await c.query('set role ' + papel); await assert.rejects(c.query('select * from simulado_audio_progresso'), /permission denied/) } finally { await c.query('reset role'); c.release() } }
})
