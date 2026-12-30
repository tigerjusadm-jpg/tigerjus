// Leads do Desafio OAB: campos, gravação sem duplicar, prova do aceite, boas-vindas, saída, painel e CSV.
import test, { beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import './carregar.mjs'
import { mundo, zerar, q, pool, aluno, silencio } from './mundo.mjs'
process.env.SUPERVISOR_SECRET ??= 'supervisor-de-ensaio'
const C = await import('../src/lib/leadCampos.ts')
const L = await import('../src/lib/leadsDesafio.ts')
const T = await import('../src/lib/treinoEmail.ts')
const sair = await import('../src/app/api/desafio/treino/sair/route.ts')
const painel = await import('../src/app/api/admin/leads/route.ts')
const { NextRequest } = await import('next/server.js')
silencio()
beforeEach(zerar); after(() => pool.end())
const lead = (x = {}) => ({ nome: 'Ana Ensaio', email: 'ana@ensaio.test', whatsapp: '5569999990000', desafio: 7, acertos: 6, total: 10, reforcar: ['Direito Civil'], utm_source: 'instagram', utm_medium: 'bio', utm_campaign: null, aceite_texto: C.TEXTO_ACEITE_LEAD, ...x })

test('celular: máscara, DDD e formato', () => {
  assert.equal(C.mascaraCelular('69999990000'), '(69) 99999-0000')
  assert.equal(C.mascaraCelular('+55 (69) 99999-0000'), '(69) 99999-0000')
  assert.equal(C.mascaraCelular('6'), '(6'); assert.equal(C.mascaraCelular(''), '')
  assert.equal(C.limparCelular('(69) 99999-0000'), '5569999990000')
  assert.equal(C.limparCelular('(55) 99999-0001'), '5555999990001') // DDD 55 não é o código do Brasil
  for (const r of ['(69) 3222-0000', '(20) 99999-0000', '(69) 99999-000', '(69) 89999-0000', '69 99999 9999', '', null]) assert.equal(C.limparCelular(r), null, String(r))
})
test('nome e e-mail', () => {
  assert.equal(C.limparEmail(' Ana@Ensaio.Test '), 'ana@ensaio.test')
  for (const r of ['ana', 'ana@', 'ana@x', 'a b@x.com', 'a@x..com', '<a@x.com>', null]) assert.equal(C.limparEmail(r), null, String(r))
  assert.equal(C.limparNome('  Ana   Zoé '), 'Ana Zoé'); assert.equal(C.limparNome('1'), null); assert.equal(C.limparNome('veja https://x.com'), null)
})
test('mesmo e-mail atualiza e guarda o aceite antigo e a primeira origem', async () => {
  await L.gravarLead(lead()); await L.gravarLead(lead({ email: 'ANA@ensaio.test', nome: 'Ana Dois', whatsapp: '5511988887777', acertos: 9, utm_source: 'tiktok' }))
  const r = await L.lerLeads()
  assert.equal(r.length, 1); assert.equal(r[0].nome, 'Ana Dois'); assert.equal(r[0].acertos, 9); assert.equal(r[0].whatsapp, '5511988887777')
  assert.equal(r[0].utm_source, 'instagram'); assert.equal(r[0].aceites_anteriores.length, 1); assert.equal(r[0].aceites_anteriores[0].texto, C.TEXTO_ACEITE_LEAD)
  assert.ok(r[0].aceite_em); assert.equal(r[0].aceite_texto, C.TEXTO_ACEITE_LEAD)
})
test('dez envios ao mesmo tempo, um registro só', async () => {
  await Promise.all(Array.from({ length: 10 }, (_, i) => L.gravarLead(lead({ acertos: i }))))
  const r = await L.lerLeads(); assert.equal(r.length, 1); assert.equal(r[0].aceites_anteriores.length, 9)
})
test('no banco não aparece nome, e-mail nem WhatsApp; linha trocada de dono não abre', async () => {
  await L.gravarLead(lead()); await L.gravarLead(lead({ email: 'b@ensaio.test', nome: 'Bia' }))
  const r = await q('select * from email_envios order by id'), tudo = JSON.stringify(r)
  assert.doesNotMatch(tudo, /Ana|ana@|9999|Bia|b@ensaio/); assert.equal(new Set(r.map(x => x.destinatario)).size, 2)
  await q('update email_envios set assunto=$1 where id=$2', [r[1].assunto, r[0].id])
  assert.deepEqual((await L.lerLeads()).map(l => l.nome), ['Bia'])
})
test('prova no banco: passa e não deixa rastro; apagar tira só a pessoa pedida', async () => {
  const pv = await L.provarLeads(); assert.equal(pv.ok, true); assert.equal(pv.apagado, true); assert.ok(pv.campos.origem && !isNaN(Date.parse(pv.campos.aceite_em))); assert.equal((await q('select * from email_envios')).length, 0)
  await L.gravarLead(lead()); await L.gravarLead(lead({ email: 'b@ensaio.test' })); await L.apagarLead('ana@ensaio.test')
  assert.deepEqual((await L.lerLeads()).map(l => l.email), ['b@ensaio.test'])
})
test('boas-vindas: uma vez, com resultado, conta grátis e saída; falha espera e desiste na terceira', async () => {
  await L.gravarLead(lead())
  const [l] = await L.leadsSemBoasVindas(5); const c = L.cartaBoasVindas(l, T.linkSaida(l.email))
  assert.equal(c.assunto, 'Seu resultado no Desafio OAB: 6 de 10'); assert.equal(c.tipo, L.BOAS_VINDAS)
  for (const corpo of [c.html, c.text]) { assert.match(corpo, /Direito Civil/); assert.match(corpo, /modo=cadastro/); assert.match(corpo, /treino\/sair/); assert.doesNotMatch(corpo, /aprova|por ter conta/i) }
  await L.anotarBoasVindas(l.email, null, 'caiu'); assert.equal((await L.leadsSemBoasVindas(5)).length, 0)
  assert.equal((await L.leadsSemBoasVindas(5, Date.now() + 3.7e6)).length, 1)
  await L.anotarBoasVindas(l.email, 'id-1', null); await L.anotarBoasVindas(l.email, 'id-1', null)
  await L.gravarLead(lead({ acertos: 10 })); assert.equal((await L.leadsSemBoasVindas(5, Date.now() + 9e9)).length, 0)
  assert.equal((await q("select * from email_envios where status='enviado'")).length, 1); assert.equal(await T.enviadosHoje(), 1)
  await L.gravarLead(lead({ email: 'b@ensaio.test' })); for (let i = 0; i < 3; i++) await L.anotarBoasVindas('b@ensaio.test', null, 'x')
  assert.equal((await L.leadsSemBoasVindas(5, Date.now() + 9e9)).length, 0)
})
test('saída pelo link: GET não tira, código errado não tira, POST tira; novo aceite volta', async () => {
  await L.gravarLead(lead()); const u = T.linkSaida('ana@ensaio.test'), saiu = async () => (await L.lerLeads())[0].saiu_em
  await sair.GET(new NextRequest(u)); assert.equal(await saiu(), null)
  assert.equal((await sair.POST(new NextRequest(u.replace(/c=.{4}/, 'c=0000'), { method: 'POST' }))).status, 400); assert.equal(await saiu(), null)
  assert.equal((await sair.POST(new NextRequest(u, { method: 'POST' }))).status, 200); assert.ok(await saiu()); assert.equal((await L.leadsSemBoasVindas(5)).length, 0)
  await L.gravarLead(lead()); assert.equal(await saiu(), null); assert.ok((await L.lerLeads())[0].aceites_anteriores[0].saiu_em)
})
test('painel só para admin', async () => {
  await L.gravarLead(lead()); const a = await aluno(), adm = await aluno({ perfil: { role: 'admin' } })
  const ver = t => painel.GET(new NextRequest('http://site.teste/api/admin/leads', { headers: t ? { authorization: 'Bearer ' + t } : {} }))
  assert.equal((await ver()).status, 401); assert.equal((await ver(a.token)).status, 403)
  const j = await (await ver(adm.token)).json(); assert.equal(j.leads.length, 1); assert.equal(j.leads[0].origem, 'Instagram · bio')
})
test('CSV: aspas, ponto e vírgula e fórmula não quebram a planilha', () => {
  const csv = C.csvDosLeads([{ id: 1, nome: '=1+1;"x"', email: 'a@x.com', whatsapp: '5569999990000', acertos: 3, total: 10, origem: 'WhatsApp', campanha: null, atualizado_em: '2026-12-30T01:30:00Z', aceite_em: '2026-12-30T01:30:00Z', saiu_em: null }])
  assert.ok(csv.startsWith('\ufeff"Nome";"E-mail"')); assert.match(csv, /"'=1\+1;""x""";"a@x.com";"\(69\) 99999-0000";"3 de 10";"WhatsApp";"";"29\/12\/2026 21:30"/)
})
test('sem o aceite: guarda sem WhatsApp, manda só o resultado e não apaga aceite que já existia', async () => {
  await L.gravarLead(lead({ whatsapp: null, aceite_texto: null }))
  let r = (await L.lerLeads())[0]; assert.equal(r.aceite_em, null); assert.equal(r.whatsapp, null)
  const c = L.cartaBoasVindas((await L.leadsSemBoasVindas(5))[0], T.linkSaida('ana@ensaio.test'))
  for (const corpo of [c.html, c.text]) { assert.match(corpo, /Direito Civil/); assert.match(corpo, /treino\/sair/); assert.doesNotMatch(corpo, /modo=cadastro|conta grátis/) }
  await assert.rejects(L.gravarLead(lead({ aceite_texto: null }))) // WhatsApp sem aceite a gravação recusa
  await L.gravarLead(lead()); await sair.POST(new NextRequest(T.linkSaida('ana@ensaio.test'), { method: 'POST' })); await L.gravarLead(lead({ whatsapp: null, aceite_texto: null, acertos: 8 }))
  r = (await L.lerLeads())[0]; assert.ok(r.aceite_em); assert.ok(r.saiu_em); assert.equal(r.acertos, 8); assert.equal(r.whatsapp, '5569999990000')
})
test('as linhas dos contatos não entram no treino, nos envios do dia nem nos números de e-mail', async () => {
  const antes = await T.enviadosHoje()
  await L.gravarLead(lead()); await L.gravarLead(lead({ email: 'b@ensaio.test' })); await L.sairDosLeads('b@ensaio.test')
  assert.deepEqual(await T.lerPessoas(), []); assert.deepEqual(await T.lerPessoas('ana@ensaio.test'), []); assert.equal(await T.enviadosHoje(), antes)
  // todo número de e-mail e toda trava de reenvio do site filtram status 'enviado'; nenhuma linha de contato tem esse status, agente ou aluno
  const r = await q("select status, agente, user_id, erro from email_envios"); assert.equal(r.length, 3)
  for (const l of r) assert.deepEqual(l, { status: 'ignorado', agente: null, user_id: null, erro: null })
})
