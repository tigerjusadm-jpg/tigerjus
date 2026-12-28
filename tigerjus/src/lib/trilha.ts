// Trilha da OAB (/trilha): 5 questões reais, uma por parada, com a explicação na hora e o plano no fim. Só servidor.
// Pedido do Jomar em 27/12/2026 ("tipo num game"). Usa apenas as questões já abertas ao público (lib/questoesPublicas).
// Ordem: das mais curtas para as mais longas, para a pessoa pegar o ritmo; Ética, a que mais pesa na prova, fecha a trilha.
import { abertas, embaralhar, sorteio, type QuestaoDesafio } from '@/lib/desafio'

export const PARADAS = 5
export const MAX_TRILHA = 9999
const ETICA = 'etica-e-estatuto-da-oab'
const PRINCIPAIS = ['direito-civil', 'direito-penal', 'direito-processual-penal', 'direito-processual-civil', 'direito-do-trabalho', 'direito-processual-do-trabalho', 'direito-tributario', 'direito-empresarial', 'direito-do-consumidor']
const CURTA = 900 // letras do enunciado mais alternativas: cabe no celular quase sem rolar

type Item = Awaited<ReturnType<typeof abertas>>[number]
const tamanho = (q: Item) => q.enunciado.length + q.opcoes.reduce((s, o) => s + o.texto.length, 0)

export async function montarTrilha(numero: number): Promise<QuestaoDesafio[]> {
  const todas = await abertas()
  const r = sorteio(numero)
  const umaDe = (l: Item[]) => l[Math.floor(r() * l.length)]
  const curtas = embaralhar(PRINCIPAIS, r)
    .map(s => umaDe(todas.filter(q => q.discSlug === s && tamanho(q) <= CURTA))).filter(Boolean).slice(0, PARADAS - 1)
    .sort((a, b) => tamanho(a) - tamanho(b))
  const etica = umaDe(todas.filter(q => q.discSlug === ETICA).sort((a, b) => tamanho(a) - tamanho(b)).slice(0, 4))
  const base = [...curtas, ...(etica ? [etica] : [])]
  // Acervo menor que o esperado: completa com o que houver, sem repetir.
  const lista = [...base, ...embaralhar(todas.filter(q => !base.includes(q)), r)].slice(0, PARADAS)
  return lista.map(q => ({ ref: `${q.discSlug}/${q.slug}`, disciplina: q.disc, exame: q.exame, numero: q.numero, enunciado: q.enunciado, opcoes: q.opcoes }))
}

/** Correção de uma parada, com o comentário que já é público em /questoes-oab. Nada é gravado. */
export async function corrigirParada(ref: string, letra: string) {
  const q = (await abertas()).find(x => `${x.discSlug}/${x.slug}` === ref)
  if (!q) return null
  return {
    certa: q.correta === letra, correta: q.correta, texto: q.opcoes.find(o => o.letra === q.correta)?.texto || '',
    comentario: q.comentario.replace(/\*\*/g, '').replace(/^\s*Gabarito( oficial)?:?\s*(alternativa|letra)?\s*[A-D]\s*[.:–—-]?\s*/i, '').trim(),
  }
}
