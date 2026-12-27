// Envio de e-mails do TigerJus via Resend (https://resend.com).
// Usado pela Toca do Tigre (agentes) e por avisos do sistema.
//
// Variáveis de ambiente (Vercel):
//   RESEND_API_KEY  chave da API (secret)
//   RESEND_FROM     remetente, ex.: TigerJus <tigre@mail.tigerjus.com.br>
//   EMAIL_ADMIN     reply-to dos alunos, destino dos avisos internos e do resumo de envios
//   NEXT_PUBLIC_APP_URL  URL pública do site (links e descadastro)
//
// Regras:
//   - um e-mail por destinatário (nunca vários no mesmo "to");
//   - todo envio é registrado em public.email_envios;
//   - e-mails de relacionamento (marketing) respeitam o opt-out da LGPD;
//     avisos transacionais/teste passam `marketing: false`;
//   - o administrador recebe UM resumo por rodada de envios (quem recebeu e o
//     que foi enviado), montado em lib/tocaRun.ts — não uma cópia por aluno.

import { randomUUID } from 'crypto'
import { supabaseAdmin } from '@/lib/supabase'
import { linkRastreado, pixelAbertura } from '@/lib/rastreioEmail'

const RESEND_URL = 'https://api.resend.com/emails'
const FUSO = 'America/Porto_Velho'
const OURO = '#D4A843'

export type BotaoEmail = { texto: string; url: string }

