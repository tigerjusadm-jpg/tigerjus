'use client'
import { useEffect } from 'react'
// Modo claro das PÁGINAS PÚBLICAS (landing, login, /app, páginas legais e rodapé) — auditoria 15/12/2026.
// Tokens da especificação: fundo marfim, superfícies brancas, texto marrom escuro, dourado escurecido
// (dourado decorativo só em ícone/borda). O modo escuro não é tocado: todas as regras daqui só valem
// quando o aparelho está no tema claro.
//
// Como evita o "pisca" do escuro antes do claro: o mesmo CSS é aplicado de dois jeitos —
//  1) já no primeiro paint, por um script mínimo que lê a preferência salva ('tj-user-theme' = 'claro')
//     e injeta um <style> no <head> (não mexe em atributos do HTML → sem conflito de hidratação);
//  2) depois, pelo atributo html[data-user-theme="claro"] que o ThemeProvider já aplica.

const CSS = (P: string) => `
${P} .lp{--gold:#8A5A00;--gold-light:#A36A00;--orange:#6E4700;--lp-ouro:#8A5A00;--lp-ouro-cl:#8A5A00;--lp-creme:#2A1D0E;--lp-texto:#5C4A33;--lp-borda:#E3D5B8;color-scheme:light;color:#2A1D0E;
  background:radial-gradient(ellipse 60% 40% at 78% 6%,rgba(201,147,10,.12),transparent 70%),radial-gradient(ellipse 50% 35% at 10% 55%,rgba(201,147,10,.06),transparent 70%),#FAF6EE}
${P} .lp-nav{background:rgba(250,246,238,.94)}
${P} .lp-nav-in{border-bottom-color:#E3D5B8}
${P} .lp-marca{color:#8A5A00!important}
${P} .lp-nav-links button,${P} .lp-menu>button{color:#2A1D0E}
${P} .lp-nav-links button:hover{color:#6E4700}
${P} .lp-entrar{color:#5C4A33!important}
${P} .lp-burger span{background:#8A5A00}
${P} .lp-menu{background:rgba(250,246,238,.98);border-bottom-color:#E3D5B8}
${P} .lp-menu-acoes{border-top-color:#E3D5B8}
${P} .lp-btn-ouro{color:#2A1D0E!important;box-shadow:0 8px 22px -10px rgba(138,90,0,.55),inset 0 1px 0 rgba(255,255,255,.55)}
${P} .lp-btn-linha{background:#FFFFFF;border-color:#A98F5F;color:#6E4700!important}
${P} .lp-btn-linha:hover{background:#F3EBDB}
${P} .lp-pill{background:#FFFFFF;border-color:#E3D5B8;color:#8A5A00}
${P} .lp-pill i,${P} .lp-tag i{background:#C9930A;box-shadow:none}
${P} .lp-ouro{background:linear-gradient(180deg,#A36A00,#7A4E00);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:#8A5A00}
${P} .lp-hero-arte{border-color:#E3D5B8;box-shadow:0 24px 50px -28px rgba(60,40,10,.45)}
${P} .lp-stats{border-color:#E3D5B8}
${P} .lp-stats li{border-left-color:#E3D5B8}
${P} .lp-stats b{color:#8A5A00}
${P} .lp-tag{background:#FFFFFF;border-color:#E3D5B8;color:#8A5A00}
${P} .lp-card,${P} .lp-plano,${P} .lp-jornada,${P} .lp-final{background:#FFFFFF;border-color:#E3D5B8;box-shadow:0 8px 22px -16px rgba(60,40,10,.35)}
${P} .lp-card:hover{border-color:#C9930A;box-shadow:0 14px 30px -18px rgba(60,40,10,.45)}
${P} .lp-card-ico{filter:drop-shadow(0 4px 8px rgba(80,50,0,.3))}
${P} .lp-jornada::before{background:linear-gradient(90deg,#C9930A,#A36A00)}
${P} .lp-hex::after{background:#FFF8EA}
${P} .lp-hex span{color:#8A5A00}
${P} .lp-passo.final strong{color:#8A5A00}
${P} .lp-ciclo>div{border-color:#E3D5B8;background:#FFFFFF}
${P} .lp-ciclo button{color:#5C4A33}
${P} .lp-ciclo button.on{color:#2A1D0E}
${P} .lp-ciclo-nota,${P} .lp-plano-anual{color:#1E6B34}
${P} .lp-plano.destaque{border-color:#C9930A;box-shadow:0 18px 40px -22px rgba(138,90,0,.55)}
${P} .lp-plano-selo{color:#2A1D0E}
${P} .lp-plano-per{border-bottom-color:#E3D5B8}
${P} .lp-plano li span{color:#8A5A00}
${P} .lp-plano li.nao{color:#8A7A63}${P} .lp-plano li.nao span{color:#A98F5F}
${P} .lp-final-arte{border-color:#E3D5B8}
${P} .lp-sociais a{border-color:#E3D5B8;color:#8A5A00;background:#FFFFFF}
${P} .lp-rodape-app,${P} .lp-link,${P} .pub-link{color:#8A5A00}
${P} .tj-inst-card{background:#FFFFFF;border-color:#E3D5B8;color:#2A1D0E;box-shadow:0 8px 22px -16px rgba(60,40,10,.35)}
${P} .tj-inst-txt b{color:#2A1D0E}${P} .tj-inst-txt span{color:#5C4A33}
${P} .tj-inst-btn.ouro{color:#2A1D0E}
${P} .tj-inst-btn.linha{border-color:#A98F5F;color:#6E4700;background:#FFFFFF}
${P} .tj-inst-botao{background:#FFFFFF;border-color:#E3D5B8;color:#2A1D0E}
${P} .tj-inst-botao b{color:#8A5A00}${P} .tj-inst-botao small{color:#5C4A33}
${P} .tj-inst-modal{background:#FFFFFF;border-color:#E3D5B8;color:#2A1D0E}
${P} .tj-inst-modal ol{color:#2A1D0E}${P} .tj-inst-modal ol b{color:#8A5A00}${P} .tj-inst-modal-topo small{color:#5C4A33}
${P} .tj-inst-fechar{color:#5C4A33;border-color:#E3D5B8}
${P} .tj-inst-fundo{background:rgba(36,26,14,.55)}
${P} .pub-rodape{border-top-color:#E3D5B8;color:#5C4A33}
${P} .pub-rodape-produto,${P} .pub-rodape-empresa{color:#2A1D0E}
${P} .pub-rodape-links a{color:#8A5A00}
${P} .pub-rodape-aviso,${P} .pub-rodape-copy{color:#5C4A33}
${P} .pl{background:#FAF6EE;color:#2A1D0E;color-scheme:light}
${P} .pl-topo{background:rgba(250,246,238,.94);border-bottom-color:#E3D5B8}
${P} .pl-marca{color:#8A5A00}
${P} .pl-voltar{color:#5C4A33}
${P} .pl-doc{background:#FFFFFF;border-color:#E3D5B8;box-shadow:0 8px 22px -16px rgba(60,40,10,.35)}
${P} .pl-doc h1{color:#2A1D0E}${P} .pl-doc h2{color:#8A5A00}
${P} .pl-doc p,${P} .pl-doc li{color:#2A1D0E}
${P} .pl-doc .pl-data{color:#5C4A33}
${P} .pl-doc table{border-color:#E3D5B8}${P} .pl-doc th{background:#F3EBDB;color:#2A1D0E}${P} .pl-doc td{border-color:#E3D5B8;color:#2A1D0E}
${P} .pl-doc hr{border-color:#E3D5B8}
${P} .pl-doc a{color:#8A5A00}
${P} .tj-app-pagina{background:radial-gradient(ellipse 70% 45% at 50% 0%,rgba(201,147,10,.12),transparent 70%),#FAF6EE;color:#2A1D0E;color-scheme:light}
${P} .tj-app-pagina p{color:#5C4A33}${P} .tj-app-pagina h1 span{color:#8A5A00}${P} .tj-app-entrar{color:#8A5A00}
${P} .tj-auth{--deep-black:#FAF6EE;--gray:#FFFFFF;--gray-mid:#F3EBDB;--black:#F3EBDB;--white:#2A1D0E;--gold:#8A5A00;--gold-light:#A36A00;--text-muted:#5C4A33;--text-dim:#8A7A63;--tj-text:#2A1D0E;--tj-card-border:#E3D5B8;--field-bg:#FFFFFF;--field-fg:#2A1D0E;--field-scheme:light;
  color:#2A1D0E;color-scheme:light;background:radial-gradient(ellipse 70% 45% at 50% 0%,rgba(201,147,10,.12),transparent 70%),#FAF6EE!important}
${P} .tj-auth .form-input{background:#FFFFFF!important;border:1px solid #A98F5F!important;color:#2A1D0E!important}
${P} .tj-auth .form-input:focus{border-color:#8A5A00!important;box-shadow:0 0 0 3px rgba(138,90,0,.18)}
${P} .tj-auth .form-input::placeholder{color:#6B583E}
${P} .tj-auth .btn-primary{color:#2A1D0E!important}
${P} .tj-auth [style*="var(--gray)"]{border-color:#E3D5B8!important;box-shadow:0 10px 30px -20px rgba(60,40,10,.45)}
${P} .tj-auth [style*="rgba(255,255,255,0.2)"]{border-color:#A98F5F!important}
${P} .tj-auth [style*="rgba(255,255,255,0.1)"]{background:#E3D5B8!important}
${P} .tj-auth [style*="rgba(255,255,255,0.15)"]{border-color:#A98F5F!important;background:#FFFFFF!important;color:#2A1D0E!important}
${P} .tj-auth .grain-overlay{display:none}
${P} .tj-auth [style*="#F5D78E"]{background:linear-gradient(135deg,#A36A00,#7A4E00)!important;-webkit-background-clip:text!important;background-clip:text!important}
`

// Decisão do Jomar (16/12/2026): as páginas públicas ficam SEMPRE no escuro.
// O CSS do claro público fica guardado aqui, mas não é mais aplicado.
export default function TemaClaroPublico() {
  return null
}

export function TemaClaroPublicoDesativado() {
  // Se a preferência deixou de ser 'claro' (trocou de tema e voltou por navegação interna), remove o estilo antecipado.
  useEffect(() => {
    try { if ((localStorage.getItem('tj-tema-v2') || '').trim() !== 'claro') document.getElementById('tj-claro-pre')?.remove() } catch {}
  }, [])
  const depois = CSS('html[data-user-theme="claro"]')
  const antes = JSON.stringify(CSS('html'))
  const script = `(function(){try{if((localStorage.getItem('tj-tema-v2')||'').trim()!=='claro')return;var s=document.createElement('style');s.id='tj-claro-pre';s.textContent=${antes};document.head.appendChild(s)}catch(e){}})()`
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <style dangerouslySetInnerHTML={{ __html: depois }} />
    </>
  )
}
