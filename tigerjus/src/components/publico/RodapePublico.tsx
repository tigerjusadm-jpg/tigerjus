import Link from 'next/link'
import { Fragment, type ReactNode } from 'react'

// Rodapé das páginas públicas (landing, páginas legais, /app, login) — auditoria 15/12/2026.
// Identificação do fornecedor, links das três páginas legais e aviso de ausência de vínculo com OAB/FGV.
// Identificação confirmada pelo Jomar em 16/12: empresa + CNPJ + e-mail (atendimento online, sem horário fixo). Sem endereço, por decisão dele.
export const EMPRESA = 'FOCO Consultoria e Marketing - E. da Rocha'
export const CNPJ = '01.631.077/0001-22'
export const EMAIL_ATENDIMENTO = 'tigerjusadm@gmail.com'

// "Cancele quando quiser" sempre leva às regras de cancelamento (/assinatura).
export function ComLinkCancelamento({ texto }: { texto: string }) {
  const partes = String(texto).split(/(cancele quando quiser)/i)
  return <>{partes.map((p, i) => /^cancele quando quiser$/i.test(p)
    ? <Link key={i} href="/assinatura" className="pub-link">{p}</Link>
    : <Fragment key={i}>{p}</Fragment>)}</>
}

export default function RodapePublico({ topo, compacto = false }: { topo?: ReactNode; compacto?: boolean }) {
  return (
    <footer className={`pub-rodape${compacto ? ' compacto' : ''}`}>
      <div className="pub-rodape-in">
        {topo}
        <p className="pub-rodape-produto">TigerJus — plataforma de estudos para a 1ª fase do Exame de Ordem.</p>
        <p className="pub-rodape-empresa">{EMPRESA} · CNPJ {CNPJ} · Atendimento online: <a href={`mailto:${EMAIL_ATENDIMENTO}`} className="pub-link">{EMAIL_ATENDIMENTO}</a></p>
        <nav className="pub-rodape-links" aria-label="Questões e documentos legais">
          <Link href="/trilha">Trilha da OAB grátis</Link>
          <Link href="/desafio">Desafio OAB grátis</Link>
          <Link href="/confira-sua-nota">Confira sua nota</Link>
          <Link href="/questoes-oab">Questões da OAB comentadas</Link>
          <Link href="/termos">Termos de Uso</Link>
          <Link href="/privacidade">Política de Privacidade</Link>
          <Link href="/assinatura">Assinatura, Renovação, Cancelamento e Arrependimento</Link>
          <a href="https://www.youtube.com/@TigerJus?sub_confirmation=1" target="_blank" rel="noopener">YouTube</a>
          <a href="https://www.instagram.com/tiger.jus/" target="_blank" rel="noopener">Instagram</a>
        </nav>
        <p className="pub-rodape-aviso">O TigerJus não possui vínculo, afiliação, patrocínio ou endosso da OAB ou da FGV. Conteúdo de caráter educativo; nenhum plano garante aprovação.</p>
        <p className="pub-rodape-copy">© 2026 {EMPRESA}. Todos os direitos reservados.</p>
      </div>
    </footer>
  )
}
