// /api/admin/jornada?dias=7 — jornada dos visitantes (somente admin).
// Junta: páginas do site (jornada_eventos), abas da plataforma (analytics_eventos) e
// o que aconteceu de verdade no banco (cadastro, Pix gerado, pagamento confirmado).
// Cada visitante vira uma linha; quem tem conta aparece com o nome.

import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'
import { buscarTudo } from '@/lib/paginar'
import { nomeOrigem } from '@/lib/origem'

export const dynamic = 'force-dynamic'

const ETAPAS = [
  { id: 'visitou', nome: 'Visitou o site' },
  { id: 'login', nome: 'Abriu login/cadastro' },
  { id: 'cadastro', nome: 'Criou a conta' },
  { id: 'conta', nome: 'Entrou com a conta' },
  { id: 'plataforma', nome: 'Usou a plataforma' },
  { id: 'checkout', nome: 'Abriu o checkout' },
  { id: 'pix', nome: 'Gerou o Pix' },
  { id: 'pagou', nome: 'Pagou' },
] as const
type Etapa = typeof ETAPAS[number]['id']

const PAGINA: Record<string, string> = {
  '/': 'Landing (página inicial)', '/login': 'Login / cadastro', '/checkout': 'Checkout',
  '/plataforma': 'Plataforma', '/dashboard': 'Plataforma', '/termos': 'Termos de uso',
  '/privacidade': 'Política de privacidade', '/assinatura': 'Regras da assinatura',
  '/trilha': 'Trilha da OAB', '/trilha/comecou': 'Trilha da OAB: começou', '/trilha/terminou': 'Trilha da OAB: terminou', '/trilha/assinar': 'Trilha da OAB: tocou em assinar', '/trilha/convidou': 'Trilha da OAB: convidou um colega', '/trilha/gratis': 'Trilha da OAB: continuou grátis', '/desafio': 'Desafio OAB', '/desafio/comecou': 'Desafio OAB: começou', '/desafio/terminou': 'Desafio OAB: terminou', '/desafio/deixou-contato': 'Desafio OAB: deixou o contato', '/desafio/fechou-formulario': 'Desafio OAB: fechou o formulário', '/desafio/convidou': 'Desafio OAB: convidou amigos', '/questoes-oab': 'Questões da OAB (públicas)',
  '/bem-vindo': 'Boas-vindas', '/app': 'Instalar o app', '/reset-password': 'Redefinir senha',
}
const EVENTO: Record<string, string> = {
  login_ok: 'Entrou com e-mail e senha', login_google: 'Clicou em entrar com Google',
  cadastro_enviado: 'Criou a conta (recebe um e-mail para confirmar)', pix_gerado: 'Gerou o Pix', pix_copiado: 'Copiou o código Pix',
  checkout_aberto: 'Abriu a tela com conta e Pix', checkout_preencheu: 'Começou a preencher os dados do pagamento', checkout_tentou: 'Tocou no botão de gerar o Pix', interagiu: 'Tocou na página', ficou: 'Ficou 10 segundos na página', planos_vistos: 'Viu os preços na página inicial', plano_clicado: 'Clicou em um plano', desafio_questao: 'Respondeu uma questão do Desafio', trilha_parada: 'Passou por uma parada da Trilha', pix_falhou: 'O Pix não foi gerado (erro)',
  pagamento_aprovado: 'Pagamento confirmado', upgrade_click: 'Abriu os planos', limite_questoes: 'Acabaram as questões do plano', checkout_start: 'Escolheu um plano',
}

type Passo = { quando: string; texto: string; tipo: 'site' | 'app' | 'etapa' }

