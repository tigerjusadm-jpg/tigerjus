// Exibição padrão de preço dos planos pagos (landing, planos, checkout, upgrade e
// carteira). Durante o lançamento: selo no topo, preço normal pequeno e riscado em
// vermelho ("de R$ 19,99") e o preço de lançamento grande ("por R$ 9,99/mês").
// Com o lançamento desligado no painel, mostra só o preço normal, sem selo.
import type { CSSProperties } from 'react'
import { brl, emLancamento, precoAnual, precoNormal, precoVigente, type TabelaPrecos } from '@/lib/precos'

export const SELO_LANCAMENTO_SRC = '/planos/selo-lancamento.webp'

export function SeloLancamento({ largura = 190, style }: { largura?: number; style?: CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={SELO_LANCAMENTO_SRC} alt="Preço especial de lançamento" width={largura} height={Math.round(largura * 354 / 520)}
      className="tj-selo-lanc"
      style={{ display: 'block', width: '100%', maxWidth: largura, height: 'auto', margin: '0 auto 12px', filter: 'drop-shadow(0 6px 14px rgba(0,0,0,.55))', ...style }} />
  )
}

/** "de R$ 19,99" com risco vermelho por cima. */
export function PrecoRiscado({ valor, tamanho = 16, oQue = 'preço normal' }: { valor: string; tamanho?: number; oQue?: string }) {
  return (
    <div className="tj-preco-de" style={{ fontSize: tamanho, color: 'var(--text-muted, #a8a8a8)', fontWeight: 600, lineHeight: 1.3 }}>
      de{' '}
      <span style={{ position: 'relative', display: 'inline-block', color: '#d6d6d6', whiteSpace: 'nowrap' }}>
        R$ {valor}
        <span aria-hidden="true" style={{ position: 'absolute', left: -3, right: -3, top: '52%', height: 2.5, background: '#ef4444', borderRadius: 2, transform: 'rotate(-7deg)', boxShadow: '0 0 4px rgba(239,68,68,.55)' }} />
      </span>
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}> ({oQue})</span>
    </div>
  )
}

type Props = {
  plano: string
  tabela: TabelaPrecos
  anual?: boolean
  descontoPct?: number
  /** 'mensal': o anual risca 12 meses do preço mensal de hoje, a conta que dá o desconto anunciado (30/12/2026) */
  baseAnual?: 'mensal'
  cor?: string
  /** tamanho do preço grande, em px */
  tamanho?: number
  /** largura máxima do selo; 0 = sem selo (quando o selo já vai no topo do card) */
  selo?: number
  alinhar?: 'left' | 'center'
}

/** Bloco completo: [selo] + "de R$ X" riscado + "por R$ Y/mês" grande. */
export default function PrecoLancamento({ plano, tabela, anual = false, descontoPct = 0, baseAnual, cor = 'var(--gold)', tamanho = 40, selo = 0, alinhar = 'left' }: Props) {
  const vig = precoVigente(tabela, plano)
  if (vig == null) return null
  const lanc = emLancamento(tabela, plano)
  const normal = precoNormal(tabela, plano) ?? vig
  const valor = anual ? precoAnual(vig, descontoPct) : vig
  const doze = anual && baseAnual === 'mensal'
  const valorDe = doze ? precoAnual(vig, 0) : anual ? precoAnual(normal, descontoPct) : normal
  const riscar = doze ? valorDe > valor : lanc
  const sufixo = anual ? '/ano' : '/mês'
  const pequeno = { fontSize: Math.round(tamanho * 0.42), fontWeight: 700, color: 'var(--text-muted, #a8a8a8)' }
  return (
    <div className="tj-preco-lanc" style={{ textAlign: alinhar }}>
      {lanc && selo > 0 && <SeloLancamento largura={selo} style={alinhar === 'left' ? { margin: '0 0 12px' } : undefined} />}
      {riscar && <PrecoRiscado valor={brl(valorDe)} oQue={doze ? '12 meses no plano mensal' : 'preço normal'} tamanho={Math.max(13, Math.round(tamanho * 0.38))} />}
      <div style={{ display: 'flex', alignItems: 'baseline', flexWrap: 'nowrap', gap: 5, fontFamily: 'var(--font-display)', fontWeight: 900, color: cor, lineHeight: 1.05, marginTop: riscar ? 4 : 0, justifyContent: alinhar === 'center' ? 'center' : 'flex-start' }}>
        {riscar && <span style={pequeno}>por</span>}
        <span style={pequeno}>R$</span>
        <span style={{ fontSize: tamanho, letterSpacing: '-.5px' }}>{brl(valor)}</span>
        <span style={{ ...pequeno, fontSize: Math.round(tamanho * 0.36), fontWeight: 600 }}>{sufixo}</span>
      </div>
    </div>
  )
}
