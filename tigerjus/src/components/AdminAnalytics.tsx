'use client'
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { ehEquipe } from '@/lib/socios'

/**
 * AdminAnalytics — Inteligência de Marketing do TigerJus.
 * Abas: Visão Geral · Ações (leads/churn) · Usuários · Demografia · Retenção
 * Todas as fontes são funções SECURITY DEFINER que só respondem a admin.
 */

const PERIODOS = [{ d: 7, l: '7d' }, { d: 30, l: '30d' }, { d: 90, l: '90d' }]

// nomes amigáveis das abas (as chaves internas do app)
const ABA_LABEL: Record<string, string> = {
  dashboard: 'Início', quiz: 'Quiz', simulados: 'Simulados', flashcards: 'Flashcards',
  disciplines: 'Disciplinas', leis: 'Lei Seca', ia: 'IA', trilhas: 'Trilhas',
  ranking: 'Ranking', referral: 'Indicar', comunidade: 'Comunidade', perfil: 'Meu Perfil',
  resumos: 'Resumos', radar: 'Radar OAB', planos: 'Planos',
}
const labelAba = (k: string) => ABA_LABEL[String(k).toLowerCase()] || (k ? k[0].toUpperCase() + k.slice(1) : '—')
const fmt = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.0', '') + 'k' : String(n ?? 0))

const C = {
  card: { background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 14, padding: 18 } as React.CSSProperties,
  gold: '#D4A843', blue: '#60a5fa', green: '#34d399', red: '#f87171', purple: '#a78bfa', pink: '#f472b6',
  muted: '#666',
}

const lblC: React.CSSProperties = { display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: '#666', marginBottom: 5 }
const inpC: React.CSSProperties = { width: '100%', background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '9px 11px', color: '#fff', fontSize: 13, outline: 'none' }
const tit: React.CSSProperties = { fontSize: 12, fontWeight: 800, marginBottom: 12, textTransform: 'uppercase', letterSpacing: 1, color: '#ddd' }
const th: React.CSSProperties = { padding: '4px 6px 8px', color: '#666', fontWeight: 700, fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, whiteSpace: 'nowrap' }
const tdN: React.CSSProperties = { padding: '8px 6px', color: '#999', textAlign: 'right' }
const btnSec: React.CSSProperties = { fontSize: 11, fontWeight: 700, padding: '6px 11px', borderRadius: 7, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.12)', background: 'transparent', color: '#999' }
const btnAcao: React.CSSProperties = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6, cursor: 'pointer', fontSize: 12, padding: '4px 7px', lineHeight: 1 }

// Números do servidor (/api/admin/marketing): situação dos alunos, receita real, visitantes e e-mails
type Resumo = {
  alunos: number; pagantes: number; cortesias: number; gratuitos: number
  situacao: Record<string, { situacao: string; ate: string | null }>
  planos: { plano: string; pagantes: number; cortesias: number; total: number }[]
  receitaMes: number; vendasMes: number; receitaMesAnterior: number; receitaPeriodo: number; vendasPeriodo: number; pixNaoPagos: number
  visitantes: number; visitantesHoje: number; paginasVistas: number; medindoDesde: string | null
  origens: { origem: string; visitantes: number; cadastros: number; checkout: number; pagou: number }[]
  aparelhos: { nome: string; n: number }[]
  paginas: { pagina: string; visitantes: number; vistas: number }[]
  porDia: { dia: string; n: number }[]
  emails: { chave: string; campanha: boolean; nome: string; quando: string; enviados: number; abertos: number; clicados: number }[]
}
const reais = (v: number) => 'R$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const PAGINA_NOME: Record<string, string> = { '/': 'Página inicial', '/login': 'Login / cadastro', '/checkout': 'Checkout', '/trilha': 'Trilha da OAB', '/trilha/comecou': 'Trilha da OAB: começou', '/trilha/terminou': 'Trilha da OAB: terminou', '/trilha/assinar': 'Trilha da OAB: tocou em assinar', '/trilha/convidou': 'Trilha da OAB: convidou um colega', '/trilha/gratis': 'Trilha da OAB: continuou grátis', '/desafio': 'Desafio OAB', '/desafio/comecou': 'Desafio OAB: começou', '/desafio/terminou': 'Desafio OAB: terminou', '/desafio/deixou-contato': 'Desafio OAB: deixou o contato', '/desafio/fechou-formulario': 'Desafio OAB: fechou o formulário', '/desafio/convidou': 'Desafio OAB: convidou amigos', '/questoes-oab': 'Questões da OAB (públicas)', '/plataforma': 'Plataforma', '/dashboard': 'Plataforma (dashboard)', '/app': 'Instalar o app', '/termos': 'Termos', '/privacidade': 'Privacidade', '/assinatura': 'Regras da assinatura' }
const SITUACAO: Record<string, { l: string; cor: string; bg: string }> = {
  pagante: { l: 'Pagante', cor: '#34d399', bg: 'rgba(52,211,153,0.15)' },
  cortesia: { l: 'Cortesia', cor: '#D4A843', bg: 'rgba(212,168,67,0.15)' },
  gratuito: { l: 'Gratuito', cor: '#888', bg: 'rgba(255,255,255,0.06)' },
}
const LINKS_DIVULGACAO = [
  { onde: 'Bio do Instagram', url: 'https://www.tigerjus.com.br/bio', origem: 'Instagram · bio' },
  { onde: 'Stories do Instagram', url: 'https://www.tigerjus.com.br/stories', origem: 'Instagram · stories' },
  { onde: 'WhatsApp', url: 'https://www.tigerjus.com.br/zap', origem: 'WhatsApp' },
]

type Tab = 'geral' | 'jornada' | 'acoes' | 'usuarios' | 'demografia' | 'retencao' | 'campanhas'

// ── Templates de abordagem (tom humano, não corporativo — converte mais) ──
const primeiroNome = (n: string) => String(n || '').trim().split(/\s+/)[0] || 'tudo bem'

const TEMPLATES: Record<string, (i: any) => { assunto: string; corpo: string }> = {
  churn_risco: (i) => ({
    assunto: `${primeiroNome(i.nome)}, tá tudo bem?`,
    corpo: `Oi ${primeiroNome(i.nome)}, tudo bem?\n\nAqui é o pessoal do TigerJus. Vi que você não entra há uns dias e queria saber: está tudo certo? Travou em alguma matéria, ou faltou tempo?\n\nSe tiver qualquer dificuldade com a plataforma, me responde aqui que eu te ajudo pessoalmente.\n\nSeguimos aqui para ajudar no seu treino. 🐯\n\nAbraço!`,
  }),
  lead_quente: (i) => ({
    assunto: `${primeiroNome(i.nome)}, ficou alguma dúvida sobre o plano?`,
    corpo: `Oi ${primeiroNome(i.nome)}, tudo bem?\n\nVi que você deu uma olhada nos planos do TigerJus. Ficou alguma dúvida? Posso te explicar o que muda na prática.\n\n${String(i.plano).toLowerCase() === 'pro' ? 'Subindo do Pro para o Elite você ganha a IA TigerJus, o Radar OAB e a Lei Seca de memorização.' : 'Com o plano pago você destrava mais questões (50 por dia no Start, 100 no Pro e sem limite no Elite), os simulados completos e, no Elite, a IA TigerJus.'}\n\nQualquer dúvida, é só responder aqui.\n\nAbraço! 🐯`,
  }),
  cadastro_travado: (i) => ({
    assunto: `${primeiroNome(i.nome)}, falta só um passo para entrar no TigerJus`,
    corpo: `Oi ${primeiroNome(i.nome)}, tudo bem?\n\nAqui é o pessoal do TigerJus. Vi que você criou a sua conta, mas o e-mail de confirmação ainda não foi aberto.\n\nEle pode ter caído no Spam ou no Lixo Eletrônico. Na tela de login também tem um botão para reenviar.\n\nSe não chegar, me responde aqui que eu resolvo com você. 🐯`,
  }),
  cortesia_sumida: (i) => ({
    assunto: `${primeiroNome(i.nome)}, seu acesso ao TigerJus está liberado`,
    corpo: `Oi ${primeiroNome(i.nome)}, tudo bem?\n\nAqui é o pessoal do TigerJus. Seu acesso ao plano ${String(i.plano || '').toUpperCase()} continua liberado, mas faz um tempo que você não entra.\n\nQue tal começar pela Questão do Dia? São 2 minutos. E se travou em alguma coisa, me conta que eu te ajudo.\n\nAbraço! 🐯`,
  }),
  power_free: (i) => ({
    assunto: `${primeiroNome(i.nome)}, você está estudando muito! 🔥`,
    corpo: `Oi ${primeiroNome(i.nome)}, tudo bem?\n\nReparei que você tem usado bastante o TigerJus — parabéns pela constância!\n\n${String(i.plano).toLowerCase() === 'pro' ? 'Como você já está usando bastante, vale te contar: no Elite você ganha a IA TigerJus, o Radar OAB e a Lei Seca de memorização.' : 'Como você já está usando bastante, vale te contar: no plano pago você ganha mais questões (50 por dia no Start, 100 no Pro e sem limite no Elite), libera os simulados completos e, no Elite, a IA TigerJus.'}\n\nSe quiser, posso te explicar o que muda.\n\nBons estudos! 🐯`,
  }),
}

