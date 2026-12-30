'use client'
// Planos e preços: a mesma seção na página inicial e em /planos. Desenho do ChatGPT de 30/12/2026 (recado 332 da ponte).
import Link from 'next/link'
import { useState } from 'react'
import { useAppSettings } from '@/contexts/AppSettingsContext'
import { brl, descontoAnual, precoAnual, precoVigente, tabelaDeMapa } from '@/lib/precos'
import { rastrear } from '@/lib/jornada'
import { CONFIANCA, REGRA_GRATIS } from '@/lib/textosPublicos'

// Limites reais em lib/planos.ts e lib/cota.ts: grátis 15 no total · Start 50/dia · Pro 100/dia · Elite sem limite. IA só no Elite.
const PLANS: { id: string; nome: string; destaque?: boolean; tem: string[]; fora: string[] }[] = [
  { id: 'free', nome: 'Grátis', tem: [REGRA_GRATIS, 'Mini-simulado e Lei Seca', 'Ranking, pontos e sequência diária'], fora: ['Simulados completos', 'Resumos e Índice Remissivo', 'IA TIGER, só no Elite'] },
  { id: 'start', nome: 'Start', tem: ['50 questões por dia', 'Simulados completos no estilo OAB', 'Flashcards de revisão', 'Resumos rápidos'], fora: ['Índice, PDF e Radar', 'IA TIGER, só no Elite'] },
  { id: 'pro', nome: 'Pro', destaque: true, tem: ['100 questões por dia', 'Resumos completos por disciplina', 'Índice Remissivo', 'Exportar PDF e flashcards avançados'], fora: ['Radar TigerJus', 'IA TIGER, só no Elite'] },
  { id: 'elite', nome: 'Elite', tem: ['Questões sem limite', 'Tudo do Pro', 'IA TIGER, só no Elite', 'Radar: temas que mais caíram nas provas recentes', 'Lei Seca de memorização', 'Mini-simulados e flashcards de todas as disciplinas'], fora: [] },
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
          <Titulo className="lp-h2 pn-h">Escolha seu plano</Titulo>
          <div className="pn-ciclo" role="group" aria-label="Ciclo de cobrança">
            <button type="button" aria-pressed={!ehAnual} onClick={() => setCiclo('mensal')}>Mensal</button>
            <button type="button" aria-pressed={ehAnual} onClick={() => setCiclo('anual')}>Anual{descPct > 0 ? `, ${descPct}% de desconto` : ''}</button>
          </div>
          <div className="pn-planos">
            {PLANS.map(p => {
              const mensal = precoVigente(tabela, p.id)
              return (
                <div key={p.id} className={`pn-plano${p.destaque ? ' destaque' : ''}`}>
                  {p.destaque && <div className="pn-selo">Recomendado</div>}
                  <h3>{p.nome}</h3>
                  <div className="pn-preco"><b>R${'\u00a0'}{mensal == null ? '0' : brl(ehAnual ? precoAnual(mensal, descPct) : mensal)}</b>{mensal != null && <span>{ehAnual ? 'por ano' : 'por mês'}</span>}</div>
                  {mensal != null && ehAnual && <p className="pn-conta">Pagamento único. {descPct > 0 && <>12 meses no mensal somam R${'\u00a0'}{brl(precoAnual(mensal))}.</>}</p>}
                  <p className="pn-grupo">Incluído</p>
                  <ul>{p.tem.map(t => <li key={t}><span aria-hidden="true">✓</span>{t}</li>)}</ul>
                  {p.fora.length > 0 && <><p className="pn-grupo">Não incluído</p><ul className="fora">{p.fora.map(t => <li key={t}><span aria-hidden="true">✕</span>{t}</li>)}</ul></>}
                  {mensal == null
                    ? <Link href="/login?modo=cadastro" onClick={() => rastrear('plano_clicado', { plano: 'gratis' })} className="pn-btn">Criar conta grátis</Link>
                    : <Link href={`/checkout?plan=${p.id}&ciclo=${ciclo}&novo=1`} onClick={() => rastrear('plano_clicado', { plano: p.id, ciclo })} className="pn-btn">Assinar o {p.nome}</Link>}
                </div>
              )
            })}
          </div>
          <p className="lp-confianca">{CONFIANCA}. <Link href="/assinatura" className="lp-link">Ver regras</Link></p>
          <p className="lp-planos-nota lp-planos-limite">Plano grátis: {REGRA_GRATIS}. No Start e no Pro, o limite diário renova à meia-noite (horário de Brasília), conta também as questões dos simulados, e um simulado já iniciado pode ser concluído. Contas liberadas como cortesia valem 30 dias e têm a mesma quantidade no total, sem renovação diária.</p>
          <p className="lp-planos-nota lp-planos-limite">A IA TIGER é exclusiva do plano Elite e tem limite diário de uso, renovado à meia-noite (horário de Brasília). Ao atingir o limite do dia, o assistente volta após a renovação, sem cobrança adicional.</p>
        </div>
      </section>
  )
}
