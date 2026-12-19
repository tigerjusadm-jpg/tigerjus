import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { regraDoAluno } from '@/lib/cota'

// Cliente com service role: lê resposta_correta sem expor ao navegador.
const admin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const LETRAS = ['A', 'B', 'C', 'D']

export async function POST(req: NextRequest) {
  try {
    // 1) Exige usuário logado (bloqueia varredura anônima do gabarito)
    const authHeader = req.headers.get('authorization') || ''
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!token) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }
    const { data: { user }, error: authErr } = await admin.auth.getUser(token)
    if (authErr || !user) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
    }

    // 2) Lê o corpo
    const body = await req.json().catch(() => ({}))
    const questaoId = String(body?.questaoId || '').trim()
    if (!questaoId) {
      return NextResponse.json({ error: 'questaoId obrigatório' }, { status: 400 })
    }

    // Normaliza a escolha: aceita índice 0-3 OU letra 'A'-'D'. Ausente = só revelar.
    let escolha: string | null = null
    const raw = body?.escolha
    if (typeof raw === 'number' && raw >= 0 && raw <= 3) {
      escolha = LETRAS[raw]
    } else if (typeof raw === 'string' && raw.trim()) {
      const up = raw.trim().toUpperCase().slice(0, 1)
      if (LETRAS.includes(up)) escolha = up
    }

    // 3) Busca a resposta correta no servidor (nunca vai pro navegador antes da hora)
    const { data: q, error } = await admin
      .from('questoes_oab')
      .select('resposta_correta, comentario')
      .eq('id', questaoId)
      .maybeSingle()

    if (error || !q) {
      return NextResponse.json({ error: 'questão não encontrada' }, { status: 404 })
    }

    // 4) COTA DO PLANO — vale para TODA questão (quiz, disciplina, simulado, questão do dia, tempo esgotado).
    //    O servidor decide; o que a tela envia não muda a conta. Regra em src/lib/cota.ts.
    const regra = await regraDoAluno(admin, user.id)
    let restantes: number | null = null
    if (regra.modo !== 'livre') {
      const { data: c, error: cErr } = await admin.rpc('consumir_questao', {
        p_user: user.id, p_questao: questaoId, p_limite: regra.limite, p_modo: regra.modo, p_refazer: regra.modo === 'dia',
      })
      if (cErr || !c) {
        console.error('consumir_questao:', cErr?.message)
        return NextResponse.json({ error: 'erro interno' }, { status: 500 })
      }
      if (!c.ok) return NextResponse.json({ error: 'LIMIT_REACHED', modo: regra.modo, limite: regra.limite }, { status: 403 })
      restantes = c.restantes
    }

    const letra_correta = q.resposta_correta
    // Questão anulada pela banca: o acervo grava resposta_correta = '*'.
    // Nesse caso nenhuma letra pode "bater", e sem este tratamento o aluno
    // erraria sempre. Segue-se o critério das bancas: todos pontuam.
    const anulada = letra_correta === '*'
    const correto = anulada ? true : (escolha !== null ? escolha === letra_correta : false)

    return NextResponse.json({
      correto,
      anulada,
      letra_correta,
      comentario: q.comentario || '',
      restantes, // null = sem limite
    })
  } catch {
    return NextResponse.json({ error: 'erro interno' }, { status: 500 })
  }
}