const TEMPLATES_CAMPANHA: { id: string; titulo: string; botao: [string, string]; nome: string; assunto: string; corpo: string }[] = [
  { id: 'motivacao', titulo: 'Uma questão hoje já conta', botao: ['RESPONDER A QUESTÃO DO DIA', '/plataforma'], nome: '🔥 Motivação / constância',
    assunto: 'Uma questão hoje já conta, {nome}',
    corpo: 'Oi {nome}, tudo bem?\n\nPara a OAB, estudar 1 hora todo dia costuma render mais do que 10 horas em um dia só.\n\nSeparei um lembrete pra você: entra no TigerJus hoje e faz pelo menos a Questão do Dia. São 2 minutos. É assim que se cria o hábito.\n\nVocê consegue. 🐯' },
  { id: 'progresso', titulo: 'Continue de onde você parou', botao: ['CONTINUAR ESTUDANDO', '/plataforma'], nome: '📈 Progresso / retomada',
    assunto: '{nome}, seu histórico no TigerJus está te esperando',
    corpo: 'Oi {nome}!\n\nVocê já começou sua caminhada no TigerJus — e cada questão que você respondeu ficou salva no seu progresso.\n\nQue tal continuar de onde parou? Seu ranking e seu XP continuam lá, prontos pra crescer.\n\nBora? 🐯' },
  { id: 'novidade', titulo: 'Conheça o Simuladão Tiger', botao: ['FAZER O SIMULADÃO', '/plataforma'], nome: '🆕 Novidade / feature',
    assunto: 'Novidade no TigerJus, {nome} 🐯',
    corpo: 'Oi {nome}!\n\nTemos novidade no TigerJus: o SIMULADÃO TIGER — uma prova inédita com as 80 questões dos temas que MAIS CAEM na OAB, montadas a partir de todas as provas anteriores.\n\nÉ o treino mais parecido com a prova real que você vai encontrar.\n\nEntra lá e testa! 🐯' },
  { id: 'reta_final', titulo: 'O exame está chegando', botao: ['ESTUDAR AGORA', '/plataforma'], nome: '⏰ Reta final / urgência',
    assunto: '{nome}, o exame está chegando',
    corpo: 'Oi {nome}, tudo bem?\n\nO próximo Exame da OAB está se aproximando — e a diferença entre passar e repetir costuma estar nas últimas semanas de preparação.\n\nNo TigerJus você tem o Radar OAB (os temas que mais apareceram nas provas anteriores) e os simulados completos pra treinar no ritmo da prova.\n\nVamos com tudo? 🐯' },
  { id: 'upgrade', titulo: 'Destrave tudo no TigerJus', botao: ['CONHECER O ELITE', '/checkout?plan=elite&ciclo=mensal'], nome: '🚀 Oferta / upgrade',
    assunto: '{nome}, destrave tudo no TigerJus',
    corpo: 'Oi {nome}, tudo bem?\n\nVi que você está usando o TigerJus — que bom!\n\nSe quiser ir além, nos planos pagos você libera: mais questões (50 por dia no Start, 100 no Pro e sem limite no Elite), simulados completos e, no Elite, a IA TigerJus e o Radar OAB.\n\nQualquer dúvida sobre os planos, é só responder aqui que eu te explico.\n\nAbraço! 🐯' },
  { id: 'comunidade', titulo: 'Estude junto com outros alunos', botao: ['ENTRAR NA COMUNIDADE', '/plataforma'], nome: '💬 Chamar pra Comunidade',
    assunto: '{nome}, vem trocar ideia com a gente',
    corpo: 'Oi {nome}!\n\nVocê sabia que o TigerJus tem uma Comunidade onde os alunos trocam dúvidas e dicas em tempo real?\n\nÉ um espaço pra não estudar sozinho — tirar dúvida de matéria, compartilhar estratégia, se motivar junto.\n\nTe espero lá! 🐯' },
]

function aplicar(txt: string, u: any) {
  return String(txt).replace(/\{nome\}/g, primeiroNome(u?.nome))
}

function soDigitos(t?: string) { return String(t || '').replace(/\D/g, '') }

function abrirEmail(i: any) {
  const t = (TEMPLATES[i.tipo] || TEMPLATES.churn_risco)(i)
  window.open(`mailto:${encodeURIComponent(i.email || '')}?subject=${encodeURIComponent(t.assunto)}&body=${encodeURIComponent(t.corpo)}`, '_blank')
}
function abrirWhats(i: any) {
  const t = (TEMPLATES[i.tipo] || TEMPLATES.churn_risco)(i)
  const tel = soDigitos(i.telefone)
  if (!tel) {
    copiar(t.corpo)
    alert(`${i.nome || 'Este usuário'} ainda não informou o WhatsApp.\n\nA mensagem foi COPIADA — cole no WhatsApp se você tiver o contato por outro meio.\n\n(O campo WhatsApp agora existe no perfil e no checkout: novos usuários vão preencher.)`)
    return
  }
  window.open(`https://wa.me/55${tel}?text=${encodeURIComponent(t.corpo)}`, '_blank')
}
async function copiar(txt: string) {
  try { await navigator.clipboard.writeText(txt) } catch { /* ignora */ }
}

// ── Agora: alunos online (últimos 2 min) + ativos hoje + atalho para visitantes do site ──
const VERCEL_ANALYTICS_URL = 'https://vercel.com/tiger-jus-projects/tigerjus/analytics'

