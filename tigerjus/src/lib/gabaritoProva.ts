// "Confira sua nota" (1ª fase da OAB). O gabarito entra aqui só depois de publicado pela FGV e conferido, tipo por tipo.
// Cada tipo é um texto de 80 letras, na ordem das questões daquele caderno; "*" é questão anulada.
// materias: só com a ordem das disciplinas conferida no caderno oficial. Sem isso, a tela não mostra matéria nenhuma.
export const TIPOS = [{ n: 1, cor: 'Branca', hex: '#F2F2F2' }, { n: 2, cor: 'Verde', hex: '#6FB08F' }, { n: 3, cor: 'Amarela', hex: '#E7B93F' }, { n: 4, cor: 'Azul', hex: '#5B93D6' }] as const
export const QUESTOES = 80
export const PRECISA = 40
export type Materia = { nome: string; de: number; ate: number }
export type Gabarito = { situacao: 'preliminar' | 'definitivo'; tipos: Record<number, string>; materias: Materia[] | null }
export type Prova = { exame: number; data: string; abre: string; gabarito: Gabarito | null }

export const PROVA: Prova = { exame: 48, data: '10/01/2027', abre: '2027-01-10T18:00:00-03:00', gabarito: null }

export const gabaritoValido = (g: Gabarito) => TIPOS.every(t => /^[ABCD*]{80}$/.test(g.tipos[t.n] || ''))
  && (!g.materias || g.materias.every((m, i, l) => m.de === (i ? l[i - 1].ate + 1 : 1) && m.ate >= m.de) && g.materias[g.materias.length - 1]?.ate === QUESTOES)

export type Nota = { nota: number; acertos: number; erros: number; brancos: number; anuladas: number; materias: { nome: string; acertos: number; total: number }[] | null }
/** Questão anulada vale ponto para todos. Resposta em branco não pontua. */
export function calcularNota(respostas: string[], tipo: number, g: Gabarito): Nota {
  const certo = g.tipos[tipo], vale = (i: number) => certo[i] === '*' || respostas[i] === certo[i]
  const idx = Array.from({ length: QUESTOES }, (_, i) => i), anuladas = idx.filter(i => certo[i] === '*').length
  const acertos = idx.filter(i => certo[i] !== '*' && respostas[i] === certo[i]).length
  const brancos = idx.filter(i => certo[i] !== '*' && !respostas[i]).length
  return {
    nota: acertos + anuladas, acertos, anuladas, brancos, erros: QUESTOES - acertos - anuladas - brancos,
    materias: g.materias && g.materias.map(m => ({ nome: m.nome, total: m.ate - m.de + 1, acertos: idx.slice(m.de - 1, m.ate).filter(vale).length })),
  }
}

/** Só para a cópia de ensaio (NOTA_ENSAIO=1): prova já aberta e gabarito inventado. Nunca ligado no site no ar. */
export function provaDeEnsaio(comGabarito: boolean): Prova {
  const letras = (s: number) => Array.from({ length: QUESTOES }, (_, i) => (i === 33 ? '*' : 'ABCD'[(i * 7 + s * 3 + (i >> 2)) % 4])).join('')
  const m: [string, number][] = [['Ética e Estatuto da OAB', 8], ['Filosofia do Direito', 2], ['Direito Constitucional', 6], ['Direitos Humanos', 2], ['Direito Eleitoral', 2], ['Direito Internacional', 2], ['Direito Financeiro', 2], ['Direito Tributário', 5], ['Direito Administrativo', 5], ['Direito Ambiental', 2], ['Direito Civil', 6], ['ECA', 2], ['Direito do Consumidor', 2], ['Direito Empresarial', 4], ['Direito Processual Civil', 6], ['Direito Penal', 6], ['Direito Processual Penal', 6], ['Direito Previdenciário', 2], ['Direito do Trabalho', 5], ['Direito Processual do Trabalho', 5]]
  let de = 1
  const materias = m.map(([nome, n]) => { const x = { nome, de, ate: de + n - 1 }; de += n; return x })
  return { ...PROVA, abre: '2020-01-01T00:00:00Z', gabarito: comGabarito ? { situacao: 'preliminar', tipos: { 1: letras(1), 2: letras(2), 3: letras(3), 4: letras(4) }, materias } : null }
}
