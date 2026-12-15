'use client'
import { useEffect, useState } from 'react'
import { carregarAtualizacoes, TIPO_ROTULO, dataBR, type Atualizacao } from '@/lib/atualizacoes'

// Lista das atualizações jurídicas aprovadas (leis, súmulas, jurisprudência). Aberta a todos os planos.
export default function NovidadesJuridicas() {
  const [lista, setLista] = useState<Atualizacao[] | null>(null)
  useEffect(() => { carregarAtualizacoes().then(r => setLista(r.lista)) }, [])
  return (
    <div className="tj-novidades">
      <header className="tj-novidades-topo">
        <h1>⚖️ Novidades jurídicas</h1>
        <p>Mudanças de lei, súmulas e jurisprudência que afetam questões já aplicadas pela FGV. As questões e os gabaritos oficiais continuam como foram publicados.</p>
      </header>
      {lista === null ? <div className="tj-novidades-vazio">Carregando…</div>
        : lista.length === 0 ? <div className="tj-novidades-vazio">Nenhuma atualização publicada ainda. Quando houver, ela aparece aqui e no sino.</div>
        : lista.map(a => (
          <article key={a.id} className="tj-tarja-item tj-novidade">
            <div className="tj-tarja-topo"><span className="tj-tarja-tipo">{TIPO_ROTULO[a.tipo] || 'Atualização'}</span>{a.disciplina && <span className="tj-tarja-tipo">{a.disciplina}</span>}</div>
            <div className="tj-tarja-titulo">{a.titulo}</div>
            <div className="tj-tarja-texto">{a.entendimento}</div>
            <div className="tj-tarja-rodape">
              {a.fonte_url ? <a href={a.fonte_url} target="_blank" rel="noopener noreferrer">{a.fonte_nome || 'Fonte oficial'} ↗</a> : a.fonte_nome ? <span>{a.fonte_nome}</span> : null}
              {(a.vigencia || a.aprovado_em) && <span>Atualizado em {dataBR(a.vigencia || a.aprovado_em)}</span>}
            </div>
          </article>
        ))}
      <p className="tj-novidades-nota">Regra do edital da FGV: legislação que entra em vigor depois da publicação do edital, e alterações posteriores a ele, não são cobradas naquele exame.</p>
    </div>
  )
}
