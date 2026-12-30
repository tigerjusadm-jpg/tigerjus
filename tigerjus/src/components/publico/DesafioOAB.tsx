'use client'
// Tela do Desafio OAB: começar → 10 questões → formulário → nota com gabarito comentado, oferta do Pro e convite aos amigos.
// Captura de leads (Jomar, 29/12/2026): o gabarito comentado só sai do servidor depois do formulário (/api/desafio/lead).
// Quem fecha o formulário recebe só quantas acertou (/api/desafio).
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import FormularioDesafio, { type Contato } from '@/components/publico/FormularioDesafio'
import { CONFIANCA, REGRA_GRATIS } from '@/lib/textosPublicos'
import { rastrear } from '@/lib/jornada'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { brl, precoVigente, tabelaDeMapa } from '@/lib/precos'
import type { QuestaoDesafio } from '@/lib/desafio'

type Resultado = { acertos: number; total: number; itens?: { ref: string; disciplina: string; exame: number; numero: number; marcada: string | null; correta: string; certa: boolean; comentario: string }[] }
const SITE = 'https://www.tigerjus.com.br'
const Paragrafos = ({ t }: { t: string }) => <>{t.replace(/\*\*/g, '').split(/\n+/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)}</>

export default function DesafioOAB({ numero, questoes, notaAmigo }: { numero: number; questoes: QuestaoDesafio[]; notaAmigo: number | null }) {
  const { settings } = useAppSettings()
  const [passo, setPasso] = useState(-1) // -1 = tela inicial
  const [respostas, setRespostas] = useState<Record<string, string>>({})
  const [res, setRes] = useState<Resultado | null>(null)
  const [form, setForm] = useState(false)
  const [ocupado, setOcupado] = useState<'' | 'enviar' | 'fechar'>('')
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
  useEffect(() => { if (passo >= 0 || res || form) { topo.current?.scrollIntoView({ block: 'start' }); topo.current?.focus({ preventScroll: true }) } }, [passo, res, form])

  const comecar = () => {
    const u = new URL(window.location.href)
    if (u.searchParams.get('s') !== String(numero)) { u.searchParams.set('s', String(numero)); window.history.replaceState(null, '', u) }
    rastrear('page_view', { desafio: numero }, '/desafio/comecou')
    setPasso(0)
  }
  const q = questoes[passo]
  const marcada = q ? respostas[q.ref] : ''

  const avancar = () => {
    if (!marcada) { setErro('Escolha uma alternativa para continuar.'); return }
    setErro('')
    // Até que questão a pessoa vai: só o número, nunca a resposta.
    if (!contadas.current.has(passo)) { contadas.current.add(passo); rastrear('desafio_questao', { desafio: numero, n: passo + 1 }) }
    if (passo < questoes.length - 1) { setPasso(passo + 1); return }
    rastrear('page_view', { desafio: numero }, '/desafio/terminou')
    setForm(true)
  }

  const corrigir = async (contato?: Contato) => {
    setErro(''); setOcupado(contato ? 'enviar' : 'fechar')
    try {
      const p = new URLSearchParams(window.location.search)
      const utm = Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign'].map(k => [k, p.get(k)]))
      const r = await fetch(contato ? '/api/desafio/lead' : '/api/desafio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numero, respostas, ...(contato && { ...contato, utm }) }) })
      if (!r.ok) throw new Error()
      const j: Resultado = await r.json()
      if (contato) try { sessionStorage.removeItem(guardado) } catch {}
      rastrear('page_view', { desafio: numero }, contato ? '/desafio/deixou-contato' : '/desafio/fechou-formulario')
      setRes(j); setForm(false)
    } catch { setErro('Não deu para enviar agora. Suas respostas estão salvas: toque de novo em alguns segundos.') }
    setOcupado('')
  }

  if (form) return (
    <div ref={topo} tabIndex={-1} className="ds">
      <FormularioDesafio enviar={corrigir} fechar={() => corrigir()} ocupado={ocupado} falha={erro} />
    </div>
  )

  if (res) {
    const link = (meio: string) => `${SITE}/desafio?s=${numero}&n=${res.acertos}&utm_source=desafio&utm_medium=${meio}`
    const frase = `🐯 Acertei ${res.acertos} de ${res.total} no Desafio OAB do TigerJus. E você, acerta quantas? São as mesmas questões, grátis, resultado na hora:`
    const registrar = (meio: string) => rastrear('page_view', { desafio: numero, meio }, '/desafio/convidou')
    const copiar = async () => {
      try { await navigator.clipboard.writeText(`${frase} ${link('link')}`); setCopiado(true); setTimeout(() => setCopiado(false), 2500); registrar('link') }
      catch { setErro('Não deu para copiar. Use o botão do WhatsApp.') }
    }
    const placar = notaAmigo === null ? '' : res.acertos > notaAmigo ? `Você passou quem te convidou, que acertou ${notaAmigo}.` : res.acertos === notaAmigo ? `Empate: quem te convidou também acertou ${notaAmigo}.` : `Quem te convidou acertou ${notaAmigo}.`
    const preco = precoVigente(tabelaDeMapa(settings as unknown as Record<string, unknown>), 'pro')
    const fracas = [...new Set((res.itens || []).filter(i => !i.certa).map(i => i.disciplina))].slice(0, 3)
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
          <h2>{fracas.length || res.acertos < res.total ? 'Treine onde você errou' : 'Gabaritou. Mantenha o ritmo até a prova'}</h2>
          <p>{fracas.length ? `${fracas.length > 1 ? 'Seus pontos' : 'Seu ponto'} a reforçar: ${fracas.join(', ')}. ` : ''}No plano Pro são 100 questões por dia com o comentário de cada uma, resumos completos e o seu desempenho por disciplina.</p>
          <p><strong>{preco ? `R$ ${brl(preco)} por 30 dias de acesso.` : '30 dias de acesso.'}</strong> {CONFIANCA}.</p>
          <div>
            <Link href="/checkout?plan=pro&ciclo=mensal&novo=1" className="qo-btn">ASSINAR O PRO</Link>
            <Link href="/#planos" className="qo-btn linha">COMPARAR PLANOS</Link>
          </div>
        </aside>
        {res.itens ? (
          <section className="qo-bloco">
            <h2>Gabarito comentado</h2>
            <div className="ds-comentarios">
              {res.itens.map(i => {
                const questao = questoes.find(x => x.ref === i.ref)
                return (
                  <details key={i.ref} className="qo-gabarito">
                    <summary><b className={i.certa ? 'ok' : 'nao'}>{i.certa ? 'Acertou' : 'Errou'}</b><span>{i.disciplina}<small>{i.certa ? `Resposta ${i.correta}` : `Você marcou ${i.marcada || '—'}, a correta é ${i.correta}`}</small></span></summary>
                    {questao && <><Paragrafos t={questao.enunciado} /><p className="qo-certa"><strong>{i.correta}) {questao.opcoes.find(o => o.letra === i.correta)?.texto}</strong></p></>}
                    <Paragrafos t={i.comentario} />
                    <p className="qo-fonte">Questão {i.numero} do {i.exame}º Exame de Ordem Unificado (FGV). Comentário do TigerJus, de caráter educativo.</p>
                  </details>
                )
              })}
            </div>
          </section>
        ) : (
          <section className="ds-treino">
            <h2>Quer saber onde errou?</h2>
            <p>O gabarito comentado das suas 10 questões é grátis.</p>
            <button type="button" className="qo-btn linha" onClick={() => { setErro(''); setRes(null); setForm(true) }}>VER GABARITO COMENTADO</button>
          </section>
        )}
        <p className="ds-treino"><Link className="ds-conta-gratis" href="/login?modo=cadastro">Criar conta grátis: {REGRA_GRATIS}</Link></p>
      </div>
    )
  }

  if (!q) return (
    <div className="ds ds-inicio">
      <p className="ds-selo">DESAFIO OAB</p>
      <h1 className="qo-h1">{notaAmigo === null ? 'Você acerta quantas de 10?' : `Quem te convidou acertou ${notaAmigo} de 10. E você?`}</h1>
      <p className="qo-lead">{notaAmigo === null ? 'São 10 questões reais de provas anteriores da 1ª fase (FGV). Veja sua nota na hora e desafie os amigos.' : 'Você vai responder exatamente as mesmas questões da 1ª fase da OAB (FGV) e ver sua nota na hora.'}</p>
      <button type="button" className="qo-btn" onClick={comecar}>COMEÇAR O DESAFIO</button>
      <p className="ds-mini"><b>Grátis, resultado na hora.</b></p>
      <p className="ds-mini ds-antes">No fim, você vê quantas acertou. Para abrir o gabarito comentado, pedimos nome, e-mail e WhatsApp. Ofertas, só com o seu aceite.</p>
    </div>
  )

  return (
    <div ref={topo} tabIndex={-1} className="ds">
      <div className="ds-barra" role="progressbar" aria-label="Andamento do desafio" aria-valuemin={0} aria-valuemax={questoes.length} aria-valuenow={passo + 1}><i style={{ width: `${((passo + 1) / questoes.length) * 100}%` }} /></div>
      <div className="qo-questao">
        <p className="ds-conta">Questão {passo + 1} de {questoes.length} · {q.disciplina}</p>
        <div className="qo-enunciado" id="ds-enunciado"><Paragrafos t={q.enunciado} /></div>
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
          <button type="button" className="qo-btn" onClick={avancar}>{passo < questoes.length - 1 ? 'PRÓXIMA' : 'CONCLUIR'}</button>
          {passo > 0 && <button type="button" className="ds-volta" onClick={() => { setErro(''); setPasso(passo - 1) }}>Voltar</button>}
        </div>
        <p className="qo-fonte">Questão {q.numero} do {q.exame}º Exame de Ordem Unificado (FGV).</p>
      </div>
    </div>
  )
}
