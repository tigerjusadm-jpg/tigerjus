// Leitura da Central Tiger: resumo comercial, só leitura e só com chave.
import { ultimoAviso } from '@/lib/avisarBuscadores'
import { NextRequest, NextResponse } from 'next/server'
import { centralAutorizada } from '@/lib/chaveCentral'
import { lerResumo } from '@/lib/resumoCentral'
import { lerVendas } from '@/lib/metricasVendas'
import { supabaseAdmin } from '@/lib/supabase'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

// Preços e frases do site guardados no painel que falam de aprovação: a Central confere preço e promessa sem abrir o painel.
// São textos que qualquer visitante já vê. Chave ou senha nunca entram.
async function lerTextos() {
  const { data, error } = await supabaseAdmin().from('app_settings').select('key, value, ativo').limit(1000)
  if (error) throw new Error(error.message)
  return (data || []).filter(r => !/token|secret|senha|chave|api|smtp/i.test(r.key)
    && (/^preco_|^desconto_|^hero_|^passo_|^features_|^como_funciona|^stat_|^cta_|^footer_/.test(r.key) || /aprova|aprove|garant|mestre|carteira|passar na/i.test(String(r.value || ''))))
    .map(r => ({ chave: r.key, texto: String(r.value || '').slice(0, 400), ligado: r.ativo !== false }))
}

export async function GET(req: NextRequest) {
  const semCache = { 'Cache-Control': 'no-store' }
  if (!centralAutorizada(req)) return NextResponse.json({ error: 'Não autorizado' }, { status: 401, headers: semCache })
  try {
    // Se só os números de venda falharem, o campo vai nulo: a Central entende "não lido", nunca "zero".
    const [resumo, comercial, buscadores, textos] = await Promise.all([lerResumo(), lerVendas().catch(e => { console.error('[central] vendas', e); return null }), ultimoAviso().catch(() => null), lerTextos().catch(() => null)])
    return NextResponse.json({ ...resumo, comercial, buscadores, textos }, { headers: semCache })
  } catch (e) {
    console.error('[central] resumo', e)
    return NextResponse.json({ error: 'Falha ao ler' }, { status: 500, headers: semCache })
  }
}
