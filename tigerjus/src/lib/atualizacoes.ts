// Atualizações jurídicas aprovadas, carregadas UMA vez por sessão (lista pequena) e consultadas por questão.
import { supabase } from '@/lib/supabase'

export type Atualizacao = {
  id: string; tipo: string; titulo: string; entendimento: string
  fonte_nome: string | null; fonte_url: string | null; disciplina: string | null
  vigencia: string | null; aprovado_em: string | null; atualizado_em: string
}

let cache: Promise<{ lista: Atualizacao[]; porQuestao: Map<string, string[]> }> | null = null

export function carregarAtualizacoes() {
  if (!cache) {
    cache = (async () => {
      const [a, v] = await Promise.all([
        supabase.from('atualizacoes_juridicas')
          .select('id,tipo,titulo,entendimento,fonte_nome,fonte_url,disciplina,vigencia,aprovado_em,atualizado_em')
          .eq('status', 'aprovado').order('aprovado_em', { ascending: false }).limit(500),
        supabase.from('atualizacao_questoes').select('atualizacao_id,questao_id').limit(5000),
      ])
      const lista = (a.data || []) as Atualizacao[]
      const porQuestao = new Map<string, string[]>()
      for (const r of (v.data || []) as any[]) {
        const l = porQuestao.get(r.questao_id) || []
        l.push(r.atualizacao_id); porQuestao.set(r.questao_id, l)
      }
      return { lista, porQuestao }
    })().catch(() => { cache = null; return { lista: [], porQuestao: new Map() } })
  }
  return cache
}

export const TIPO_ROTULO: Record<string, string> = {
  lei: 'Lei alterada', sumula: 'Súmula', jurisprudencia: 'Jurisprudência', tese: 'Tese fixada', outro: 'Atualização',
}

export function dataBR(iso?: string | null) {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso)
  return isNaN(+d) ? '' : d.toLocaleDateString('pt-BR')
}
