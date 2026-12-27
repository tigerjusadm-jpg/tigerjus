// E-mail de parceria do TigerJus a centros acadêmicos, coordenações de Direito e comissões de estudantes.
// Layout e texto aprovados pelo JSouza em 27/12/2026 no app da Central. Mudou o texto ou o desenho: novo ok dele.
// Desenho original e montagem: arquivos da Central Tiger, pasta prospeccao/email-tigerjus.
const SITE = (process.env.NEXT_PUBLIC_APP_URL || 'https://www.tigerjus.com.br').replace(/\/+$/, '')
const BASE = `${SITE}/email/parceria`
const LINK = `${SITE}/desafio?utm_source=parceria&utm_medium=email`

export const ASSUNTO_PARCERIA = 'Treino grátis para a 1ª fase da OAB'

export const TEXTO_PARCERIA = `Seu treino para a OAB começa aqui

10 questões que já caíram na prova, com a nota na hora. Grátis e sem cadastro.

Para os alunos que fazem a prova em 10 de janeiro

Somos o TigerJus, plataforma de treino para a 1ª fase da OAB. O Desafio OAB é aberto a todos.
Vocês podem repassar à turma? É só encaminhar este e-mail ou enviar o link.

Fazer o Desafio OAB: ${LINK}

---
Escrevemos porque este contato é público, na página da sua entidade. Não quer receber outra mensagem? É só responder SAIR.
TigerJus é da FOCO Consultoria e Marketing - E. da Rocha · CNPJ 01.631.077/0001-22`

// Molde dos e-mails de treino. Quem usa muda só o miolo, o rodapé e o link; o desenho é o aprovado.
export const montarTreino = (c: { assunto: string; previa: string; miolo: string; rodape: string; link: string }) => {
  const link = c.link.replace(/&/g, '&amp;')
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${c.assunto}</title>
<style>
img{display:block;border:0;outline:none;text-decoration:none}
@media only screen and (max-width:640px){
 .fora{padding:0!important}.email{width:100%!important;border-radius:0!important}
 .pc{display:none!important}.cel{display:block!important;max-height:none!important;overflow:visible!important}.cel img{width:100%!important;height:auto!important}
 .lado{padding-left:24px!important;padding-right:24px!important}.t2{font-size:25px!important;line-height:1.2!important}
 .ic{padding-left:6px!important;padding-right:6px!important}.ic p{font-size:14px!important}.ic img{width:78px!important;height:auto!important}
 .bt{width:100%!important}.bt a{display:block!important;text-align:center!important}
}
</style></head>
<body style="margin:0;padding:0;background:#e9e4d8;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${c.previa}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#e9e4d8"><tr><td class="fora" align="center" style="padding:28px 12px;">
<table role="presentation" class="email" width="640" cellspacing="0" cellpadding="0" bgcolor="#021c13" style="width:640px;max-width:640px;background:#021c13;border-radius:18px;overflow:hidden;">
<tr><td class="lado" bgcolor="#021c13" style="padding:14px 36px;"><img src="${BASE}/logo.png" height="50" alt="TigerJus" style="height:50px;width:auto;color:#ffffff;font-size:22px;font-weight:bold;"></td></tr>
<tr><td bgcolor="#021c13" style="font-size:0;line-height:0;">
<a class="pc" href="${link}" target="_blank" style="display:block;color:#ffffff;font-size:26px;line-height:1.3;font-weight:bold;text-decoration:none;"><img src="${BASE}/abertura-pc.jpg" width="640" alt="Seu treino para a OAB começa aqui. 10 questões reais. Grátis e sem cadastro. Fazer o Desafio OAB." style="width:100%;max-width:640px;height:auto;"></a>
<!--[if !mso]><!--><a class="cel" href="${link}" target="_blank" style="display:none;max-height:0;overflow:hidden;color:#ffffff;font-size:24px;line-height:1.3;font-weight:bold;text-decoration:none;"><img src="${BASE}/abertura-cel.jpg" width="390" alt="Seu treino para a OAB começa aqui. 10 questões reais. Grátis e sem cadastro. Fazer o Desafio OAB." style="width:100%;height:auto;"></a><!--<![endif]-->
</td></tr>
<tr><td bgcolor="#fbefdc" style="padding:26px 18px 28px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td class="ic" width="33%" align="center" valign="top" style="padding:0 12px;"><img src="${BASE}/ico1.png" width="105" alt=""><p style="margin:8px 0 0;font-size:17px;line-height:1.25;font-weight:bold;color:#0b2a1d;">10 questões que&nbsp;já&nbsp;caíram</p></td>
<td class="ic" width="34%" align="center" valign="top" style="padding:0 12px;border-left:1px solid #e6d3b3;border-right:1px solid #e6d3b3;"><img src="${BASE}/ico2.png" width="105" alt=""><p style="margin:8px 0 0;font-size:17px;line-height:1.25;font-weight:bold;color:#0b2a1d;">Nota<br>na hora</p></td>
<td class="ic" width="33%" align="center" valign="top" style="padding:0 12px;"><img src="${BASE}/ico3.png" width="105" alt=""><p style="margin:8px 0 0;font-size:17px;line-height:1.25;font-weight:bold;color:#0b2a1d;">Grátis, sem<br>cadastro</p></td>
</tr></table></td></tr>
<tr><td class="lado" bgcolor="#fffaf1" style="padding:40px 36px 42px;">
${c.miolo}
<table role="presentation" class="bt" cellspacing="0" cellpadding="0"><tr><td align="center" bgcolor="#f9b62c" style="border-radius:40px;background:#f9b62c;"><a href="${link}" target="_blank" style="display:inline-block;padding:17px 34px;font-size:18px;font-weight:bold;color:#0b2318;text-decoration:none;">Fazer o Desafio OAB</a></td></tr></table>
</td></tr>
<tr><td class="lado" bgcolor="#021c13" style="padding:26px 36px 28px;font-size:13px;line-height:1.6;color:#b9c9bf;">${c.rodape}<br><span style="color:#93a79b;">TigerJus é da FOCO Consultoria e Marketing - E. da Rocha · CNPJ 01.631.077/0001-22</span></td></tr>
</table></td></tr></table></body></html>`
}

export const HTML_PARCERIA = montarTreino({
  assunto: ASSUNTO_PARCERIA,
  link: LINK,
  previa: '10 questões que já caíram na prova, com a nota na hora. Para repassar aos seus alunos.',
  miolo: `<h2 class="t2" style="margin:0 0 16px;font-size:30px;line-height:1.18;letter-spacing:-.4px;font-weight:bold;color:#0b2a1d;">Para os alunos que fazem a&nbsp;prova em&nbsp;10&nbsp;de&nbsp;janeiro</h2>
<p style="margin:0 0 14px;font-size:17px;line-height:1.6;color:#2b3d34;">Somos o TigerJus, plataforma de treino para a 1ª fase da OAB. O Desafio OAB é aberto a todos.</p>
<p style="margin:0 0 26px;font-size:17px;line-height:1.6;color:#2b3d34;">Vocês podem repassar à turma? É só encaminhar este e-mail ou enviar o link.</p>`,
  rodape: 'Escrevemos porque este contato é público, na página da sua entidade. Não quer receber outra mensagem? É só responder SAIR.',
})
