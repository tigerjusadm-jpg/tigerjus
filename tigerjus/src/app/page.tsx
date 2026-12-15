'use client'
import Link from 'next/link'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { supabase } from '@/lib/supabase'
import LandingTopBanner from '@/components/LandingTopBanner'
import HeroAnimacao from '@/components/tigre/HeroAnimacao'
import InstalarApp from '@/components/tigre/InstalarApp'

const PLANS = [
  { id:'free', name:'Tiger Generosidade', price:'0', period:'Grátis', color:'var(--text-muted)', features:[{ok:true,txt:'15 questões por dia'},{ok:true,txt:'5 perguntas/dia com a IA TigerJus'},{ok:true,txt:'Mini-simulados + pergunta do dia'},{ok:true,txt:'Ranking, pontos e sequência diária'},{ok:false,txt:'Simulados completos'},{ok:false,txt:'Resumos e Índice Remissivo'}] },
  { id:'start', name:'Tiger Start', price:'4,99', period:'/mês', color:'var(--success)', features:[{ok:true,txt:'50 questões por dia'},{ok:true,txt:'20 perguntas/dia com a IA TigerJus'},{ok:true,txt:'Simulados completos no estilo OAB'},{ok:true,txt:'Flashcards de revisão'},{ok:true,txt:'Resumos rápidos (prévia da Lei Seca)'},{ok:false,txt:'Índice, PDF e Radar'}] },
  { id:'pro', name:'Tiger Pro', price:'9,99', period:'/mês', badge:'MAIS POPULAR', featured:true, color:'var(--gold)', features:[{ok:true,txt:'Questões ilimitadas — todos os modos'},{ok:true,txt:'40 perguntas/dia com a IA TigerJus'},{ok:true,txt:'Resumos completos por disciplina'},{ok:true,txt:'Índice Remissivo — ache temas em segundos'},{ok:true,txt:'Exportar PDF + flashcards avançados'},{ok:false,txt:'Radar TigerJus'}] },
  { id:'elite', name:'Tiger Elite', price:'24,99', period:'/mês', badge:'TOP', elite:true, color:'var(--orange)', features:[{ok:true,txt:'Tudo do Pro, sem limites'},{ok:true,txt:'80 perguntas/dia com a IA (o dobro do Pro)'},{ok:true,txt:'Radar TigerJus — temas que mais caem'},{ok:true,txt:'Lei Seca de memorização (exclusivo)'},{ok:true,txt:'Resumos completos + Índice + PDF'},{ok:true,txt:'Mini-simulados e flashcards ilimitados'}] },
]

const FEATURES = [
  {img:'/landing/card-ia-juridica-v1.webp',title:'IA Jurídica Avançada',desc:'Tutor inteligente que explica artigos, resolve dúvidas e sugere revisão personalizada 24/7.'},
  {img:'/landing/card-simulados-v1.webp',title:'Simulados OAB',desc:'Simulados cronometrados com correção automática e análise detalhada do seu desempenho.'},
  {img:'/landing/card-gamificacao-v1.webp',title:'Gamificação Total',desc:'XP, níveis, streak, medalhas e ranking nacional para manter você motivado todos os dias.'},
  {img:'/landing/card-dashboard-v1.webp',title:'Dashboard Analítico',desc:'Gráficos de evolução, taxa de acerto, estimativa de aprovação e identificação de pontos fracos.'},
  {img:'/landing/card-revisao-v1.webp',title:'Revisão Inteligente',desc:'Flashcards adaptativos e resumos otimizados para máxima retenção em menos tempo.'},
  {img:'/landing/card-radar-tigerjus-v1.webp',title:'Radar TigerJus',desc:'Saiba quais temas têm maior probabilidade de cair na próxima prova da OAB.'},
]

// Rótulos de seção da landing: só texto (sem emojis), no padrão do skin.
const RE_EMOJI = /(?:[\uD83C-\uD83E][\uDC00-\uDFFF])|[\u2190-\u21FF\u2300-\u23FF\u2460-\u27BF\u2B00-\u2BFF\uFE0F\u200D]/g
function rotulo(s?: string | null) { return String(s || '').replace(RE_EMOJI, '').replace(/\s+/g, ' ').trim() }

