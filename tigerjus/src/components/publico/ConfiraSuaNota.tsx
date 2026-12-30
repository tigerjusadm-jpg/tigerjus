'use client'
// Confira sua nota: caderno → 80 respostas em blocos de 10 → espera do gabarito oficial → nota preliminar → matérias a revisar.
// Fluxo desenhado pelo ChatGPT (30/12/2026). As respostas ficam só no aparelho da pessoa; o aviso por e-mail é opcional.
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { PRECISA, QUESTOES, TIPOS, calcularNota, type Gabarito } from '@/lib/gabaritoProva'
import { rastrear } from '@/lib/jornada'
import { limparEmail } from '@/lib/leadCampos'
import { brl, precoVigente, tabelaDeMapa } from '@/lib/precos'

type Passo = 'caderno' | 'marcar' | 'fim' | 'materias'
const BLOCO = 10
const passou = (p: string) => rastrear('page_view', {}, `/confira-sua-nota/${p}`)

function Aviso({ exame }: { exame: number }) {
  const [estado, setEstado] = useState<'' | 'indo' | 'ok'>('')
  const [erro, setErro] = useState('')
  const mandar = async (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    const f = new FormData(ev.currentTarget), email = limparEmail(f.get('email'))
    if (!email) { setErro('Confira o e-mail: falta alguma parte.'); return }
    if (f.get('aceite') !== 'sim') { setErro('Marque a caixa para receber o aviso.'); return }
    setErro(''); setEstado('indo')
    try {
      const r = await fetch('/api/nota/aviso', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, aceite: true, site: f.get('site') }) })
      if (!r.ok) throw new Error()
      setEstado('ok'); passou('pediu-aviso')
    } catch { setEstado(''); setErro('Não deu para guardar agora. Tente de novo em alguns segundos.') }
  }
  if (estado === 'ok') return <div className="cn-aviso"><h2>Aviso guardado</h2><p>Quando o gabarito oficial entrar aqui, mandamos um e-mail.</p></div>
  return (
    <form className="cn-aviso" onSubmit={mandar} noValidate>
      <h2>Quer receber um aviso?</h2>
      <p>Opcional. Sua nota não depende disso.</p>
      <label className="sr-only" htmlFor="cn-email">Seu e-mail</label>
      <input id="cn-email" name="email" type="email" inputMode="email" autoComplete="email" placeholder="Seu e-mail" maxLength={254} aria-describedby="cn-erro" onChange={() => erro && setErro('')} />
      <input name="site" className="ds-escondido" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <label className="cn-aceite"><input type="checkbox" name="aceite" value="sim" /><span>Aceito receber o aviso do gabarito do {exame}º Exame por <span style={{ whiteSpace: 'nowrap' }}>e-mail</span>.</span></label>
      <p className="ds-erro" id="cn-erro" aria-live="polite">{erro}</p>
      <button type="submit" className="qo-btn" disabled={estado === 'indo'}>{estado === 'indo' ? 'Guardando...' : 'Avisar por e-mail'}</button>
      <small>Só este aviso, sem ofertas. <Link href="/privacidade" target="_blank">Privacidade</Link></small>
    </form>
  )
}

