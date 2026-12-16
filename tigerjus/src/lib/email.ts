// Envio de e-mails do TigerJus via Resend (https://resend.com).
// Usado pela Toca do Tigre (agentes) e por avisos do sistema.
//
// Variáveis de ambiente (Vercel):
//   RESEND_API_KEY  chave da API (secret)
//   RESEND_FROM     remetente, ex.: TigerJus <tigre@mail.tigerjus.com.br>
//   EMAIL_ADMIN     reply-to dos alunos e destino dos avisos internos
//   NEXT_PUBLIC_APP_URL  URL pública do site (links e descadastro)
//
// Regras:
//   - um e-mail por destinatário (nunca vários no mesmo "to");
//   - todo envio é registrado em public.email_envios;
//   - e-mails de relacionamento (marketing) respeitam o opt-out da LGPD;
//     avisos transacionais/teste passam `marketing: false`.

import { supabaseAdmin } from '@/lib/supabase'

const RESEND_URL = 'https://api.resend.com/emails'
const FUSO = 'America/Porto_Velho'
const OURO = '#D4A843'

export type BotaoEmail = { texto: string; url: string }

export type ConteudoEmail = {
  nome?: string | null        // primeiro nome do destinatário (saudação)
  titulo: string              // título grande no topo do corpo
  paragrafos: string[]        // corpo, um item por parágrafo (texto simples)
  botao?: BotaoEmail          // ação principal, quando houver
  agente?: { emoji: string; nome: string } // assinatura do agente da Toca
  linkDescadastro?: string    // presente apenas em e-mails de relacionamento
}

export type EnvioEmail = {
  para: string
  assunto: string
  conteudo: ConteudoEmail
  tipo: string                // ex.: 'teste', 'boas_vindas', 'reativacao'
  agente?: string             // slug do agente (ex.: 'arara')
  userId?: string | null
  marketing?: boolean         // default true: respeita opt-out e põe descadastro
}

export type ResultadoEnvio =
  | { ok: true; id: string }
  | { ok: false; erro: string; ignorado?: boolean }

// ─── Horário de Porto Velho ──────────────────────────────────────────────────

function horaPortoVelho(agora = new Date()): number {
  const h = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: 'numeric', hourCycle: 'h23' }).format(agora)
  return Number(h)
}

function dataPortoVelho(agora = new Date()): string {
  // AAAA-MM-DD no fuso de Porto Velho
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
}

