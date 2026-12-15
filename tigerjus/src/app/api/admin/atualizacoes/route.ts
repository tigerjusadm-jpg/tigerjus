// Admin do Motor de Atualização Jurídica: cadastrar, revisar, aprovar, vincular questões e ver o monitor das leis.
// A questão e o gabarito oficiais da FGV nunca são alterados: a atualização aparece como tarja abaixo da resposta.
import { NextRequest, NextResponse } from 'next/server'
import { exigirAdmin } from '@/lib/adminAuth'
import { supabaseAdmin } from '@/lib/supabase'
import { rodarMonitor } from '@/lib/monitorLeis'

export const runtime = 'nodejs'
export const maxDuration = 60

const TIPOS = ['lei', 'sumula', 'jurisprudencia', 'tese', 'outro']
const txt = (v: any, max: number) => String(v ?? '').trim().slice(0, max)
const uuid = (v: any) => /^[0-9a-f-]{36}$/i.test(String(v || '')) ? String(v) : null

export async function POST(req: NextRequest) {
  const ck = await exigirAdmin(req)
  if (!ck.ok) return NextResponse.json({ error: ck.erro }, { status: ck.status })
  const db = supabaseAdmin()
  const b = await req.json().catch(() => ({}))
  const acao = String(b?.acao || '')
  const log = (action_type: string, target_id: string, metadata: any = {}) =>
    db.from('admin_audit_logs').insert({ user_id: ck.userId, action_type, target_type: 'atualizacao_juridica', target_id, metadata })

  if (acao === 'listar') {
    const { data, error } = await db.from('atualizacoes_juridicas')
      .select('*, atualizacao_questoes(count)').order('criado_em', { ascending: false }).limit(300)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const itens = (data || []).map((a: any) => ({ ...a, questoes: a.atualizacao_questoes?.[0]?.count ?? 0, atualizacao_questoes: undefined }))
    return NextResponse.json({ itens })
  }

  if (acao === 'salvar') {
    const tipo = TIPOS.includes(b.tipo) ? b.tipo : 'lei'
    const titulo = txt(b.titulo, 160), entendimento = txt(b.entendimento, 1500)
    const fonte_url = txt(b.fonte_url, 500) || null
    if (titulo.length < 5) return NextResponse.json({ error: 'Título muito curto.' }, { status: 400 })
    if (entendimento.length < 10) return NextResponse.json({ error: 'Escreva o entendimento atual.' }, { status: 400 })
    if (fonte_url && !/^https:\/\/\S{4,}$/.test(fonte_url)) return NextResponse.json({ error: 'A fonte precisa ser um link https://' }, { status: 400 })
    const vig = /^\d{4}-\d{2}-\d{2}$/.test(String(b.vigencia || '')) ? b.vigencia : null
    const linha = { tipo, titulo, entendimento, fonte_url, fonte_nome: txt(b.fonte_nome, 120) || null, disciplina: txt(b.disciplina, 60) || null, vigencia: vig, atualizado_em: new Date().toISOString() }
    const id = uuid(b.id)
    const r = id
      ? await db.from('atualizacoes_juridicas').update(linha).eq('id', id).select().single()
      : await db.from('atualizacoes_juridicas').insert({ ...linha, criado_por: ck.userId }).select().single()
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 })
    await log(id ? 'atualizacao_editada' : 'atualizacao_criada', r.data.id, { titulo })
    return NextResponse.json({ item: r.data })
  }

  if (acao === 'aprovar' || acao === 'arquivar' || acao === 'reabrir') {
    const id = uuid(b.id); if (!id) return NextResponse.json({ error: 'id inválido' }, { status: 400 })
    const status = acao === 'aprovar' ? 'aprovado' : acao === 'arquivar' ? 'arquivado' : 'rascunho'
    const patch: any = { status, atualizado_em: new Date().toISOString() }
    if (status === 'aprovado') { patch.aprovado_por = ck.userId; patch.aprovado_em = new Date().toISOString() }
    const { data: item, error } = await db.from('atualizacoes_juridicas').update(patch).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    let avisados = 0
    if (status === 'aprovado' && b.avisar) {
      // aviso no sino para todos os alunos (paginado: o PostgREST devolve no máx. 1.000 por vez)
      for (let de = 0; ; de += 1000) {
        const { data: alvos } = await db.from('profiles').select('id').range(de, de + 999)
        if (!alvos?.length) break
        const linhas = alvos.map((a: any) => ({ user_id: a.id, tipo: 'sistema', titulo: '⚖️ Atualização jurídica', texto: item.titulo.slice(0, 280), link: 'novidades' }))
        for (let i = 0; i < linhas.length; i += 500) await db.from('chat_notificacoes').insert(linhas.slice(i, i + 500))
        avisados += alvos.length
        if (alvos.length < 1000) break
      }
    }
    await log(`atualizacao_${status}`, id, { titulo: item.titulo, avisados })
    return NextResponse.json({ item, avisados })
  }

  if (acao === 'buscar_questoes') {
    const termo = txt(b.texto, 80), disc = txt(b.disciplina, 60), exame = parseInt(b.exame, 10)
    let q = db.from('questoes_oab').select('id, numero_questao, disciplina, tema, enunciado, provas_oab!inner(numero_exame)')
      .not('resposta_correta', 'is', null).limit(60)
    if (termo) {
      const t = termo.replace(/[%,()"\\]/g, ' ')
      q = q.or(`enunciado.ilike."%${t}%",comentario.ilike."%${t}%",tema.ilike."%${t}%"`)
    }
    if (disc) q = q.ilike('disciplina', `%${disc}%`)
    if (Number.isFinite(exame)) q = q.eq('provas_oab.numero_exame', exame)
    if (!termo && !disc && !Number.isFinite(exame)) return NextResponse.json({ error: 'Informe um termo, disciplina ou exame.' }, { status: 400 })
    const { data, error } = await q
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const questoes = (data || []).map((r: any) => ({ id: r.id, numero: r.numero_questao, exame: r.provas_oab?.numero_exame, disciplina: r.disciplina, tema: r.tema, trecho: String(r.enunciado || '').slice(0, 220) }))
      .sort((a: any, z: any) => (z.exame || 0) - (a.exame || 0) || (a.numero || 0) - (z.numero || 0))
    return NextResponse.json({ questoes })
  }

  if (acao === 'vinculadas') {
    const id = uuid(b.id); if (!id) return NextResponse.json({ error: 'id inválido' }, { status: 400 })
    const { data, error } = await db.from('atualizacao_questoes')
      .select('questao_id, questoes_oab(numero_questao, disciplina, tema, enunciado, provas_oab(numero_exame))').eq('atualizacao_id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const questoes = (data || []).map((r: any) => ({ id: r.questao_id, numero: r.questoes_oab?.numero_questao, exame: r.questoes_oab?.provas_oab?.numero_exame, disciplina: r.questoes_oab?.disciplina, tema: r.questoes_oab?.tema, trecho: String(r.questoes_oab?.enunciado || '').slice(0, 220) }))
    return NextResponse.json({ questoes })
  }

  if (acao === 'vincular' || acao === 'desvincular') {
    const id = uuid(b.id); if (!id) return NextResponse.json({ error: 'id inválido' }, { status: 400 })
    const ids: string[] = (Array.isArray(b.questao_ids) ? b.questao_ids : [b.questao_id]).map(uuid).filter(Boolean).slice(0, 200) as string[]
    if (!ids.length) return NextResponse.json({ error: 'Nenhuma questão.' }, { status: 400 })
    const r = acao === 'vincular'
      ? await db.from('atualizacao_questoes').upsert(ids.map(q => ({ atualizacao_id: id, questao_id: q })), { onConflict: 'atualizacao_id,questao_id', ignoreDuplicates: true })
      : await db.from('atualizacao_questoes').delete().eq('atualizacao_id', id).in('questao_id', ids)
    if (r.error) return NextResponse.json({ error: r.error.message }, { status: 500 })
    await log(`atualizacao_${acao}`, id, { questoes: ids.length })
    return NextResponse.json({ ok: true })
  }

  if (acao === 'monitor_status') {
    const { data, error } = await db.from('monitor_fontes').select('lei_slug, url, verificado_em, alterado_em, erro').order('lei_slug')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ fontes: data || [] })
  }

  if (acao === 'monitor_rodar') {
    const lei = txt(b.lei, 40) || undefined
    const resultados = await rodarMonitor(45000, lei)
    await log('monitor_leis_manual', lei || 'todas', { resultados: resultados.length })
    return NextResponse.json({ resultados })
  }

  return NextResponse.json({ error: 'Ação desconhecida' }, { status: 400 })
}
