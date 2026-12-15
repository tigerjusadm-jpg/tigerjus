// Ícone 3D dourado decorativo (folha do pacote skins-3d). O texto do botão/rótulo continua visível ao lado.
export type NomeIco3D = 'livro' | 'prancheta' | 'alvo' | 'robo' | 'cartas' | 'bussola' | 'casa' | 'balanca' | 'trofeu' | 'coroa' | 'fogo' | 'escudo-tigre'
export default function Ico3D({ nome, size = 22, className = '', style }: { nome: NomeIco3D; size?: number; className?: string; style?: React.CSSProperties }) {
  return <img className={`tj-ico3d ${className}`.trim()} src={`/icones3d/${nome}.webp`} alt="" width={size} height={size} aria-hidden="true" loading="lazy" style={{ width: size, height: size, ...style }} />
}