export function saudacao(agora = new Date()): string {
  const h = horaPortoVelho(agora)
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

// ─── Mensagem de otimismo do dia (muda a cada dia, mesma para todos) ────────

const OTIMISMO = [
  'Cada questão resolvida hoje é um degrau a menos até a sua carteira da OAB.',
  'Constância vence talento que não treina. Um pouco por dia já é muito.',
  'O tigre não caça todos os dias com sorte; caça todos os dias com treino.',
  'Errar no treino é o jeito mais barato de acertar na prova.',
  'Sua aprovação está sendo construída agora, uma lei seca por vez.',
  'Quem revisa hoje lembra amanhã. Quem lembra amanhã, marca certo no dia da prova.',
  'Não compare o seu capítulo 3 com o capítulo 20 de ninguém. Siga no seu ritmo.',
  'Dez minutos de estudo valem mais que uma hora de intenção.',
  'A banca muda a questão; o artigo continua o mesmo. Domine o artigo.',
  'Cansou? Descanse. Só não desista.',
  'O seu futuro escritório agradece cada hora de estudo de hoje.',
  'Disciplina é lembrar o que você quer de verdade.',
  'A prova é um dia; a preparação é todo dia. E todo dia conta.',
  'Você já sabe mais do que sabia ontem. Isso é evolução.',
  'Foco no próximo passo, não na escada inteira.',
  'Quem estuda com método não depende de sorte.',
  'Um tigre não se distrai com o barulho da selva. Mantenha o foco.',
  'Cada acerto é prova de que o seu esforço está funcionando.',
  'Comece pelo que é possível agora. O resto vem atrás.',
  'Hábito pequeno, resultado grande.',
  'Aprovação é a soma de dias comuns bem aproveitados.',
  'Confie no processo: a repetição transforma dúvida em certeza.',
  'Se hoje foi difícil, amanhã você estará mais preparado.',
  'Ninguém nasce sabendo Processo Civil. Todo mundo aprende estudando.',
  'Seu esforço de hoje é o argumento mais forte a favor da sua aprovação.',
  'Uma questão por vez, um dia por vez, até a carteira na mão.',
  'Quem mantém o ritmo chega mais longe do que quem corre e para.',
  'A lei seca é o seu mapa. Quanto mais você lê, menos se perde.',
  'Grandes advogados também já foram estudantes com dúvidas.',
  'Acredite: você está mais perto do que imagina.',
  'Estude como um Tigre: com foco, força e constância.',
]

export function otimismoDoDia(agora = new Date()): string {
  const [a, m, d] = dataPortoVelho(agora).split('-').map(Number)
  const dias = Math.floor(Date.UTC(a, m - 1, d) / 86_400_000)
  return OTIMISMO[dias % OTIMISMO.length]
}

// ─── Modelo HTML + texto ─────────────────────────────────────────────────────

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function primeiroNome(nome?: string | null): string {
  const n = (nome || '').trim().split(/\s+/)[0] || ''
  return n ? n.charAt(0).toUpperCase() + n.slice(1).toLowerCase() : ''
}

export function montarEmail(c: ConteudoEmail, agora = new Date()): { html: string; text: string } {
  // Identidade aprovada pelo Jomar (16/12/2026): tigre no topo, cartão escuro com
  // "ESTUDE COMO UM TIGRE" em dourado e saudação só com o período ("Bom dia,").
  const saud = `${saudacao(agora)},`
  const frase = otimismoDoDia(agora)
  const assinaturaAgente = c.agente ? `${c.agente.emoji} ${c.agente.nome}, da Toca do Tigre` : ''
  const DOURADO = '#C8A74C'
  const FONTE = "'Helvetica Neue',Helvetica,Arial,sans-serif"
  const hero = `${urlBase()}/email/hero-tigre.jpg`

  const paragrafosHtml = c.paragrafos
    .map(p => `<p style="margin:0 0 18px;font-family:${FONTE};font-size:16px;line-height:1.65;color:#E8E8E8;">${esc(p)}</p>`)
    .join('')

  const botaoHtml = c.botao
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:6px 0 26px;"><tr><td bgcolor="${DOURADO}" style="border-radius:10px;background:${DOURADO};">
         <a href="${esc(c.botao.url)}" target="_blank" style="display:inline-block;padding:15px 30px;font-family:${FONTE};font-size:15px;font-weight:800;color:#141414;text-decoration:none;letter-spacing:.4px;">${esc(c.botao.texto)}</a>
       </td></tr></table>`
    : ''

  const descadastroHtml = c.linkDescadastro
    ? `<p style="margin:16px 0 0;font-family:${FONTE};font-size:11px;line-height:1.5;color:#6E6E6E;">Você recebe este e-mail porque tem conta no TigerJus. <a href="${esc(c.linkDescadastro)}" style="color:#8A8A8A;">Não quero mais receber estes e-mails</a>.</p>`
    : ''

  const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><style>@media only screen and (max-width:480px){.tj-hdr{font-size:22px !important;letter-spacing:0 !important;}}</style><title>${esc(c.titulo)}</title></head>
<body style="margin:0;padding:0;background:#131313;" bgcolor="#131313">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#131313" style="background:#131313;">
<tr><td align="center" style="padding:0;">
  <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" bgcolor="#131313" style="width:100%;max-width:600px;background:#131313;">
    <tr><td style="padding:0;line-height:0;font-size:0;">
      <img src="${hero}" width="600" alt="TigerJus — Estude como um Tigre" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;">
    </td></tr>
    <tr><td style="padding:22px 20px 32px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#1A1A1A" style="background:#1A1A1A;border:1px solid #2A2A2A;border-radius:16px;">
        <tr><td align="center" style="padding:20px 16px 16px;border-bottom:2px solid ${DOURADO};">
          <p class="tj-hdr" style="margin:0;font-family:${FONTE};font-size:30px;line-height:1.15;font-weight:300;letter-spacing:.5px;color:${DOURADO};">ESTUDE COMO UM TIGRE</p>
        </td></tr>
        <tr><td style="padding:26px 26px 6px;">
          <p style="margin:0 0 10px;font-family:${FONTE};font-size:15px;color:#B5B5B5;">${esc(saud)}</p>
          <h1 style="margin:0 0 22px;font-family:${FONTE};font-size:24px;line-height:1.3;font-weight:700;color:#FFFFFF;">${esc(c.titulo)}</h1>
          ${paragrafosHtml}
          ${botaoHtml}
          <p style="margin:6px 0 0;font-family:${FONTE};font-size:15px;color:#E8E8E8;">Conte com a gente,</p>
          <p style="margin:4px 0 0;font-family:${FONTE};font-size:17px;font-weight:800;letter-spacing:2.5px;color:${DOURADO};">TIGERJUS</p>
          ${assinaturaAgente ? `<p style="margin:3px 0 0;font-family:${FONTE};font-size:12px;color:#8A8A8A;">${esc(assinaturaAgente)}</p>` : ''}
        </td></tr>
        <tr><td style="padding:22px 26px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#21201B" style="background:#21201B;border:1px solid #3A3424;border-radius:12px;">
            <tr><td style="padding:14px 16px;">
              <p style="margin:0 0 5px;font-family:${FONTE};font-size:11px;font-weight:700;letter-spacing:1.6px;color:${DOURADO};">💛 MENSAGEM DO DIA</p>
              <p style="margin:0;font-family:${FONTE};font-size:14px;line-height:1.5;color:#DDDDDD;font-style:italic;">${esc(frase)}</p>
            </td></tr>
          </table>
          ${descadastroHtml}
        </td></tr>
      </table>
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`

  const linhas = [
    saud,
    '',
    c.titulo.toUpperCase(),
    '',
    ...c.paragrafos.flatMap(p => [p, '']),
    ...(c.botao ? [`${c.botao.texto}: ${c.botao.url}`, ''] : []),
    'Conte com a gente,',
    'TIGERJUS',
    ...(assinaturaAgente ? [assinaturaAgente] : []),
    '',
    '---',
    `Mensagem do dia: ${frase}`,
    ...(c.linkDescadastro ? ['', `Não quer mais receber estes e-mails? ${c.linkDescadastro}`] : []),
  ]
  return { html, text: linhas.join('\n') }
}

// ─── Descadastro (LGPD) ──────────────────────────────────────────────────────

export function urlBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'https://www.tigerjus.com.br').replace(/\/+$/, '')
}

