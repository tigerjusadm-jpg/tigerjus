// Toca a fila do TigerCast em um único <audio>. O próximo áudio já está baixado quando o atual termina,
// e a troca acontece dentro do aviso de fim: é o que mantém tocando com a tela bloqueada.
import type { Fila } from './tigercast'

export type Momento = 'questao' | 'pensar' | 'resposta'
export interface Estado { carregando: boolean; tocando: boolean; erro: 'SO_ELITE' | 'SEM_SINAL' | null; total: number; ouvidas: number; materia: string; duracao: number; segundo: number; momento: Momento; faltam: number; letra: string }
type Item = Fila['fila'][number] & { local?: string }
/** O tempo para pensar dura 8 s e termina 1,14 s antes da resposta (bip final e respiro). */
export const PENSAR = 8
export const ANTES_DA_RESPOSTA = 1.14
const GUARDA_A_CADA = 10

export function momentoDe(q: { resposta: number }, s: number): { momento: Momento; faltam: number } {
  const fim = q.resposta - ANTES_DA_RESPOSTA, ini = fim - PENSAR
  if (s < ini) return { momento: 'questao', faltam: 0 }
  if (s < q.resposta) return { momento: 'pensar', faltam: Math.max(0, Math.min(PENSAR, Math.ceil(fim - s))) }
  return { momento: 'resposta', faltam: 0 }
}

export class Tocador {
  private fila: Item[] = []
  private buscando: Promise<void> | null = null
  private guardado = -99
  private estado: Estado = { carregando: true, tocando: false, erro: null, total: 0, ouvidas: 0, materia: '', duracao: 0, segundo: 0, momento: 'questao', faltam: 0, letra: '' }
  private solta: (() => void)[] = []

  constructor(private audio: HTMLAudioElement, private pedir: (corpo?: object) => Promise<Response>, private avisar: (e: Estado) => void) {
    const liga = (n: string, f: () => void) => { audio.addEventListener(n, f); this.solta.push(() => audio.removeEventListener(n, f)) }
    liga('timeupdate', () => { this.pinta(); if (Math.abs(audio.currentTime - this.guardado) >= GUARDA_A_CADA) this.guarda() })
    liga('play', () => this.muda({ tocando: true, erro: null }))
    liga('pause', () => { this.muda({ tocando: false }); if (!audio.ended) this.guarda() })
    liga('ended', () => this.avanca(true))
    liga('error', () => { if (audio.src) this.muda({ tocando: false, erro: 'SEM_SINAL' }) })
  }

  async abrir() {
    await this.busca()
    if (this.fila[0]) this.carrega(this.inicio)
  }
  private inicio = 0

  async tocar() {
    if (this.estado.erro === 'SEM_SINAL') { const s = this.audio.currentTime || this.inicio; this.fila = []; await this.busca(); if (!this.fila[0]) return; this.carrega(this.inicio || s) }
    if (this.fila[0]) await this.audio.play().catch(() => this.muda({ tocando: false }))
  }
  pausar() { this.audio.pause() }
  voltar() { this.audio.currentTime = Math.max(0, this.audio.currentTime - 10); this.pinta() }
  proxima() { this.avanca(this.estado.tocando) }
  fechar() { if (this.fila[0] && !this.audio.ended) this.guarda(); this.solta.forEach(f => f()); this.audio.pause(); this.fila.forEach(q => q.local && URL.revokeObjectURL(q.local)); this.fila = [] }

  private avanca(tocar: boolean) {
    const feita = this.fila.shift()
    if (!feita) return
    if (feita.local) setTimeout(() => URL.revokeObjectURL(feita.local!), 5000)
    this.muda({ ouvidas: this.estado.ouvidas + 1 })
    const marcou = this.manda({ questao: feita.id, terminou: true })
    if (this.fila[0]) {
      this.carrega(0)
      if (tocar) this.audio.play().catch(() => this.muda({ tocando: false }))
      if (this.fila.length < 3) marcou.then(() => this.busca())
    } else marcou.then(() => this.busca()).then(() => { if (this.fila[0]) { this.carrega(0); if (tocar) this.audio.play().catch(() => this.muda({ tocando: false })) } })
  }

  /** Traz as próximas sem trocar a que está tocando. */
  private busca(): Promise<void> {
    return this.buscando ??= (async () => {
      try {
        const r = await this.pedir()
        if (r.status === 403) return this.muda({ carregando: false, erro: 'SO_ELITE' })
        if (!r.ok) throw new Error('fila')
        const f = (await r.json()) as Fila, atual = this.fila[0]
        this.inicio = f.segundo
        const antes = new Map(this.fila.map(q => [q.id, q]))
        const novas = f.fila.filter(q => q.id !== atual?.id).map(q => ({ ...q, local: antes.get(q.id)?.local }))
        this.fila = atual ? [atual, ...novas] : novas
        this.muda({ carregando: false, erro: null, total: f.total, ouvidas: f.ouvidas })
        this.prepara()
      } catch { this.muda({ carregando: false, ...(this.fila[0] ? {} : { erro: 'SEM_SINAL' as const }) }) } finally { this.buscando = null }
    })()
  }
  private carrega(s: number) {
    const q = this.fila[0]
    this.audio.src = q.local || q.url
    if (s > 0 && s < q.duracao - 2) {
      this.audio.currentTime = s
      // o iPhone só aceita o ponto depois de conhecer o áudio
      this.audio.addEventListener('loadedmetadata', () => { if (this.audio.currentTime < s - 1) this.audio.currentTime = s }, { once: true })
    }
    this.guardado = s
    this.muda({ materia: q.materia, duracao: q.duracao, letra: q.letra || '' })
    this.pinta(s); this.prepara()
  }
  /** Baixa a próxima inteira, para a troca não depender do sinal. */
  private async prepara() {
    const q = this.fila[1]
    if (!q || q.local) return
    try { const r = await fetch(q.url); if (r.ok) q.local = URL.createObjectURL(await r.blob()) } catch { /* segue pelo endereço */ }
  }
  private guarda() { const q = this.fila[0]; if (!q) return; this.guardado = this.audio.currentTime; this.manda({ questao: q.id, segundo: this.audio.currentTime }) }
  private manda(c: object) { return this.pedir(c).then(() => {}, () => {}) }
  private pinta(s = this.audio.currentTime) { const q = this.fila[0]; if (q) this.muda({ segundo: s, ...momentoDe(q, s) }) }
  private muda(m: Partial<Estado>) { this.estado = { ...this.estado, ...m }; this.avisar(this.estado) }
}
