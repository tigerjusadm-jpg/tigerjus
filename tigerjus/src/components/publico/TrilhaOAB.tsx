'use client'
// Trilha da OAB: o caminho em forma de jogo até o plano. Cinco paradas, um animal da Toca em cada uma, explicação na hora
// e, só no fim, o plano Pro com saída livre. Desenho do ChatGPT aprovado pelo Jomar em 27/12/2026.
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import RodapePublico from '@/components/publico/RodapePublico'
import { CONFIANCA, REGRA_GRATIS } from '@/lib/textosPublicos'
import { rastrear } from '@/lib/jornada'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { brl, precoVigente, tabelaDeMapa } from '@/lib/precos'
import type { QuestaoDesafio } from '@/lib/desafio'

const SITE = 'https://www.tigerjus.com.br'

type Correcao = { certa: boolean; correta: string; texto: string; comentario: string }
const GUARDADO = 'tj-trilha'
const ANIMAIS = [
  { img: 'arara', nome: 'Arara' }, { img: 'coruja', nome: 'Coruja' }, { img: 'onca', nome: 'Onça' },
  { img: 'elefante', nome: 'Elefante' }, { img: 'lobo-guara', nome: 'Lobo-guará' },
]
// Cópias dos retratos da Toca sem o arco verde do anel original, que brigava com a cor do anel da trilha.
const foto = (img: string) => `/trilha/${img}.webp`
// Mapa da abertura: o centro de cada parada fica em cima da linha dourada.
const PONTOS = [[82, 372], [232, 330], [104, 262], [244, 214], [122, 172]]
const TOPO = [196, 74]
const LINHA = 'M82 372 C150 392 190 372 232 330 C270 290 160 300 104 262 C60 228 190 244 244 214 C290 184 180 196 122 172 C80 150 150 120 196 74'

