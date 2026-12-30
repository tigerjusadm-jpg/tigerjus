import test from 'node:test'
import assert from 'node:assert/strict'
import './carregar.mjs'
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'anon-de-ensaio'
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://banco.teste'
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'servico-de-ensaio'
const { letraDoComentario, semelhanca } = await import('../src/lib/comentarios.ts')

test('comentário de outra questão fica perto de zero; o certo, não', () => {
  const q = 'Em certo período de apuração, a despesa total de pessoal da União alcançou o patamar de 60% da receita corrente líquida, de acordo com a Lei de Responsabilidade Fiscal.'
  const certo = 'Gabarito: B. A despesa total com pessoal da União não pode passar de 50% da receita corrente líquida, pela Lei de Responsabilidade Fiscal.'
  const trocado = 'Gabarito: B. A exigência de precatório não se aplica aos pagamentos de obrigações definidas em leis como de pequeno valor, conforme sentença judicial transitada em julgado.'
  assert.ok(semelhanca(q, certo) > 0.5); assert.ok(semelhanca(q, trocado) < 0.12)
  assert.equal(letraDoComentario(certo), 'B'); assert.equal(letraDoComentario('Sem letra aqui.'), null)
})
