'use client'
// Sino de notificações (skins). Usa a MESMA tabela de avisos que já existia
// (chat_notificacoes), ampliada com tipo/título/texto/link — sem sistema paralelo.
// Tipos: mencao (chat), sistema (admin), agente (Toca do Tigre), indicacao, conquista.
import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import TjIcon, { type NomeIcone } from './TjIcon'

type Notif = { id: string; tipo: string; titulo: string | null; texto: string | null; link: string | null; lida: boolean; criado_em: string }

const ICONE: Record<string, NomeIcone> = { mencao: 'comunidade', sistema: 'info', agente: 'sino', indicacao: 'presente', conquista: 'trofeu' }
const PADRAO: Record<string, string> = { mencao: 'Você foi mencionado na Comunidade', sistema: 'Aviso do TigerJus', agente: 'Mensagem da Toca do Tigre', indicacao: 'Novidade no Tigre Embaixador', conquista: 'Nova conquista' }

function tempo(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'agora'
  if (s < 3600) return `há ${Math.floor(s / 60)} min`
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR')
}

export default function SinoNotificacoes({ userId, onNav }: { userId?: string; onNav: (pagina: string) => void }) {
  const [lista, setLista] = useState<Notif[]>([])
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const naoLidas = lista.filter(n => !n.lida).length

  useEffect(() => {
    if (!userId) return
    let vivo = true
    supabase.from('chat_notificacoes').select('id,tipo,titulo,texto,link,lida,criado_em')
      .eq('user_id', userId).order('criado_em', { ascending: false }).limit(20)
      .then(({ data }: any) => { if (vivo) setLista((data as Notif[]) || []) })
    const ch = supabase.channel('sino-' + userId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_notificacoes', filter: 'user_id=eq.' + userId },
        (p: any) => setLista(l => [p.new as Notif, ...l].slice(0, 20)))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_notificacoes', filter: 'user_id=eq.' + userId },
        (p: any) => setLista(l => l.map(n => (n.id === p.new.id ? { ...n, lida: p.new.lida } : n))))
      .subscribe()
    return () => { vivo = false; supabase.removeChannel(ch) }
  }, [userId])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => { if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('mousedown', fora); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [aberto])

  const marcar = async (ids: string[]) => {
    if (!ids.length || !userId) return
    setLista(l => l.map(n => (ids.includes(n.id) ? { ...n, lida: true } : n)))
    await supabase.from('chat_notificacoes').update({ lida: true }).eq('user_id', userId).in('id', ids)
  }

  const abrir = (n: Notif) => {
    marcar([n.id])
    setAberto(false)
    const destino = n.link || (n.tipo === 'mencao' ? 'comunidade' : '')
    if (!destino) return
    if (/^https?:\/\//.test(destino)) window.open(destino, '_blank', 'noopener,noreferrer')
    else onNav(destino.replace(/^\//, ''))
  }

  if (!userId) return null
  return (
    <div className="tj-sino" ref={caixa}>
      <button className="tj-sino-btn" onClick={() => setAberto(a => !a)} aria-label={`Notificações${naoLidas ? ` (${naoLidas} não lidas)` : ''}`} aria-expanded={aberto}>
        <TjIcon nome="sino" size={19} />
        {naoLidas > 0 && <span className="tj-sino-ponto">{naoLidas > 9 ? '9+' : naoLidas}</span>}
      </button>
      {aberto && (
        <div className="tj-sino-painel" role="dialog" aria-label="Notificações">
          <div className="tj-sino-topo">
            <b>Notificações</b>
            {naoLidas > 0 && <button onClick={() => marcar(lista.filter(n => !n.lida).map(n => n.id))}>Marcar todas como lidas</button>}
          </div>
          {lista.length === 0 ? (
            <p className="tj-sino-vazio">Nenhuma notificação por enquanto. 🐯</p>
          ) : (
            <ul>
              {lista.map(n => (
                <li key={n.id}>
                  <button className={n.lida ? '' : 'nova'} onClick={() => abrir(n)}>
                    <span className="ico"><TjIcon nome={ICONE[n.tipo] || 'sino'} size={18} /></span>
                    <span className="txt">
                      <b>{n.titulo || PADRAO[n.tipo] || 'Aviso'}</b>
                      {n.texto && <span>{n.texto}</span>}
                      <em>{tempo(n.criado_em)}</em>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
