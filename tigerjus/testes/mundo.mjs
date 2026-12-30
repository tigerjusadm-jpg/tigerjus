// Mundo de ensaio: Postgres local de verdade, no lugar do Supabase, e um Mercado Pago de mentira.
// Nenhuma chamada sai da máquina: endereço desconhecido derruba o teste.
import pg from 'pg'
import crypto from 'node:crypto'
import { readFileSync } from 'node:fs'

const url = process.env.TESTE_PG
if (!url || !/@(localhost|127\.0\.0\.1)[:/]/.test(url)) throw new Error('Defina TESTE_PG com um Postgres LOCAL de ensaio')
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://banco.teste'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-de-ensaio'
process.env.SUPABASE_SERVICE_ROLE_KEY = 'servico-de-ensaio'
process.env.MERCADOPAGO_ACCESS_TOKEN = 'mp-de-ensaio'
process.env.NEXT_PUBLIC_APP_URL = 'http://site.teste'
export const SEGREDO = process.env.MERCADOPAGO_WEBHOOK_SECRET = 'segredo-de-ensaio'

export const pool = new pg.Pool({ connectionString: url, max: 12 })
pg.types.setTypeParser(1700, Number); pg.types.setTypeParser(20, Number)
pg.types.setTypeParser(1184, v => new Date(v).toISOString()); pg.types.setTypeParser(1082, v => v)
export const q = (t, p) => pool.query(t, p).then(r => r.rows)
export async function zerar() {
  await pool.query(readFileSync(new URL('./banco-de-teste.sql', import.meta.url), 'utf8'))
  for (const f of mundo.sql) await pool.query(readFileSync(new URL('../' + f, import.meta.url), 'utf8'))
  mundo.pagamentos.clear(); mundo.usuarios.clear(); mundo.falhar = null; mundo.mp = null; mundo.cobrancas = []
}
export const mundo = { pagamentos: new Map(), usuarios: new Map(), falhar: null, mp: null, cobrancas: [], sql: [], assinados: [], pasta: new Set(), oab: [] }

