'use client'
// Tela do Desafio OAB: começar → 10 questões → nota, oferta do Pro e convite aos amigos.
// Objetivo é venda (Jomar, 23/12/2026): um desafio por convite, sem repetição e sem abrir comentários aqui.
// A correção vem do servidor (/api/desafio).
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import TreinoPorEmail from '@/components/publico/TreinoPorEmail'
import { rastrear } from '@/lib/jornada'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { brl, precoVigente, tabelaDeMapa } from '@/lib/precos'
import type { QuestaoDesafio } from '@/lib/desafio'

type Resultado = { acertos: number; total: number; itens: { ref: string; disciplina: string; exame: number; numero: number; marcada: string | null; correta: string; certa: boolean }[] }
const SITE = 'https://www.tigerjus.com.br'

export default function DesafioOAB({ numero, questoes, notaAmigo }: { numero: number; questoes: QuestaoDesafio[]; notaAmigo: number | null }) {
  const { settings } = useAppSettings()
  const [passo, setPasso] = useState(-1) // -1 = tela inicial
  const [respostas, setRespostas] = useState<Record<string, string>>({})
  const [res, setRes] = useState<Resultado | null>(null)
  const [corrigindo, setCorrigindo] = useState(false)
  const [erro, setErro] = useState('')
  const [copiado, setCopiado] = useState(false)
  const topo = useRef<HTMLDivElement>(null)
  const contadas = useRef<Set<number>>(new Set())
  const guardado = `tj-desafio-${numero}`

  // Atualizou a página no meio: continua de onde parou.
  useEffect(() => {
    try {
      const g = JSON.parse(sessionStorage.getItem(guardado) || 'null')
      if (g && typeof g.passo === 'number' && g.passo >= 0 && g.passo < questoes.length && g.respostas) { setRespostas(g.respostas); setPasso(g.passo) }
    } catch {}
  }, [guardado, questoes.length])
  useEffect(() => {
    if (passo >= 0) try { sessionStorage.setItem(guardado, JSON.stringify({ passo, respostas })) } catch {}
  }, [guardado, passo, respostas])
  useEffect(() => { if (passo >= 0 || res) { topo.current?.scrollIntoView({ block: 'start' }); topo.current?.focus({ preventScroll: true }) } }, [passo, res])

  const comecar = () => {
    const u = new URL(window.location.href)
    if (u.searchParams.get('s') !== String(numero)) { u.searchParams.set('s', String(numero)); window.history.replaceState(null, '', u) }
    rastrear('page_view', { desafio: numero }, '/desafio/comecou')
    setPasso(0)
  }
  const q = questoes[passo]
  const marcada = q ? respostas[q.ref] : ''

  const avancar = async () => {
    if (!marcada) { setErro('Escolha uma alternativa para continuar.'); return }
    setErro('')
    // Até que questão a pessoa vai: só o número, nunca a resposta.
    if (!contadas.current.has(passo)) { contadas.current.add(passo); rastrear('desafio_questao', { desafio: numero, n: passo + 1 }) }
    if (passo < questoes.length - 1) { setPasso(passo + 1); return }
    setCorrigindo(true)
    try {
      const r = await fetch('/api/desafio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero, respostas }) })
      if (!r.ok) throw new Error()
      const j: Resultado = await r.json()
      try { sessionStorage.removeItem(guardado) } catch {}
      rastrear('page_view', { desafio: numero, acertos: j.acertos }, '/desafio/terminou')
      setRes(j)
    } catch { setErro('Não foi possível corrigir agora. Suas respostas estão salvas: toque de novo em alguns segundos.') }
    setCorrigindo(false)
  }

  if (res) {
    const link = (meio: string) => `${SITE}/desafio?s=${numero}&n=${res.acertos}&utm_source=desafio&utm_medium=${meio}`
    const frase = `🐯 Acertei ${res.acertos} de ${res.total} no Desafio OAB do TigerJus. E você, acerta quantas? São as mesmas questões, grátis e sem cadastro:`
    const registrar = (meio: string) => rastrear('page_view', { desafio: numero, meio }, '/desafio/convidou')
    const copiar = async () => {
      try { await navigator.clipboard.writeText(`${frase} ${link('link')}`); setCopiado(true); setTimeout(() => setCopiado(false), 2500); registrar('link') }
      catch { setErro('Não deu para copiar. Use o botão do WhatsApp.') }
    }
    const placar = notaAmigo === null ? '' : res.acertos > notaAmigo ? `Você passou quem te convidou, que acertou ${notaAmigo}.` : res.acertos === notaAmigo ? `Empate: quem te convidou também acertou ${notaAmigo}.` : `Quem te convidou acertou ${notaAmigo}.`
    const preco = precoVigente(tabelaDeMapa(settings as unknown as Record<string, unknown>), 'pro')
    const fracas = [...new Set(res.itens.filter(i => !i.certa).map(i => i.disciplina))].slice(0, 3)
    return (
      <div ref={topo} tabIndex={-1} className="ds">
        <div className="ds-nota">
          <p>Seu resultado no Desafio OAB</p>
          <h1>{res.acertos} de {res.total}</h1>
          {placar && <p className="ds-placar">{placar}</p>}
          <p>Na 1ª fase, passa quem acerta metade da prova. Aqui são só {res.total} questões: serve para treinar, não para prever sua nota.</p>
          <div className="ds-acoes">
            <a className="qo-btn" href={`https://wa.me/?text=${encodeURIComponent(`${frase} ${link('whatsapp')}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => registrar('whatsapp')}>DESAFIAR AMIGOS NO WHATSAPP</a>
            <button type="button" className="qo-btn linha" onClick={copiar}>{copiado ? 'LINK COPIADO' : 'COPIAR CONVITE'}</button>
          </div>
          <p className="ds-erro" aria-live="polite">{erro}</p>
        </div>
        <aside className="qo-convite">
          <h2>{fracas.length ? 'Treine onde você errou' : 'Gabaritou. Mantenha o ritmo até a prova'}</h2>
          <p>{fracas.length ? `Seu ponto a reforçar: ${fracas.join(', ')}. ` : ''}No plano Pro são 100 questões por dia com o comentário de cada uma, resumos completos e o seu desempenho por disciplina.</p>
          <p><strong>{preco ? `R$ ${brl(preco)} por 30 dias de acesso.` : '30 dias de acesso.'}</strong> Pagamento por Pix, sem renovação automática.</p>
          <div>
            <Link href="/checkout?plan=pro&ciclo=mensal&novo=1" className="qo-btn">ASSINAR O PRO</Link>
            <Link href="/#planos" className="qo-btn linha">COMPARAR PLANOS</Link>
          </div>
        </aside>
        <TreinoPorEmail numero={numero} />
        <section className="qo-bloco">
          <h2>Questão por questão</h2>
          <ul className="ds-lista">
            {res.itens.map(i => (
              <li key={i.ref}>
                <b className={i.certa ? 'ok' : 'nao'}>{i.certa ? 'Acertou' : 'Errou'}</b>
                <span>{i.disciplina}<small>{i.certa ? `Resposta ${i.correta}` : `Você marcou ${i.marcada || '—'}, a correta é ${i.correta}`}</small></span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    )
  }

  if (!q) return (
    <div className="ds ds-inicio">
      <p className="ds-selo">DESAFIO OAB</p>
      <h1 className="qo-h1">{notaAmigo === null ? 'Você acerta quantas de 10?' : `Quem te convidou acertou ${notaAmigo} de 10. E você?`}</h1>
      <p className="qo-lead">{notaAmigo === null ? 'São 10 questões reais de provas anteriores da 1ª fase (FGV). Veja sua nota na hora e desafie os amigos.' : 'Você vai responder exatamente as mesmas questões da 1ª fase da OAB (FGV) e ver sua nota na hora.'}</p>
      <button type="button" className="qo-btn" onClick={comecar}>COMEÇAR O DESAFIO</button>
      <p className="ds-mini">Grátis, sem cadastro e sem limite de tempo.</p>
    </div>
  )

  return (
    <div ref={topo} tabIndex={-1} className="ds">
      <div className="ds-barra" role="progressbar" aria-label="Andamento do desafio" aria-valuemin={0} aria-valuemax={questoes.length} aria-valuenow={passo + 1}><i style={{ width: `${((passo + 1) / questoes.length) * 100}%` }} /></div>
      <div className="qo-questao">
        <p className="ds-conta">Questão {passo + 1} de {questoes.length} · {q.disciplina}</p>
        <div className="qo-enunciado" id="ds-enunciado">{q.enunciado.replace(/\*\*/g, '').split(/\n+/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)}</div>
        <fieldset className="ds-opcoes" aria-describedby="ds-erro">
          <legend className="sr-only">Alternativas</legend>
          {q.opcoes.map(o => (
            <label key={o.letra} className={marcada === o.letra ? 'sel' : ''}>
              <input type="radio" name={q.ref} value={o.letra} checked={marcada === o.letra} onChange={() => { setErro(''); setRespostas({ ...respostas, [q.ref]: o.letra }) }} />
              <b>{o.letra}</b><span>{o.texto}</span>
            </label>
          ))}
        </fieldset>
        <p className="ds-erro" id="ds-erro" aria-live="polite">{erro}</p>
        <div className="ds-acoes">
          <button type="button" className="qo-btn" onClick={avancar} disabled={corrigindo}>{corrigindo ? 'CORRIGINDO...' : passo < questoes.length - 1 ? 'PRÓXIMA' : 'VER MINHA NOTA'}</button>
          {passo > 0 && <button type="button" className="ds-volta" onClick={() => { setErro(''); setPasso(passo - 1) }}>Voltar</button>}
        </div>
        <p className="qo-fonte">Questão {q.numero} do {q.exame}º Exame de Ordem Unificado (FGV).</p>
      </div>
    </div>
  )
}