export default function ConfiraSuaNota({ exame, data, aberta, gabarito }: { exame: number; data: string; aberta: boolean; gabarito: Gabarito | null }) {
  const router = useRouter()
  const { settings } = useAppSettings()
  const [passo, setPasso] = useState<Passo>('caderno')
  const [tipo, setTipo] = useState(0)
  const [resp, setResp] = useState<string[]>(() => Array(QUESTOES).fill(''))
  const [bloco, setBloco] = useState(0)
  const [erro, setErro] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const topo = useRef<HTMLDivElement>(null)
  const mudou = useRef(false), lido = useRef(false)
  const chave = `tj-nota-${exame}`

  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem(chave) || 'null')
      if (g && TIPOS.some(t => t.n === g.tipo) && Array.isArray(g.resp) && g.resp.length === QUESTOES) {
        setTipo(g.tipo); setResp(g.resp.map((r: unknown) => (typeof r === 'string' && /^[ABCD]$/.test(r) ? r : '')))
        setBloco(Math.min(7, Math.max(0, Number(g.bloco) || 0))); setPasso(g.fim ? 'fim' : 'marcar')
      }
    } catch {}
    lido.current = true
  }, [chave])
  useEffect(() => {
    if (lido.current && tipo && passo !== 'caderno') try { localStorage.setItem(chave, JSON.stringify({ tipo, resp, bloco, fim: passo !== 'marcar' })) } catch {}
  }, [chave, tipo, resp, bloco, passo])
  useEffect(() => { if (mudou.current) { topo.current?.scrollIntoView({ block: 'start' }); topo.current?.focus({ preventScroll: true }) } }, [passo, bloco])

  const ir = (p: Passo, b = bloco) => { mudou.current = true; setErro(''); setConfirmar(false); setBloco(b); setPasso(p) }
  const feitas = resp.filter(Boolean).length
  const selo = <p className="cn-selo">{exame}º Exame da OAB · {data}</p>

  if (!aberta) return (
    <div className="ds cn">
      {selo}
      <h1 className="qo-h1">Confira sua nota</h1>
      <p className="qo-lead">Depois da prova de {data}, marque aqui as suas 80 respostas. Quando a FGV publicar o gabarito, você vê a nota na hora. Grátis, sem login.</p>
      <Aviso exame={exame} />
      <div className="cn-acoes"><Link href="/desafio?utm_source=nota&utm_medium=antes" className="qo-btn linha">Treinar agora com 10 questões</Link></div>
      <p className="cn-nota">Ferramenta independente. Não somos a FGV nem a OAB.</p>
    </div>
  )

  if (passo === 'caderno') return (
    <div ref={topo} tabIndex={-1} className="ds cn">
      {selo}
      <h1 className="qo-h1">Confira sua nota</h1>
      <p className="qo-lead">Grátis, sem login.</p>
      <fieldset className="cn-tipos">
        <legend>Qual foi o seu caderno?</legend>
        {TIPOS.map(t => (
          <label key={t.n} className={tipo === t.n ? 'sel' : ''}>
            <input type="radio" name="tipo" checked={tipo === t.n} onChange={() => { setErro(''); setTipo(t.n) }} />
            <i style={{ background: t.hex }} /><span>Tipo {t.n} · {t.cor}</span>
          </label>
        ))}
      </fieldset>
      <p className="ds-erro" aria-live="polite">{erro}</p>
      <div className="cn-acoes"><button type="button" className="qo-btn" onClick={() => { if (!tipo) { setErro('Escolha o tipo que está na capa do seu caderno.'); return } passou('comecou'); ir('marcar', 0) }}>Começar</button></div>
      <p className="cn-nota">Ferramenta independente. Não somos a FGV nem a OAB.</p>
    </div>
  )

  if (passo === 'marcar') {
    const de = bloco * BLOCO, ultimo = bloco === QUESTOES / BLOCO - 1
    const seguir = () => {
      if (!ultimo) { ir('marcar', bloco + 1); return }
      if (feitas < QUESTOES && !confirmar) { setConfirmar(true); return }
      passou('terminou'); ir('fim')
    }
    return (
      <div ref={topo} tabIndex={-1} className="ds cn">
        {selo}
        <h1 className="cn-h1">Marque suas respostas</h1>
        <p className="ds-conta">{feitas} de {QUESTOES} respondidas · caderno tipo&nbsp;{tipo}</p>
        <div className="ds-barra" role="progressbar" aria-label="Respostas marcadas" aria-valuemin={0} aria-valuemax={QUESTOES} aria-valuenow={feitas}><i style={{ width: `${(feitas / QUESTOES) * 100}%` }} /></div>
        <p className="cn-bloco">Questões {de + 1} a {de + BLOCO}</p>
        <div className="cn-grade">
          {Array.from({ length: BLOCO }, (_, k) => de + k).map(i => (
            <div key={i} role="radiogroup" aria-label={`Questão ${i + 1}`}>
              <b>{String(i + 1).padStart(2, '0')}</b>
              {'ABCD'.split('').map(l => (
                <label key={l} className={resp[i] === l ? 'sel' : ''}>
                  <input type="radio" name={`q${i}`} checked={resp[i] === l} onChange={() => { setConfirmar(false); setResp(r => r.map((x, j) => (j === i ? l : x))) }} />{l}
                </label>
              ))}
            </div>
          ))}
        </div>
        <p className="ds-erro" aria-live="polite">{confirmar ? `Faltam ${QUESTOES - feitas}. Em branco não pontua. Toque de novo para concluir assim.` : ''}</p>
        <div className="cn-par">
          <button type="button" className="qo-btn linha" onClick={() => (bloco ? ir('marcar', bloco - 1) : ir('caderno'))}>Anterior</button>
          <button type="button" className="qo-btn" onClick={seguir}>{ultimo ? (confirmar ? 'Concluir assim' : 'Concluir') : 'Próximo'}</button>
        </div>
        <p className="cn-nota">Suas respostas ficam salvas só neste aparelho.</p>
      </div>
    )
  }

  const n = gabarito && calcularNota(resp, tipo, gabarito)
  if (!n || !gabarito) return (
    <div ref={topo} tabIndex={-1} className="ds cn">
      {selo}
      <div className="cn-ok" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></div>
      <h1 className="cn-h1">Respostas salvas</h1>
      <p className="cn-txt">{feitas} de {QUESTOES} respostas marcadas, caderno tipo&nbsp;{tipo}. Falta a FGV publicar o gabarito oficial. Volte por este mesmo aparelho para ver a nota.</p>
      <Aviso exame={exame} />
      <div className="cn-acoes">
        <button type="button" className="qo-btn linha" onClick={() => router.refresh()}>Ver se o gabarito saiu</button>
        <button type="button" className="ds-volta" onClick={() => ir('marcar', 0)}>Rever respostas</button>
      </div>
    </div>
  )

  if (passo === 'materias' && n.materias) {
    const fracas = [...n.materias].filter(m => m.acertos < m.total).sort((a, b) => (b.total - b.acertos) - (a.total - a.acertos) || a.acertos / a.total - b.acertos / b.total)
    const preco = precoVigente(tabelaDeMapa(settings as unknown as Record<string, unknown>), 'pro')
    return (
      <div ref={topo} tabIndex={-1} className="ds cn">
        {selo}
        <h1 className="cn-h1">Matérias a revisar</h1>
        <p className="cn-txt">As matérias em que você mais perdeu pontos vêm primeiro.</p>
        <ul className="cn-materias">{fracas.slice(0, 6).map(m => <li key={m.nome}><span>{m.nome}<b>{m.acertos} de {m.total}</b></span><i><em style={{ width: `${(m.acertos / m.total) * 100}%` }} /></i></li>)}</ul>
        <div className="cn-acoes"><Link href="/trilha?utm_source=nota&utm_medium=materias" className="qo-btn">Treinar grátis</Link></div>
        <aside className="qo-convite">
          <h2>TigerJus Pro</h2>
          <p>{preco ? <strong>R$ {brl(preco)} por 30 dias de acesso. </strong> : null}100 questões por dia, com o comentário de cada uma e o seu desempenho por disciplina. Pagamento por Pix, sem renovação automática.</p>
          <div><Link href="/checkout?plan=pro&ciclo=mensal&novo=1" className="qo-btn linha">Conhecer o Pro</Link></div>
        </aside>
        <button type="button" className="ds-volta" onClick={() => ir('fim')}>Voltar para a nota</button>
      </div>
    )
  }

  const pre = gabarito.situacao === 'preliminar'
  return (
    <div ref={topo} tabIndex={-1} className="ds cn">
      {selo}
      <div className="ds-nota">
        <p>{pre ? 'Sua nota preliminar' : 'Sua nota pelo gabarito definitivo'}</p>
        <h1>{n.nota} de {QUESTOES}</h1>
        <p>A 1ª fase pede {PRECISA} pontos.</p>
      </div>
      <dl className="cn-placar">
        <div><dt>Acertos</dt><dd>{n.acertos}</dd></div>
        <div><dt>Erros</dt><dd>{n.erros}</dd></div>
        <div><dt>Anuladas</dt><dd>{n.anuladas}</dd></div>
        {n.brancos > 0 && <div><dt>Em branco</dt><dd>{n.brancos}</dd></div>}
      </dl>
      <p className="cn-txt">Fonte: gabarito {pre ? 'preliminar' : 'definitivo'} da FGV, caderno tipo&nbsp;{tipo}.{n.anuladas ? ' Questão anulada conta ponto para todos.' : ''} {pre ? 'A nota pode mudar depois dos recursos. ' : ''}Não substitui o resultado oficial.</p>
      <div className="cn-acoes">
        {n.materias ? <button type="button" className="qo-btn" onClick={() => { passou('materias'); ir('materias') }}>Ver matérias a revisar</button> : <Link href="/trilha?utm_source=nota&utm_medium=nota" className="qo-btn">Treinar grátis</Link>}
        <button type="button" className="qo-btn linha" onClick={() => ir('marcar', 0)}>Rever respostas</button>
      </div>
    </div>
  )
}
