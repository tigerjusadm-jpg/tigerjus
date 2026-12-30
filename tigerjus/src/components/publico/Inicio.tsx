'use client'
import Link from 'next/link'
import { useState, useEffect, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { supabase } from '@/lib/supabase'
import LandingTopBanner from '@/components/LandingTopBanner'
import HeroAnimacao from '@/components/tigre/HeroAnimacao'
import InstalarApp from '@/components/tigre/InstalarApp'
import RodapePublico from '@/components/publico/RodapePublico'
import TemaClaroPublico from '@/components/publico/TemaClaroPublico'
import Planos from '@/components/publico/Planos'
import { brl, precoVigente, tabelaDeMapa } from '@/lib/precos'
import { PROVA_BR, diasParaProva, seloProva } from '@/lib/prova'
import { IA_SO_ELITE, comConfianca } from '@/lib/textosPublicos'

// Banner promocional do topo: desligado nesta edição por decisão do Jomar (o componente e as configurações continuam no código/admin).
const BANNER_PROMOCIONAL_NESTA_EDICAO = false

const FEATURES = [
  {img:'/landing/card-ia-juridica-v1.webp',title:'IA TIGER Exclusiva',desc:'Exclusiva do plano Elite: tutor inteligente que explica artigos, resolve dúvidas e sugere revisão personalizada 24/7.'},
  {img:'/landing/card-simulados-v1.webp',title:'Simulados OAB',desc:'Simulados cronometrados com correção automática e análise detalhada do seu desempenho.'},
  {img:'/landing/card-gamificacao-v1.webp',title:'Gamificação Total',desc:'XP, níveis, streak, medalhas e ranking nacional para manter você motivado todos os dias.'},
  {img:'/landing/card-dashboard-v1.webp',title:'Dashboard Analítico',desc:'Gráficos de evolução, taxa de acerto, comparação com a nota de corte e identificação de pontos fracos.'},
  {img:'/landing/card-revisao-v1.webp',title:'Revisão Inteligente',desc:'Flashcards adaptativos e resumos otimizados para máxima retenção em menos tempo.'},
  {img:'/landing/card-radar-tigerjus-v1.webp',title:'Radar TigerJus',desc:'Veja os temas que mais caíram nas provas recentes da OAB, com base na incidência histórica.'},
]

// Rótulos de seção da landing: só texto (sem emojis), no padrão do skin.
const RE_EMOJI = /(?:[\uD83C-\uD83E][\uDC00-\uDFFF])|[\u2190-\u21FF\u2300-\u23FF\u2460-\u27BF\u2B00-\u2BFF\uFE0F\u200D]/g
function rotulo(s?: string | null) { return String(s || '').replace(RE_EMOJI, '').replace(/\s+/g, ' ').trim() }

// Headline do hero em linhas, igual ao frame final da animação: cada trecho entre **asteriscos** é uma linha dourada.
function HeadlineLinhas({ text }: { text: string }) {
  const partes = String(text).split(/\*\*(.+?)\*\*/g).map(t => t.trim()).filter(Boolean)
  const douradas = new Set(String(text).match(/\*\*(.+?)\*\*/g)?.map(t => t.slice(2, -2).trim()) || [])
  return <>{partes.map((t, i) => <Fragment key={i}>{i > 0 && ' '}<span className={douradas.has(t) ? 'lp-ouro' : undefined}>{t}</span></Fragment>)}</>
}

// Abertura v2 (5,5 s) — decidida ANTES do primeiro paint: 1ª visita (chave v2) e sem movimento reduzido.
// Injeta um <style> no <head> (não mexe em atributos do HTML → sem conflito de hidratação) com a capa
// (escura ou marfim, conforme o tema salvo) e a coreografia do próprio hero. Sem JS, tudo termina sozinho.
const CSS_ABERTURA = [
  '.lp-capa{display:block;animation:lpCapaFim .3s 5.2s ease forwards}',
  '.lp-banner{display:none}',
  '.lp-hero{z-index:95}',
  '.lp-hero .lp-hero-arte{animation:lpAbArte 1s .2s cubic-bezier(.2,.8,.2,1) both}',
  '.lp-hero .lp-hero-arte::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 35%,rgba(255,214,110,.38) 50%,transparent 65%);transform:translateX(-120%);animation:lpAbBrilho 1.1s .9s ease forwards}',
  '.lp-hero-txt>.lp-pill{animation:lpAbSobe .45s .7s ease both}',
  '.lp-pill-arte{animation:lpAbFade .45s .7s ease both}',
  '.lp-h1>span:nth-of-type(1){animation:lpAbLinha .45s .9s ease both}',
  '.lp-h1>span:nth-of-type(2){animation:lpAbLinha .45s 1.1s ease both}',
  '.lp-h1>span:nth-of-type(3){animation:lpAbLinha .45s 1.3s ease both}',
  '.lp-h1>span:nth-of-type(4){animation:lpAbLinha .45s 1.5s ease both}',
  '.lp-sub{animation:lpAbSobe .45s 1.75s ease both}',
  '.lp-ctas,.lp-desafio-nota{animation:lpAbSobe .45s 1.95s ease both}',
  '.lp-hero .lp-stats{animation:lpAbSobe .45s 1.95s ease both}',
  '@keyframes lpAbArte{from{opacity:0;transform:scale(1.04)}to{opacity:1;transform:none}}',
  '@keyframes lpAbBrilho{to{transform:translateX(120%)}}',
  '@keyframes lpAbSobe{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}',
  '@keyframes lpAbLinha{from{opacity:0;transform:translateY(18px);filter:blur(4px)}to{opacity:1;transform:none;filter:none}}',
  '@keyframes lpAbFade{from{opacity:0}to{opacity:1}}',
].join('')
const SCRIPT_CAPA = `(function(){try{if(localStorage.getItem('tigerjus-hero-anim-v2'))return;if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var claro=(localStorage.getItem('tj-user-theme')||'').trim()==='claro';var capa=claro?'.lp-capa{background:radial-gradient(circle at 20% 30%,rgba(201,147,10,.18) 0 2px,transparent 3px),radial-gradient(circle at 70% 60%,rgba(201,147,10,.14) 0 2px,transparent 3px),radial-gradient(ellipse 60% 45% at 50% 35%,rgba(201,147,10,.12),transparent 70%),#FAF6EE!important}':'';var s=document.createElement('style');s.id='lp-anim-on';s.textContent=${JSON.stringify(CSS_ABERTURA)}+capa;document.head.appendChild(s)}catch(e){}})()`


// Destaque por marcação: tudo entre **asteriscos** ganha o gradiente dourado premium.
// Ex.: "Estude como **um tigre.**" → "um tigre." em destaque.
function Hl({ text }: { text?: string | null }) {
  if (!text) return null
  const parts = String(text).split(/\*\*(.+?)\*\*/g)
  return <>{parts.map((p, i) => i % 2 === 1
    ? <span key={i} style={{ background: 'linear-gradient(135deg,var(--gold-light) 0%,var(--gold) 50%,var(--orange) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{p}</span>
    : <span key={i}>{p}</span>)}</>
}

export default function Inicio({ dias }: { dias: number | null }) {
  const router = useRouter()
  const { settings } = useAppSettings()
  const [menuOpen, setMenuOpen] = useState(false)

  // Aberto pelo ícone da tela inicial (app instalado): quem já está logado vai direto
  // para a plataforma; quem não está, direto para o login. No navegador comum nada muda.
  useEffect(() => {
    const instalado = typeof window !== 'undefined' &&
      (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true)
    if (!instalado) return
    supabase.auth.getSession().then(({ data }) => {
      router.replace(data.session ? '/plataforma' : '/login')
    }).catch(() => {})
  }, [router])

  // (depoimentos retirados da página pública na auditoria de 15/12/2026 — sem busca na tabela)
  // Reta final: a contagem vem pronta do servidor e se acerta no aparelho; depois da prova, a abertura volta à de sempre.
  const [faltam, setFaltam] = useState(dias)
  useEffect(() => setFaltam(diasParaProva()), [])
  const mapa = settings as unknown as Record<string, unknown>
  const entrada = precoVigente(tabelaDeMapa(mapa), 'start')
  const reta = faltam !== null
  const selo = reta ? seloProva(faltam) : '1ª FASE DA OAB • QUESTÕES E SIMULADOS'
  const aPartir = entrada ? ` Planos a partir de R$\u00a0${brl(entrada)} por mês.` : ''

  const navItems = [
    { label:'Plataforma', action: () => { document.getElementById('plataforma')?.scrollIntoView({behavior:'smooth'}); setMenuOpen(false) } },
    { label:'Disciplinas', action: () => { router.push('/login'); setMenuOpen(false) } },
    { label:'Simulados',   action: () => { router.push('/login'); setMenuOpen(false) } },
    { label:'Planos',      action: () => { document.getElementById('planos')?.scrollIntoView({behavior:'smooth'}); setMenuOpen(false) } },
  ]

  const sociais = [
    { url: settings.instagram_url, iconUrl: settings.instagram_icon_url, icon: '📸', label: 'Instagram', color: 'rgba(212,168,67,0.15)' },
    { url: settings.whatsapp_url,  iconUrl: settings.whatsapp_icon_url,  icon: '💬', label: 'WhatsApp',  color: 'rgba(37,211,102,0.15)' },
    { url: settings.youtube_url,   iconUrl: settings.youtube_icon_url,   icon: '▶️', label: 'YouTube',   color: 'rgba(248,113,113,0.15)' },
    { url: settings.tiktok_url,    iconUrl: settings.tiktok_icon_url,    icon: '🎵', label: 'TikTok',    color: 'rgba(255,255,255,0.10)' },
    { url: settings.telegram_url,  iconUrl: settings.telegram_icon_url,  icon: '✈️', label: 'Telegram',  color: 'rgba(96,165,250,0.15)' },
  ].filter(s => s.url)

  return (
    <div className="lp">
      <TemaClaroPublico />
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_CAPA }} />
      <div className="lp-capa" aria-hidden="true" />

      {/* NAVBAR */}
      <nav className="lp-nav">
        <div className="lp-nav-in">
          <Link href="/" className="lp-marca" aria-label="TigerJus — início">
            {settings.logo_url
              ? <img src={settings.logo_url} alt="" width={34} height={34} />
              : <span className="lp-marca-t">T</span>}
            <span>{settings.site_name || 'TIGERJUS'}</span>
          </Link>
          <div className="lp-nav-links">
            {navItems.map(item => <button key={item.label} onClick={item.action}>{item.label}</button>)}
          </div>
          <div className="lp-nav-acoes">
            <Link href="/login" className="lp-entrar">Entrar</Link>
            <Link href="/login?modo=cadastro" className="lp-btn lp-btn-linha lp-btn-sm">COMEÇAR GRÁTIS</Link>
          </div>
          <button className="lp-burger" aria-label="Abrir menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(o => !o)}>
            <span style={{ transform: menuOpen ? 'translateY(7px) rotate(45deg)' : 'none' }} />
            <span style={{ opacity: menuOpen ? 0 : 1 }} />
            <span style={{ transform: menuOpen ? 'translateY(-7px) rotate(-45deg)' : 'none' }} />
          </button>
        </div>
      </nav>

      {/* MENU MOBILE */}
      {menuOpen && (
        <div className="lp-menu">
          {navItems.map(item => <button key={item.label} onClick={item.action}>{item.label}</button>)}
          <div className="lp-menu-acoes">
            <Link href="/login" onClick={() => setMenuOpen(false)} className="lp-btn lp-btn-linha">ENTRAR</Link>
            <Link href="/login?modo=cadastro" onClick={() => setMenuOpen(false)} className="lp-btn lp-btn-ouro">{settings.hero_cta_primary || 'COMEÇAR AGORA'}</Link>
            <InstalarApp variante="botao" />
          </div>
        </div>
      )}

      {/* BANNER DO TOPO — desligado nesta edição. Quando for ligado, fica oculto durante a abertura
          (html[data-hero-anim="1"]) e entra com fade depois que ela termina ou é pulada. */}
      {BANNER_PROMOCIONAL_NESTA_EDICAO && <div className="lp-banner"><LandingTopBanner /></div>}

      {/* HERO — mesmo enquadramento do frame final da animação */}
      <section className="lp-hero">
        <HeroAnimacao />
        <div className="lp-hero-in">
          <div className="lp-hero-txt">
            <div className={`lp-pill${reta ? ' prova' : ''}`}><i />{selo}</div>
            <h1 className="lp-h1"><HeadlineLinhas text={reta ? 'Reta final da OAB. **Treine com questões reais.**' : settings.hero_headline || 'Estude como **um tigre.** Treine como **um mestre.**'} /></h1>
            <p className="lp-sub">{reta
              ? `Para quem faz a 1ª fase em ${PROVA_BR}: questões da FGV comentadas com a lei e simulados.${aPartir}`
              : `Para quem estuda para a 1ª fase: questões da FGV comentadas com a lei e simulados.${aPartir}`}</p>
            <div className="lp-ctas">
              <Link href="/trilha" className="lp-btn lp-btn-ouro">TREINAR GRÁTIS AGORA <span aria-hidden="true">›</span></Link>
            </div>
            <p className="lp-desafio-nota">5 questões reais, com a explicação na hora. <Link href="/login?modo=cadastro">Criar conta grátis</Link> <span aria-hidden="true">·</span> <a href="#planos">Ver planos</a></p>
          </div>
          <div className="lp-hero-arte">
            <img src="/landing/tigre-hero-v1.webp" alt="Tigre dourado do TigerJus em escudo hexagonal" width={960} height={960} loading="eager" fetchPriority="high" decoding="async" />
            <div className={`lp-pill lp-pill-arte${reta ? ' prova' : ''}`}><i />{selo}</div>
          </div>
        <ul className="lp-stats lp-stats-3">
          {['Feito para quem estuda para a OAB', 'Estudo com método e constância', 'Um dia de treino de cada vez'].map((t, i) => <li key={i}><b>{t}</b></li>)}
        </ul>
        </div>
      </section>

      {/* FEATURES */}
      <section id="plataforma" className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />{rotulo(settings.features_tag) || 'A PLATAFORMA'}</div>
          <h2 className="lp-h2"><Hl text={settings.features_title || 'Tudo que você precisa para **estudar melhor.**'} /></h2>
          <p className="lp-lead">{settings.features_subtitle || 'Uma experiência completa que combina tecnologia, disciplina e performance jurídica.'}</p>
          <div className="lp-cards">
            {FEATURES.map(f => (
              <article key={f.title} className="lp-card">
                <img src={f.img} alt="" aria-hidden="true" width={72} height={72} loading="lazy" className="lp-card-ico" />
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* JORNADA (como funciona) */}
      <section id="jornada" className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />{rotulo(settings.como_funciona_tag) || 'COMO FUNCIONA'}</div>
          <h2 className="lp-h2"><Hl text={settings.como_funciona_title || 'Sua jornada no **TigerJus.**'} /></h2>
          <div className="lp-jornada">
            {[
              {n:'01',t:settings.passo_1_titulo||'Crie sua conta',d:settings.passo_1_desc||'Cadastro em 30 segundos. Sem cartão. Começa grátis.'},
              {n:'02',t:settings.passo_2_titulo||'Escolha seu foco',d:settings.passo_2_desc||'Disciplinas, questões comentadas e simulados no estilo OAB.'},
              {n:'03',t:settings.passo_3_titulo||'Estude com IA',d:`Questões, resumos e flashcards. ${IA_SO_ELITE}.`},
              {n:'04',t:settings.passo_4_titulo||'Chegue mais preparado',d:settings.passo_4_desc||'Suba de nível, acompanhe o ranking e veja onde treinar mais.'},
            ].map((p, i) => (
              <div key={p.n} className={`lp-passo${i === 3 ? ' final' : ''}`}>
                <div className="lp-hex"><span>{p.n}</span></div>
                <small>PASSO {i + 1}</small>
                <strong>{p.t}</strong>
                <p>{p.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PLANOS */}
      <Planos />

      {/* COMO O TIGERJUS AJUDA (substitui os depoimentos até haver depoimentos reais, autorizados e verificáveis) */}
      <section className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />COMO O TIGERJUS AJUDA</div>
          <h2 className="lp-h2">Como o TigerJus ajuda você <span className="lp-ouro-in">a estudar.</span></h2>
          <div className="lp-ajuda">
            {[
              { img: '/icones3d/livro.webp', t: 'Questões comentadas', d: 'Questões de provas anteriores da OAB com o gabarito oficial e comentário que aponta o fundamento na lei.' },
              { img: '/landing/card-simulados-v1.webp', t: 'Simulados no estilo da prova', d: 'Simulados cronometrados no formato da 1ª fase, com correção na hora e desempenho por disciplina.' },
              { img: '/landing/card-ia-juridica-v1.webp', t: 'IA com fonte oficial (só no Elite)', d: 'Exclusivo do plano Elite: o Tutor IA consulta a Lei Seca e o acervo do TigerJus e indica o dispositivo citado, com link oficial. Conteúdo educativo: confira sempre o texto oficial.' },
            ].map(b => (
              <article key={b.t} className="lp-card lp-ajuda-card">
                <img src={b.img} alt="" aria-hidden="true" width={72} height={72} loading="lazy" className="lp-card-ico" />
                <h3>{b.t}</h3>
                <p>{b.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="lp-sec lp-sec-final">
        <div className="lp-in">
          <div className="lp-final">
            <div className="lp-final-txt">
              <h2 className="lp-h2"><Hl text={settings.final_cta_title || 'Pronto para pensar como um **Tigre?**'} /></h2>
              <p className="lp-lead"><Hl text={settings.final_cta_subtitle || 'Junte-se aos estudantes que utilizam o TigerJus'} /></p>
              <Link href="/login?modo=cadastro" className="lp-btn lp-btn-ouro">{settings.final_cta_button || 'COMEÇAR AGORA'}</Link>
              <small>{comConfianca(settings.final_cta_footer || 'Cancele quando quiser')} · <Link href="/assinatura" className="pub-link">Ver regras</Link></small>
            </div>
            <div className="lp-final-arte"><img src="/landing/tigre-hero-v1.webp" alt="" aria-hidden="true" width={960} height={960} loading="lazy" /></div>
          </div>
        </div>
      </section>

      {/* INSTALAR O APP */}
      <section id="app" className="lp-instalar">
        <div className="lp-in"><InstalarApp variante="card" /></div>
      </section>

      {/* RODAPÉ — identificação legal e links das páginas públicas */}
      <RodapePublico
        topo={
          <div className="lp-rodape-topo">
            <div className="lp-rodape-marca">
              <span className="lp-rodape-nome">{settings.site_name || 'TIGERJUS'}</span>
              <span className="lp-rodape-frase">“{settings.hero_quote || 'Não basta estudar Direito. É preciso pensar como um Tigre.'}”</span>
            </div>
            {sociais.length > 0 && (
              <div className="lp-sociais">
                {sociais.map(s => (
                  <a key={s.label} href={s.url} target="_blank" rel="noopener noreferrer" title={s.label} aria-label={s.label}>
                    {s.iconUrl ? <img src={s.iconUrl} alt="" width={22} height={22} /> : <span>{s.label.charAt(0)}</span>}
                  </a>
                ))}
              </div>
            )}
            {/* link comum (recarrega a página): não depende do cache de navegação do Next, que podia guardar um 404 */}
            <a href="/app" className="lp-rodape-app">Instalar o app</a>
          </div>
        }
      />
    </div>
  )
}