// Headline do hero em linhas, igual ao frame final da animação: cada trecho entre **asteriscos** é uma linha dourada.
function HeadlineLinhas({ text }: { text: string }) {
  const partes = String(text).split(/\*\*(.+?)\*\*/g).map(t => t.trim()).filter(Boolean)
  const douradas = new Set(String(text).match(/\*\*(.+?)\*\*/g)?.map(t => t.slice(2, -2).trim()) || [])
  return <>{partes.map((t, i) => <span key={i} className={douradas.has(t) ? 'lp-ouro' : undefined}>{t}</span>)}</>
}

// Decide ANTES do primeiro paint se a abertura vai tocar (1ª visita, sem movimento reduzido, sem economia de dados/2G).
// Assim a capa preta cobre a página desde o início e a landing nunca pisca antes do vídeo.
// (Injeta um <style> no <head> em vez de mexer em atributos do HTML — evita conflito de hidratação.)
const SCRIPT_CAPA = `(function(){try{if(localStorage.getItem('tigerjus-hero-anim-v1'))return;if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var c=navigator.connection;if(c&&(c.saveData||/2g/.test(c.effectiveType||'')))return;var s=document.createElement('style');s.id='lp-anim-on';s.textContent='.lp-capa{display:block;animation:lpCapaFim .3s 3.9s ease forwards}.lp-banner{display:none}';document.head.appendChild(s)}catch(e){}})()`


// Converte "4,99" → preço anual com desconto opcional. Ex.: ("4,99", 20) → "47,90"
function precoAnual(priceStr: string, descontoPct: number = 0): string {
  const num = parseFloat(priceStr.replace(',', '.'))
  if (isNaN(num)) return priceStr
  const cheio = num * 12
  const final = cheio * (1 - (descontoPct || 0) / 100)
  return (Math.round(final * 100) / 100).toFixed(2).replace('.', ',')
}

