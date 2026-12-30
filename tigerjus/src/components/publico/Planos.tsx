'use client'
// Planos e preços: a mesma seção na página inicial e em /planos.
import Link from 'next/link'
import { Fragment, useState } from 'react'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import PrecoLancamento, { SeloLancamento } from '@/components/PrecoLancamento'
import { descontoAnual, emLancamento, tabelaDeMapa } from '@/lib/precos'
import { rastrear } from '@/lib/jornada'
import { CONFIANCA, REGRA_GRATIS } from '@/lib/textosPublicos'

// Textos dos planos (auditoria 15/12/2026): limite diário de IA declarado com os valores reais (lib/planos.ts): só Elite, 80.
// Questões (19/12/2026, lib/cota.ts): grátis 15 no total · Start 50/dia · Pro 100/dia · Elite sem limite.
const PLANS = [
  { id:'free', name:'Tiger Generosidade', price:'0', period:'Grátis', color:'var(--text-muted)', features:[{ok:true,txt:REGRA_GRATIS},{ok:true,txt:'Mini-simulado e Lei Seca'},{ok:true,txt:'Ranking, pontos e sequência diária'},{ok:false,txt:'Simulados completos'},{ok:false,txt:'Resumos e Índice Remissivo'},{ok:false,txt:'IA TIGER (exclusiva do Elite)'}] },
  { id:'start', name:'Tiger Start', price:'', period:'/mês', color:'var(--success)', features:[{ok:true,txt:'50 questões por dia'},{ok:false,txt:'IA TIGER (exclusiva do Elite)'},{ok:true,txt:'Simulados completos no estilo OAB'},{ok:true,txt:'Flashcards de revisão'},{ok:true,txt:'Resumos rápidos (prévia da Lei Seca)'},{ok:false,txt:'Índice, PDF e Radar'}] },
  { id:'pro', name:'Tiger Pro', price:'', period:'/mês', badge:'MAIS POPULAR', featured:true, color:'var(--gold)', features:[{ok:true,txt:'100 questões por dia — todos os modos'},{ok:false,txt:'IA TIGER (exclusiva do Elite)'},{ok:true,txt:'Resumos completos por disciplina'},{ok:true,txt:'Índice Remissivo — ache temas em segundos'},{ok:true,txt:'Exportar PDF + flashcards avançados'},{ok:false,txt:'Radar TigerJus'}] },
  { id:'elite', name:'Tiger Elite', price:'', period:'/mês', badge:'TOP', elite:true, lema:'Para quem estuda pesado todos os dias', color:'var(--orange)', features:[{ok:true,txt:'Questões sem limite'},{ok:true,txt:'Tudo do Pro'},{ok:true,txt:'IA TIGER exclusiva'},{ok:true,txt:'Radar TigerJus — temas que mais caíram nas provas recentes'},{ok:true,txt:'Lei Seca de memorização (exclusivo)'},{ok:true,txt:'Resumos completos + Índice + PDF'},{ok:true,txt:'Mini-simulados e flashcards de todas as disciplinas'}] },
]

export default function Planos({ titulo: Titulo = 'h2' }: { titulo?: 'h1' | 'h2' }) {
  const { settings } = useAppSettings()
  const [ciclo, setCiclo] = useState<'mensal' | 'anual'>('mensal')
  const ehAnual = ciclo === 'anual'
  const mapa = settings as unknown as Record<string, unknown>
  const descPct = descontoAnual(mapa)
  const tabela = tabelaDeMapa(mapa)
  return (
      <section id="planos" className="lp-sec">
        <div className="lp-in">
          <div className="lp-tag"><i />PLANOS PARA CADA RITMO</div>
          <Titulo className="lp-h2">Invista no seu <span className="lp-ouro-in">futuro jurídico.</span></Titulo>
          <p className="lp-confianca">{CONFIANCA}. <Link href="/assinatura" className="lp-link">Ver regras</Link></p>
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
                  {emLancamento(tabela, plan.id) && <SeloLancamento largura={176} style={{ margin: '6px auto 10px' }} />}
                  <div className="lp-plano-nome">{plan.name}</div>
                  {(plan as any).lema && <div className="lp-plano-lema">{(plan as any).lema}</div>}
                  {plan.id === 'free'
                    ? <><div className="lp-plano-preco"><small>R$</small>{plan.price}</div><div className="lp-plano-per">{plan.period}</div></>
                    : <div className="lp-plano-preco-lanc"><PrecoLancamento plano={plan.id} tabela={tabela} anual={ehAnual} descontoPct={descPct} baseAnual="mensal" cor="var(--lp-creme)" tamanho={38} /></div>}
                  {ehAnual && plan.id !== 'free' && <div className="lp-plano-anual">{descPct > 0 ? `−${descPct}% em relação a 12 meses do mensal · pagamento único` : 'Pagamento único · 12 meses'}</div>}
                  <ul>
                    {plan.features.map((f, i) => (
                      <Fragment key={i}>
                        {plan.id === 'free' && (i === 0 || plan.features[i - 1].ok !== f.ok) && <li className="grupo">{f.ok ? 'Incluído' : 'Não incluído'}</li>}
                        <li className={f.ok ? '' : 'nao'}><span aria-hidden="true">{f.ok ? '✓' : '✕'}</span><em className="sr-only">{f.ok ? 'Incluído: ' : 'Não incluído: '}</em>{f.txt}</li>
                      </Fragment>
                    ))}
                  </ul>
                  {plan.id === 'free'
                    ? <Link href="/login?modo=cadastro" onClick={() => rastrear('plano_clicado', { plano: 'gratis' })} className="lp-btn lp-btn-linha">ESCOLHER GRÁTIS</Link>
                    : <Link href={`/checkout?plan=${plan.id}&ciclo=${ciclo}&novo=1`} onClick={() => rastrear('plano_clicado', { plano: plan.id, ciclo })} className={`lp-btn ${destaque ? 'lp-btn-ouro' : 'lp-btn-linha'}`}>{destaque ? 'ASSINAR AGORA' : 'ASSINAR'}</Link>}
                </div>
              )
            })}
          </div>
          <p className="lp-planos-nota">{CONFIANCA}. Acesso liberado após a confirmação do pagamento.</p>
          <p className="lp-planos-nota lp-planos-limite">Plano grátis: {REGRA_GRATIS}. No Start e no Pro, o limite diário renova à meia-noite (horário de Brasília), conta também as questões dos simulados, e um simulado já iniciado pode ser concluído. Contas liberadas como cortesia valem 30 dias e têm a mesma quantidade no total, sem renovação diária.</p>
          <p className="lp-planos-nota lp-planos-limite">A IA TIGER é exclusiva do plano Elite e tem limite diário de uso, renovado à meia-noite (horário de Brasília). Ao atingir o limite do dia, o assistente volta após a renovação, sem cobrança adicional.</p>
        </div>
      </section>
  )
}