/** Retorna { optout, token } do usuário, criando o registro se não existir. */
async function preferencias(userId: string): Promise<{ optout: boolean; token: string } | null> {
  const db = supabaseAdmin()
  const { data } = await db.from('email_preferencias').select('optout, token').eq('user_id', userId).maybeSingle()
  if (data) return { optout: !!data.optout, token: String(data.token) }
  const { data: novo } = await db
    .from('email_preferencias')
    .upsert({ user_id: userId }, { onConflict: 'user_id' })
    .select('optout, token')
    .single()
  return novo ? { optout: !!novo.optout, token: String(novo.token) } : null
}

// ─── Envio ───────────────────────────────────────────────────────────────────

async function registrar(linha: {
  destinatario: string; user_id?: string | null; assunto: string; tipo: string
  agente?: string | null; status: 'enviado' | 'erro' | 'ignorado'; resend_id?: string | null; erro?: string | null
}) {
  try {
    await supabaseAdmin().from('email_envios').insert(linha)
  } catch {
    // o registro nunca derruba o envio
  }
}

export async function enviarEmail(e: EnvioEmail): Promise<ResultadoEnvio> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.RESEND_FROM
  const replyTo = process.env.EMAIL_ADMIN
  const para = (e.para || '').trim().toLowerCase()
  const marketing = e.marketing !== false
  const base = { destinatario: para, user_id: e.userId ?? null, assunto: e.assunto, tipo: e.tipo, agente: e.agente ?? null }

  if (!key || !from) {
    await registrar({ ...base, status: 'erro', erro: 'RESEND_API_KEY ou RESEND_FROM ausente' })
    return { ok: false, erro: 'Configuração de e-mail ausente' }
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) {
    await registrar({ ...base, status: 'erro', erro: 'E-mail inválido' })
    return { ok: false, erro: 'E-mail inválido' }
  }

  const conteudo: ConteudoEmail = { ...e.conteudo }
  const headers: Record<string, string> = {}

  if (marketing && e.userId) {
    const pref = await preferencias(e.userId)
    if (pref?.optout) {
      await registrar({ ...base, status: 'ignorado', erro: 'Descadastrado (opt-out)' })
      return { ok: false, erro: 'Destinatário descadastrado', ignorado: true }
    }
    if (pref) {
      const link = `${urlBase()}/api/email/descadastrar?t=${pref.token}`
      conteudo.linkDescadastro = link
      headers['List-Unsubscribe'] = `<${link}>`
      headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'
    }
  }

  const { html, text } = montarEmail(conteudo)

  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [para],
        subject: e.assunto,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
        ...(Object.keys(headers).length ? { headers } : {}),
        tags: [
          { name: 'tipo', value: e.tipo.replace(/[^a-zA-Z0-9_-]/g, '_') },
          ...(e.agente ? [{ name: 'agente', value: e.agente.replace(/[^a-zA-Z0-9_-]/g, '_') }] : []),
        ],
      }),
    })
    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string }
    if (!res.ok || !json.id) {
      const erro = `${res.status} ${json.name || ''} ${json.message || ''}`.trim()
      await registrar({ ...base, status: 'erro', erro })
      return { ok: false, erro }
    }
    await registrar({ ...base, status: 'enviado', resend_id: json.id })
    return { ok: true, id: json.id }
  } catch (err) {
    const erro = err instanceof Error ? err.message : 'Falha de rede'
    await registrar({ ...base, status: 'erro', erro })
    return { ok: false, erro }
  }
}
