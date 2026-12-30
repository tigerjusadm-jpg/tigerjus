// Desafio OAB grátis (/desafio): 10 questões, com nota e convite para os amigos. Só servidor.
// Usa apenas as questões já abertas ao público (lib/questoesPublicas). O número do desafio (s) define
// quais questões caem: quem recebe o convite responde exatamente as mesmas de quem convidou.
import { unstable_cache } from 'next/cache'
import { DISCIPLINAS, questoesDaDisciplina, type QuestaoPublica } from '@/lib/questoesPublicas'

export const TOTAL = 10
export const MAX_DESAFIO = 9999
type Item = QuestaoPublica & { disc: string; discSlug: string }
export type QuestaoDesafio = { ref: string; disciplina: string; exame: number; numero: number; enunciado: string; opcoes: { letra: string; texto: string }[] }

// Fora do Desafio até conferir o texto com a prova oficial da FGV (nomes não batem entre enunciado e alternativas).
const FORA = new Set(['direito-civil/exame-46-questao-37'])

// Uma leitura por dia para todos os visitantes. Erro no banco não é guardado: vira exceção.
export const abertas = unstable_cache(async (): Promise<Item[]> => {
  const grupos = await Promise.all(DISCIPLINAS.map(async d => (await questoesDaDisciplina(d)).map(q => ({ ...q, disc: d.nome, discSlug: d.slug }))))
  const lista = grupos.flat().filter(q => !FORA.has(`${q.discSlug}/${q.slug}`))
  if (lista.length < TOTAL) throw new Error(`desafio: só ${lista.length} questões abertas`)
  return lista
}, ['desafio-abertas-v1'], { revalidate: 86400 })

export const numeroValido = (v: unknown): number | null => {
  const n = Number(v)
  return Number.isInteger(n) && n >= 1 && n <= MAX_DESAFIO ? n : null
}
/** Nota que veio no convite (0 a 10) ou nada. */
export const notaValida = (v: unknown): number | null => (typeof v === 'string' && /^(10|\d)$/.test(v) ? Number(v) : null)

export function sorteio(semente: number) { // mulberry32: mesma semente, mesma ordem
  let a = semente * 2654435761 >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function embaralhar<T>(l: T[], r: () => number): T[] {
  const a = [...l]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** Uma questão por disciplina; Ética, a que mais pesa na prova, sempre entra. */
async function escolher(numero: number): Promise<Item[]> {
  const todas = await abertas()
  const r = sorteio(numero)
  const porDisc = new Map<string, Item[]>()
  for (const q of todas) porDisc.set(q.discSlug, [...(porDisc.get(q.discSlug) || []), q])
  const etica = 'etica-e-estatuto-da-oab'
  const outras = embaralhar([...porDisc.keys()].filter(s => s !== etica), r)
  const discs = [...(porDisc.has(etica) ? [etica] : []), ...outras].slice(0, TOTAL)
  const base = discs.map(s => { const l = porDisc.get(s)!; return l[Math.floor(r() * l.length)] })
  const faltam = embaralhar(todas.filter(q => !base.includes(q)), r).slice(0, TOTAL - base.length)
  return embaralhar([...base, ...faltam], r)
}

export async function montarDesafio(numero: number): Promise<QuestaoDesafio[]> {
  return (await escolher(numero)).map(q => ({ ref: `${q.discSlug}/${q.slug}`, disciplina: q.disc, exame: q.exame, numero: q.numero, enunciado: q.enunciado, opcoes: q.opcoes }))
}

/** O desafio que menos repete questões do anterior. Mesma semente, mesma resposta. O acervo aberto é pequeno: pode sobrar repetição. */
export async function desafioDiferente(semente: number, anterior: number | null): Promise<number> {
  const antes = new Set(anterior ? (await escolher(anterior)).map(q => q.id) : [])
  let melhor = semente, menos = Infinity
  for (let i = 0; i < 60 && menos > 0; i++) {
    const n = ((semente - 1 + i * 131) % MAX_DESAFIO) + 1
    const iguais = (await escolher(n)).filter(q => antes.has(q.id)).length
    if (iguais < menos) { menos = iguais; melhor = n }
  }
  return melhor
}

export async function corrigir(numero: number, respostas: Record<string, unknown>) {
  const itens = (await escolher(numero)).map(q => {
    const ref = `${q.discSlug}/${q.slug}`
    const marcada = String(respostas[ref] ?? '')
    return { ref, disciplina: q.disc, exame: q.exame, numero: q.numero, marcada: /^[A-D]$/.test(marcada) ? marcada : null, correta: q.correta, certa: marcada === q.correta, comentario: q.comentario }
  })
  return { acertos: itens.filter(i => i.certa).length, total: itens.length, itens }
}
