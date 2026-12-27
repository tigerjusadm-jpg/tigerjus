'use client'
// Convite do fim do Desafio: treino por e-mail (opcional) e, para quem prefere, a conta grátis. Um bloco só, para não competirem.
import Link from 'next/link'
import { useState } from 'react'
import { rastrear } from '@/lib/jornada'

export default function TreinoPorEmail({ numero }: { numero: number }) {
  const [estado, setEstado] = useState<'livre' | 'enviando' | 'pronto'>('livre')
  const [erro, setErro] = useState('')

  const enviar = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget)
    const email = String(f.get('email') || '').trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { setErro('Confira o e-mail: falta alguma parte.'); return }
    setErro(''); setEstado('enviando')
    try {
      const r = await fetch('/api/desafio/treino', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, numero, site: f.get('site') }) })
      if (!r.ok) throw new Error()
      rastrear('page_view', { desafio: numero }, '/desafio/pediu-treino')
      setEstado('pronto')
    } catch { setErro('Não deu para enviar agora. Tente de novo em alguns segundos.'); setEstado('livre') }
  }

  return (
    <section className="ds-treino">
      <div aria-live="polite">
        {estado === 'pronto' && <><h2>Pronto, seu treino está a caminho</h2><p>Confira seu e-mail, também na caixa de spam. Se você já estava na lista, o próximo chega em até 7 dias.</p></>}
      </div>
      {estado !== 'pronto' && (
        <form onSubmit={enviar} noValidate>
          <h2>Quer mais um treino?</h2>
          <p>Receba agora mais 10 questões no seu e-mail e um treino por semana. É grátis.</p>
          <label className="sr-only" htmlFor="ds-email">Seu melhor e-mail</label>
          <input id="ds-email" name="email" type="email" inputMode="email" autoComplete="email" placeholder="Seu melhor e-mail" maxLength={254} aria-invalid={!!erro} aria-describedby="ds-email-erro" />
          <input name="site" className="ds-escondido" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          <p className="ds-erro" id="ds-email-erro" aria-live="polite">{erro}</p>
          <button type="submit" className="qo-btn linha" disabled={estado === 'enviando'}>{estado === 'enviando' ? 'ENVIANDO...' : 'QUERO RECEBER'}</button>
          <small>Ao enviar, você aceita receber e-mails do TigerJus. Pode sair quando quiser. <Link href="/privacidade">Privacidade</Link></small>
        </form>
      )}
      <Link className="ds-conta-gratis" href="/login?modo=cadastro">Ou crie a conta grátis e responda mais 15 questões</Link>
    </section>
  )
}