function PainelAgora({ mk }: { mk: Resumo | null }) {
  const [d, setD] = useState<{ online: number; ativosHoje: number; alunosOnline: { nome: string; plano: string | null; aba: string | null }[]; atualizadoEm: string } | null>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    const carregar = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const r = await fetch('/api/admin/online', { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` }, cache: 'no-store' })
        const j = await r.json()
        if (!vivo) return
        if (!r.ok) { setErro(j.error || 'Falha ao carregar'); return }
        setErro(''); setD(j)
      } catch { if (vivo) setErro('Falha ao carregar') }
    }
    carregar()
    const iv = setInterval(carregar, 30000)
    return () => { vivo = false; clearInterval(iv) }
  }, [])
  const hora = d ? new Date(d.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Porto_Velho' }) : '—'
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))', gap: 12 }}>
      <style>{`@keyframes tjPulso{0%{box-shadow:0 0 0 0 rgba(52,211,153,.6)}70%{box-shadow:0 0 0 9px rgba(52,211,153,0)}100%{box-shadow:0 0 0 0 rgba(52,211,153,0)}}`}</style>
      <div style={{ ...C.card, borderColor: 'rgba(52,211,153,0.25)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: '#ddd' }}>
          <span style={{ width: 9, height: 9, borderRadius: '50%', background: C.green, animation: d?.online ? 'tjPulso 1.6s infinite' : undefined, opacity: d?.online ? 1 : 0.35 }} />
          Online agora
        </div>
        <div style={{ fontSize: 34, fontWeight: 900, color: C.green, margin: '6px 0 2px' }}>{d ? d.online : '…'}</div>
        <div style={{ fontSize: 11, color: C.muted, marginBottom: d?.alunosOnline?.length ? 10 : 0 }}>alunos com o app aberto · atualizado às {hora}</div>
        {(d?.alunosOnline || []).slice(0, 8).map((a, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12, padding: '5px 0', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ color: '#ddd', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</span>
            <span style={{ color: C.muted, whiteSpace: 'nowrap' }}>{a.aba ? labelAba(a.aba) : '—'} · {String(a.plano || 'gratuito')}</span>
          </div>
        ))}
        {erro && <div style={{ fontSize: 11, color: C.red, marginTop: 6 }}>{erro}</div>}
      </div>
      <div style={C.card}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: '#ddd' }}>Alunos ativos hoje</div>
        <div style={{ fontSize: 34, fontWeight: 900, color: C.blue, margin: '6px 0 2px' }}>{d ? d.ativosHoje : '…'}</div>
        <div style={{ fontSize: 11, color: C.muted }}>abriram a plataforma desde 0h (horário de Rondônia)</div>
      </div>
      <div style={{ ...C.card, borderColor: 'rgba(212,168,67,0.25)' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: '#ddd' }}>Visitantes do site hoje</div>
        <div style={{ fontSize: 34, fontWeight: 900, color: C.gold, margin: '6px 0 2px' }}>{mk ? mk.visitantesHoje : '…'}</div>
        <div style={{ fontSize: 11, color: C.muted }}>{mk ? `${mk.visitantes} no período · ${mk.paginasVistas} páginas vistas` : 'com e sem login'} · <a href={VERCEL_ANALYTICS_URL} target="_blank" rel="noopener noreferrer" style={{ color: C.muted }}>ver na Vercel ↗</a></div>
      </div>
    </div>
  )
}

// ── Jornada dos visitantes: páginas vistas e até onde cada um chegou ──
type PessoaJ = { chave: string; quem: string; email: string | null; plano: string | null; contaNova: boolean; aparelho: string | null; origem: string | null; planoCheckout: string | null; primeiro: string; ultimo: string; chegouAte: string; preso?: boolean; etapas: boolean[]; passos: { quando: string; texto: string; tipo: 'site' | 'app' | 'etapa' }[] }
const quandoBR = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Porto_Velho' })

function JornadaVisitantes({ dias }: { dias: number }) {
  const [d, setD] = useState<{ funil: { etapa: string; pessoas: number }[]; pessoas: PessoaJ[]; total: number; etapas: string[]; dadosDoSiteDesde: string | null } | null>(null)
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<number>(-1)
  useEffect(() => {
    let vivo = true
    setD(null); setErro('')
    ;(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const r = await fetch(`/api/admin/jornada?dias=${dias}`, { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` }, cache: 'no-store' })
        const j = await r.json()
        if (!vivo) return
        if (!r.ok) setErro(j.error || 'Falha ao carregar'); else setD(j)
      } catch { if (vivo) setErro('Falha ao carregar') }
    })()
    return () => { vivo = false }
  }, [dias])
  if (erro) return <div style={{ ...C.card, color: C.red }}>{erro}</div>
  if (!d) return <div style={{ ...C.card, textAlign: 'center', color: C.muted }}>Carregando a jornada…</div>
  const topo = Math.max(1, d.funil[0]?.pessoas || 1)
  const lista = filtro < 0 ? d.pessoas : d.pessoas.filter(p => p.etapas[filtro] && !p.etapas[filtro + 1])
  const corTipo = { site: C.gold, app: C.blue, etapa: C.green }
  return (
    <>
      <div style={C.card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>Funil dos últimos {dias} dias</div>
          <div style={{ fontSize: 11, color: C.muted }}>Clique numa etapa para ver quem parou nela</div>
        </div>
        {d.funil.map((f, i) => {
          const pct = Math.round((f.pessoas / topo) * 100)
          const ativo = filtro === i
          return (
            <button key={f.etapa} onClick={() => setFiltro(ativo ? -1 : i)} style={{ display: 'grid', gridTemplateColumns: '170px 1fr 90px', alignItems: 'center', gap: 10, width: '100%', background: ativo ? 'rgba(212,168,67,0.08)' : 'transparent', border: 'none', borderRadius: 8, padding: '6px 6px', cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ fontSize: 12, color: '#ddd', fontWeight: ativo ? 800 : 500 }}>{i + 1}. {f.etapa}</span>
              <span style={{ height: 14, background: 'rgba(255,255,255,0.05)', borderRadius: 7, overflow: 'hidden' }}>
                <span style={{ display: 'block', height: '100%', width: `${Math.max(pct, f.pessoas ? 3 : 0)}%`, background: `linear-gradient(90deg, ${C.gold}, #f0c96a)`, borderRadius: 7 }} />
              </span>
              <span style={{ fontSize: 12, color: '#ccc', textAlign: 'right' }}><b style={{ color: '#fff' }}>{f.pessoas}</b> · {pct}%</span>
            </button>
          )
        })}
        <div style={{ fontSize: 11, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>
          Visitante = cada navegador que abriu o site. Quem entra com a conta aparece com o nome; quem só olhou aparece como “Visitante”.
          {d.dadosDoSiteDesde ? ` Páginas do site registradas desde ${quandoBR(d.dadosDoSiteDesde)}.` : ' O registro das páginas do site começou agora; os dados aparecem a partir das próximas visitas.'}
        </div>
      </div>

      <div style={{ ...C.card, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: '#fff' }}>{filtro < 0 ? 'Todos os visitantes' : `Pararam em: ${d.funil[filtro].etapa}`} <span style={{ color: C.muted, fontWeight: 500 }}>({lista.length})</span></div>
          {filtro >= 0 && <button onClick={() => setFiltro(-1)} style={btnSec}>Ver todos</button>}
        </div>
        {lista.length === 0 && <div style={{ padding: 18, fontSize: 13, color: C.muted }}>Ninguém aqui neste período.</div>}
        {lista.map(p => (
          <div key={p.chave} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <button onClick={() => setAberto(aberto === p.chave ? null : p.chave)} style={{ width: '100%', background: 'transparent', border: 'none', cursor: 'pointer', padding: '12px 18px', textAlign: 'left', display: 'grid', gridTemplateColumns: 'minmax(160px,1.4fr) 1fr minmax(150px,1fr) 18px', gap: 10, alignItems: 'center' }}>
              <span>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: p.email ? '#fff' : '#aaa' }}>{p.quem}{p.contaNova && <span style={{ marginLeft: 6, fontSize: 10, color: C.green }}>conta nova</span>}</span>
                <span style={{ fontSize: 11, color: C.muted }}>{[p.email, p.plano, p.aparelho, p.origem ? `veio de ${p.origem}` : null].filter(Boolean).join(' · ')}</span>
              </span>
              <span style={{ display: 'flex', gap: 3 }} title={d.etapas.map((e, i) => `${p.etapas[i] ? '✓' : '·'} ${e}`).join('\n')}>
                {p.etapas.map((ok, i) => <span key={i} style={{ width: 16, height: 6, borderRadius: 3, background: ok ? C.gold : 'rgba(255,255,255,0.1)' }} />)}
              </span>
              <span style={{ fontSize: 12, color: '#ccc' }}>Chegou até: <b style={{ color: p.preso ? '#fb923c' : C.gold }}>{p.chegouAte}</b><span style={{ display: 'block', fontSize: 11, color: C.muted }}>último acesso {quandoBR(p.ultimo)}</span></span>
              <span style={{ color: C.muted, fontSize: 12 }}>{aberto === p.chave ? '▾' : '▸'}</span>
            </button>
            {aberto === p.chave && (
              <div style={{ padding: '4px 18px 16px 34px' }}>
                {p.passos.length === 0 && <div style={{ fontSize: 12, color: C.muted }}>Sem páginas registradas no período.</div>}
                {p.passos.map((s, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'baseline', fontSize: 12, padding: '3px 0', borderLeft: `2px solid ${corTipo[s.tipo]}`, paddingLeft: 10 }}>
                    <span style={{ color: C.muted, whiteSpace: 'nowrap', minWidth: 92 }}>{quandoBR(s.quando)}</span>
                    <span style={{ color: s.tipo === 'etapa' ? C.green : '#ddd', fontWeight: s.tipo === 'etapa' ? 700 : 400 }}>{s.texto.replace(/Plataforma › (\w+)/, (_m, a) => `Plataforma › ${labelAba(a)}`)}</span>
                  </div>
                ))}
                <div style={{ fontSize: 10, color: C.muted, marginTop: 8 }}>
                  <span style={{ color: C.gold }}>■</span> site · <span style={{ color: C.blue }}>■</span> dentro da plataforma · <span style={{ color: C.green }}>■</span> etapa (login, Pix, pagamento)
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  )
}

export default function AdminAnalytics() {
  const [tab, setTab] = useState<Tab>('geral')
  const [dias, setDias] = useState(30)
  const [abas, setAbas] = useState<any[]>([])
  const [funil, setFunil] = useState<any[]>([])
  const [tempo, setTempo] = useState<any[]>([])
  const [acoes, setAcoes] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [demo, setDemo] = useState<any[]>([])
  const [retencao, setRetencao] = useState<any[]>([])
  const [indicadores, setIndicadores] = useState<any[]>([])
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState<any | null>(null)
  const [form, setForm] = useState<any>({})
  const [salvando, setSalvando] = useState(false)
  const [erroEdit, setErroEdit] = useState('')
  const [confirmaNome, setConfirmaNome] = useState('')
  const [modoExcluir, setModoExcluir] = useState(false)
  const [recarregar, setRecarregar] = useState(0)
  // campanhas
  const [fPlanos, setFPlanos] = useState<string[]>([])
  const [fUf, setFUf] = useState('')
  const [fFac, setFFac] = useState('')
  const [fPeriodo, setFPeriodo] = useState('')
  const [fInativoMin, setFInativoMin] = useState('')
  const [fSoWhats, setFSoWhats] = useState(false)
  const [segmento, setSegmento] = useState<any[]>([])
  const [buscandoSeg, setBuscandoSeg] = useState(false)
  const [tplId, setTplId] = useState('motivacao')
  const [assunto, setAssunto] = useState(TEMPLATES_CAMPANHA[0].assunto)
  const [corpo, setCorpo] = useState(TEMPLATES_CAMPANHA[0].corpo)
  const [filtros, setFiltros] = useState<any[]>([])
  const [mk, setMk] = useState<Resumo | null>(null)
  const [erroMk, setErroMk] = useState('')
  const [fSituacao, setFSituacao] = useState('')
  const [titulo, setTitulo] = useState(TEMPLATES_CAMPANHA[0].titulo)
  const [botaoTexto, setBotaoTexto] = useState(TEMPLATES_CAMPANHA[0].botao[0])
  const [botaoUrl, setBotaoUrl] = useState(TEMPLATES_CAMPANHA[0].botao[1])
  const [fora, setFora] = useState<string[]>([])           // alunos desmarcados no envio
  const [lote, setLote] = useState<{ feitos: number; total: number } | null>(null)
  const [avisoLote, setAvisoLote] = useState<{ ok: boolean; texto: string } | null>(null)
  const [load, setLoad] = useState(true)

  useEffect(() => {
    let vivo = true
    setLoad(true)
    ;(async () => {
      try {
        const [a, f, t, ac, us, dm, rt, ind, fl] = await Promise.all([
          supabase.rpc('admin_abas_top', { dias }),
          supabase.rpc('admin_funil', { dias }),
          supabase.rpc('admin_tempo_dia', { dias: Math.min(dias, 30) }),
          supabase.rpc('admin_listas_acao'),
          supabase.rpc('admin_usuarios'),
          supabase.rpc('admin_demografia'),
          supabase.rpc('admin_retencao'),
          supabase.rpc('admin_indicadores_top'),
          supabase.rpc('admin_filtros_disponiveis'),
        ])
        if (!vivo) return
        setAbas((a.data as any[]) || [])
        setFunil((((f.data as any[]) || []) as any[]).sort((x, y) => x.ordem - y.ordem))
        setTempo((t.data as any[]) || [])
        setAcoes((ac.data as any[]) || [])
        setUsers(((us.data as any[]) || []).filter(u => !ehEquipe(u)))
        setDemo((dm.data as any[]) || [])
        setRetencao((rt.data as any[]) || [])
        setIndicadores((ind.data as any[]) || [])
        setFiltros((fl.data as any[]) || [])
      } finally { if (vivo) setLoad(false) }
    })()
    return () => { vivo = false }
  }, [dias, recarregar])

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const res = await fetch(`/api/admin/marketing?dias=${dias}`, { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` }, cache: 'no-store' })
        const j = await res.json()
        if (!vivo) return
        if (!res.ok) { setErroMk(j.error || 'Falha ao carregar receita e visitantes.'); return }
        setErroMk(''); setMk(j)
      } catch { if (vivo) setErroMk('Falha ao carregar receita e visitantes.') }
    })()
    return () => { vivo = false }
  }, [dias, recarregar])

  const travados = acoes.filter(a => a.tipo === 'cadastro_travado')
  const cortesiasSumidas = acoes.filter(a => a.tipo === 'cortesia_sumida')
  const leads = acoes.filter(a => a.tipo === 'lead_quente')
  const churn = acoes.filter(a => a.tipo === 'churn_risco')
  const power = acoes.filter(a => a.tipo === 'power_free')

  const totalAcessos = abas.reduce((s, x) => s + Number(x.acessos || 0), 0)
  const maxAba = Math.max(1, ...abas.map(x => Number(x.acessos || 0)))
  const cadastrados = Number(funil.find(f => f.ordem === 1)?.usuarios || 0)
  const ativos = Number(funil.find(f => f.ordem === 2)?.usuarios || 0)
  const pagantes = Number(funil.find(f => f.ordem === 5)?.usuarios || 0)
  const conv = cadastrados ? (pagantes / cadastrados * 100) : 0
  const minutos = tempo.reduce((s, x) => s + Number(x.minutos || 0), 0)
  const maxMin = Math.max(1, ...tempo.map(x => Number(x.minutos || 0)))

  const usersFiltrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return users
    return users.filter(u => [u.nome, u.email, u.cidade, u.uf, u.faculdade, u.plano].some((v: any) => String(v || '').toLowerCase().includes(q)))
  }, [users, busca])

  function abrirEdicao(u: any) {
    setEditando(u)
    setForm({ nome: u.nome || '', email: u.email || '', telefone: u.telefone || '', plano: String(u.plano || 'gratuito').toLowerCase(), cidade: u.cidade || '', uf: u.uf || '', faculdade: u.faculdade || '', periodo: u.periodo || '' })
    setErroEdit(''); setModoExcluir(false); setConfirmaNome('')
  }

  async function salvarUsuario() {
    if (!editando || salvando) return
    setSalvando(true); setErroEdit('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/admin/usuario', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ id: editando.id, ...form }),
      })
      const j = await res.json()
      if (!res.ok) { setErroEdit(j.error || 'Não foi possível salvar.'); return }
      setEditando(null); setRecarregar(n => n + 1)
    } catch { setErroEdit('Falha de conexão.') }
    finally { setSalvando(false) }
  }

  async function excluirUsuario() {
    if (!editando || salvando) return
    if (confirmaNome.trim() !== String(editando.nome || '').trim()) { setErroEdit('Digite o nome exatamente como aparece para confirmar.'); return }
    setSalvando(true); setErroEdit('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/admin/usuario', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ id: editando.id }),
      })
      const j = await res.json()
      if (!res.ok) { setErroEdit(j.error || 'Não foi possível excluir.'); return }
      setEditando(null); setRecarregar(n => n + 1)
    } catch { setErroEdit('Falha de conexão.') }
    finally { setSalvando(false) }
  }

  async function buscarSegmento() {
    setBuscandoSeg(true)
    try {
      const { data } = await supabase.rpc('admin_segmento', {
        p_planos: fPlanos.length ? fPlanos : null,
        p_uf: fUf || null,
        p_cidade: null,
        p_faculdade: fFac || null,
        p_periodo: fPeriodo || null,
        p_inativo_min: fInativoMin ? Number(fInativoMin) : null,
        p_inativo_max: null,
        p_so_whatsapp: fSoWhats,
      })
      setSegmento(((data as any[]) || []).filter(u => !ehEquipe(u)).filter(u => !fSituacao || mk?.situacao[u.id]?.situacao === fSituacao))
      setFora([]); setAvisoLote(null)
    } catch { setSegmento([]) }
    finally { setBuscandoSeg(false) }
  }

  const destinatarios = segmento.filter(u => u.email && !u.descadastrado && !fora.includes(u.id))

  async function chamarCampanha(corpoReq: Record<string, unknown>) {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/admin/campanha', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
      body: JSON.stringify({ assunto, titulo, corpo, botaoTexto, botaoUrl, ...corpoReq }),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(j.error || 'Falha no envio.')
    return j
  }

  async function enviarPreviaCampanha() {
    if (lote) return
    setAvisoLote(null); setLote({ feitos: 0, total: 1 })
    try { const j = await chamarCampanha({ acao: 'previa' }); setAvisoLote({ ok: true, texto: `Prévia enviada para ${j.para}.` }) }
    catch (e) { setAvisoLote({ ok: false, texto: e instanceof Error ? e.message : 'Falha no envio.' }) }
    finally { setLote(null) }
  }

  async function enviarCampanhaEmLote() {
    if (lote || destinatarios.length === 0) return
    const n = destinatarios.length
    if (!window.confirm(`Enviar "${assunto.replace(/,?\s*\{nome\},?\s*/g, ' ').trim()}" para ${n} aluno${n === 1 ? '' : 's'} agora?\n\nDepois de enviado não dá para desfazer.`)) return
    const campanha = `campanha_${tplId}_${Date.now().toString(36)}`
    const soma = { enviados: 0, descadastrados: 0, erros: 0 }
    let feitos = 0, limite = false, falha = '', ultimoErro = ''
    setAvisoLote(null); setLote({ feitos: 0, total: n })
    for (let i = 0; i < n && !limite && !falha; i += 10) {
      const ids = destinatarios.slice(i, i + 10).map(u => u.id)
      try {
        const j = await chamarCampanha({ acao: 'enviar', campanha, ids })
        soma.enviados += j.enviados; soma.descadastrados += j.descadastrados; soma.erros += j.erros
        limite = !!j.limite; ultimoErro = j.ultimoErro || ultimoErro
        feitos += ids.length; setLote({ feitos, total: n })
      } catch (e) { falha = e instanceof Error ? e.message : 'Falha no envio.' }
    }
    if (soma.enviados) { try { await chamarCampanha({ acao: 'finalizar', campanha }) } catch { /* o resumo não muda o que já foi enviado */ } }
    const partes = [`${soma.enviados} enviado${soma.enviados === 1 ? '' : 's'}`]
    if (soma.descadastrados) partes.push(`${soma.descadastrados} não quer${soma.descadastrados === 1 ? '' : 'em'} receber e-mails`)
    if (soma.erros) partes.push(`${soma.erros} com erro${ultimoErro ? ` (${ultimoErro})` : ''}`)
    if (limite) partes.push('parou no limite diário de envios; o restante fica para amanhã')
    if (falha) partes.push(`parou: ${falha}`)
    setAvisoLote({ ok: !falha && !soma.erros && !limite, texto: partes.join(' · ') })
    setLote(null); setRecarregar(x => x + 1)
  }

  function escolherTpl(id: string) {
    const t = TEMPLATES_CAMPANHA.find(x => x.id === id)
    if (!t) return
    setTplId(id); setAssunto(t.assunto); setCorpo(t.corpo); setTitulo(t.titulo); setBotaoTexto(t.botao[0]); setBotaoUrl(t.botao[1])
  }

  function enviarWhatsCampanha(u: any) {
    const tel = soDigitos(u.telefone)
    const txt = aplicar(corpo, u)
    if (!tel) { copiar(txt); alert(`${u.nome || 'Este usuário'} não tem WhatsApp cadastrado.\n\nA mensagem foi copiada.`); return }
    window.open(`https://wa.me/55${tel}?text=${encodeURIComponent(txt)}`, '_blank')
  }
  function exportarSegmentoCSV() {
    const cols = ['nome', 'email', 'telefone', 'plano', 'cidade', 'uf', 'faculdade', 'periodo', 'xp', 'dias_inativo']
    const linhas = [cols.join(','), ...segmento.map(u => cols.map(c => `"${String(u[c] ?? '').replace(/"/g, '""')}"`).join(','))]
    const blob = new Blob([linhas.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `tigerjus_campanha_${new Date().toISOString().slice(0, 10)}.csv`; a.click()
  }

  function exportarCSV() {
    const cols = ['nome', 'email', 'telefone', 'plano', 'cidade', 'uf', 'faculdade', 'periodo', 'xp', 'ultimo_acesso', 'dias_inativo', 'acessos']
    const linhas = [cols.join(','), ...usersFiltrados.map(u => cols.map(c => `"${String(u[c] ?? '').replace(/"/g, '""')}"`).join(','))]
    const blob = new Blob([linhas.join('\n')], { type: 'text/csv;charset=utf-8;' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `tigerjus_usuarios_${new Date().toISOString().slice(0, 10)}.csv`; a.click()
  }

  const kpi = (t: string, v: string, s: string, cor: string) => (
    <div style={{ ...C.card, flex: 1, minWidth: 145 }}>
      <div style={{ fontSize: 10, color: C.muted, textTransform: 'uppercase', letterSpacing: 1.4, fontWeight: 700 }}>{t}</div>
      <div style={{ fontSize: 27, fontWeight: 900, color: cor, marginTop: 5 }}>{v}</div>
      <div style={{ fontSize: 11, color: C.muted, marginTop: 2 }}>{s}</div>
    </div>
  )

  const TABS: { k: Tab; l: string; n?: number }[] = [
    { k: 'geral', l: '📈 Visão Geral' },
    { k: 'jornada', l: '🧭 Jornada' },
    { k: 'acoes', l: '🔥 Ações', n: leads.length + travados.length + churn.length },
    { k: 'usuarios', l: '👥 Usuários', n: users.length },
    { k: 'demografia', l: '🗺️ Demografia' },
    { k: 'retencao', l: '💰 Receita & Retenção' },
    { k: 'campanhas', l: '📣 Campanhas' },
  ]

  const listaAcao = (titulo: string, sub: string, itens: any[], cor: string, rotulo: (i: any) => string) => (
    <div style={C.card}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>{titulo}</div>
        <span style={{ fontSize: 11, fontWeight: 800, background: cor, color: '#111', padding: '2px 9px', borderRadius: 100 }}>{itens.length}</span>
      </div>
      <div style={{ fontSize: 11, color: C.muted, marginBottom: 10 }}>{sub}</div>
      {itens.length > 0 && (
        <button onClick={() => copiar(itens.map(x => x.email).filter(Boolean).join(', '))}
          style={{ marginBottom: 10, fontSize: 11, fontWeight: 700, padding: '5px 10px', borderRadius: 7, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.12)', background: 'transparent', color: '#999' }}>
          📋 Copiar todos os e-mails ({itens.length})
        </button>
      )}
      {itens.length === 0 && <div style={{ fontSize: 12, color: '#444' }}>Ninguém nesta lista agora.</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
        {itens.map((i, k) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '8px 10px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, borderLeft: `3px solid ${cor}` }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#eee', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.nome || '—'}</div>
              <div style={{ fontSize: 11, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {i.email || '—'}{i.telefone ? ` · 📱 ${i.telefone}` : ''}{i.uf ? ` · ${i.cidade || ''}/${i.uf}` : ''} · <span style={{ textTransform: 'uppercase' }}>{i.plano}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <span style={{ fontSize: 11, color: cor, fontWeight: 800, whiteSpace: 'nowrap' }}>{rotulo(i)}</span>
              <button onClick={() => abrirEmail(i)} title="Enviar e-mail com texto pronto" style={btnAcao}>📧</button>
              <button onClick={() => abrirWhats(i)} title={i.telefone ? `WhatsApp: ${i.telefone}` : 'Sem WhatsApp cadastrado — copia a mensagem'} style={{ ...btnAcao, opacity: i.telefone ? 1 : 0.4 }}>💬</button>
              <button onClick={() => copiar(i.email || '')} title="Copiar e-mail" style={btnAcao}>📋</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )

  const barras = (titulo: string, dados: { nome: string; a: number; b?: number }[], cor: string, sufixo = '') => (
    <div style={C.card}>
      <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 14, textTransform: 'uppercase', letterSpacing: 1, color: '#ddd' }}>{titulo}</div>
      {dados.length === 0 ? <div style={{ fontSize: 12, color: '#444' }}>Sem dados ainda.</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {dados.slice(0, 10).map((d, i) => {
            const max = Math.max(1, ...dados.map(x => x.a))
            return (
              <div key={i}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
                  <span style={{ fontWeight: 600, color: '#ddd' }}>{d.nome}</span>
                  <span style={{ color: C.muted }}>{fmt(d.a)}{sufixo}{d.b !== undefined ? ` · ${d.b} pagantes` : ''}</span>
                </div>
                <div style={{ height: 8, borderRadius: 100, background: 'rgba(255,255,255,0.06)' }}>
                  <div style={{ height: '100%', width: (d.a / max * 100) + '%', background: cor, borderRadius: 100 }} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )

  const dimensao = (d: string) => demo.filter(x => x.dimensao === d && x.valor !== '(não informado)')
    .map(x => ({ nome: x.valor, a: Number(x.usuarios), b: Number(x.pagantes) }))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 23, fontWeight: 900, color: '#fff' }}>📊 Inteligência de <span style={{ color: C.gold }}>Marketing</span></h1>
          <p style={{ fontSize: 12, color: C.muted }}>Quem são, o que fazem, quem está pronto pra comprar e quem você está prestes a perder.</p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          {PERIODOS.map(p => (
            <button key={p.d} onClick={() => setDias(p.d)} style={{ fontSize: 12, fontWeight: 700, padding: '6px 13px', borderRadius: 8, cursor: 'pointer', border: '1px solid ' + (dias === p.d ? C.gold : 'rgba(255,255,255,0.1)'), background: dias === p.d ? 'rgba(212,168,67,0.13)' : 'transparent', color: dias === p.d ? C.gold : C.muted }}>{p.l}</button>
          ))}
        </div>
      </div>

      {/* tabs */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: 10 }}>
        {TABS.map(t => (
          <button key={t.k} onClick={() => setTab(t.k)} style={{ fontSize: 13, fontWeight: tab === t.k ? 800 : 500, padding: '8px 14px', borderRadius: 8, cursor: 'pointer', border: 'none', background: tab === t.k ? 'rgba(212,168,67,0.12)' : 'transparent', color: tab === t.k ? C.gold : '#888', display: 'flex', alignItems: 'center', gap: 7 }}>
            {t.l}{t.n ? <span style={{ fontSize: 10, fontWeight: 800, background: tab === t.k ? C.gold : '#333', color: tab === t.k ? '#111' : '#999', borderRadius: 100, padding: '1px 7px' }}>{t.n}</span> : null}
          </button>
        ))}
      </div>

      {load ? <div style={{ ...C.card, textAlign: 'center', color: C.muted }}>Carregando inteligência…</div> : (
        <>
          {tab === 'jornada' && <JornadaVisitantes dias={dias} />}
          {tab === 'geral' && (
            <>
              <PainelAgora mk={mk} />
              {erroMk && <div style={{ ...C.card, color: C.red, fontSize: 12 }}>{erroMk}</div>}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {kpi('Receita do mês', mk ? reais(mk.receitaMes) : '…', mk ? `${mk.vendasMes} venda${mk.vendasMes === 1 ? '' : 's'} · mês anterior ${reais(mk.receitaMesAnterior)}` : 'pagamentos confirmados', C.green)}
                {kpi('Pagantes', fmt(pagantes), `${conv.toFixed(1).replace('.', ',')}% de ${fmt(cadastrados)} alunos`, C.green)}
                {kpi('Cortesias', mk ? String(mk.cortesias) : '…', 'plano liberado sem pagar', C.gold)}
                {kpi('Ativos', fmt(ativos), `de ${fmt(cadastrados)} alunos`, C.blue)}
                {kpi('Leads quentes', String(leads.length), 'sinal de compra', C.pink)}
                {kpi('Risco de churn', String(churn.length), 'pagantes sumidos', C.red)}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
                {barras(`Abas mais acessadas · ${fmt(totalAcessos)} acessos`, abas.map(a => ({ nome: labelAba(a.aba), a: Number(a.acessos) })), `linear-gradient(90deg,${C.gold},#E8621A)`)}
                <div style={C.card}>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 14, textTransform: 'uppercase', letterSpacing: 1, color: '#ddd' }}>Funil de conversão</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {funil.map((f, i) => {
                      const base = Number(funil[0]?.usuarios || 1)
                      const pct = base ? Number(f.usuarios) / base * 100 : 0
                      const cores = [C.blue, '#5eead4', C.gold, '#fb923c', C.green]
                      return (
                        <div key={i}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 3 }}>
                            <span style={{ fontWeight: 600, color: '#ddd' }}>{f.etapa}</span>
                            <span style={{ color: C.muted }}>{fmt(Number(f.usuarios))} · {pct.toFixed(0)}%</span>
                          </div>
                          <div style={{ height: 20, borderRadius: 5, background: 'rgba(255,255,255,0.05)' }}>
                            <div style={{ height: '100%', width: Math.max(pct, 2) + '%', background: cores[i % cores.length], borderRadius: 5 }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>
              {mk && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,440px),1fr))', gap: 16 }}>
                  <div style={C.card}>
                    <div style={tit}>De onde vêm os visitantes</div>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead><tr>{['Origem', 'Visitantes', 'Cadastros', 'Checkout', 'Pagou'].map((h, i) => <th key={h} style={{ ...th, textAlign: i ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                        <tbody>
                          {mk.origens.map(o => (
                            <tr key={o.origem} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                              <td style={{ padding: '8px 6px', color: '#ddd', fontWeight: 600 }}>{o.origem}</td>
                              <td style={tdN}>{o.visitantes}</td><td style={tdN}>{o.cadastros}</td><td style={tdN}>{o.checkout}</td>
                              <td style={{ ...tdN, color: o.pagou ? C.green : '#999' }}>{o.pagou}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div style={{ fontSize: 11, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>
                      Para reduzir o “Direto”, divulgue com os links marcados da aba Campanhas.{mk.medindoDesde ? ` Medindo desde ${quandoBR(mk.medindoDesde)}.` : ''}
                    </div>
                  </div>
                  {barras('Visitantes por dia', mk.porDia.slice(-10).map(x => ({ nome: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}`, a: x.n })), C.gold)}
                  {barras('Páginas mais visitadas', mk.paginas.map(x => ({ nome: PAGINA_NOME[x.pagina] || x.pagina, a: x.visitantes })), C.blue, ' visitantes')}
                  {barras('Aparelho', mk.aparelhos.map(x => ({ nome: x.nome, a: x.n })), C.purple, ' visitantes')}
                </div>
              )}
              <div style={C.card}>
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 14, textTransform: 'uppercase', letterSpacing: 1, color: '#ddd' }}>Engajamento por dia <span style={{ color: C.muted, fontWeight: 400 }}>({Math.round(minutos)} minutos no total)</span></div>
                {tempo.length === 0 ? <div style={{ fontSize: 12, color: '#444' }}>Sem dados ainda.</div> : (
                  <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 130 }}>
                    {tempo.map((t, i) => (
                      <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                        <div title={`${t.minutos} min · ${t.sessoes} sessões`} style={{ width: '100%', maxWidth: 24, height: (Number(t.minutos) / maxMin * 100) + 'px', minHeight: 2, background: `linear-gradient(180deg,${C.gold},#E8621A)`, borderRadius: '3px 3px 0 0' }} />
                        <span style={{ fontSize: 9, color: C.muted }}>{String(t.dia).slice(8, 10)}/{String(t.dia).slice(5, 7)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'acoes' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(310px,1fr))', gap: 16 }}>
              {listaAcao('🔥 Leads quentes', 'Esgotaram as questões, abriram os planos, foram ao checkout ou geraram Pix e ainda não compraram. Inclui quem está no Start ou no Pro e pode subir.', leads, C.pink, i => `${i.sinal} · ${i.valor}x`)}
              {listaAcao('🚪 Não conseguiram entrar', 'Criaram a conta, mas não confirmaram o e-mail. Peça para olharem o Spam.', travados, '#fb923c', i => Number(i.valor) === 0 ? 'hoje' : `há ${i.valor}d`)}
              {listaAcao('⭐ Usam muito e não pagam', 'Gratuitos e cortesias com 10 ou mais acessos em 30 dias. Os melhores para uma oferta.', power, C.blue, i => `${i.valor} acessos`)}
              {listaAcao('🎁 Cortesias paradas', 'Têm plano liberado e não entram há mais de 7 dias.', cortesiasSumidas, C.gold, i => `${i.valor}d sem entrar`)}
              {listaAcao('⚠️ Risco de churn', 'Pagantes que não entram há mais de 7 dias. Traga de volta.', churn, C.red, i => `${i.valor}d sem entrar`)}
            </div>
          )}

          {tab === 'usuarios' && (
            <div style={C.card}>
              <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail, cidade, faculdade…"
                  style={{ flex: 1, minWidth: 220, background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '9px 12px', color: '#fff', fontSize: 13, outline: 'none' }} />
                <button onClick={exportarCSV} style={{ background: C.gold, color: '#111', border: 'none', borderRadius: 8, padding: '9px 16px', fontSize: 12, fontWeight: 800, cursor: 'pointer' }}>⬇ Exportar CSV</button>
              </div>
              <div style={{ overflowX: 'auto', maxHeight: 560, overflowY: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ position: 'sticky', top: 0, background: '#1a1a1a' }}>
                      {['Nome', 'E-mail', 'WhatsApp', 'Plano', 'Situação', 'Cidade/UF', 'Faculdade', 'Per.', 'XP', 'Inativo', 'Acessos', ''].map(h => (
                        <th key={h} style={{ textAlign: 'left', padding: '9px 8px', color: C.muted, fontWeight: 700, fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, borderBottom: '1px solid rgba(255,255,255,0.08)', whiteSpace: 'nowrap' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {usersFiltrados.map((u, i) => {
                      const inat = Number(u.dias_inativo)
                      const sit = mk?.situacao[u.id]
                      const st = SITUACAO[sit?.situacao || '']
                      const pago = sit?.situacao === 'pagante'
                      return (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          <td style={{ padding: '9px 8px', color: '#eee', fontWeight: 600, whiteSpace: 'nowrap' }}>{u.nome || '—'}</td>
                          <td style={{ padding: '9px 8px', color: '#999' }}>{u.email || '—'}</td>
                          <td style={{ padding: '9px 8px', color: u.telefone ? '#34d399' : '#555' }}>{u.telefone || '—'}</td>
                          <td style={{ padding: '9px 8px' }}><span style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 100, background: pago ? 'rgba(52,211,153,0.15)' : 'rgba(255,255,255,0.06)', color: pago ? C.green : '#888', textTransform: 'uppercase' }}>{u.plano}</span></td>
                          <td style={{ padding: '9px 8px', whiteSpace: 'nowrap' }}>{st ? <span title={sit?.ate ? `Pago até ${quandoBR(sit.ate)}` : undefined} style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 100, background: st.bg, color: st.cor }}>{st.l}</span> : '—'}</td>
                          <td style={{ padding: '9px 8px', color: '#999', whiteSpace: 'nowrap' }}>{u.cidade ? `${u.cidade}/${u.uf || ''}` : '—'}</td>
                          <td style={{ padding: '9px 8px', color: '#999', maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.faculdade || '—'}</td>
                          <td style={{ padding: '9px 8px', color: '#999' }}>{u.periodo || '—'}</td>
                          <td style={{ padding: '9px 8px', color: C.gold, fontWeight: 700 }}>{fmt(Number(u.xp))}</td>
                          <td style={{ padding: '9px 8px', color: inat >= 7 ? C.red : '#999', fontWeight: inat >= 7 ? 700 : 400, whiteSpace: 'nowrap' }}>{inat >= 999 ? 'nunca' : `${inat}d`}</td>
                          <td style={{ padding: '9px 8px', color: '#999' }}>{fmt(Number(u.acessos))}</td>
                          <td style={{ padding: '9px 8px' }}>
                            <button onClick={() => abrirEdicao(u)} title="Editar / excluir" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6, cursor: 'pointer', fontSize: 12, padding: '4px 9px' }}>✏️</button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {usersFiltrados.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#444', fontSize: 13 }}>Nenhum usuário encontrado.</div>}
              </div>
            </div>
          )}

          {tab === 'demografia' && (
            <>
              <div style={{ fontSize: 12, color: C.muted, background: 'rgba(212,168,67,0.06)', border: '1px solid rgba(212,168,67,0.15)', borderRadius: 10, padding: '10px 14px' }}>
                💡 Dados vindos do <b>Meu Perfil</b>. Quanto mais gente preencher, mais preciso fica — considere dar XP por completar o perfil.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
                {barras('Top Estados (UF)', dimensao('uf'), C.blue)}
                {barras('Top Cidades', dimensao('cidade'), C.purple)}
                {barras('Top Faculdades', dimensao('faculdade'), C.pink)}
                {barras('Período do curso', dimensao('periodo'), C.green)}
              </div>
            </>
          )}

          {tab === 'retencao' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
                <div style={C.card}>
                  <div style={tit}>Receita real</div>
                  {[['Este mês', mk ? `${reais(mk.receitaMes)} · ${mk.vendasMes} venda${mk.vendasMes === 1 ? '' : 's'}` : '…'], ['Mês anterior', mk ? reais(mk.receitaMesAnterior) : '…'], [`Últimos ${dias} dias`, mk ? `${reais(mk.receitaPeriodo)} · ${mk.vendasPeriodo} venda${mk.vendasPeriodo === 1 ? '' : 's'}` : '…'], ['Pix gerados e não pagos', mk ? String(mk.pixNaoPagos) : '…']].map(([a, b]) => (
                    <div key={a} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 13, padding: '9px 0', borderTop: '1px solid rgba(255,255,255,0.05)' }}><span style={{ color: '#999' }}>{a}</span><b style={{ color: '#eee' }}>{b}</b></div>
                  ))}
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 8 }}>Só pagamentos confirmados de alunos. Contas admin e créditos de indicação não entram.</div>
                </div>
                <div style={C.card}>
                  <div style={tit}>Planos: quem paga e quem é cortesia</div>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead><tr>{['Plano', 'Pagantes', 'Cortesias', 'Total'].map((h, i) => <th key={h} style={{ ...th, textAlign: i ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                    <tbody>{(mk?.planos || []).map(x => (
                      <tr key={x.plano} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}><td style={{ padding: '8px 6px', color: '#ddd', fontWeight: 700, textTransform: 'uppercase' }}>{x.plano}</td><td style={{ ...tdN, color: x.pagantes ? C.green : '#999' }}>{x.pagantes}</td><td style={tdN}>{x.cortesias}</td><td style={tdN}>{x.total}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
                <div style={C.card}>
                  <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1, color: '#ddd' }}>Retenção</div>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 14 }}>Dos que se cadastraram, quantos voltaram depois de 1, 7 e 30 dias.</div>
                  <div style={{ display: 'flex', gap: 12 }}>
                    {retencao.map((r, i) => (
                      <div key={i} style={{ flex: 1, textAlign: 'center', background: 'rgba(255,255,255,0.03)', borderRadius: 10, padding: '14px 8px' }}>
                        <div style={{ fontSize: 11, color: C.muted, fontWeight: 700 }}>{r.janela}</div>
                        <div style={{ fontSize: 24, fontWeight: 900, color: Number(r.taxa) >= 40 ? C.green : Number(r.taxa) >= 20 ? C.gold : C.red, marginTop: 4 }}>{r.taxa ?? 0}%</div>
                        <div style={{ fontSize: 10, color: '#555', marginTop: 2 }}>{r.voltaram}/{r.coorte}</div>
                      </div>
                    ))}
                    {retencao.length === 0 && <div style={{ fontSize: 12, color: '#444' }}>Precisa de mais tempo de coleta.</div>}
                  </div>
                </div>
              </div>
              <div style={C.card}>
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1, color: '#ddd' }}>🤝 Quem traz clientes (indicações)</div>
                <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>Seus embaixadores. Quem converte indicação em pagante merece atenção especial.</div>
                {indicadores.length === 0 ? <div style={{ fontSize: 12, color: '#444' }}>Ninguém indicou ainda.</div> : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {indicadores.map((r, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 8 }}>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#eee' }}>{r.nome || '—'}</div>
                          <div style={{ fontSize: 11, color: C.muted }}>{r.email} · código {r.codigo}</div>
                        </div>
                        <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ fontSize: 13, fontWeight: 800, color: C.gold }}>{r.indicados} indicados</div>
                          <div style={{ fontSize: 11, color: C.green }}>{r.pagantes} viraram pagantes</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

          {tab === 'campanhas' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16 }}>
                {/* 1) Público */}
                <div style={C.card}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#fff', marginBottom: 3 }}>1. Escolha o público</div>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 14 }}>Combine os filtros. Vazio = todos.</div>

                  <label style={lblC}>Situação</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {[['', 'Todos'], ['cortesia', 'Cortesias'], ['gratuito', 'Gratuitos'], ['pagante', 'Pagantes']].map(([k, l]) => (
                      <button key={k} onClick={() => setFSituacao(k)} disabled={!!k && !mk}
                        style={{ fontSize: 11, fontWeight: 700, padding: '5px 11px', borderRadius: 100, cursor: 'pointer', border: '1px solid ' + (fSituacao === k ? C.gold : 'rgba(255,255,255,0.12)'), background: fSituacao === k ? 'rgba(212,168,67,0.15)' : 'transparent', color: fSituacao === k ? C.gold : '#888' }}>{l}</button>
                    ))}
                  </div>

                  <label style={lblC}>Planos</label>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {['gratuito', 'start', 'pro', 'elite'].map(p => {
                      const on = fPlanos.includes(p)
                      return (
                        <button key={p} onClick={() => setFPlanos(on ? fPlanos.filter(x => x !== p) : [...fPlanos, p])}
                          style={{ fontSize: 11, fontWeight: 700, padding: '5px 11px', borderRadius: 100, cursor: 'pointer', textTransform: 'uppercase', border: '1px solid ' + (on ? C.gold : 'rgba(255,255,255,0.12)'), background: on ? 'rgba(212,168,67,0.15)' : 'transparent', color: on ? C.gold : '#888' }}>{p}</button>
                      )
                    })}
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <label style={lblC}>Estado (UF)</label>
                      <select value={fUf} onChange={e => setFUf(e.target.value)} style={inpC}>
                        <option value="">Todos</option>
                        {filtros.filter(f => f.dimensao === 'uf').map((f, i) => <option key={i} value={f.valor}>{f.valor} ({f.qtd})</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={lblC}>Período</label>
                      <select value={fPeriodo} onChange={e => setFPeriodo(e.target.value)} style={inpC}>
                        <option value="">Todos</option>
                        {filtros.filter(f => f.dimensao === 'periodo').map((f, i) => <option key={i} value={f.valor}>{f.valor} ({f.qtd})</option>)}
                      </select>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={lblC}>Faculdade</label>
                      <select value={fFac} onChange={e => setFFac(e.target.value)} style={inpC}>
                        <option value="">Todas</option>
                        {filtros.filter(f => f.dimensao === 'faculdade').map((f, i) => <option key={i} value={f.valor}>{f.valor} ({f.qtd})</option>)}
                      </select>
                    </div>
                    <div>
                      <label style={lblC}>Inativo há (dias)</label>
                      <input value={fInativoMin} onChange={e => setFInativoMin(e.target.value.replace(/\D/g, ''))} placeholder="ex.: 7" inputMode="numeric" style={inpC} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: '#bbb', cursor: 'pointer', paddingBottom: 9 }}>
                        <input type="checkbox" checked={fSoWhats} onChange={e => setFSoWhats(e.target.checked)} />
                        Só com WhatsApp
                      </label>
                    </div>
                  </div>

                  <button onClick={buscarSegmento} disabled={buscandoSeg}
                    style={{ width: '100%', marginTop: 14, background: C.gold, color: '#111', border: 'none', borderRadius: 8, padding: '10px', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>
                    {buscandoSeg ? 'Buscando…' : '🔎 Ver público'}
                  </button>
                </div>

                {/* 2) Mensagem */}
                <div style={C.card}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#fff', marginBottom: 3 }}>2. Escreva a mensagem</div>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 12 }}>Use <b style={{ color: C.gold }}>{'{nome}'}</b> pra personalizar com o nome da pessoa.</div>

                  <label style={lblC}>Modelo pronto</label>
                  <select value={tplId} onChange={e => escolherTpl(e.target.value)} style={{ ...inpC, marginBottom: 12 }}>
                    {TEMPLATES_CAMPANHA.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </select>

                  <label style={lblC}>Assunto (e-mail)</label>
                  <input value={assunto} onChange={e => setAssunto(e.target.value)} style={{ ...inpC, marginBottom: 12 }} />

                  <label style={lblC}>Título dentro do e-mail</label>
                  <input value={titulo} onChange={e => setTitulo(e.target.value)} style={{ ...inpC, marginBottom: 12 }} />

                  <label style={lblC}>Mensagem</label>
                  <textarea value={corpo} onChange={e => setCorpo(e.target.value)} rows={9}
                    style={{ ...inpC, resize: 'vertical', lineHeight: 1.6, fontFamily: 'inherit' }} />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                    <div><label style={lblC}>Texto do botão</label><input value={botaoTexto} onChange={e => setBotaoTexto(e.target.value)} style={inpC} /></div>
                    <div><label style={lblC}>Link do botão</label><input value={botaoUrl} onChange={e => setBotaoUrl(e.target.value)} style={inpC} /></div>
                  </div>
                </div>
              </div>

              {/* 3) Disparo */}
              <div style={C.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 4 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>3. Enviar</div>
                  {segmento.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button onClick={() => copiar(segmento.map(u => u.email).filter(Boolean).join(', '))} style={btnSec}>📋 Copiar e-mails ({segmento.length})</button>
                      <button onClick={() => copiar(segmento.map(u => u.telefone).filter(Boolean).map(t => '55' + t).join(', '))} style={btnSec}>📱 Copiar WhatsApps ({segmento.filter(u => u.telefone).length})</button>
                      <button onClick={exportarSegmentoCSV} style={{ ...btnSec, borderColor: C.gold, color: C.gold }}>⬇ Baixar CSV</button>
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 11, color: C.muted, marginBottom: 14 }}>
                  {segmento.length === 0
                    ? 'Escolha o público acima e clique em "Ver público".'
                    : `${segmento.length} pessoa(s) no segmento. Desmarque quem não deve receber.`}
                </div>

                {segmento.length > 0 && (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
                    <button onClick={enviarPreviaCampanha} disabled={!!lote} style={{ ...btnSec, padding: '10px 16px', fontSize: 12 }}>👁 Enviar prévia para mim</button>
                    <button onClick={enviarCampanhaEmLote} disabled={!!lote || destinatarios.length === 0}
                      style={{ background: C.gold, color: '#111', border: 'none', borderRadius: 8, padding: '10px 18px', fontSize: 13, fontWeight: 800, cursor: lote ? 'wait' : 'pointer', opacity: lote || destinatarios.length === 0 ? 0.6 : 1 }}>
                      {lote ? `Enviando… ${lote.feitos} de ${lote.total}` : `🚀 Enviar e-mail para ${destinatarios.length}`}
                    </button>
                    {lote && <span style={{ fontSize: 11, color: C.muted }}>Não feche esta página até terminar.</span>}
                  </div>
                )}
                {avisoLote && <div role="status" style={{ marginBottom: 14, fontSize: 12, borderRadius: 8, padding: '10px 12px', color: avisoLote.ok ? C.green : '#fb923c', background: avisoLote.ok ? 'rgba(52,211,153,0.08)' : 'rgba(251,146,60,0.08)', border: `1px solid ${avisoLote.ok ? 'rgba(52,211,153,0.25)' : 'rgba(251,146,60,0.25)'}` }}>{avisoLote.texto}</div>}

                {segmento.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
                    {segmento.map((u, k) => (
                      <div key={k} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 12px', background: 'rgba(255,255,255,0.03)', borderRadius: 8, borderLeft: `3px solid ${C.gold}` }}>
                        <input type="checkbox" aria-label={`Enviar para ${u.nome || u.email}`} checked={!fora.includes(u.id)} onChange={e => setFora(f => e.target.checked ? f.filter(x => x !== u.id) : [...f, u.id])} style={{ flexShrink: 0 }} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: '#eee', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.nome || '—'}</div>
                          <div style={{ fontSize: 11, color: C.muted, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {u.email}{u.telefone ? ` · 📱 ${u.telefone}` : ''} · <span style={{ textTransform: 'uppercase' }}>{u.plano}</span>{u.uf ? ` · ${u.uf}` : ''}{Number(u.dias_inativo) >= 7 ? ` · ${u.dias_inativo}d inativo` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 7, flexShrink: 0 }}>
                          <button onClick={() => enviarWhatsCampanha(u)} title={u.telefone ? `WhatsApp: ${u.telefone}` : 'Sem WhatsApp — copia a mensagem'} style={{ ...btnAcao, opacity: u.telefone ? 1 : 0.4 }}>💬</button>
                          <button onClick={() => copiar(aplicar(corpo, u))} title="Copiar mensagem personalizada" style={btnAcao}>📋</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 14, fontSize: 11, color: C.muted, background: 'rgba(212,168,67,0.06)', border: '1px solid rgba(212,168,67,0.15)', borderRadius: 8, padding: '9px 12px' }}>
                  💡 Limite de 90 e-mails por dia, somando os agentes da Toca. Quem pediu para não receber fica de fora, e você recebe um resumo no fim.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 16 }}>
                <div style={C.card}>
                  <div style={tit}>Resultado dos e-mails · {dias} dias</div>
                  {!mk || mk.emails.length === 0 ? <div style={{ fontSize: 12, color: '#444' }}>Nenhum e-mail enviado no período.</div> : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                        <thead><tr>{['E-mail', 'Enviados', 'Abriram', 'Clicaram'].map((h, i) => <th key={h} style={{ ...th, textAlign: i ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                        <tbody>{mk.emails.map(x => (
                          <tr key={x.chave} style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                            <td style={{ padding: '8px 6px', color: '#ddd', maxWidth: 260 }}>{x.campanha ? x.nome : `Agente ${x.nome}`}<span style={{ display: 'block', fontSize: 10, color: C.muted }}>último em {quandoBR(x.quando)}</span></td>
                            <td style={tdN}>{x.enviados}</td>
                            <td style={tdN}>{x.abertos} · {Math.round(x.abertos / x.enviados * 100)}%</td>
                            <td style={{ ...tdN, color: x.clicados ? C.green : '#999' }}>{x.clicados} · {Math.round(x.clicados / x.enviados * 100)}%</td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 10, lineHeight: 1.5 }}>Conta os e-mails enviados a partir de 19/12/2026; os anteriores não tinham medição. Alguns aplicativos abrem imagens sozinhos ou as bloqueiam: confie mais nos cliques.</div>
                </div>
                <div style={C.card}>
                  <div style={tit}>Links para divulgar</div>
                  <div style={{ fontSize: 11, color: C.muted, marginBottom: 6 }}>Use o link certo em cada lugar e o painel mostra de onde veio cada visita.</div>
                  {LINKS_DIVULGACAO.map(l => {
                    const o = mk?.origens.find(x => x.origem === l.origem)
                    return (
                      <div key={l.url} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '10px 0', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: '#ddd' }}>{l.onde}</div>
                          <div style={{ fontSize: 12, color: C.gold, overflowWrap: 'anywhere' }}>{l.url.replace('https://', '')}</div>
                          <div style={{ fontSize: 11, color: C.muted }}>{o?.visitantes || 0} visitantes · {o?.cadastros || 0} cadastros</div>
                        </div>
                        <button onClick={() => copiar(l.url)} style={{ ...btnSec, flexShrink: 0 }}>📋 Copiar</button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )}

      {/* ── Modal editar / excluir usuário ── */}
      {editando && (
        <div onClick={() => !salvando && setEditando(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 600, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={e => e.stopPropagation()}
            style={{ width: '100%', maxWidth: 560, maxHeight: '88vh', overflowY: 'auto', background: '#1a1a1a', border: '1px solid rgba(212,168,67,0.25)', borderRadius: 16, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <div style={{ fontSize: 17, fontWeight: 900, color: '#fff' }}>Editar usuário</div>
              <button onClick={() => setEditando(null)} style={{ background: 'none', border: 'none', color: '#666', fontSize: 20, cursor: 'pointer' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: C.muted, marginBottom: 18 }}>Alterações valem imediatamente. Mudar o e-mail troca também o login da pessoa.</div>

            {!modoExcluir ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {[
                    { k: 'nome', l: 'Nome', span: 2 },
                    { k: 'email', l: 'E-mail (login)', span: 2 },
                    { k: 'telefone', l: 'WhatsApp (DDD + número)', span: 1 },
                    { k: 'cidade', l: 'Cidade', span: 1 },
                    { k: 'uf', l: 'UF', span: 1 },
                    { k: 'periodo', l: 'Período', span: 1 },
                    { k: 'faculdade', l: 'Faculdade', span: 2 },
                  ].map(f => (
                    <div key={f.k} style={{ gridColumn: f.span === 2 ? '1 / -1' : undefined }}>
                      <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: C.muted, marginBottom: 5 }}>{f.l}</label>
                      <input value={form[f.k] ?? ''} onChange={e => setForm({ ...form, [f.k]: e.target.value })}
                        style={{ width: '100%', background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '9px 11px', color: '#fff', fontSize: 13, outline: 'none' }} />
                    </div>
                  ))}
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: C.muted, marginBottom: 5 }}>Plano</label>
                    <select value={form.plano ?? 'gratuito'} onChange={e => setForm({ ...form, plano: e.target.value })}
                      style={{ width: '100%', background: '#111', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, padding: '9px 11px', color: '#fff', fontSize: 13, outline: 'none' }}>
                      {['gratuito', 'start', 'pro', 'elite'].map(p => <option key={p} value={p}>{p.toUpperCase()}</option>)}
                    </select>
                  </div>
                </div>

                {erroEdit && <div style={{ marginTop: 12, fontSize: 12, color: C.red, fontWeight: 600 }}>{erroEdit}</div>}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, gap: 10 }}>
                  <button onClick={() => { setModoExcluir(true); setErroEdit('') }}
                    style={{ background: 'none', border: '1px solid rgba(248,113,113,0.4)', color: C.red, borderRadius: 8, padding: '9px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>🗑 Excluir usuário</button>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => setEditando(null)} disabled={salvando}
                      style={{ background: 'none', border: '1px solid rgba(255,255,255,0.12)', color: '#999', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer' }}>Cancelar</button>
                    <button onClick={salvarUsuario} disabled={salvando}
                      style={{ background: C.gold, border: 'none', color: '#111', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>{salvando ? 'Salvando…' : '💾 Salvar'}</button>
                  </div>
                </div>
              </>
            ) : (
              <div>
                <div style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', borderRadius: 10, padding: 14, marginBottom: 14 }}>
                  <div style={{ fontSize: 13, fontWeight: 800, color: C.red, marginBottom: 6 }}>⚠️ Isso é irreversível</div>
                  <div style={{ fontSize: 12, color: '#bbb', lineHeight: 1.6 }}>
                    A conta de <b style={{ color: '#fff' }}>{editando.nome}</b> ({editando.email}) será excluída, junto com o login. O histórico dessa pessoa se perde.
                  </div>
                </div>
                <label style={{ display: 'block', fontSize: 11, color: C.muted, marginBottom: 6 }}>
                  Para confirmar, digite o nome exatamente: <b style={{ color: '#fff' }}>{editando.nome}</b>
                </label>
                <input value={confirmaNome} onChange={e => setConfirmaNome(e.target.value)} placeholder={editando.nome}
                  style={{ width: '100%', background: '#111', border: '1px solid rgba(248,113,113,0.35)', borderRadius: 8, padding: '9px 11px', color: '#fff', fontSize: 13, outline: 'none' }} />
                {erroEdit && <div style={{ marginTop: 10, fontSize: 12, color: C.red, fontWeight: 600 }}>{erroEdit}</div>}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
                  <button onClick={() => { setModoExcluir(false); setErroEdit(''); setConfirmaNome('') }} disabled={salvando}
                    style={{ background: 'none', border: '1px solid rgba(255,255,255,0.12)', color: '#999', borderRadius: 8, padding: '9px 16px', fontSize: 13, cursor: 'pointer' }}>Voltar</button>
                  <button onClick={excluirUsuario} disabled={salvando || confirmaNome.trim() !== String(editando.nome || '').trim()}
                    style={{ background: confirmaNome.trim() === String(editando.nome || '').trim() ? C.red : '#333', border: 'none', color: '#fff', borderRadius: 8, padding: '9px 20px', fontSize: 13, fontWeight: 800, cursor: 'pointer' }}>{salvando ? 'Excluindo…' : 'Excluir definitivamente'}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
