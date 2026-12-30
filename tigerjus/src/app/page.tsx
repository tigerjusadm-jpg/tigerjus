import Inicio from '@/components/publico/Inicio'
import { diasParaProva } from '@/lib/prova'

// A contagem de dias até a prova sai pronta do servidor e é refeita a cada 10 minutos.
export const revalidate = 600
export default function HomePage() { return <Inicio dias={diasParaProva()} /> }
