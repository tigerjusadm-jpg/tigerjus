'use client'
// TigerCast: desenho do ChatGPT (30/12/2026, quatro pranchas). Os números e a matéria vêm do banco.
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { PENSAR, Tocador, type Estado } from '@/lib/tocadorTigercast'

async function pedir(corpo?: object) {
  const { data: { session } } = await supabase.auth.getSession()
  const cab: Record<string, string> = { Authorization: `Bearer ${session?.access_token || ''}` }
  return fetch('/api/tigercast', corpo ? { method: 'POST', headers: { ...cab, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), keepalive: true } : { headers: cab, cache: 'no-store' })
}
const Barra = ({ parte }: { parte: number }) => <div className="tc-barra"><i style={{ width: `${Math.min(100, Math.max(parte > 0 ? 2 : 0, parte * 100))}%` }}/></div>
const Cuidado = () => <div className="tc-aviso"><b aria-hidden="true">!</b><p><strong>Dê o play antes de sair.</strong> <span>Ao volante, não mexa no celular.</span></p></div>
const Ia = () => <p className="tc-ia">Voz gerada por inteligência artificial.</p>

export default function TigerCastPage() {
  const audio = useRef<HTMLAudioElement>(null), tocador = useRef<Tocador | null>(null)
  const [e, setE] = useState<Estado | null>(null)
  const [aberto, setAberto] = useState(false)

  useEffect(() => {
    const t = tocador.current = new Tocador(audio.current!, pedir, setE)
    t.abrir()
    // controles da tela bloqueada e do som do carro
    const ms = 'mediaSession' in navigator ? navigator.mediaSession : null
    const acoes: [MediaSessionAction, () => void][] = [['play', () => t.tocar()], ['pause', () => t.pausar()], ['nexttrack', () => t.proxima()], ['seekbackward', () => t.voltar()]]
    for (const [a, f] of acoes) try { ms?.setActionHandler(a, f) } catch { /* aparelho sem este botão */ }
    return () => { t.fechar(); tocador.current = null; for (const [a] of acoes) try { ms?.setActionHandler(a, null) } catch { /* idem */ } }
  }, [])
  useEffect(() => {
    if ('mediaSession' in navigator && 'MediaMetadata' in window && e?.materia) navigator.mediaSession.metadata = new MediaMetadata({ title: e.materia, artist: 'TigerCast', album: 'TigerJus' })
  }, [e?.materia])

  const t = tocador.current
  const ouvidas = e ? `${e.ouvidas} de ${e.total} ouvidas` : ''
  const vazio = e && !e.carregando && !e.erro && !e.total
  const comecou = !!e && (e.ouvidas > 0 || e.segundo > 0)
  return (
    <div className="tc-pagina">
      <audio ref={audio} preload="auto"/>
      <div className="tc-selo"><span>Só no Elite</span></div>
      {!aberto || !e ? (
        <div className="tc-entrada">
          <h1>TigerCast</h1>
          <h2>Ouça o seu simulado</h2>
          <div className="tc-linha"><p>A voz lê a questão, espera você pensar e diz a resposta.</p><div className="tc-oito">8 segundos para pensar em cada questão.</div></div>
          <div className="tc-cartao">
            <button className="tc-ouvir" disabled={!e || e.carregando || !!vazio || e.erro === 'SO_ELITE'} onClick={() => { setAberto(true); t?.tocar() }}>
              <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden="true"><path d="M0 0v18l16-9z" fill="currentColor"/></svg>{comecou ? 'Continuar ouvindo' : 'Ouvir agora'}
            </button>
            <div className="tc-quantas" aria-live="polite">{!e || e.carregando ? 'Carregando...' : e.erro === 'SO_ELITE' ? 'Só no Elite' : e.erro ? 'Sem conexão. Toque para tentar de novo.' : vazio ? 'As questões entram aos poucos.' : ouvidas}</div>
            <Barra parte={e?.total ? e.ouvidas / e.total : 0}/>
            <p className="tc-sorteio">As questões vêm sorteadas e não se repetem até você ouvir todas.<br/>Entram questões novas aos poucos.</p>
          </div>
          <Cuidado/><Ia/>
        </div>
      ) : (
        <div className="tc-tocando">
          <h1>TigerCast</h1>
          <h2>{e.materia}</h2>
          <p className="tc-ouvidas">{ouvidas}</p>
          <div className="tc-cartao">
            <div className="tc-momento">
              {e.erro === 'SEM_SINAL' ? <h3>Sem conexão. Toque para tentar de novo.</h3> : e.momento === 'pensar' ? <>
                <h3>Pense na resposta</h3>
                <div className="tc-relogio" role="timer" style={{ background: `conic-gradient(#d4a843 ${e.faltam / PENSAR * 360}deg,#27364a 0)` }}><div><b>{e.faltam}</b><span>{e.faltam === 1 ? 'segundo' : 'segundos'}</span></div></div>
              </> : <h3>{e.momento === 'questao' ? 'Ouça a questão' : e.letra ? `Resposta: alternativa ${e.letra}` : 'Ouça a resposta'}</h3>}
            </div>
            <div className="tc-botoes">
              <button onClick={() => t?.voltar()}><i><svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><path d="M7 6.5A11 11 0 1 1 3.4 17" fill="none" stroke="currentColor" strokeWidth="2"/><path d="M1.5 1.5v9h9z" fill="currentColor"/><text x="14.5" y="18.2" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor">10</text></svg></i>Voltar 10 s</button>
              <button className="tc-grande" onClick={() => e.tocando ? t?.pausar() : t?.tocar()}><i>{e.tocando
                ? <svg width="19" height="29" viewBox="0 0 19 29" aria-hidden="true"><rect width="7" height="29" rx="2" fill="currentColor"/><rect x="12" width="7" height="29" rx="2" fill="currentColor"/></svg>
                : <svg width="26" height="30" viewBox="0 0 26 30" aria-hidden="true"><path d="M3 0v30l23-15z" fill="currentColor"/></svg>}</i>{e.tocando ? 'Pausar' : 'Tocar'}</button>
              <button onClick={() => t?.proxima()}><i><svg width="22" height="20" viewBox="0 0 22 20" aria-hidden="true"><path d="M0 0v20l15-10z" fill="currentColor"/><rect x="18" width="4" height="20" rx="1" fill="currentColor"/></svg></i>Próxima questão</button>
            </div>
            <Barra parte={e.duracao ? e.segundo / e.duracao : 0}/>
            <p className="tc-apagar">Pode apagar a tela. O áudio continua.</p>
          </div>
          <Cuidado/><Ia/>
        </div>
      )}
      <style>{`
        .tc-pagina{background:#070b14;color:#f6f1e7;font-family:var(--font-body);flex:1;padding-top:20px!important;padding-bottom:32px!important}
        .tc-pagina *{box-sizing:border-box}
        .tc-selo{display:flex;justify-content:flex-end;height:0}
        .tc-selo span{height:26px;padding:0 9px;display:flex;align-items:center;font-size:11px;font-weight:700;color:#d4a843;background:#241f1a;border:1px solid #6b5527;border-radius:13px}
        .tc-entrada{max-width:1143px;margin:0 auto}
        .tc-tocando{max-width:621px;margin:0 auto;text-align:center}
        .tc-pagina h1{font-family:var(--font-display);font-weight:700;color:#d4a843;font-size:36px;line-height:1.2;margin:0 0 8px}
        .tc-pagina h2{font-size:22px;font-weight:700;line-height:1.25;margin:0 0 10px;color:#f6f1e7}
        .tc-tocando h1{font-size:29px;margin:8px 0 12px}
        .tc-tocando h2{font-size:24px;margin-bottom:6px}
        .tc-linha p{font-size:13.5px;line-height:1.3;color:#a3acc0;margin:0 0 18px;max-width:240px}
        .tc-oito{height:34px;display:flex;align-items:center;justify-content:center;font-size:13px;color:#d4a843;background:#191e28;border:1px solid #57482b;border-radius:8px;margin-bottom:18px;padding:0 6px}
        .tc-cartao{background:#0f1626;border:1px solid #283447;border-radius:18px;padding:39px 17px 38px;text-align:center}
        .tc-ouvir{width:100%;height:65px;border:0;border-radius:10px;background:#d4a843;color:#080b12;font:700 19px var(--font-body);display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer}
        .tc-ouvir:disabled{opacity:.55;cursor:default}
        .tc-quantas{font-size:17px;font-weight:700;margin:32px 0 20px}
        .tc-barra{height:7px;border-radius:4px;background:#27364a;overflow:hidden}
        .tc-barra i{display:block;height:100%;border-radius:4px;background:#d4a843}
        .tc-sorteio{font-size:13.5px;line-height:1.28;color:#a3acc0;margin:26px auto 0;max-width:520px}
        .tc-aviso{display:flex;align-items:center;gap:8px;background:#241d15;border:1px solid #6b4a26;border-radius:10px;padding:8px 9px;margin-top:18px;text-align:left}
        .tc-aviso>b{width:17px;height:17px;flex:none;border-radius:50%;background:#e8621a;color:#080b12;font-size:12px;display:flex;align-items:center;justify-content:center}
        .tc-aviso p{margin:0;font-size:11.5px;line-height:1.35;color:#f5d9a8}
        .tc-aviso strong{display:block;font-size:12.5px}
        .tc-ia{font-size:11.5px;color:#a3acc0;text-align:center;margin:14px 0 0}
        .tc-ouvidas{font-size:14px;color:#a3acc0;margin:0 0 18px}
        .tc-tocando .tc-cartao{padding:22px 23px 24px}
        .tc-momento{min-height:206px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px}
        .tc-momento h3{font-size:24px;font-weight:700;line-height:1.25;margin:0;color:#f6f1e7}
        .tc-relogio{width:159px;height:159px;border-radius:50%;padding:8px}
        .tc-relogio>div{width:100%;height:100%;border-radius:50%;background:#0f1626;display:flex;flex-direction:column;align-items:center;justify-content:center}
        .tc-relogio b{font-size:56px;line-height:1}
        .tc-relogio span{font-size:14px;color:#a3acc0;margin-top:6px}
        .tc-botoes{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:6px;margin:14px 0 48px}
        .tc-botoes button{background:none;border:0;padding:0;color:#a3acc0;font:400 11px var(--font-body);display:flex;flex-direction:column;align-items:center;gap:17px;cursor:pointer}
        .tc-botoes button i{width:57px;height:57px;border-radius:50%;background:#1b2838;border:1px solid #283447;color:#f6f1e7;display:flex;align-items:center;justify-content:center;margin-bottom:9px}
        .tc-botoes button.tc-grande i{width:87px;height:87px;background:#d4a843;border:0;color:#080b12;margin-bottom:0}
        .tc-apagar{font-size:13.5px;margin:14px 0 0}
        /* celular: o aviso de segurança fica acima do tocador, nunca atrás do menu de baixo */
        @media(max-width:899px){.tc-tocando{display:flex;flex-direction:column}.tc-tocando .tc-cartao,.tc-tocando .tc-ia{order:2}.tc-tocando .tc-aviso{order:1;margin:0 0 12px}.tc-ouvidas{margin-bottom:12px}.tc-tocando .tc-botoes{margin-bottom:22px}.tc-tocando .tc-cartao{padding-top:16px;padding-bottom:18px}.tc-momento{min-height:192px;gap:14px}.tc-relogio{width:150px;height:150px}}
        /* celular com a barra do navegador aberta: os três botões cabem acima do menu de baixo */
        @media(max-width:899px) and (max-height:770px){.tc-pagina{padding-top:10px!important}.tc-tocando h1{font-size:22px;margin:0 0 4px}.tc-tocando h2{font-size:19px;margin-bottom:2px}.tc-ouvidas{font-size:13px;margin-bottom:8px}.tc-tocando .tc-aviso{padding:5px 9px;margin-bottom:8px}.tc-tocando .tc-cartao{padding-top:10px}.tc-momento{min-height:124px;gap:7px}.tc-momento h3{font-size:19px}.tc-relogio{width:92px;height:92px;padding:6px}.tc-relogio b{font-size:32px}.tc-relogio span{font-size:11px;margin-top:2px}.tc-tocando .tc-botoes{margin:8px 0 14px}.tc-botoes button{gap:6px}.tc-botoes button i{width:48px;height:48px;margin-bottom:4px}.tc-botoes button.tc-grande i{width:64px;height:64px}.tc-grande svg{transform:scale(.8)}}
        @media(max-width:899px) and (min-height:640px) and (max-height:770px){.tc-momento{min-height:176px;gap:10px}.tc-relogio{width:130px;height:130px}.tc-relogio b{font-size:45px}.tc-relogio span{font-size:13px}}
        /* computador: o menu do alto inteiro, em duas linhas, só nesta tela */
        .tj-nav-items.tj-nav-duas{flex-wrap:wrap;overflow:visible;row-gap:0;max-width:900px;margin:0 auto}
        .tj-nav-items.tj-nav-duas button{padding-top:5px!important;padding-bottom:5px!important;line-height:1.3}
        @media(min-width:900px){
          .tc-entrada h1{font-size:51px}.tc-entrada h2{font-size:28px}
          .tc-linha{display:flex;justify-content:space-between;align-items:center;margin-bottom:30px}
          .tc-linha p{font-size:18px;max-width:none;margin:0}
          .tc-oito{margin:0;height:37px;font-size:14.5px;white-space:nowrap;flex:none}
          .tc-entrada .tc-cartao{padding:43px 20px 42px}
          .tc-ouvir,.tc-entrada .tc-barra{max-width:551px;margin:0 auto}
          .tc-ouvir{height:69px;font-size:21px}
          .tc-quantas{font-size:19px;margin:34px 0 14px}
          .tc-sorteio{font-size:16px;line-height:1.35;margin-top:24px}
          .tc-aviso{height:46px;padding:0 15px}.tc-aviso p,.tc-aviso strong{display:inline;font-size:14px;font-weight:700}
          .tc-ia{font-size:12.5px}
          .tc-tocando h1{font-size:38px;margin:0 0 6px}.tc-tocando h2{font-size:28px}.tc-ouvidas{font-size:16px;margin-bottom:20px}
          .tc-momento h3{font-size:36px}
          .tc-botoes{display:flex;justify-content:center;gap:34px;margin-bottom:50px}
          .tc-botoes button{font-size:13px;width:104px}
        }
      `}</style>
    </div>
  )
}
