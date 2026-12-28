'use client'
import { ComLinkCancelamento } from '@/components/publico/RodapePublico'
import { rastrear } from '@/lib/jornada'
import { useState, useEffect, useRef, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { brl, emLancamento, precoAnual, precoVigente, tabelaDeMapa } from '@/lib/precos'
import PrecoLancamento, { SeloLancamento } from '@/components/PrecoLancamento'

const PLANS: Record<string, any> = {
  start: { name:'Tiger Start', color:'var(--success)', features:['50 questões por dia','Simulados completos no estilo OAB','Flashcards + resumos rápidos'] },
  pro:   { name:'Tiger Pro', color:'var(--gold)',    features:['100 questões por dia — todos os modos','Resumos completos + Índice Remissivo','Exportar PDF + flashcards avançados'] },
  elite: { name:'Tiger Elite',color:'var(--orange)', features:['Questões sem limite','Tudo do Pro','IA TIGER exclusiva','Radar OAB + Lei Seca de memorização','Mini-simulados e flashcards de todas as disciplinas'] },
}

function CheckoutContent() {
  const params = useSearchParams()
  const router = useRouter()
  const { settings } = useAppSettings()
  const planId = params.get('plan') || 'pro'
  const ciclo = params.get('ciclo') === 'anual' ? 'anual' : 'mensal'
  const ehAnual = ciclo === 'anual'
  const plan = PLANS[planId] || PLANS['pro']

  // Quem veio da tabela pública (novo=1) e não é conhecido neste aparelho cria a conta aqui mesmo, junto do Pix.
  const [semConta, setSemConta] = useState(false)
  const [conta, setConta] = useState({ nome: '', email: '', senha: '', aceito: false })
  const [contaErro, setContaErro] = useState('')
  const [jaExiste, setJaExiste] = useState(false)
  const [mostrarFaltas, setMostrarFaltas] = useState(false)

  // Destino de volta após login, preservando plano e ciclo escolhidos.
  const irParaLogin = (forcar?: 'login' | 'cadastro') => {
    const back = `/checkout?plan=${planId}&ciclo=${ciclo}`
    // Quem veio da tabela pública de planos (novo=1) e não tem sessão cai direto em "Criar conta".
    // Quem já marcou "lembrar meu email" neste aparelho é aluno: continua no login.
    let conhecido = false
    try { conhecido = localStorage.getItem('tigerjus_lembrar') === 'true' } catch {}
    const modo = forcar === 'cadastro' || (!forcar && params.get('novo') && !conhecido) ? '&modo=cadastro' : ''
    router.replace(`/login?redirect=${encodeURIComponent(back)}${modo}`)
  }

  // Valor exibido conforme o ciclo = o mesmo que o servidor cobra (lib/precos.ts):
  // preço vigente (lançamento, se ligado) · anual = 12x com o desconto anual (Pix único).
  const [descontoPercent, setDescontoPercent] = useState(0)
  const tabela = tabelaDeMapa(settings as unknown as Record<string, unknown>)
  const planoChave = PLANS[planId] ? planId : 'pro'
  const mensalVigente = precoVigente(tabela, planoChave) ?? 0
  const lancamento = emLancamento(tabela, planoChave)

  const temDesconto = ehAnual && descontoPercent > 0
  const precoExibido = brl(ehAnual ? precoAnual(mensalVigente, descontoPercent) : mensalVigente)
  const sufixoCiclo = ehAnual ? '/ano' : '/mês'
  // Opção A (Jomar, 15/12/2026): sem renovação automática — vale pelo período pago.
  const labelCiclo = ehAnual ? 'Plano anual · 12 meses de acesso · Sem renovação automática · Cancele quando quiser' : 'Plano mensal · 30 dias de acesso · Sem renovação automática · Cancele quando quiser'

  const [tab, setTab] = useState<'pix'|'card'>('pix')
  const [pixData, setPixData] = useState<any>(null)
  const [pixDone, setPixDone] = useState(false)
  const [card, setCard] = useState({ number:'', name:'', expiry:'', cvv:'' })
  const [cardLoading, setCardLoading] = useState(false)
  const [cardDone, setCardDone] = useState(false)
  const [loading, setLoading] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [authChecked, setAuthChecked] = useState(false)
  const [copied, setCopied] = useState(false)

  // ── WhatsApp: canal de suporte/avisos da assinatura (salvo em profiles) ──
  const [whats, setWhats] = useState('')
  const [whatsErro, setWhatsErro] = useState('')

  // ── CONTA: nenhum pagamento sai sem conta. Sem sessão, ou cria aqui (visitante novo) ou vai para o login ──
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        let conhecido = false
        try { conhecido = localStorage.getItem('tigerjus_lembrar') === 'true' } catch {}
        if (!params.get('novo') || conhecido) { irParaLogin(); return }
        setSemConta(true)
        setAuthChecked(true)
        rastrear('checkout_aberto', { plano: planId, ciclo })
        return
      }
      setUser(user)
      setAuthChecked(true)
      // pré-preenche o WhatsApp se o usuário já tiver informado antes
      supabase.from('profiles').select('telefone').eq('id', user.id).single()
        .then(({ data }: any) => { if (data?.telefone) setWhats(data.telefone) })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Lê o desconto anual do banco (só para EXIBIÇÃO).
  useEffect(() => {
    if (!ehAnual) return
    supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['desconto_anual_ativo', 'desconto_anual_percent'])
      .then(({ data }) => {
        const map: Record<string, string> = {}
        for (const c of (data || []) as { key: string; value: string }[]) map[c.key] = c.value
        const ativo = map['desconto_anual_ativo'] === 'true' || map['desconto_anual_ativo'] === '1'
        if (ativo) {
          const bruto = Number(map['desconto_anual_percent'] || '0')
          setDescontoPercent(Number.isFinite(bruto) ? Math.min(50, Math.max(0, bruto)) : 0)
        }
      })
  }, [ehAnual])

  // Validade real do Pix, informada pelo Mercado Pago (antes havia um cronômetro fixo de 10 min
  // que zerava com o código ainda válido e fazia o aluno desistir).
  const expira = pixData?.expira_em ? new Date(pixData.expira_em) : null
  const validade = expira && !isNaN(expira.getTime())
    ? expira.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''

  // Aceita o número com ou sem o +55.
  const telefone = () => {
    const t = whats.replace(/\D/g, '')
    return t.length > 11 && t.startsWith('55') ? t.slice(2) : t
  }

  // Salva o WhatsApp no perfil (quando já há conta). Retorna false se inválido.
  const salvarWhats = async () => {
    const tel = telefone()
    if (!tel) { setWhatsErro('Informe seu WhatsApp com DDD.'); return false }
    if (tel.length < 10 || tel.length > 11) { setWhatsErro('WhatsApp inválido. Use DDD + número (ex.: 11987654321).'); return false }
    setWhatsErro('')
    if (user?.id) await supabase.from('profiles').update({ telefone: tel }).eq('id', user.id)
    return true
  }

  // Em que ponto da tela a pessoa para: começou a preencher? tocou no botão com algo faltando? Nunca o que foi digitado.
  const jaRegistrou = useRef<Set<string>>(new Set())
  const registrarPasso = (evento: 'checkout_preencheu' | 'checkout_tentou', meta: Record<string, unknown> = {}) => {
    if (jaRegistrou.current.has(evento)) return
    jaRegistrou.current.add(evento)
    rastrear(evento, { plano: planId, ...meta })
  }

  // O que falta em cada campo da conta. Vazio = pode criar.
  const errosConta = () => {
    const e: { nome?: string; email?: string; senha?: string; aceito?: string } = {}
    const email = conta.email.trim()
    if (!conta.nome.trim()) e.nome = 'Informe seu nome.'
    if (!email) e.email = 'Informe seu e-mail.'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) e.email = 'Confira o e-mail digitado.'
    if (!conta.senha) e.senha = 'Crie uma senha.'
    else if (conta.senha.length < 6) e.senha = 'A senha deve ter pelo menos 6 caracteres.'
    if (!conta.aceito) e.aceito = 'Marque que você leu e aceita a Política de Privacidade e os Termos de Uso.'
    return e
  }

  // Cria a conta e já entra, sem sair da tela. Devolve a pessoa logada ou null (com o aviso na tela).
  const criarConta = async () => {
    setContaErro(''); setJaExiste(false)
    const nome = conta.nome.trim(), email = conta.email.trim().toLowerCase()
    let ref: string | null = null
    try { ref = localStorage.getItem('tj_ref') } catch {}
    const res = await fetch('/api/auth/cadastro', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, email, senha: conta.senha, telefone: telefone(), ref, destino: `/checkout?plan=${planoChave}&ciclo=${ciclo}` }),
    })
    if (!res.ok) {
      const j = await res.json().catch(() => ({}))
      if (j.error === 'existe') { setJaExiste(true); setContaErro('Este e-mail já tem conta. Entre com a sua senha para continuar.') }
      else if (j.error === 'dados') setContaErro('Confira o nome, o e-mail e a senha.')
      else irParaLogin('cadastro') // limite ou falha: segue pela tela de cadastro de sempre
      return null
    }
    await rastrear('cadastro_enviado')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: conta.senha })
    if (error || !data.user) { setJaExiste(true); setContaErro('Sua conta foi criada. Entre com a sua senha para continuar.'); return null }
    try { localStorage.removeItem('tj_ref') } catch {}
    setUser(data.user); setSemConta(false)
    return data.user
  }

  const copiarPix = async () => {
    const codigo = pixData?.copy_paste || ''
    if (!codigo) return
    rastrear('pix_copiado')
    let ok = false
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(codigo)
        ok = true
      }
    } catch { ok = false }

    if (!ok) {
      try {
        const ta = document.createElement('textarea')
        ta.value = codigo
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.top = '0'
        ta.style.left = '0'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.focus()
        ta.select()
        ta.setSelectionRange(0, codigo.length)
        ok = document.execCommand('copy')
        document.body.removeChild(ta)
      } catch { ok = false }
    }

    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } else {
      alert('Não foi possível copiar automaticamente. Selecione o código e copie manualmente.')
    }
  }

  const createPixPayment = async () => {
    if (!user?.id && !semConta) { irParaLogin(); return }
    // Mostra de uma vez tudo o que falta, na conta e no WhatsApp.
    const faltas = user ? {} : errosConta()
    setMostrarFaltas(!user); setContaErro('')
    const whatsOk = await salvarWhats()
    registrarPasso('checkout_tentou', { faltou: [...Object.keys(faltas), ...(whatsOk ? [] : ['whatsapp'])].join(',') || 'nada' })
    if (Object.keys(faltas).length || !whatsOk) {
      const primeiro = Object.keys(faltas)[0]
      if (primeiro) document.getElementById(`conta-${primeiro}`)?.focus()
      return
    }
    setLoading(true)
    try {
      const quem = user || await criarConta()
      if (!quem) return
      const res = await fetch('/api/payment/create', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ plan:planId, method:'pix', ciclo, userId:quem.id, email:quem.email, name:quem.user_metadata?.nome || quem.user_metadata?.name }),
      })
      const data = await res.json()
      if (!res.ok && data?.error) { rastrear('pix_falhou', { status: res.status }); alert(data.error); return }
      if (!data.pix?.copy_paste) { rastrear('pix_falhou', { status: res.status }); alert('Não foi possível gerar o Pix agora. Tente de novo.'); return }
      if (data.pix) { setPixData(data.pix); rastrear('pix_gerado', { plano: planId, ciclo }) }

      const paymentId = String(data.payment_id || '')
      if (paymentId) {
        const poll = setInterval(async () => {
          const { data: assinatura } = await supabase
            .from('assinaturas')
            .select('status')
            .eq('mp_payment_id', paymentId)
            .maybeSingle()
          if (assinatura?.status === 'ativo') {
            clearInterval(poll)
            setPixDone(true)
          }
        }, 3000)
      }
    } catch (e) { console.error(e); rastrear('pix_falhou', { status: 0 }); alert('Não foi possível gerar o Pix agora. Confira a internet e tente de novo.') }
    finally { setLoading(false) }
  }

  const handleCard = async () => {
    if (!user?.id) { irParaLogin(); return }
    if (!(await salvarWhats())) return
    setCardLoading(true)
    try {
      const res = await fetch('/api/payment/create', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ plan:planId, method:'credit_card', ciclo, userId:user?.id, email:user?.email, name:card.name }),
      })
      const data = await res.json()
      if (!res.ok && data?.error) { alert(data.error); return }
      if (data.checkout_url) { window.location.href = data.checkout_url; return }
      if (data.status === 'approved' || data.payment_id) setCardDone(true)
    } catch (e) { console.error(e) }
    finally { setCardLoading(false) }
  }

  const onSuccess = () => router.push('/dashboard')

  if (!plan) return (
    <div style={{minHeight:'100vh',background:'var(--deep-black)',display:'flex',alignItems:'center',justifyContent:'center',color:'var(--white)'}}>
      Plano inválido
    </div>
  )

  if (!authChecked) return (
    <div style={{minHeight:'100vh',background:'var(--deep-black)',display:'flex',alignItems:'center',justifyContent:'center'}}>
      <div style={{textAlign:'center'}}>
        <div style={{fontSize:48,marginBottom:16}}>🐯</div>
        <div style={{fontFamily:'var(--font-display)',fontSize:20,fontWeight:900,color:'var(--gold)'}}>Carregando...</div>
      </div>
    </div>
  )

  return (
    <div style={{minHeight:'100vh',background:'var(--deep-black)',padding:'24px 16px',position:'relative'}}>
      <div style={{position:'absolute',inset:0,background:'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(212,168,67,0.05), transparent)',pointerEvents:'none'}} />

      <div style={{maxWidth:960,margin:'0 auto',marginBottom:24}}>
        {/* Quem veio da trilha volta para o próprio resultado, não para a página inicial. */}
        <Link href={params.get('de') === 'trilha' ? '/trilha' : '/'} style={{display:'inline-flex',alignItems:'center',gap:8,color:'var(--text-muted)',fontSize:13,textDecoration:'none',marginBottom:20}}>← Voltar</Link>
        <div style={{display:'flex',alignItems:'center',gap:10}}>
          {settings.logo_url
            ? <img src={settings.logo_url} alt={settings.site_name||'TigerJus'} style={{width:36,height:36,borderRadius:8,objectFit:'contain',flexShrink:0}}/>
            : <div style={{width:36,height:36,background:'linear-gradient(135deg,var(--gold),var(--orange))',borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-display)',fontSize:18,fontWeight:900,color:'var(--deep-black)',flexShrink:0}}>T</div>}
          <span style={{fontFamily:'var(--font-display)',fontSize:20,fontWeight:900,letterSpacing:2,background:'linear-gradient(135deg,var(--gold-light),var(--gold))',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent'}}>TIGERJUS</span>
        </div>
      </div>

      <div style={{maxWidth:960,margin:'0 auto',display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))',gap:24,position:'relative'}}>

        <div>
          <div style={{background:'linear-gradient(135deg,rgba(212,168,67,0.08),rgba(232,98,26,0.04))',border:'1px solid rgba(212,168,67,0.2)',borderRadius:20,padding:28,marginBottom:16}}>
            {lancamento && <SeloLancamento largura={210} style={{ margin: '0 0 14px' }} />}
            <div style={{fontSize:10,fontWeight:700,letterSpacing:'2.5px',textTransform:'uppercase',color:'var(--text-muted)',marginBottom:8}}>{plan.name}</div>
            <div style={{marginBottom:6}}>
              <PrecoLancamento plano={planoChave} tabela={tabela} anual={ehAnual} descontoPct={descontoPercent} cor={plan.color} tamanho={50} />
            </div>
            {temDesconto && (
              <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:6}}>
                <span style={{fontSize:11,fontWeight:800,letterSpacing:1,background:'rgba(232,98,26,0.15)',border:'1px solid rgba(232,98,26,0.35)',color:'var(--orange)',padding:'2px 8px',borderRadius:100}}>−{descontoPercent}% OFF no anual</span>
              </div>
            )}
            {ehAnual && <p style={{fontSize:12,color:'var(--success)',marginBottom:6}}>Pagamento único · 12 meses de acesso</p>}
            <p style={{fontSize:13,color:'var(--text-muted)',marginBottom:20}}><ComLinkCancelamento texto={labelCiclo} /></p>
            <ul style={{listStyle:'none',display:'flex',flexDirection:'column',gap:10}}>
              {plan.features.map((f: string) => (
                <li key={f} style={{display:'flex',alignItems:'center',gap:10,fontSize:14}}>
                  <span style={{color:'var(--success)',flexShrink:0}}>✓</span>{f}
                </li>
              ))}
            </ul>
          </div>
          <div style={{background:'rgba(76,175,125,0.06)',border:'1px solid rgba(76,175,125,0.15)',borderRadius:12,padding:'14px 16px',fontSize:13,color:'var(--text-muted)'}}>
            🔒 Pagamento 100% seguro · Via Mercado Pago · Dados criptografados
          </div>
        </div>

        <div className="ck-pagar" style={{background:'var(--gray)',border:'1px solid rgba(212,168,67,0.15)',borderRadius:20,overflow:'hidden'}}>
          <div style={{background:'linear-gradient(135deg,rgba(212,168,67,0.1),rgba(232,98,26,0.06))',padding:'20px 24px',borderBottom:'1px solid rgba(212,168,67,0.12)'}}>
            <div style={{fontFamily:'var(--font-display)',fontSize:20,fontWeight:900}}>Finalizar Assinatura</div>
            <div style={{fontSize:13,color:'var(--text-muted)',marginTop:4}}>TigerJus {plan.name} — R${precoExibido}{sufixoCiclo}</div>
            <div className="ck-prazo" style={{fontSize:13,color:'var(--text-muted)',marginTop:4}}>{ehAnual ? '12 meses' : '30 dias'} de acesso, sem renovação automática</div>
          </div>
          <div style={{padding:24}}>

            {/* Conta — para quem ainda não tem, na mesma tela do pagamento */}
            {semConta && !pixData && !pixDone && (
              <div style={{marginBottom:20}}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,marginBottom:14}}>
                  <span style={{fontSize:16,fontWeight:800}}>Seus dados de acesso</span>
                  <button type="button" onClick={()=>irParaLogin('login')} style={{background:'none',border:0,padding:'8px 0',color:'var(--gold)',fontSize:13,fontWeight:700,cursor:'pointer',fontFamily:'var(--font-body)'}}>Já tenho conta</button>
                </div>
                {([
                  ['nome','Nome completo','text','name','Seu nome'],
                  ['email','E-mail','email','email','seu@email.com'],
                  ['senha','Crie uma senha','password','new-password','Pelo menos 6 caracteres'],
                ] as const).map(([campo,rotulo,tipo,auto,dica]) => {
                  const falta = mostrarFaltas ? errosConta()[campo] : undefined
                  return (
                  <div key={campo} style={{marginBottom:14}}>
                    <label htmlFor={`conta-${campo}`} style={{display:'block',fontSize:11,fontWeight:700,letterSpacing:1,textTransform:'uppercase',color:'var(--text-muted)',marginBottom:7}}>{rotulo} <span style={{color:'var(--gold)'}}>*</span></label>
                    <input id={`conta-${campo}`} type={tipo} autoComplete={auto} placeholder={dica} maxLength={campo==='senha'?72:120} value={conta[campo]}
                      aria-invalid={!!falta} aria-describedby={falta ? `falta-${campo}` : undefined}
                      onChange={e => { const v = e.target.value; registrarPasso('checkout_preencheu'); setConta(c => ({ ...c, [campo]: v })); if (contaErro) setContaErro('') }}
                      style={{width:'100%',background:'var(--gray-mid)',border:`1px solid ${falta?'var(--danger)':'rgba(255,255,255,0.1)'}`,borderRadius:10,padding:'12px 14px',color:'var(--white)',fontSize:16,fontFamily:'var(--font-body)',outline:'none'}} />
                    {falta && <div id={`falta-${campo}`} style={{fontSize:12,color:'var(--danger)',marginTop:6}}>{falta}</div>}
                  </div>
                )})}
              </div>
            )}

            {/* WhatsApp — pedido antes do pagamento (canal de suporte e avisos) */}
            {!pixData && !pixDone && (
              <div style={{marginBottom:20}}>
                <label style={{display:'block',fontSize:11,fontWeight:700,letterSpacing:1,textTransform:'uppercase',color:'var(--text-muted)',marginBottom:7}}>
                  Seu WhatsApp <span style={{color:'var(--gold)'}}>*</span>
                </label>
                <input
                  value={whats}
                  onChange={e => { registrarPasso('checkout_preencheu'); setWhats(e.target.value); if (whatsErro) setWhatsErro('') }}
                  placeholder="DDD + número (ex.: 11987654321)"
                  inputMode="numeric"
                  maxLength={20}
                  style={{width:'100%',background:'var(--gray-mid)',border:`1px solid ${whatsErro?'var(--danger)':'rgba(255,255,255,0.1)'}`,borderRadius:10,padding:'12px 14px',color:'var(--white)',fontSize:16,fontFamily:'var(--font-body)',outline:'none'}}
                />
                {whatsErro
                  ? <div style={{fontSize:12,color:'var(--danger)',marginTop:6}}>{whatsErro}</div>
                  : <div style={{fontSize:12,color:'var(--text-muted)',marginTop:6}}>Usamos para confirmar seu acesso e avisar sobre a assinatura. Sem spam. 🐯</div>}
              </div>
            )}

            <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:24,padding:'11px 14px',borderRadius:8,border:'1px solid rgba(212,168,67,0.3)',background:'rgba(212,168,67,0.1)',color:'var(--gold)',fontSize:13,fontWeight:700,fontFamily:'var(--font-body)'}}>
              ⚡ Pagamento via PIX
            </div>

            {tab==='pix' && (
              pixDone ? (
                <div style={{textAlign:'center',background:'rgba(76,175,125,0.1)',border:'1px solid rgba(76,175,125,0.25)',borderRadius:16,padding:32}}>
                  <div style={{fontSize:52,marginBottom:14}}>✅</div>
                  <div style={{fontFamily:'var(--font-display)',fontSize:22,fontWeight:900,color:'var(--success)',marginBottom:10}}>Pagamento Confirmado!</div>
                  <div style={{fontSize:14,color:'var(--text-muted)',marginBottom:20}}>Acesso liberado automaticamente.</div>
                  <button className="btn-primary" style={{width:'100%'}} onClick={onSuccess}>ACESSAR PLATAFORMA →</button>
                </div>
              ) : pixData ? (
                <div style={{textAlign:'center'}}>
                  <div style={{fontSize:13,color:'var(--text-muted)',marginBottom:16}}>Escaneie o QR Code com seu banco:</div>
                  {pixData.qr_code_base64 && (
                    <img src={`data:image/png;base64,${pixData.qr_code_base64}`} alt="QR Code PIX"
                      style={{width:180,height:180,borderRadius:16,background:'white',padding:10,margin:'0 auto 16px',display:'block'}} />
                  )}
                  <div style={{fontSize:12,color:'var(--text-muted)',marginBottom:14}}>
                    Valor: <strong style={{color:'var(--gold)'}}>R${precoExibido}{sufixoCiclo}</strong>
                  </div>

                  <div style={{fontSize:11,fontWeight:700,letterSpacing:'1px',textTransform:'uppercase',color:'var(--text-muted)',marginBottom:8,textAlign:'left'}}>
                    PIX Copia e Cola
                  </div>
                  <div style={{background:'var(--gray-mid)',border:'1px solid rgba(255,255,255,0.08)',borderRadius:8,padding:'12px 14px',fontSize:11,fontFamily:'var(--font-mono)',color:'var(--text-muted)',marginBottom:10,wordBreak:'break-all',textAlign:'left',maxHeight:72,overflowY:'auto',lineHeight:1.5}}>
                    {pixData.copy_paste || ''}
                  </div>
                  <button
                    onClick={copiarPix}
                    className="btn-primary"
                    style={{width:'100%',fontSize:14,padding:14,marginBottom:16,background:copied?'var(--success)':undefined}}>
                    {copied ? '✅ Código copiado!' : '📋 COPIAR CÓDIGO PIX'}
                  </button>

                  {validade && <div style={{fontSize:12,color:'var(--text-muted)',marginBottom:12}}>Código válido até <strong style={{color:'var(--gold)'}}>{validade}</strong> (horário de Brasília)</div>}
                  <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:8,fontSize:13,color:'var(--text-muted)'}}>
                    <div style={{width:8,height:8,borderRadius:'50%',background:'var(--gold)',animation:'pulse 1.5s infinite',flexShrink:0}} />
                    Aguardando confirmação...
                  </div>
                </div>
              ) : (
                <div style={{textAlign:'center'}}>
                  <div style={{fontSize:56,marginBottom:16}}>⚡</div>
                  <p style={{fontSize:14,color:'var(--text-muted)',marginBottom:24,lineHeight:1.7}}>
                    Gere o QR Code PIX e pague em segundos. O acesso é liberado automaticamente.
                  </p>
                  {semConta && (
                    <label style={{display:'flex',alignItems:'flex-start',gap:10,cursor:'pointer',textAlign:'left',fontSize:13,color:'var(--text-muted)',lineHeight:1.5,marginBottom:16}}>
                      <input id="conta-aceito" type="checkbox" checked={conta.aceito} onChange={e => { const v = e.target.checked; setConta(c => ({ ...c, aceito: v })); if (contaErro) setContaErro('') }} style={{width:20,height:20,flexShrink:0,marginTop:1,accentColor:'var(--gold)'}} />
                      <span>Li e aceito a <a href="/privacidade" target="_blank" rel="noopener noreferrer" style={{color:'var(--gold)'}}>Política de Privacidade</a> e os <a href="/termos" target="_blank" rel="noopener noreferrer" style={{color:'var(--gold)'}}>Termos de Uso</a>.</span>
                    </label>
                  )}
                  {semConta && mostrarFaltas && errosConta().aceito && <div role="alert" style={{fontSize:12,color:'var(--danger)',textAlign:'left',margin:'-8px 0 16px'}}>{errosConta().aceito}</div>}
                  {contaErro && (
                    <div role="alert" style={{background:'rgba(232,66,26,0.1)',border:'1px solid rgba(232,66,26,0.25)',borderRadius:10,padding:'12px 14px',marginBottom:16,fontSize:13,color:'var(--danger)',textAlign:'left'}}>
                      {contaErro}
                      {jaExiste && <button type="button" onClick={()=>irParaLogin('login')} style={{display:'block',background:'none',border:0,padding:'8px 0 0',color:'var(--gold)',fontSize:13,fontWeight:800,cursor:'pointer',fontFamily:'var(--font-body)'}}>ENTRAR NA MINHA CONTA →</button>}
                    </div>
                  )}
                  <button className="btn-primary" style={{width:'100%',...(semConta?{paddingLeft:12,paddingRight:12,fontSize:'clamp(12px, 3.6vw, 14px)',letterSpacing:'.05em',whiteSpace:'nowrap'}:{})}} onClick={createPixPayment} disabled={loading}>
                    {loading?'⏳ Gerando PIX...':semConta?'CRIAR CONTA E GERAR PIX':'GERAR QR CODE PIX'}
                  </button>
                  {semConta && <button type="button" onClick={()=>irParaLogin('cadastro')} style={{background:'none',border:0,padding:'14px 0 0',color:'var(--text-muted)',fontSize:13,cursor:'pointer',textDecoration:'underline',fontFamily:'var(--font-body)'}}>Prefiro criar a conta com o Google</button>}
                </div>
              )
            )}
          </div>
        </div>
      </div>
      <div className="grain-overlay" />
      <style>{`
        /* No celular, os dados e o Pix vêm primeiro; o resumo do plano desce. */
        .ck-prazo{display:none}
        @media(max-width:700px){.ck-pagar{order:-1}.ck-prazo{display:block}}
        @keyframes pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.5;transform:scale(0.9)}}
      `}</style>
    </div>
  )
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={
      <div style={{minHeight:'100vh',background:'var(--deep-black)',display:'flex',alignItems:'center',justifyContent:'center'}}>
        <div style={{textAlign:'center'}}>
          <div style={{fontSize:48,marginBottom:16}}>🐯</div>
          <div style={{fontFamily:'var(--font-display)',fontSize:20,fontWeight:900,color:'var(--gold)'}}>Carregando...</div>
        </div>
      </div>
    }>
      <CheckoutContent />
    </Suspense>
  )
}
