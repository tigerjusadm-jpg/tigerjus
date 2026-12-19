// Sócios do TigerJus: não são clientes. Aparecem junto com os admins, ficam fora das contagens de
// aluno e não recebem e-mails automáticos. Isto NÃO dá acesso ao painel: quem dá é o papel 'admin'.
// Ao incluir alguém aqui, inclua também na função _alunos_situacao() do banco.
export const SOCIOS = new Set(['91e79f60-f9d9-4f28-a067-d2fdaac1a2e7'])

/** Admin ou sócio: gente da casa, não conta como aluno. */
export function ehEquipe(p: { id?: string | null; role?: string | null } | null | undefined): boolean {
  return !!p && (p.role === 'admin' || (!!p.id && SOCIOS.has(p.id)))
}