export type ConteudoEmail = {
  nome?: string | null        // primeiro nome do destinatário (saudação)
  titulo: string              // título grande no topo do corpo
  paragrafos: string[]        // corpo, um item por parágrafo (texto simples)
  botao?: BotaoEmail          // ação principal, quando houver
  botao2?: BotaoEmail         // segunda ação (opcional), botão com contorno dourado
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
  chaveUnica?: string         // o Resend recusa repetir o mesmo envio por 24 h
  responderPara?: string      // quem recebe a resposta; sem isso, o EMAIL_ADMIN
  linkSair?: string           // descadastro de quem não tem conta (botão "cancelar inscrição" do Gmail)
  pronto?: { html: string; text: string } // corpo já montado, no lugar do modelo padrão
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

// Logo oficial (mesma do site, cadastrada no admin).
const LOGO_URL = 'https://pmzwikcwyulznulgqswy.supabase.co/storage/v1/object/public/tigerjus-assets/branding/identidade/1781620080063-logo-tigerjus-transparencia.png'

export function montarEmail(c: ConteudoEmail, agora = new Date()): { html: string; text: string } {
  // Modelo "Selva Black" aprovado pelo Jomar (16/12/2026) — padrão de todos os e-mails.
  // Desktop: título à esquerda + tigre à direita. Celular: os dois blocos empilham.
  // Saudação só com o período ("Bom dia,"), sem nome — decisão do Jomar.
  const saud = `${saudacao(agora)},`
  const frase = otimismoDoDia(agora)
  const assinaturaAgente = c.agente ? `${c.agente.nome} • Toca do Tigre` : ''
  const assets = `${urlBase()}/email`
  const preheader = (c.paragrafos[0] || c.titulo).slice(0, 110)

  // App Gmail (iPhone) em modo escuro inverte as cores e deixava o e-mail branco.
  // Os fundos vão também como background-image (que o Gmail não inverte) e os
  // textos ficam dentro de gm-s/gm-d: CSS que só o Gmail lê (u + .body) e que
  // desfaz a inversão; gm-h devolve o matiz (sem ele o dourado sai lilás).
  // Nos demais apps o efeito é nulo.
  const gm = (h: string) => `<div class="gm-s"><div class="gm-d"><div class="gm-h">${h}</div></div></div>`

  const corpoHtml = c.paragrafos
    .map(p => `<p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#e8e8dc;">${esc(p)}</p>`)
    .join('')

  const botaoHtml = c.botao
    ? `<tr><td style="padding-bottom:26px;">
<table class="button-table" role="presentation" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="#d7b46d" style="border-radius:6px;background:#d7b46d;background-image:linear-gradient(#d7b46d,#d7b46d);">
<a class="button-link" href="${esc(c.botao.url)}" target="_blank" style="display:inline-block;padding:15px 25px;font-size:15px;font-weight:bold;line-height:1.2;color:#18120a;text-decoration:none;letter-spacing:.3px;">${esc(c.botao.texto)}</a>
</td></tr></table>
</td></tr>`
    : ''

  const botao2Html = c.botao2
    ? `<tr><td style="padding-bottom:26px;">
<table class="button-table" role="presentation" cellspacing="0" cellpadding="0"><tr><td align="center" style="border-radius:6px;border:2px solid #d7b46d;">
<a class="button-link" href="${esc(c.botao2.url)}" target="_blank" style="display:inline-block;padding:13px 23px;font-size:15px;font-weight:bold;line-height:1.2;color:#dfc17b;text-decoration:none;letter-spacing:.3px;">${esc(c.botao2.texto)}</a>
</td></tr></table>
</td></tr>`
    : ''

  const rodapeHtml = `Você recebeu este e-mail por ter conta no TigerJus.`
    + (c.linkDescadastro ? `<br><a href="${esc(c.linkDescadastro)}" style="color:#dfc17b;text-decoration:none;">Não quero mais receber estes e-mails</a>` : '')
    + `<br><span style="color:#7d7d7d;">FOCO Consultoria e Marketing - E. da Rocha · CNPJ 01.631.077/0001-22</span>`

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${esc(c.titulo)}</title>
<style>
@media only screen and (max-width:640px){
 .outer{padding:0!important}.email{width:100%!important}.logo-wrap{padding:20px 24px!important}
 .hero-table{width:100%!important}.hero-text,.hero-photo{display:block!important;width:100%!important;max-width:100%!important}
 .hero-copy{padding:30px 24px 28px!important}.headline{font-size:31px!important;line-height:1.13!important}
 .hero-img{width:100%!important;max-width:100%!important;height:auto!important}.body-copy{padding:30px 24px!important}
 .footer{padding:24px!important}.button-table{width:100%!important}.button-link{display:block!important;text-align:center!important}
}
u + .body .gm-s{background:#000;mix-blend-mode:screen}u + .body .gm-d{background:#000;mix-blend-mode:difference}u + .body .gm-h{filter:hue-rotate(180deg)}
p{margin:0 0 16px}a{color:#dfc17b}img{display:block;border:0;outline:none;text-decoration:none}
</style></head>
<body class="body" style="margin:0;padding:0;background:#000000;background-image:linear-gradient(#000000,#000000);color:#f4f2ea;font-family:Arial,Helvetica,sans-serif;" bgcolor="#000000">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#000000" style="background:#000000;background-image:linear-gradient(#000000,#000000);"><tr><td class="outer" align="center" style="padding:24px 10px;">
<!--[if mso]><table role="presentation" width="640" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" class="email" width="640" cellspacing="0" cellpadding="0" bgcolor="#080808" style="width:100%;max-width:640px;background:#080808;background-image:linear-gradient(#080808,#080808);">
<tr><td class="logo-wrap" bgcolor="#080808" style="padding:20px 36px;background:#080808;background-image:linear-gradient(#080808,#080808);border-bottom:1px solid #6f5831;">
<table role="presentation" cellspacing="0" cellpadding="0"><tr>
<td valign="middle" style="padding-right:10px;"><img src="${LOGO_URL}" width="38" height="38" alt="" style="width:38px;height:38px;"></td>
<td valign="middle" style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:bold;letter-spacing:1.5px;color:#dfc17b;">${gm('TIGERJUS')}</td>
</tr></table>
</td></tr>
<tr><td bgcolor="#080808" style="background:#080808;background-image:linear-gradient(#080808,#080808)">
<table role="presentation" class="hero-table" width="100%" cellspacing="0" cellpadding="0" bgcolor="#080808">
<tr><td class="hero-text" valign="middle" width="54%" style="width:54%;background:#080808;background-image:linear-gradient(#080808,#080808)">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td class="hero-copy" style="padding:33px 24px 33px 36px;">${gm(`
<p style="font-size:15px;line-height:1.5;color:#d7c99e;margin:0 0 15px;">${esc(saud)}</p>
<h1 class="headline" style="font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:36px;color:#f4efdf;line-height:1.12;letter-spacing:-.5px;margin:0;">${esc(c.titulo)}</h1>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:20px;"><tr><td width="54" height="2" bgcolor="#c3a261" style="height:2px;font-size:0;line-height:0;background:#c3a261;background-image:linear-gradient(#c3a261,#c3a261)">&nbsp;</td></tr></table>
`)}</td></tr></table>
</td><td class="hero-photo" width="46%" valign="middle" style="width:46%;background:#080808;background-image:linear-gradient(#080808,#080808)">
<img class="hero-img" src="${assets}/tiger-hero.jpg" width="294" alt="" style="width:100%;max-width:294px;height:auto;">
</td></tr></table>
</td></tr>
<tr><td class="body-copy" bgcolor="#101010" style="padding:32px 36px 34px;background:#101010;background-image:linear-gradient(#101010,#101010);border-top:1px solid #79633b;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0">
<tr><td style="font-size:16px;line-height:1.7;color:#e8e8dc;padding-bottom:22px;">${gm(corpoHtml)}</td></tr>
${botaoHtml}
${botao2Html}
<tr><td style="font-size:15px;line-height:1.55;color:#dedede;padding-bottom:20px;">${gm(`Conte com a gente,<br><b style="font-family:Georgia,'Times New Roman',serif;font-size:17px;letter-spacing:1px;color:#dfc17b;">TIGERJUS</b>${assinaturaAgente ? `<br><span style="font-size:12px;color:#a9a9a9;">${esc(assinaturaAgente)}</span>` : ''}`)}</td></tr>
<tr><td bgcolor="#1a1a1a" style="padding:15px 18px;background:#1a1a1a;background-image:linear-gradient(#1a1a1a,#1a1a1a);border-left:2px solid #b89a58;font-size:14px;line-height:1.6;color:#e2d8b8;">${gm(`<b style="font-size:11px;letter-spacing:1.2px;color:#dfc17b;">MENSAGEM DO DIA</b><br>${esc(frase)}`)}</td></tr>
</table>
</td></tr>
<tr><td class="footer" bgcolor="#080808" style="padding:24px 36px;border-top:1px solid #4a4430;background:#080808;background-image:linear-gradient(#080808,#080808);color:#b5b5b5;font-size:12px;line-height:1.6;">${gm(rodapeHtml)}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table>
</body></html>`

  const linhas = [
    saud,
    '',
    c.titulo.toUpperCase(),
    '',
    ...c.paragrafos.flatMap(p => [p, '']),
    ...(c.botao ? [`${c.botao.texto}: ${c.botao.url}`, ''] : []),
    ...(c.botao2 ? [`${c.botao2.texto}: ${c.botao2.url}`, ''] : []),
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
  id?: string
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
  const replyTo = e.responderPara || process.env.EMAIL_ADMIN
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

  if (e.linkSair) {
    headers['List-Unsubscribe'] = `<${e.linkSair}>`
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'
  }

  // Versão em texto leva os links diretos; a versão HTML mede abertura e clique (só relacionamento).
  const envioId = randomUUID()
  const { html: htmlBase, text } = e.pronto ?? montarEmail(conteudo)
  let html = htmlBase
  if (marketing && e.userId) {
    const medir = (b?: BotaoEmail) => b && { ...b, url: linkRastreado(urlBase(), envioId, b.url, e.tipo, e.agente) }
    html = montarEmail({ ...conteudo, botao: medir(conteudo.botao), botao2: medir(conteudo.botao2) }).html
      .replace('</body>', `${pixelAbertura(urlBase(), envioId)}</body>`)
  }

  try {
    const res = await fetch(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', ...(e.chaveUnica ? { 'Idempotency-Key': e.chaveUnica } : {}) },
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
    await registrar({ ...base, id: envioId, status: 'enviado', resend_id: json.id })
    return { ok: true, id: json.id }
  } catch (err) {
    const erro = err instanceof Error ? err.message : 'Falha de rede'
    await registrar({ ...base, status: 'erro', erro })
    return { ok: false, erro }
  }
}