export default function TrilhaOAB({ questoes: sorteadas }: { questoes: QuestaoDesafio[] }) {
  const { settings } = useAppSettings()
  const [questoes, setQuestoes] = useState(sorteadas)
  const [passo, setPasso] = useState(-1) // -1 = mapa; total de questões = fim
  const [certas, setCertas] = useState<boolean[]>([]) // uma por parada já respondida
  const [marcada, setMarcada] = useState('')
  const [res, setRes] = useState<Correcao | null>(null)
  const [corrigindo, setCorrigindo] = useState(false)
  const [erro, setErro] = useState('')
  const topo = useRef<HTMLDivElement>(null)
  const mudou = useRef(false)
  const total = questoes.length
  const fim = passo >= total

  // Atualizou a página no meio: continua na mesma parada, com as mesmas questões.
  useEffect(() => {
    try {
      const g = JSON.parse(sessionStorage.getItem(GUARDADO) || 'null')
      if (g?.questoes?.length && g.passo >= 0 && g.passo <= g.questoes.length && Array.isArray(g.certas)) {
        setQuestoes(g.questoes); setCertas(g.certas.slice(0, g.passo)); setPasso(g.passo)
      }
    } catch {}
  }, [])
  useEffect(() => {
    if (passo >= 0) try { sessionStorage.setItem(GUARDADO, JSON.stringify({ questoes, passo, certas })) } catch {}
  }, [questoes, passo, certas])
  useEffect(() => {
    if (!mudou.current) return
    window.scrollTo(0, 0); topo.current?.focus({ preventScroll: true })
  }, [passo, res])

  const comecar = () => { mudou.current = true; rastrear('page_view', {}, '/trilha/comecou'); setPasso(0) }

  const q = questoes[passo]
  const responder = async () => {
    if (!marcada) { setErro('Escolha uma alternativa para continuar.'); return }
    setErro(''); setCorrigindo(true); mudou.current = true
    try {
      const r = await fetch('/api/trilha', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: q.ref, letra: marcada }) })
      if (!r.ok) throw new Error()
      const j: Correcao = await r.json()
      rastrear('trilha_parada', { n: passo + 1, certa: j.certa })
      setRes(j)
    } catch { setErro('Não foi possível corrigir agora. Toque de novo em alguns segundos.') }
    setCorrigindo(false)
  }
  const seguir = () => {
    const novas = [...certas, !!res?.certa]
    if (passo + 1 >= total) rastrear('page_view', { acertos: novas.filter(Boolean).length }, '/trilha/terminou')
    setCertas(novas); setRes(null); setMarcada(''); setPasso(passo + 1)
  }

  const fileira = (feitas: boolean[], atual: number) => (
    <ol className="tr-fileira" aria-label={`Parada ${Math.min(passo + 1, total)} de ${total}`}>
      {ANIMAIS.slice(0, total).map((a, i) => (
        <li key={a.img} className={i < feitas.length ? (feitas[i] ? 'certa' : 'errada') : i === atual ? 'atual' : ''}>
          <img src={foto(a.img)} alt="" width={52} height={52} />
          {i < feitas.length && <i aria-hidden="true">{feitas[i] ? '✓' : '–'}</i>}
        </li>
      ))}
    </ol>
  )

  // ── Começo: o mapa ──
  if (passo < 0) return (
    <div className="tr">
      <main className="tr-tela tr-mapa-tela">
        <header className="tr-topo"><Link href="/" className="tr-marca"><b>T</b>TIGERJUS</Link></header>
        <h1>A trilha da OAB</h1>
        <p className="tr-sub">5 questões reais da 1ª fase.<br />Descubra por onde começar a estudar.</p>
        <svg className="tr-mapa" viewBox="30 2 270 418" role="img" aria-label="Mapa da trilha: cinco paradas até o tigre">
          <path d={LINHA} className="tr-linha-sombra" /><path d={LINHA} className="tr-linha" />
          {PONTOS.map(([x, y], i) => (
            <g key={i} className={i === 0 ? 'atual' : ''}>
              <image href={foto(ANIMAIS[i].img)} x={x - 38} y={y - 38} width={76} height={76} /><circle cx={x} cy={y} r={38} />
            </g>
          ))}
          <g className="tigre"><image href={foto('tigre')} x={TOPO[0] - 66} y={TOPO[1] - 66} width={132} height={132} /><circle cx={TOPO[0]} cy={TOPO[1]} r={66} /></g>
        </svg>
        <button type="button" className="tr-btn" onClick={comecar}>COMEÇAR A TRILHA</button>
        <p className="tr-mini">Grátis e sem cadastro</p>
      </main>
      <RodapePublico />
    </div>
  )

  // ── Fim: resultado, por onde começar e o plano ──
  if (fim) {
    const acertos = certas.filter(Boolean).length
    // Ética pesa mais na prova: se errou, vem primeiro.
    const fracas = [...new Set(questoes.filter((_, i) => !certas[i]).map(x => x.disciplina))]
      .sort((a, b) => Number(b.startsWith('Ética')) - Number(a.startsWith('Ética'))).slice(0, 2)
    const preco = precoVigente(tabelaDeMapa(settings as unknown as Record<string, unknown>), 'pro')
    const convite = `🐯 Acertei ${acertos} de ${total} na trilha da OAB do TigerJus. E você, acerta quantas? São ${total} questões reais, grátis e sem cadastro: ${SITE}/trilha?utm_source=trilha&utm_medium=whatsapp`
    return (
      <div className="tr">
        <main className="tr-tela" ref={topo} tabIndex={-1}>
          <img className="tr-retrato tigre" src={foto('tigre')} alt="" width={190} height={190} />
          <h1>Você acertou {acertos} de {total}</h1>
          <p className="tr-sub">{fracas.length ? <>Comece por: {fracas.map((f, i) => <span key={f}>{i > 0 && ' e '}<strong>{f}</strong></span>)}</> : 'Acertou todas. Agora é manter o treino.'}</p>
          <ol className="tr-sinais" aria-label="Resultado por parada">
            {certas.map((c, i) => <li key={i} className={c ? 'certa' : 'errada'} aria-label={`${questoes[i].disciplina}: ${c ? 'acertou' : 'errou'}`}>{c ? '✓' : '–'}</li>)}
          </ol>
          <section className="tr-painel tr-plano">
            <h2>Plano Pro</h2>
            <p>100 questões por dia, com comentário</p>
            <strong>{preco ? `R$ ${brl(preco)} por 30 dias` : '30 dias de acesso'}</strong>
            <small>{CONFIANCA}</small>
          </section>
          <Link href="/checkout?plan=pro&ciclo=mensal&novo=1&de=trilha" className="tr-btn" onClick={() => rastrear('page_view', {}, '/trilha/assinar')}>ASSINAR O PRO</Link>
          <Link href="/login?modo=cadastro" className="tr-btn linha" onClick={() => rastrear('page_view', {}, '/trilha/gratis')}>Continuar grátis</Link>
          <p className="tr-mini">Na conta grátis: {REGRA_GRATIS}. Estas {total} servem para treinar, não para prever sua nota.</p>
          <a className="tr-outra" href={`https://wa.me/?text=${encodeURIComponent(convite)}`} target="_blank" rel="noopener noreferrer" onClick={() => rastrear('page_view', { acertos }, '/trilha/convidou')}>Desafiar um colega no WhatsApp</a>
          <button type="button" className="tr-outra" onClick={() => { try { sessionStorage.removeItem(GUARDADO) } catch {} window.location.reload() }}>Fazer outra trilha</button>
        </main>
        <RodapePublico />
      </div>
    )
  }

  // ── Parada: a questão e, depois de responder, a explicação ──
  return (
    <div className="tr">
      <main className="tr-tela tr-parada" ref={topo} tabIndex={-1}>
        <header className="tr-topo"><span>Parada {passo + 1} de {total}</span><Link href="/">Sair</Link></header>
        {fileira(res ? [...certas, res.certa] : certas, passo)}
        {res ? <>
          <img className={`tr-retrato ${res.certa ? 'certa' : 'errada'}`} src={foto(ANIMAIS[passo].img)} alt="" width={170} height={170} />
          <h1>{res.certa ? 'Você acertou!' : 'Quase. Veja o porquê'}</h1>
          <section className="tr-painel">
            <h2>Resposta {res.correta}: {res.texto}</h2>
            {res.comentario.split(/\n+/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)}
          </section>
          <div className="tr-fixo"><button type="button" className="tr-btn" onClick={seguir}>{passo + 1 < total ? `IR PARA A PARADA ${passo + 2}` : 'VER MEU RESULTADO'}</button></div>
        </> : <>
          <div className="tr-painel tr-questao">
            <small>{q.disciplina} · {q.exame}º Exame (FGV)</small>
            {q.enunciado.replace(/\*\*/g, '').split(/\n+/).filter(p => p.trim()).map((p, i) => <p key={i}>{p}</p>)}
          </div>
          <fieldset className="tr-opcoes" aria-describedby="tr-erro">
            <legend className="sr-only">Alternativas</legend>
            {q.opcoes.map(o => (
              <label key={o.letra} className={marcada === o.letra ? 'sel' : ''}>
                <input type="radio" name={q.ref} value={o.letra} checked={marcada === o.letra} onChange={() => { setErro(''); setMarcada(o.letra) }} />
                <b>{o.letra}</b><span>{o.texto}</span>
              </label>
            ))}
          </fieldset>
          <div className="tr-fixo">
            <p className="tr-erro" id="tr-erro" aria-live="polite">{erro}</p>
            <button type="button" className="tr-btn" onClick={responder} disabled={corrigindo}>{corrigindo ? 'CORRIGINDO...' : 'RESPONDER'}</button>
          </div>
        </>}
      </main>
    </div>
  )
}
