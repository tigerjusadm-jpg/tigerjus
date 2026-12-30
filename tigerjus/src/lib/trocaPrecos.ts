// Troca os preços guardados no painel, todos de uma vez, sem abrir o painel. Só entre as duas tabelas abaixo, nunca um valor vindo de fora.
// Preços de 30/12/2026, decididos pelo Jomar. 'volta' repõe os que valiam antes.
import { supabaseAdmin } from './supabase'

export const TABELAS: Record<'novos' | 'volta', Record<string, string>> = {
  novos: { preco_lancamento_ativo: 'false', preco_start_normal: '12.99', preco_start_lancamento: '12.99', preco_pro_normal: '17.99', preco_pro_lancamento: '17.99', preco_elite_normal: '43.99', preco_elite_lancamento: '43.99' },
  volta: { preco_lancamento_ativo: 'true', preco_start_normal: '19.99', preco_start_lancamento: '9.99', preco_pro_normal: '29.99', preco_pro_lancamento: '14.99', preco_elite_normal: '89.90', preco_elite_lancamento: '39.99' },
}

export async function trocarPrecos(qual: unknown) {
  if (qual !== 'novos' && qual !== 'volta') return null
  const db = supabaseAdmin(), t = TABELAS[qual], chaves = Object.keys(t)
  const antes = await db.from('app_settings').select('key, value').in('key', chaves)
  if (antes.error) throw new Error(antes.error.message)
  // Só atualiza linha que já existe: com alguma faltando, nada muda.
  if ((antes.data || []).length !== chaves.length) throw new Error('faltam chaves de preço no painel')
  for (const k of chaves) {
    const { error } = await db.from('app_settings').update({ value: t[k] }).eq('key', k)
    if (error) throw new Error(error.message)
  }
  const depois = await db.from('app_settings').select('key, value').in('key', chaves)
  if (depois.error) throw new Error(depois.error.message)
  return { ok: (depois.data || []).every(r => String(r.value) === t[r.key]), antes: antes.data, depois: depois.data }
}
