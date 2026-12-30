// Campos do formulário do Desafio: as mesmas regras na tela e no servidor.
export const TEXTO_ACEITE_LEAD = 'Aceito receber conteúdo e ofertas do TigerJus por e-mail e WhatsApp. Posso sair quando quiser.'

const DDD = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '))

/** Só os números, sem o 55 do Brasil nem o zero antes do DDD (quem cola o contato pronto), até 11. */
export const digitos = (v: unknown) => {
  let d = String(v ?? '').replace(/\D/g, '')
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2)
  return d.replace(/^0+/, '').slice(0, 11)
}
/** (69) 99999-9999, preenchido conforme a pessoa digita. */
export const mascaraCelular = (v: unknown) => {
  const d = digitos(v)
  return d.length <= 2 ? (d && `(${d}`) : d.length <= 7 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}
/** Celular do Brasil com DDD que existe. Devolve 55 + DDD + número, ou nada. */
export const limparCelular = (v: unknown): string | null => {
  const d = digitos(v)
  return d.length === 11 && DDD.has(d.slice(0, 2)) && d[2] === '9' && !/^(\d)\1{8}$/.test(d.slice(2)) ? `55${d}` : null
}
export const limparNome = (v: unknown): string | null => {
  const n = String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim()
  return n.length >= 2 && n.length <= 80 && /\p{L}{2}/u.test(n) && !/https?:|www\./i.test(n) ? n : null
}
export const limparEmail = (v: unknown): string | null => {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : ''
  return e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/.test(e) && !e.includes('..') ? e : null
}

export type LeadPainel = {
  id: string; nome: string; email: string; whatsapp: string | null; acertos: number; total: number
  origem: string; campanha: string | null; atualizado_em: string; aceite_em: string | null; saiu_em: string | null
}
const quando = (v: string | null) => (v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Porto_Velho', dateStyle: 'short', timeStyle: 'short' }).replace(',', '') : '')
export { quando as dataHora }

/** Planilha para o Excel em português. Texto que começa como fórmula ganha um apóstrofo, para nunca ser executado. */
export function csvDosLeads(l: LeadPainel[]): string {
  const c = (v: unknown) => { const s = String(v ?? ''); return `"${(/^\s*[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` }
  const linhas = l.map(x => [x.nome, x.email, mascaraCelular(x.whatsapp), `${x.acertos} de ${x.total}`, x.origem, x.campanha, quando(x.atualizado_em), quando(x.aceite_em), x.saiu_em ? `Saiu em ${quando(x.saiu_em)}` : x.aceite_em ? 'Pode receber' : 'Não aceitou ofertas'])
  return '\ufeff' + [['Nome', 'E-mail', 'WhatsApp', 'Nota', 'Origem', 'Campanha', 'Data', 'Aceite em', 'Contato'], ...linhas].map(r => r.map(c).join(';')).join('\r\n')
}
