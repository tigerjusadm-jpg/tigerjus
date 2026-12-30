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
  faixa?: { icone: 'ico1' | 'ico2' | 'ico3'; linhas: string[] }[] // ícones de public/email/parceria
  motivo?: string             // por que a pessoa recebeu; sem isso, "por ter conta no TigerJus"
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
  'Cada questão resolvida hoje é uma dúvida a menos no caminho.',
  'Constância vence talento que não treina. Um pouco por dia já é muito.',
  'O tigre não caça todos os dias com sorte; caça todos os dias com treino.',
  'Errar no treino é o jeito mais barato de acertar na prova.',
  'Seu preparo está sendo construído agora, uma lei seca por vez.',
  'Quem revisa hoje lembra amanhã. Revise um pouco todo dia.',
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
  'Preparo é a soma de dias comuns bem aproveitados.',
  'Confie no processo: a repetição transforma dúvida em certeza.',
  'Se hoje foi difícil, amanhã você estará mais preparado.',
  'Ninguém nasce sabendo Processo Civil. Todo mundo aprende estudando.',
  'Seu esforço de hoje deixa a revisão de amanhã mais leve.',
  'Uma questão por vez, um dia por vez.',
  'Quem mantém o ritmo chega mais longe do que quem corre e para.',
  'A lei seca é o seu mapa. Quanto mais você lê, menos se perde.',
  'Grandes advogados também já foram estudantes com dúvidas.',
  'Acredite no treino: compare com o que você sabia há um mês.',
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
  // Modelo com a identidade da Central Tiger, pedido pelo JSouza em 27/12/2026: o mesmo desenho do
  // e-mail aos leads (lib/emailParceria), mas com o título escrito em texto, porque muda a cada e-mail.
  // Saudação só com o período ("Bom dia,"), sem nome — decisão do Jomar.
  const saud = `${saudacao(agora)},`
  const frase = otimismoDoDia(agora)
  const assinaturaAgente = c.agente ? `${c.agente.nome} • Toca do Tigre` : ''
  // A base já é a versão de celular e se ajusta à largura. O computador é que depende do ajuste (@media):
  // aplicativo que ignora esse ajuste mostra a versão de celular, sem cortar nada.
  const cenas = `${urlBase()}/email/selva`
  const pecas = `${urlBase()}/email/parceria`
  const preheader = (c.paragrafos[0] || c.titulo).slice(0, 110)

  // App Gmail (iPhone) em modo escuro inverte as cores do texto, mas não as imagens de fundo.
  // Nas partes escuras, o texto claro fica dentro de gm-s/gm-d: CSS que só o Gmail lê (u + .body)
  // e que desfaz a inversão. A parte creme não precisa: fundo e texto invertem juntos.
  const gm = (h: string) => `<div class="gm-s"><div class="gm-d"><div class="gm-h">${h}</div></div></div>`
  const verde = 'background-color:#021c13;background-image:linear-gradient(#021c13,#021c13);'

  // A letra diminui nos títulos longos para não cobrir a casa da cena.
  const n = c.titulo.length
  const letra = { pc: n <= 26 ? 38 : n <= 40 ? 32 : 27, cel: n <= 30 ? 36 : n <= 45 ? 30 : 26 }
  const abertura = (tamanho: number) => gm(`<p style="margin:0 0 10px;font-size:16px;line-height:1.4;font-weight:bold;color:#f9c95a;">${esc(saud)}</p>
<h1 style="margin:0;font-size:${tamanho}px;line-height:1.08;letter-spacing:-.8px;font-weight:800;color:#ffffff;">${esc(c.titulo).replace(/e-mails?/gi, '<span style="white-space:nowrap;">$&</span>')}</h1>`)

  const aberturaPc = `<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td valign="middle" height="426" background="${cenas}/abertura-pc.jpg" style="height:426px;padding:0 0 30px 36px;background-color:#021c13;background-image:url('${cenas}/abertura-pc.jpg');background-size:cover;background-position:center;"><table role="presentation" width="272" cellspacing="0" cellpadding="0" style="width:272px;"><tr><td class="tit">${abertura(letra.pc)}</td></tr></table></td></tr></table>`

  const faixaHtml = c.faixa?.length
    ? `<tr><td bgcolor="#fbefdc" style="padding:24px 18px 26px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${c.faixa.map((f, i) =>
      `<td class="ic" width="${Math.floor(100 / c.faixa!.length)}%" align="center" valign="top" style="padding:0 6px;${i ? 'border-left:1px solid #e6d3b3;' : ''}"><img src="${pecas}/${f.icone}.png" width="90" alt="" style="width:90px;height:auto;margin:0 auto;"><p style="margin:8px 0 0;font-size:16px;line-height:1.3;font-weight:bold;color:#0b2a1d;">${f.linhas.map(esc).join('<br>')}</p></td>`).join('')}</tr></table></td></tr>`
    : ''

  const corpoHtml = c.paragrafos
    .map(p => `<p style="margin:0 0 16px;font-size:17px;line-height:1.6;color:#2b3d34;">${esc(p)}</p>`)
    .join('')

  const botaoHtml = c.botao
    ? `<table role="presentation" class="bt" width="100%" cellspacing="0" cellpadding="0" style="margin:30px 0 0;"><tr><td align="center" bgcolor="#f9b62c" style="border-radius:40px;background:#f9b62c;"><a href="${esc(c.botao.url)}" target="_blank" style="display:block;padding:16px 32px;font-size:17px;line-height:1.2;font-weight:bold;color:#0b2318;text-decoration:none;">${esc(c.botao.texto)}</a></td></tr></table>`
    : ''

  const botao2Html = c.botao2
    ? `<table role="presentation" class="bt" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0 0;"><tr><td align="center" style="border-radius:40px;border:2px solid #0b2a1d;"><a href="${esc(c.botao2.url)}" target="_blank" style="display:block;padding:14px 30px;font-size:17px;line-height:1.2;font-weight:bold;color:#0b2a1d;text-decoration:none;">${esc(c.botao2.texto)}</a></td></tr></table>`
    : ''

  const rodapeHtml = esc(c.motivo || 'Você recebeu este e-mail por ter conta no TigerJus.')
    + (c.linkDescadastro ? `<br><a href="${esc(c.linkDescadastro)}" style="color:#f9b62c;">Não quero mais receber estes e-mails</a>` : '')
    + `<br><span style="color:#93a79b;">TigerJus é da FOCO Consultoria e Marketing - E. da Rocha · CNPJ 01.631.077/0001-22</span>`

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(c.titulo)}</title>
<style>
img{display:block;border:0;outline:none;text-decoration:none}
@media only screen and (min-width:641px){
 .fora{padding:28px 12px!important}.email{border-radius:18px!important}
 .cel{display:none!important}.pc{display:block!important;max-height:none!important;overflow:visible!important}
 .lado{padding-left:36px!important;padding-right:36px!important}
 .ic{padding-left:12px!important;padding-right:12px!important}.ic p{font-size:17px!important}.ic img{width:105px!important}
 .bt{width:auto!important}.bt a{display:inline-block!important}
}
u + .body .gm-s{background:#000;mix-blend-mode:screen}u + .body .gm-d{background:#000;mix-blend-mode:difference}u + .body .gm-h{filter:hue-rotate(180deg)}
</style></head>
<body class="body" style="margin:0;padding:0;background:#e9e4d8;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#e9e4d8"><tr><td class="fora" align="center" style="padding:0;">
<!--[if mso]><table role="presentation" width="640" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
<table role="presentation" class="email" width="100%" cellspacing="0" cellpadding="0" bgcolor="#021c13" style="width:100%;max-width:640px;background:#021c13;overflow:hidden;">
<tr><td class="lado" bgcolor="#021c13" style="padding:14px 24px;${verde}"><img src="${pecas}/logo.png" height="50" alt="TigerJus" style="height:50px;width:auto;color:#ffffff;font-size:22px;font-weight:bold;"></td></tr>
<tr><td bgcolor="#021c13" style="${verde}">
<!--[if mso]>${aberturaPc}<![endif]-->
<!--[if !mso]><!--><div class="cel" style="max-width:480px;margin:0 auto;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" valign="top" height="557" background="${cenas}/abertura-cel.jpg" style="height:557px;padding:30px 24px 0;text-align:center;background-color:#021c13;background-image:url('${cenas}/abertura-cel.jpg');background-size:cover;background-position:center bottom;">${abertura(letra.cel)}</td></tr></table></div><div class="pc" style="display:none;max-height:0;overflow:hidden;">${aberturaPc}</div><!--<![endif]-->
</td></tr>
${faixaHtml}
<tr><td class="lado" bgcolor="#fffaf1" style="padding:36px 24px 38px;">
${corpoHtml}
${botaoHtml}
${botao2Html}
<p style="margin:30px 0 0;font-size:16px;line-height:1.5;color:#2b3d34;">Conte com a gente,<br><b style="color:#0b2a1d;">TigerJus</b>${assinaturaAgente ? `<br><span style="font-size:13px;color:#5d6f65;">${esc(assinaturaAgente)}</span>` : ''}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0 0;"><tr><td bgcolor="#fbefdc" style="padding:15px 18px;border-left:4px solid #f9b62c;border-radius:8px;font-size:15px;line-height:1.55;color:#2b3d34;"><b style="color:#0b2a1d;">Mensagem do dia</b><br>${esc(frase)}</td></tr></table>
</td></tr>
<tr><td class="lado" bgcolor="#021c13" style="padding:26px 24px 28px;${verde}font-size:13px;line-height:1.6;color:#b9c9bf;">${gm(rodapeHtml)}</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`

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
    ...(c.motivo ? ['', c.motivo] : []),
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