export async function GET(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })

  const dias = Math.min(90, Math.max(1, Number(req.nextUrl.searchParams.get('dias')) || 7))
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
  const db = supabaseAdmin()

  let eventos: any[]
  try {
    eventos = await buscarTudo((a, b) => db.from('jornada_eventos')
      .select('visitante, user_id, evento, pagina, meta, created_at')
      .gte('created_at', desde).not('evento', 'like', 'email_%').not('visitante', 'like', 'testecentral%').order('created_at', { ascending: true }).range(a, b))
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Falha ao carregar' }, { status: 500 }) }

  // visitante → conta (se em algum momento ele estava logado)
  const contaDoVisitante = new Map<string, string>()
  for (const e of eventos) if (e.user_id && e.visitante !== 'servidor') contaDoVisitante.set(e.visitante, e.user_id)

  // Agrupa por pessoa: conta (se conhecida) ou visitante anônimo
  type Pessoa = { chave: string; userId: string | null; visitantes: Set<string>; passos: Passo[]; etapas: Set<Etapa>;
    aparelho: string | null; origem: string | null; primeiro: string; ultimo: string; plano: string | null }
  const pessoas = new Map<string, Pessoa>()
  const pessoa = (chave: string, userId: string | null, quando: string): Pessoa => {
    let p = pessoas.get(chave)
    if (!p) { p = { chave, userId, visitantes: new Set(), passos: [], etapas: new Set(), aparelho: null, origem: null, primeiro: quando, ultimo: quando, plano: null }; pessoas.set(chave, p) }
    if (quando < p.primeiro) p.primeiro = quando
    if (quando > p.ultimo) p.ultimo = quando
    return p
  }

  for (const e of eventos) {
    const uid = e.user_id || contaDoVisitante.get(e.visitante) || null
    const p = pessoa(uid ? `u:${uid}` : `v:${e.visitante}`, uid, e.created_at)
    if (e.visitante !== 'servidor') p.visitantes.add(e.visitante)
    const m = (e.meta || {}) as Record<string, any>
    if (m.aparelho && !p.aparelho) p.aparelho = m.aparelho
    if (!p.origem) p.origem = nomeOrigem(m)
    p.etapas.add('visitou')
    // Criar a conta não é entrar: quem se cadastra por e-mail só entra depois de confirmar.
    if (e.user_id && e.evento !== 'cadastro_enviado') { p.etapas.add('cadastro'); p.etapas.add('conta') }
    if (e.evento === 'page_view') {
      const pg = e.pagina || '/'
      if (pg === '/login') p.etapas.add('login')
      if (pg === '/plataforma' || pg === '/dashboard') p.etapas.add('plataforma')
      if (pg === '/checkout') { p.etapas.add('checkout'); if (m.plano) p.plano = m.plano }
      p.passos.push({ quando: e.created_at, tipo: 'site', texto: (PAGINA[pg] || pg) + (pg === '/checkout' && m.plano ? ` — plano ${m.plano}${m.ciclo === 'anual' ? ' anual' : ''}` : '') })
    } else {
      if (e.evento === 'login_ok' || e.evento === 'login_google' || e.evento === 'cadastro_enviado') p.etapas.add('login')
      if (e.evento === 'cadastro_enviado') p.etapas.add('cadastro')
      if (e.evento === 'pix_gerado') p.etapas.add('pix')
      if (e.evento === 'pagamento_aprovado') { p.etapas.add('pagou'); p.etapas.add('pix') }
      p.passos.push({ quando: e.created_at, tipo: 'etapa', texto: EVENTO[e.evento] || e.evento })
    }
  }

  // Abas abertas dentro da plataforma (já registradas pelo app) para quem tem conta
  const app = await buscarTudo((a, b) => db.from('analytics_eventos')
    .select('user_id, evento, aba, created_at')
    .gte('created_at', desde).in('evento', ['page_view', 'upgrade_click', 'limite_questoes', 'checkout_start'])
    .order('created_at', { ascending: true }).range(a, b)).catch(() => [] as any[])
  for (const e of app) {
    if (!e.user_id) continue
    const p = pessoa(`u:${e.user_id}`, e.user_id, e.created_at)
    p.etapas.add('visitou'); p.etapas.add('cadastro'); p.etapas.add('conta'); p.etapas.add('plataforma')
    p.passos.push({ quando: e.created_at, tipo: 'app', texto: e.evento === 'page_view' ? `Plataforma › ${e.aba || 'início'}` : (EVENTO[e.evento] || e.evento) })
  }

  // Verdade do banco: Pix gerado (assinatura pendente) e pagamento (ativa) no período
  const todosIds = Array.from(pessoas.values()).filter(p => p.userId).map(p => p.userId!) as string[]
  if (todosIds.length) {
    const { data: ass } = await db.from('assinaturas').select('user_id, status, plano, inicio')
      .in('user_id', todosIds).gte('inicio', desde)
    for (const a of ass || []) {
      const p = pessoas.get(`u:${a.user_id}`); if (!p) continue
      p.etapas.add('pix')
      if (a.status === 'ativo') p.etapas.add('pagou')
      if (!p.plano) p.plano = a.plano
    }
  }

  // Nomes de quem tem conta (admins ficam de fora)
  const perfis = new Map<string, { nome: string; email: string; plano: string | null; role: string | null; criado: string }>()
  for (let i = 0; i < todosIds.length; i += 200) {
    const { data } = await db.from('profiles').select('id, nome, email, plano, role, created_at').in('id', todosIds.slice(i, i + 200))
    for (const r of data || []) perfis.set(r.id, { nome: r.nome || '', email: r.email || '', plano: r.plano, role: r.role, criado: r.created_at })
  }

  const lista = Array.from(pessoas.values())
    .filter(p => !(p.userId && perfis.get(p.userId)?.role === 'admin'))
    .map(p => {
      const perfil = p.userId ? perfis.get(p.userId) : null
      const ate = [...ETAPAS].reverse().find(et => p.etapas.has(et.id))
      const passos = p.passos.sort((a, b) => (a.quando < b.quando ? -1 : 1))
      // remove repetições seguidas da mesma página
      const enxuto = passos.filter((x, i) => i === 0 || x.texto !== passos[i - 1].texto)
      return {
        chave: p.chave,
        quem: perfil ? (perfil.nome || perfil.email.split('@')[0]) : `Visitante ${p.chave.slice(2, 8)}`,
        email: perfil?.email || null,
        plano: perfil?.plano || null,
        contaNova: perfil ? perfil.criado >= desde : false,
        aparelho: p.aparelho, origem: p.origem, planoCheckout: p.plano,
        primeiro: p.primeiro, ultimo: p.ultimo,
        chegouAte: p.etapas.has('cadastro') && !p.etapas.has('conta') ? 'Criou a conta e não entrou' : ate?.nome || 'Visitou o site',
        preso: p.etapas.has('cadastro') && !p.etapas.has('conta'),
        etapas: ETAPAS.map(et => p.etapas.has(et.id)),
        passos: enxuto.slice(-80),
      }
    })
    .sort((a, b) => (a.ultimo < b.ultimo ? 1 : -1))

  const funil = ETAPAS.map((et, i) => ({ etapa: et.nome, pessoas: lista.filter(l => l.etapas[i]).length }))
  const desdeSite = eventos.length ? eventos[0].created_at : null

  return NextResponse.json({ dias, funil, total: lista.length, pessoas: lista.slice(0, 200), dadosDoSiteDesde: desdeSite, etapas: ETAPAS.map(e => e.nome) })
}
