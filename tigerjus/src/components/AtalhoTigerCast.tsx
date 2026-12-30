// Atalho do TigerCast (30/12/2026), com o mesmo cartão das ações da tela inicial.
import TjIcon from '@/components/tigre/TjIcon'

export default function AtalhoTigerCast({ elite, abrir }: { elite: boolean; abrir: () => void }) {
  return (
    <button type="button" className="tj-skin tj-click tj-acao tj-atalho-cast" onClick={abrir}>
      <span className="tj-atalho-fone"><TjIcon nome="fone" size={30} strokeWidth={2}/></span>
      <span className="tj-atalho-texto">
        <span className="tj-card-nome">TigerCast</span>
        <span className="tj-acao-sub">{elite ? 'Ouça o seu simulado: a voz lê, você pensa, ela responde.' : 'Ouça o simulado em áudio. Assine o Elite para liberar.'}</span>
      </span>
      {!elite && <span className="tj-atalho-selo">🔒 Elite</span>}
      <span className="tj-seta"><TjIcon nome="seta" size={14} strokeWidth={2.4}/></span>
    </button>
  )
}