// Destaque por marcação: tudo entre **asteriscos** ganha o gradiente dourado premium.
// Ex.: "Tigres que já **foram aprovados.**" → "foram aprovados." em destaque.
function Hl({ text }: { text?: string | null }) {
  if (!text) return null
  const parts = String(text).split(/\*\*(.+?)\*\*/g)
  return <>{parts.map((p, i) => i % 2 === 1
    ? <span key={i} style={{ background: 'linear-gradient(135deg,var(--gold-light) 0%,var(--gold) 50%,var(--orange) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>{p}</span>
    : <span key={i}>{p}</span>)}</>
}

function UpgradeModal({ onClose }: { onClose: () => void }) {
  const { settings } = useAppSettings()
  const [ciclo, setCiclo] = useState<'mensal'|'anual'>('mensal')
  const ehAnual = ciclo === 'anual'
  const descPct = settings.desconto_anual_ativo ? (settings.desconto_anual_percent || 0) : 0

  return (
    <div style={{position:'fixed',inset:0,zIndex:300,background:'rgba(0,0,0,0.95)',backdropFilter:'blur(10px)',display:'flex',alignItems:'center',justifyContent:'center',padding:20,overflowY:'auto'}}>
      <div style={{width:'100%',maxWidth:1100,position:'relative'}}>
        <button onClick={onClose} style={{position:'absolute',top:-40,right:0,background:'none',border:'none',color:'#888',fontSize:24,cursor:'pointer'}}>✕</button>
        <div style={{textAlign:'center',marginBottom:32}}>
          <h2 style={{fontFamily:'var(--font-display)',fontSize:36,fontWeight:900,marginBottom:8}}>Escolha seu <span style={{color:'var(--gold)'}}>plano</span></h2>
          <p style={{color:'var(--text-muted)',marginBottom:18}}>Desbloqueie todo o potencial do TigerJus</p>
          {/* Toggle Mensal/Anual */}
          <div style={{display:'inline-flex',background:'rgba(255,255,255,0.05)',border:'1px solid rgba(255,255,255,0.1)',borderRadius:100,padding:4,gap:4}}>
            <button onClick={()=>setCiclo('mensal')} style={{padding:'8px 24px',borderRadius:100,border:'none',cursor:'pointer',fontFamily:'var(--font-body)',fontSize:13,fontWeight:700,background:!ehAnual?'linear-gradient(135deg,var(--gold),var(--orange))':'transparent',color:!ehAnual?'#000':'var(--text-muted)',transition:'all 0.2s'}}>Mensal</button>
            <button onClick={()=>setCiclo('anual')} style={{padding:'8px 24px',borderRadius:100,border:'none',cursor:'pointer',fontFamily:'var(--font-body)',fontSize:13,fontWeight:700,background:ehAnual?'linear-gradient(135deg,var(--gold),var(--orange))':'transparent',color:ehAnual?'#000':'var(--text-muted)',transition:'all 0.2s'}}>Anual</button>
          </div>
          {ehAnual && <p style={{color:'var(--success)',fontSize:12,marginTop:10}}>💎 Pague uma vez · 12 meses de acesso completo</p>}
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:16}}>
          {PLANS.filter(p => p.id !== 'free').map(plan=>(
            <div key={plan.id} style={{background:(plan as any).featured?'linear-gradient(160deg,rgba(212,168,67,0.1),var(--gray))':'var(--gray)',border:(plan as any).featured?'1px solid var(--gold)':'1px solid rgba(255,255,255,0.08)',borderRadius:16,padding:24,position:'relative'}}>
              {(plan as any).badge&&<div style={{position:'absolute',top:16,right:16,background:'linear-gradient(135deg,var(--gold),var(--orange))',color:'var(--deep-black)',fontSize:9,fontWeight:900,letterSpacing:'1.5px',padding:'4px 10px',borderRadius:100}}>{(plan as any).badge}</div>}
              <div style={{fontSize:10,fontWeight:700,letterSpacing:'2.5px',textTransform:'uppercase',color:'var(--text-muted)',marginBottom:8}}>{plan.name}</div>
              <div style={{fontFamily:'var(--font-display)',fontSize:40,fontWeight:900,color:plan.color,marginBottom:4}}>
                <sup style={{fontSize:16,color:'var(--text-muted)',verticalAlign:'super'}}>R$</sup>
                {ehAnual ? precoAnual(plan.price, descPct) : plan.price}
              </div>
              <div style={{fontSize:12,color:'var(--text-muted)',marginBottom: ehAnual ? 4 : 20}}>{ehAnual ? '/ano' : plan.period}</div>
              {ehAnual && <div style={{fontSize:11,color:'var(--success)',marginBottom:16}}>{descPct>0 ? `−${descPct}% OFF · pagamento único` : 'Pagamento único · 12 meses'}</div>}
              <ul style={{listStyle:'none',display:'flex',flexDirection:'column',gap:8,marginBottom:20}}>
                {plan.features.map((f,i)=>(
                  <li key={i} style={{display:'flex',alignItems:'flex-start',gap:8,fontSize:12,color:f.ok?'var(--white)':'var(--text-muted)'}}>
                    <span style={{color:f.ok?'var(--success)':'var(--text-dim)',flexShrink:0}}>{f.ok?'✓':'✕'}</span>{f.txt}
                  </li>
                ))}
              </ul>
              <Link href={`/checkout?plan=${plan.id}&ciclo=${ciclo}`} className={(plan as any).featured?'btn-primary':'btn-secondary'} style={{display:'block',textAlign:'center',textDecoration:'none',padding:'12px',fontSize:13}} onClick={onClose}>
                {(plan as any).featured?'ASSINAR AGORA':'ASSINAR'}
              </Link>
            </div>
          ))}
        </div>
        <div style={{textAlign:'center',marginTop:20,fontSize:13,color:'var(--text-muted)'}}>
          💳 PIX · 🔒 Pagamento seguro · Cancele quando quiser
        </div>
      </div>
    </div>
  )
}

