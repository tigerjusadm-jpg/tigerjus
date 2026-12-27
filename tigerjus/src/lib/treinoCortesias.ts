// Quanto cada cortesia treina, para a Central Tiger (só o dono vê).
// Sai apenas o necessário: nome, questões respondidas e dia do último treino. Nunca e-mail, telefone ou CPF.
// Cortesia = plano Start/Pro/Elite sem assinatura paga em vigor, como no painel de Marketing. Equipe fica de fora.
import { supabaseAdmin } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'
import { buscarTudo } from '@/lib/paginar'

const DIA = 86_400_000
type Perfil = { id: string; nome: string | null; role: string | null; plano: string | null; questoes_respondidas: number | null; ultimo_acesso: string | null }
type Assinatura = { id: string; user_id: string; status: string; valor: number | null; fim: string }
type Resposta = { user_id: string }

export function montarCortesias({ perfis, assin, respostas, agora }: { perfis: Perfil[]; assin: Assinatura[]; respostas: Resposta[]; agora: string }) {
  const pagantes = new Set(assin.filter(a => a.status === 'ativo' && Number(a.valor) > 0 && a.fim > agora).map(a => a.user_id))
  const semana = new Map<string, number>()
  for (const r of respostas) semana.set(r.user_id, (semana.get(r.user_id) || 0) + 1)
  const cortesias = perfis
    .filter(p => !ehEquipe(p) && !pagantes.has(p.id) && String(p.plano || 'gratuito').toLowerCase() !== 'gratuito')
    .map(p => ({
      nome: String(p.nome || '').trim() || 'Sem nome no cadastro',
      questoes: p.questoes_respondidas || 0,
      questoes7d: semana.get(p.id) || 0,
      ultimoTreino: String(p.ultimo_acesso || '').slice(0, 10) || null,
    }))
    .sort((a, b) => b.questoes - a.questoes || b.questoes7d - a.questoes7d || a.nome.localeCompare(b.nome, 'pt-BR'))
  return { lidoEm: agora, cortesias }
}

export async function lerCortesias(agora = new Date()) {
  const db = supabaseAdmin()
  const desde = new Date(agora.getTime() - 7 * DIA).toISOString()
  const [perfis, assin, respostas] = await Promise.all([
    buscarTudo<Perfil>((a, b) => db.from('profiles').select('id, nome, role, plano, questoes_respondidas, ultimo_acesso').order('id').range(a, b)),
    buscarTudo<Assinatura>((a, b) => db.from('assinaturas').select('id, user_id, status, valor, fim').order('id').range(a, b)),
    buscarTudo<Resposta>((a, b) => db.from('xp_historico').select('user_id').in('motivo', ['question_correct', 'question_wrong']).gte('created_at', desde).order('created_at').range(a, b)),
  ])
  return montarCortesias({ perfis, assin, respostas, agora: agora.toISOString() })
}
