'use client'
// Fim do Desafio: nome, e-mail, WhatsApp e aceite de ofertas (livre, nunca condição) para ver a nota com o gabarito comentado. Quem não quer fecha e vê só quantas acertou.
import Link from 'next/link'
import { useState } from 'react'
import { TEXTO_ACEITE_LEAD, limparCelular, limparEmail, limparNome, mascaraCelular } from '@/lib/leadCampos'

export type Contato = { nome: string; email: string; whatsapp: string; aceite: boolean; site: string }
const AVISO = { nome: 'Escreva o seu nome.', email: 'Confira o e-mail: falta alguma parte.', whatsapp: 'Confira o WhatsApp: DDD e 9 números.' }
type Campo = keyof typeof AVISO

export default function FormularioDesafio({ enviar, fechar, ocupado, falha }: { enviar: (c: Contato) => void; fechar: () => void; ocupado: '' | 'enviar' | 'fechar'; falha: string }) {
  const [fone, setFone] = useState('')
  const [erros, setErros] = useState<Partial<Record<Campo, string>>>({})
  const limpa = (c: Campo) => erros[c] && setErros({ ...erros, [c]: undefined })

  const mandar = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const form = ev.currentTarget, f = new FormData(form)
    const c: Contato = { nome: String(f.get('nome') || ''), email: String(f.get('email') || ''), whatsapp: fone, aceite: f.get('aceite') === 'sim', site: String(f.get('site') || '') }
    const faltam = ([!limparNome(c.nome) && 'nome', !limparEmail(c.email) && 'email', (c.aceite || c.whatsapp) && !limparCelular(c.whatsapp) && 'whatsapp'] as (Campo | false)[]).filter((x): x is Campo => !!x)
    setErros(Object.fromEntries(faltam.map(k => [k, AVISO[k]])))
    if (faltam.length) { form.querySelector<HTMLInputElement>(`[name=${faltam[0]}]`)?.focus(); return }
    enviar(c)
  }
  const campo = (n: Campo) => ({ id: `df-${n}`, name: n, 'aria-invalid': !!erros[n], 'aria-describedby': `df-${n}-erro` })
  const erro = (n: Campo) => <span className="ds-erro" id={`df-${n}-erro`} aria-live="polite">{erros[n]}</span>

  return (
    <form className="ds-form" onSubmit={mandar} noValidate>
      <p className="ds-selo">DESAFIO CONCLUÍDO</p>
      <h1>Seu resultado está pronto</h1>
      <p>Preencha para ver a nota e o comentário de cada questão. O resultado também vai para o seu e-mail.</p>
      <label htmlFor="df-nome">Nome</label>
      <input {...campo('nome')} type="text" autoComplete="name" maxLength={80} onChange={() => limpa('nome')} />
      {erro('nome')}
      <label htmlFor="df-email">E-mail</label>
      <input {...campo('email')} type="email" inputMode="email" autoComplete="email" maxLength={254} onChange={() => limpa('email')} />
      {erro('email')}
      <label htmlFor="df-whatsapp">WhatsApp</label>
      <input {...campo('whatsapp')} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="(00) 00000-0000" value={fone} onChange={e => { setFone(mascaraCelular(e.target.value)); limpa('whatsapp') }} />
      {erro('whatsapp')}
      <input name="site" className="ds-escondido" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <label className="ds-aceite" htmlFor="df-aceite"><input id="df-aceite" name="aceite" type="checkbox" value="sim" onChange={() => limpa('whatsapp')} /><span>{TEXTO_ACEITE_LEAD.split(/(e-mail)/).map((t, i) => (t === 'e-mail' ? <span key={i} style={{ whiteSpace: 'nowrap' }}>{t}</span> : t))}</span></label>
      <button type="submit" className="qo-btn" disabled={!!ocupado}>{ocupado === 'enviar' ? 'ENVIANDO...' : 'VER NOTA E GABARITO'}</button>
      <p className="ds-erro" aria-live="polite">{falha}</p>
      <button type="button" className="ds-volta" onClick={fechar} disabled={!!ocupado}>{ocupado === 'fechar' ? 'Corrigindo...' : 'Fechar e ver só quantas acertei'}</button>
      <small>Marcar é opcional: o gabarito comentado abre do mesmo jeito. Sem marcar, você recebe só o resultado por e-mail, e o WhatsApp não é guardado. <Link href="/privacidade" target="_blank">Privacidade</Link></small>
    </form>
  )
}
