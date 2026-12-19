// /api/admin/campanha — envio em lote pelo Resend (somente admin).
// POST { acao, campanha, assunto, titulo, corpo, botaoTexto, botaoUrl, ids }
//   previa     manda a mensagem só para o administrador
//   enviar     envia para até 20 alunos por chamada (a tela chama em sequência e mostra o andamento)
//   finalizar  manda ao administrador UM resumo com quem recebeu e o texto
// Regras: nunca envia para admin, respeita o descadastro, não repete a mesma campanha para o mesmo
// aluno e para no teto diário (o plano grátis do Resend permite 100 por dia; os agentes usam o mesmo teto).
import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { enviarEmail, primeiroNome, urlBase, type ConteudoEmail } from '@/lib/email'
import { enviadosHoje, enviarResumoAdmin, TETO_DIARIO } from '@/lib/tocaRun'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const AGENTE = { emoji: '🐯', nome: 'Tigre' }
const pausa = (ms: number) => new Promise(r => setTimeout(r, ms))

export async function POST(req: NextRequest) {
  const admin = await exigirAdmin(req)
  if (!admin.ok) return NextResponse.json({ error: admin.erro }, { status: admin.status })
  const b = await req.json().catch(() => ({}))
  const acao = String(b.acao || '')
  const campanha = String(b.campanha || '')
  const assunto = String(b.assunto || '').trim().slice(0, 160)
  const titulo = String(b.titulo || '').trim().slice(0, 120)
  const corpo = String(b.corpo || '').trim().slice(0, 6000)
  if (!['previa', 'enviar', 'finalizar'].includes(acao)) return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  if (!assunto || !titulo || !corpo) return NextResponse.json({ error: 'Preencha assunto, título e mensagem.' }, { status: 400 })
  if (acao !== 'previa' && !/^campanha_[a-z0-9_]{6,50}$/.test(campanha)) return NextResponse.json({ error: 'Campanha inválida.' }, { status: 400 })

  let botao: ConteudoEmail['botao']
  const botaoTexto = String(b.botaoTexto || '').trim().slice(0, 40)
  if (botaoTexto) {
    try {
      const u = new URL(String(b.botaoUrl || ''), urlBase())
      if (!/^https?:$/.test(u.protocol)) throw new Error()
      botao = { texto: botaoTexto, url: u.toString() }
    } catch { return NextResponse.json({ error: 'Link do botão inválido.' }, { status: 400 }) }
  }

  const trocar = (t: string, nome?: string | null) => {
    const n = primeiroNome(nome)
    // Sem nome: tira o {nome} junto com a vírgula, para não sobrar "Oi , tudo bem".
    return n ? t.replace(/\{nome\}/g, n) : t.replace(/\{nome\},\s*/g, '').replace(/,?\s*\{nome\}/g, '').replace(/^./, c => c.toUpperCase())
  }
  // O modelo do e-mail já abre com "Bom dia,": tira a saudação "Oi {nome}…" do começo do texto.
  const paragrafos = corpo.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
  if (paragrafos.length > 1 && /^(oi|olá|ola)\b.{0,40}$/i.test(paragrafos[0])) paragrafos.shift()
  const montar = (nome?: string | null): ConteudoEmail => ({
    nome, titulo: trocar(titulo, nome), paragrafos: paragrafos.map(p => trocar(p, nome)), ...(botao ? { botao } : {}), agente: AGENTE,
  })

  const db = supabaseAdmin()

  if (acao === 'previa') {
    const para = process.env.EMAIL_ADMIN || admin.email
    if (!para) return NextResponse.json({ error: 'Sem e-mail de destino.' }, { status: 400 })
    const r = await enviarEmail({ para, assunto: `[Prévia] ${trocar(assunto, 'Aluno')}`, tipo: 'previa', agente: 'campanha', marketing: false, conteudo: montar('Aluno') })
    return r.ok ? NextResponse.json({ ok: true, para }) : NextResponse.json({ error: r.erro }, { status: 502 })
  }

  if (acao === 'finalizar') {
    const { data: env } = await db.from('email_envios').select('user_id, destinatario').eq('tipo', campanha).eq('status', 'enviado').limit(1000)
    if (env?.length) {
      await enviarResumoAdmin([{ agente: 'comunicado', envios: env.map(e => ({ nome: null, email: e.destinatario, assunto, conteudo: { titulo, paragrafos, ...(botao ? { botao } : {}) } })) }], 'Campanha')
    }
    return NextResponse.json({ ok: true, total: env?.length || 0 })
  }

  const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((i: string) => /^[0-9a-f-]{36}$/i.test(i)).slice(0, 20)
  if (!ids.length) return NextResponse.json({ error: 'Nenhum aluno selecionado.' }, { status: 400 })
  const [{ data: perfis }, { data: ja }] = await Promise.all([
    db.from('profiles').select('id, nome, email, role').in('id', ids),
    db.from('email_envios').select('user_id').eq('tipo', campanha).eq('status', 'enviado').in('user_id', ids),
  ])
  const jaFoi = new Set((ja || []).map(r => r.user_id))
  let usados = await enviadosHoje()
  const r = { enviados: 0, descadastrados: 0, repetidos: 0, erros: 0, limite: false, ultimoErro: '' }
  for (const p of (perfis || []).filter(x => !ehEquipe(x) && x.email)) {
    if (jaFoi.has(p.id)) { r.repetidos++; continue }
    if (usados >= TETO_DIARIO) { r.limite = true; break }
    const e = await enviarEmail({ para: p.email, assunto: trocar(assunto, p.nome), tipo: campanha, agente: 'campanha', userId: p.id, conteudo: montar(p.nome) })
    if (e.ok) { r.enviados++; usados++ } else if (e.ignorado) r.descadastrados++; else { r.erros++; r.ultimoErro = e.erro }
    await pausa(600) // Resend: até 2 por segundo
  }
  return NextResponse.json({ ok: true, ...r, restamHoje: Math.max(0, TETO_DIARIO - usados) })
}
