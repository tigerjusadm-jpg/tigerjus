'use client'
import { useEffect, useState } from 'react'
import { carregarAtualizacoes, TIPO_ROTULO, dataBR, type Atualizacao } from '@/lib/atualizacoes'

// Tarja exibida ABAIXO da resposta/comentário. A questão e o gabarito oficiais da FGV nunca mudam.
export default function TarjaAtualizacao({ questaoId }: { questaoId?: string | null }) {
  const [itens, setItens] = useState<Atualizacao[]>([])
  useEffect(() => {
    let vivo = true
    if (!questaoId) { setItens([]); return }
    carregarAtualizacoes().then(({ lista, porQuestao }) => {
      if (!vivo) return
      const ids = porQuestao.get(questaoId) || []
      setItens(lista.filter(a => ids.includes(a.id)))
    })
    return () => { vivo = false }
  }, [questaoId])
  if (!itens.length) return null
  return (
    <div className="tj-tarja-atual" role="note" aria-label="Entendimento atualizado">
      {itens.map(a => (
        <div key={a.id} className="tj-tarja-item">
          <div className="tj-tarja-topo"><span className="tj-tarja-selo">⚖️ Entendimento atualizado</span><span className="tj-tarja-tipo">{TIPO_ROTULO[a.tipo] || 'Atualização'}</span></div>
          <div className="tj-tarja-titulo">{a.titulo}</div>
          <div className="tj-tarja-texto">{a.entendimento}</div>
          <div className="tj-tarja-rodape">
            {a.fonte_url ? <a href={a.fonte_url} target="_blank" rel="noopener noreferrer">{a.fonte_nome || 'Fonte oficial'} ↗</a> : a.fonte_nome ? <span>{a.fonte_nome}</span> : null}
            {(a.vigencia || a.aprovado_em) && <span>Atualizado em {dataBR(a.vigencia || a.aprovado_em)}</span>}
          </div>
        </div>
      ))}
      <div className="tj-tarja-nota">O gabarito oficial da FGV desta questão continua válido para a prova da época. Pelo edital, mudanças posteriores à publicação do edital não são cobradas naquele exame.</div>
    </div>
  )
}
