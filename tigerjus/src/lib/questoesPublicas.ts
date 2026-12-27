// Questões abertas ao público (páginas /questoes-oab, feitas para o Google). Só servidor.
// Regra: até LIMITE questões por disciplina, das provas anteriores. O restante do acervo segue
// fechado, com a cota de cada plano. Ficam de fora:
//   • o exame mais recente (é do plano Elite);
//   • questão anulada, sem comentário ou que não aparece para os alunos;
//   • questão com entendimento atualizado (precisa da tarja, que só existe na plataforma).
import { cache } from 'react'
import { supabaseAdmin } from '@/lib/supabase'

export const LIMITE = 10
export const SITE = 'https://www.tigerjus.com.br'

export type Disciplina = { slug: string; nome: string; banco: string[] }
export const DISCIPLINAS: Disciplina[] = [
  { slug: 'etica-e-estatuto-da-oab', nome: 'Ética e Estatuto da OAB', banco: ['Ética e Estatuto da OAB'] },
  { slug: 'direito-constitucional', nome: 'Direito Constitucional', banco: ['Direito Constitucional'] },
  { slug: 'direito-civil', nome: 'Direito Civil', banco: ['Direito Civil'] },
  { slug: 'direito-processual-civil', nome: 'Direito Processual Civil', banco: ['Direito Processual Civil'] },
  { slug: 'direito-penal', nome: 'Direito Penal', banco: ['Direito Penal'] },
  { slug: 'direito-processual-penal', nome: 'Direito Processual Penal', banco: ['Direito Processual Penal'] },
  { slug: 'direito-do-trabalho', nome: 'Direito do Trabalho', banco: ['Direito do Trabalho'] },
  { slug: 'direito-processual-do-trabalho', nome: 'Direito Processual do Trabalho', banco: ['Direito Processual do Trabalho'] },
  { slug: 'direito-administrativo', nome: 'Direito Administrativo', banco: ['Direito Administrativo'] },
  { slug: 'direito-tributario', nome: 'Direito Tributário', banco: ['Direito Tributário'] },
  { slug: 'direito-empresarial', nome: 'Direito Empresarial', banco: ['Direito Empresarial'] },
  { slug: 'direito-do-consumidor', nome: 'Direito do Consumidor', banco: ['Direito do Consumidor'] },
  { slug: 'direitos-humanos', nome: 'Direitos Humanos', banco: ['Direitos Humanos'] },
  { slug: 'direito-ambiental', nome: 'Direito Ambiental', banco: ['Direito Ambiental'] },
  { slug: 'direito-da-crianca-e-do-adolescente', nome: 'Direito da Criança e do Adolescente (ECA)', banco: ['Direito da Criança e do Adolescente'] },
  { slug: 'direito-internacional', nome: 'Direito Internacional', banco: ['Direito Internacional', 'Direito Internacional Privado', 'Direito Internacional Público', 'Direito Internacional Público e Privado'] },
  { slug: 'filosofia-do-direito', nome: 'Filosofia do Direito', banco: ['Filosofia do Direito', 'Filosofia e Hermenêutica do Direito', 'Hermenêutica Jurídica'] },
  { slug: 'direito-eleitoral', nome: 'Direito Eleitoral', banco: ['Direito Eleitoral'] },
  { slug: 'direito-financeiro', nome: 'Direito Financeiro', banco: ['Direito Financeiro'] },
  { slug: 'direito-previdenciario', nome: 'Direito Previdenciário', banco: ['Direito Previdenciário'] },
]
export const acharDisciplina = (slug: string) => DISCIPLINAS.find(d => d.slug === slug)

export type QuestaoPublica = {
  id: string; slug: string; exame: number; numero: number
  enunciado: string; opcoes: { letra: string; texto: string }[]; correta: string; comentario: string
}

/** Escolhe as questões da disciplina (mesma ordem sempre: exame mais novo primeiro). Erro no banco vira exceção. */
export const questoesDaDisciplina = cache(async (d: Disciplina): Promise<QuestaoPublica[]> => {
  const db = supabaseAdmin()
  const [quest, vis, prova, atu] = await Promise.all([
    db.from('questoes_oab').select('id, numero_questao, enunciado, opcao_a, opcao_b, opcao_c, opcao_d, resposta_correta, comentario, status, provas_oab!inner(numero_exame)').in('disciplina', d.banco).limit(1000),
    db.from('questoes_publicas').select('id').in('disciplina', d.banco).limit(1000),
    db.from('provas_oab').select('numero_exame').not('numero_exame', 'is', null).order('numero_exame', { ascending: false }).limit(1),
    db.from('atualizacao_questoes').select('questao_id').limit(1000),
  ])
  const erro = quest.error || vis.error || prova.error || atu.error
  if (erro) throw new Error('questoes-oab: ' + erro.message)
  const maisNovo = Number(prova.data?.[0]?.numero_exame) || Infinity
  const visiveis = new Set((vis.data || []).map(r => String(r.id)))
  const atualizadas = new Set((atu.data || []).map(r => String(r.questao_id)))
  const vistos = new Set<string>()
  return ((quest.data || []) as any[])
    .map(r => ({ r, exame: Number(r.provas_oab?.numero_exame), numero: Number(r.numero_questao) }))
    .filter(({ r, exame, numero }) => exame > 0 && numero > 0 && exame < maisNovo && r.status !== 'arquivado'
      && visiveis.has(String(r.id)) && !atualizadas.has(String(r.id))
      && ['A', 'B', 'C', 'D'].includes(r.resposta_correta) && String(r.comentario || '').trim().length > 80
      && r.enunciado && r.opcao_a && r.opcao_b && r.opcao_c && r.opcao_d)
    .sort((a, b) => b.exame - a.exame || a.numero - b.numero)
    .filter(({ exame, numero }) => { const k = `${exame}-${numero}`; if (vistos.has(k)) return false; vistos.add(k); return true })
    .slice(0, LIMITE)
    .map(({ r, exame, numero }) => ({
      id: String(r.id), slug: `exame-${exame}-questao-${numero}`, exame, numero,
      enunciado: String(r.enunciado).trim(), correta: r.resposta_correta, comentario: String(r.comentario).trim(),
      opcoes: (['a', 'b', 'c', 'd'] as const).map(l => ({ letra: l.toUpperCase(), texto: String(r['opcao_' + l]).trim() })),
    }))
})

/** Corta no fim de uma palavra, para título e descrição do Google. */
export function resumir(t: string, max: number): string {
  const s = t.replace(/\s+/g, ' ').trim()
  return s.length <= max ? s : s.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,;:.]$/, '') + '…'
}