export default function HomePage() {
  const router = useRouter()
  const { settings } = useAppSettings()
  const [showUpgrade, setShowUpgrade] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [ciclo, setCiclo] = useState<'mensal'|'anual'>('mensal')
  const [depoAprovados, setDepoAprovados] = useState<{ nome: string; papel: string; texto: string }[]>([])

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

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { data } = await supabase
          .from('depoimentos')
          .select('nome,papel,texto')
          .eq('status', 'aprovado')
          .order('created_at', { ascending: false })
          .limit(12)
        if (vivo && data) setDepoAprovados(data)
      } catch { /* tabela ainda pode não existir — usa os do CMS */ }
    })()
    return () => { vivo = false }
  }, [])
  const ehAnual = ciclo === 'anual'
  const descPct = settings.desconto_anual_ativo ? (settings.desconto_anual_percent || 0) : 0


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
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_CAPA }} />
      <div className="lp-capa" aria-hidden="true" />
      {showUpgrade && <UpgradeModal onClose={() => setShowUpgrade(false)} />}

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
            <Link href="/login?modo=cadastro" className="lp-btn lp-btn-ouro lp-btn-sm">COMEÇAR GRÁTIS</Link>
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
      <div className="lp-banner"><LandingTopBanner /></div>

      {/* HERO — mesmo enquadramento do frame final da animação */}
      <section className="lp-hero">
        <HeroAnimacao />
        <div className="lp-hero-in">
          <div className="lp-hero-txt">
            <div className="lp-pill"><i />{rotulo(settings.hero_badge) || '1ª FASE DA OAB • IA + GAMIFICAÇÃO'}</div>
            <h1 className="lp-h1"><HeadlineLinhas text={settings.hero_headline || 'Estude como **um tigre.** Aprove como **um mestre.**'} /></h1>
            <p className="lp-sub">{settings.hero_subtitle || 'Questões, simulados e XP a cada acerto — até o nível Mestre TigerJus.'}</p>
            <div className="lp-ctas">
              <Link href="/login?modo=cadastro" className="lp-btn lp-btn-ouro">{rotulo(settings.hero_cta_primary) || 'COMEÇAR AGORA'} <span aria-hidden="true">›</span></Link>
              <a href="#planos" className="lp-btn lp-btn-linha">{settings.hero_cta_secondary || 'VER PLANOS'}</a>
            </div>
          </div>
          <div className="lp-hero-arte">
            <img src="/landing/tigre-hero-v1.webp" alt="Tigre dourado do TigerJus em escudo hexagonal" width={960} height={960} loading="eager" fetchPriority="high" decoding="async" />
            <div className="lp-pill lp-pill-arte"><i />{rotulo(settings.hero_badge) || '1ª FASE DA OAB • IA + GAMIFICAÇÃO'}</div>
          </div>
        <ul className="lp-stats">
          {[
            [settings.stat_1_num || '12.400+', settings.stat_1_label || 'Estudantes Ativos'],
            [settings.stat_2_num || '97%', settings.stat_2_label || 'Satisfação'],
            [settings.stat_3_num || '3.200+', settings.stat_3_label || 'Aprovados OAB'],
            [settings.stat_4_num || '17', settings.stat_4_label || 'Disciplinas'],
          ].map(([n, l], i) => <li key={i}><b>{n}</b><span>{l}</span></li>)}
        </ul>
        </div>
      </section>

      {/* FEATURES */}
      <section id="plataforma" className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />{rotulo(settings.features_tag) || 'A PLATAFORMA'}</div>
          <h2 className="lp-h2"><Hl text={settings.features_title || 'Tudo que você precisa para **ser aprovado.**'} /></h2>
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
              {n:'03',t:settings.passo_3_titulo||'Estude com IA',d:settings.passo_3_desc||'Quizzes, resumos, flashcards e tutor jurídico integrado.'},
              {n:'04',t:settings.passo_4_titulo||'Seja aprovado',d:settings.passo_4_desc||'Suba de nível, domine o ranking e conquiste sua aprovação.'},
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
      <section id="planos" className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />PLANOS PARA CADA RITMO</div>
          <h2 className="lp-h2">Invista no seu <span className="lp-ouro-in">futuro jurídico.</span></h2>
          <div className="lp-ciclo">
            <div role="group" aria-label="Ciclo de cobrança">
              <button className={!ehAnual ? 'on' : ''} onClick={() => setCiclo('mensal')}>Mensal</button>
              <button className={ehAnual ? 'on' : ''} onClick={() => setCiclo('anual')}>Anual</button>
            </div>
            {ehAnual && <span className="lp-ciclo-nota">Pagamento único · 12 meses de acesso completo</span>}
          </div>
          <div className="lp-planos">
            {PLANS.map(plan => {
              const destaque = !!(plan as any).featured
              return (
                <div key={plan.id} className={`lp-plano${destaque ? ' destaque' : ''}`}>
                  {(plan as any).badge && <div className="lp-plano-selo">{(plan as any).badge}</div>}
                  <div className="lp-plano-nome">{plan.name}</div>
                  <div className="lp-plano-preco"><small>R$</small>{plan.id === 'free' ? plan.price : (ehAnual ? precoAnual(plan.price, descPct) : plan.price)}</div>
                  <div className="lp-plano-per">{plan.id === 'free' ? plan.period : (ehAnual ? '/ano' : plan.period)}</div>
                  {ehAnual && plan.id !== 'free' && <div className="lp-plano-anual">{descPct > 0 ? `−${descPct}% OFF · pagamento único · 12 meses` : 'Pagamento único · 12 meses'}</div>}
                  <ul>
                    {plan.features.map((f, i) => <li key={i} className={f.ok ? '' : 'nao'}><span aria-hidden="true">{f.ok ? '✓' : '✕'}</span>{f.txt}</li>)}
                  </ul>
                  {plan.id === 'free'
                    ? <Link href="/login?modo=cadastro" className="lp-btn lp-btn-linha">ESCOLHER GRÁTIS</Link>
                    : <Link href={`/checkout?plan=${plan.id}&ciclo=${ciclo}`} className={`lp-btn ${destaque ? 'lp-btn-ouro' : 'lp-btn-linha'}`}>{destaque ? 'ASSINAR AGORA' : 'ASSINAR'}</Link>}
                </div>
              )
            })}
          </div>
          <p className="lp-planos-nota">PIX instantâneo · Acesso liberado automaticamente · Cancele quando quiser</p>
        </div>
      </section>

      {/* DEPOIMENTOS */}
      <section className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />{rotulo(settings.depoimentos_tag) || 'DEPOIMENTOS'}</div>
          <h2 className="lp-h2"><Hl text={settings.depoimentos_title || 'Tigres que já **foram aprovados.**'} /></h2>
          <div className="lp-depos">
            {(depoAprovados.length > 0
              ? depoAprovados.map(d => ({ n: d.nome, r: d.papel, t: d.texto }))
              : [
              {n:settings.depo_1_nome||'Fernanda O.',r:settings.depo_1_papel||'Aprovada OAB 1ª Fase',t:settings.depo_1_texto||'A IA jurídica me salvou nas dúvidas de madrugada. Estudei 3 meses e fui aprovada. O TigerJus é diferente de tudo que usei.'},
              {n:settings.depo_2_nome||'Gabriel M.',r:settings.depo_2_papel||'Aprovado OAB',t:settings.depo_2_texto||'O sistema de ranking me fez estudar mais do que qualquer cursinho. A competição saudável com outros alunos é viciante.'},
              {n:settings.depo_3_nome||'Isabela R.',r:settings.depo_3_papel||'Estudante 5º ano',t:settings.depo_3_texto||'Os simulados são idênticos à OAB real. Minha taxa de acerto foi de 52% para 78% em apenas 6 semanas de uso.'},
            ]).map((t, i) => (
              <figure key={i} className="lp-depo">
                <div className="lp-estrelas" aria-label="5 estrelas">★★★★★</div>
                <blockquote>“{t.t}”</blockquote>
                <figcaption><span className="lp-depo-ini" aria-hidden="true">{(t.n || '?').trim().charAt(0).toUpperCase()}</span><span><b>{t.n}</b><small>{t.r}</small></span></figcaption>
              </figure>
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
              <p className="lp-lead"><Hl text={settings.final_cta_subtitle || 'Mais de 12.400 estudantes já estão evoluindo. Comece grátis e sinta a diferença.'} /></p>
              <Link href="/login?modo=cadastro" className="lp-btn lp-btn-ouro">{settings.final_cta_button || 'COMEÇAR AGORA'}</Link>
              <small>{settings.final_cta_footer || 'Sem cartão de crédito · Acesso imediato · 3 dias grátis'}</small>
            </div>
            <div className="lp-final-arte"><img src="/landing/tigre-hero-v1.webp" alt="" aria-hidden="true" width={960} height={960} loading="lazy" /></div>
          </div>
        </div>
      </section>

      {/* INSTALAR O APP */}
      <section id="app" className="lp-instalar">
        <div className="lp-in"><InstalarApp variante="card" /></div>
      </section>

      {/* RODAPÉ */}
      <footer className="lp-rodape">
        <div className="lp-in lp-rodape-in">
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
          <div className="lp-rodape-links">
            <span>{settings.footer_copyright || '© 2025 TigerJus'}</span>
            <Link href="/privacidade">Privacidade</Link>
            <Link href="/termos">Termos</Link>
            <Link href="/app" className="lp-rodape-app">Instalar o app</Link>
            {settings.email_suporte
              ? <a href={`mailto:${settings.email_suporte}`}>{settings.email_suporte}</a>
              : <a href="mailto:contato@tigerjus.com.br">contato@tigerjus.com.br</a>}
          </div>
        </div>
      </footer>
    </div>
  )
}