const id = s => '"' + s.replace(/"/g, '""') + '"'
const json = (c, s = 200, h = {}) => new Response(s === 204 ? null : JSON.stringify(c), { status: s, headers: { 'content-type': 'application/json', ...h } })

// O pedaço do PostgREST que o site usa.
async function rest(u, metodo, corpo, cab) {
  const nome = u.pathname.replace('/rest/v1/', '')
  if (mundo.falhar?.(nome, metodo, corpo)) return json({ message: 'falha provocada', code: 'XX000' }, 500)
  if (nome === 'questoes_oab' && u.searchParams.get('select')?.includes('numero_exame')) return json(mundo.oab.map(([e, n, l]) => ({ numero_questao: n, resposta_correta: l, provas_oab: { numero_exame: e } })))
  const par = [], v = x => { par.push(x !== null && typeof x === 'object' ? JSON.stringify(x) : x); return '$' + par.length }
  const pref = cab.get('prefer') || '', um = (cab.get('accept') || '').includes('pgrst.object')
  const cli = await pool.connect()
  try {
    await cli.query('begin'); await cli.query('set local role service_role')
    let r
    if (nome.startsWith('rpc/')) {
      const args = Object.entries(corpo || {}).map(([k, x]) => `${id(k)} => ${v(Array.isArray(x) && typeof x[0] !== 'object' ? '{' + x.join(',') + '}' : x)}`)
      r = await cli.query(`select ${id(nome.slice(4))}(${args.join(', ')}) as r`, par)
      await cli.query('commit')
      return json(r.rows[0].r)
    }
    const conds = []; let fim = ''
    for (const [k, x] of u.searchParams) {
      if (k === 'select' || k === 'columns' || k === 'on_conflict') continue
      if (k === 'order') { fim = ' order by ' + x.split(',').map(o => { const [c, d] = o.split('.'); return id(c) + (d === 'desc' ? ' desc' : '') }).join(',') + fim; continue }
      if (k === 'limit') { fim += ' limit ' + Number(x); continue }
      if (k === 'offset') { fim += ' offset ' + Number(x); continue }
      const [op, ...res] = x.split('.'); const alvo = res.join('.')
      if (x === 'is.null') conds.push(`${id(k)} is null`)
      else if (op === 'in') conds.push(`${id(k)}::text = any(${v('{' + alvo.slice(1, -1) + '}')}::text[])`)
      else if (op === 'ilike') conds.push(`${id(k)} ilike ${v(alvo)}`)
      else if (op in { eq: 1, neq: 1, gt: 1, gte: 1, lt: 1, lte: 1 }) conds.push(`${id(k)} ${{ eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' }[op]} ${v(alvo)}`)
      else throw new Error('filtro não previsto no ensaio: ' + k + '=' + x)
    }
    const onde = conds.length ? ' where ' + conds.join(' and ') : ''
    if (metodo === 'GET' || metodo === 'HEAD') r = await cli.query(`select * from ${id(nome)}${onde}${fim}`, par)
    else if (metodo === 'POST') {
      const l = [corpo].flat(), chave = u.searchParams.get('on_conflict')
      const junta = chave && pref.includes('merge-duplicates') ? ` on conflict (${chave.split(',').map(id)}) do update set ${Object.keys(l[0]).map(c => id(c) + '=excluded.' + id(c))}` : ''
      r = await cli.query(`insert into ${id(nome)} (${Object.keys(l[0]).map(id)}) values ${l.map(o => '(' + Object.keys(l[0]).map(c => v(o[c])) + ')')}${junta} returning *`, par)
    } else if (metodo === 'PATCH') r = await cli.query(`update ${id(nome)} set ${Object.entries(corpo).map(([c, x]) => id(c) + '=' + v(x))}${onde} returning *`, par)
    else if (metodo === 'DELETE') r = await cli.query(`delete from ${id(nome)}${onde} returning *`, par)
    await cli.query('commit')
    const h = { 'content-range': `0-${r.rows.length}/${r.rows.length}` }
    if (metodo === 'HEAD') return new Response(null, { status: 200, headers: h })
    if (metodo !== 'GET' && !pref.includes('return=representation')) return new Response(null, { status: metodo === 'POST' ? 201 : 204, headers: h })
    if (um) return r.rows.length === 1 ? json(r.rows[0], 200, h) : json({ code: 'PGRST116', message: 'linhas: ' + r.rows.length, details: `The result contains ${r.rows.length} rows` }, 406)
    return json(r.rows, 200, h)
  } catch (e) {
    await cli.query('rollback').catch(() => {})
    return json({ code: e.code || 'XX000', message: e.message }, e.code === '23505' ? 409 : 400)
  } finally { cli.release() }
}

globalThis.fetch = async (ent, op = {}) => {
  const u = new URL(typeof ent === 'string' ? ent : ent.url || ent.href)
  const metodo = (op.method || 'GET').toUpperCase(), cab = new Headers(op.headers)
  const corpo = op.body ? JSON.parse(op.body) : null
  if (u.host === 'banco.teste') {
    if (u.pathname.startsWith('/rest/v1/')) return rest(u, metodo, corpo, cab)
    if (u.pathname === '/auth/v1/user') {
      const us = mundo.usuarios.get((cab.get('authorization') || '').replace('Bearer ', ''))
      return us ? json(us) : json({ message: 'sessão inválida' }, 401)
    }
    if (u.pathname.startsWith('/storage/v1/object/upload/sign/') && metodo === 'POST') return json({ url: u.pathname.replace('/storage/v1', '') + '?token=envio' })
    if (u.pathname.startsWith('/storage/v1/object/list/')) return json([...mundo.pasta].filter(n => !corpo.search || n.startsWith(corpo.search)).map(name => ({ name })))
    if (u.pathname.startsWith('/storage/v1/object/sign/') && metodo === 'POST') {
      mundo.assinados.push(corpo)
      return json({ signedURL: u.pathname.replace('/storage/v1', '') + '?token=ensaio' })
    }
    return json({ message: 'sem conta no ensaio' }, 404)
  }
  if (u.host === 'api.mercadopago.com') {
    if (mundo.mp) return mundo.mp(u, metodo, corpo, cab)
    if (metodo === 'POST') {
      const novo = { id: 900000 + mundo.cobrancas.length, status: 'pending', currency_id: 'BRL', ...corpo, point_of_interaction: { transaction_data: { qr_code: 'pix-de-ensaio' } } }
      mundo.cobrancas.push({ corpo, chave: cab.get('x-idempotency-key') }); mundo.pagamentos.set(String(novo.id), novo)
      return json(novo, 201)
    }
    const p = mundo.pagamentos.get(u.pathname.split('/').pop())
    return p ? json(p) : json({ message: 'não existe' }, 404)
  }
  throw new Error('Chamada para fora do ensaio: ' + u.host)
}

let n = 0
export async function aluno(extra = {}) {
  const uid = crypto.randomUUID(), token = 'sessao-' + ++n
  const p = { id: uid, email: `aluno${n}@ensaio.test`, nome: 'Ensaio ' + n, ...extra.perfil }
  await q(`insert into profiles (${Object.keys(p)}) values (${Object.keys(p).map((_, i) => '$' + (i + 1))})`, Object.values(p))
  mundo.usuarios.set(token, { id: uid, email: p.email, app_metadata: extra.app || {}, user_metadata: {} })
  return { id: uid, token }
}
export async function pedido(uid, x = {}) {
  const c = { user_id: uid, plano: 'pro', status: 'pendente', valor: 14.99, dias: 30, desde: 0, ...x }
  const ini = new Date(Date.now() + c.desde * 864e5), fim = new Date(+ini + c.dias * 864e5)
  return (await q('insert into assinaturas (user_id,plano,status,valor,inicio,fim,mp_payment_id,created_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *', [uid, c.plano, c.status, c.valor, ini, fim, c.mp ?? null, c.criado || new Date()]))[0]
}
export function pagar(num, x) { mundo.pagamentos.set(String(num), { id: num, status: 'approved', currency_id: 'BRL', transaction_amount: 14.99, ...x }) }
export function assinar(num, segredo = SEGREDO, req = 'req-1', ts = '1700000000') {
  return { 'x-request-id': req, 'x-signature': `ts=${ts},v1=${crypto.createHmac('sha256', segredo).update(`id:${num};request-id:${req};ts:${ts};`).digest('hex')}` }
}
export const silencio = () => { for (const k of ['log', 'error', 'warn']) console[k] = () => {} }
