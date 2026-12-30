'use client'
import {
  createContext, useContext, useEffect, useState,
  useCallback, type ReactNode,
} from 'react'
import { supabasePublic } from '@/lib/supabase'
import { DESCONTO_ANUAL_PADRAO, PRECOS_PADRAO } from '@/lib/precos'

// ─── TIPOS ────────────────────────────────────────────────────────────────────

export interface AppSettings {
  hero_badge:           string
  hero_headline:        string
  hero_subtitle:        string
  hero_quote:           string
  hero_cta_primary:     string
  hero_cta_secondary?:  string
  final_cta_title:      string
  final_cta_subtitle:   string
  final_cta_button:     string
  final_cta_footer:     string
  footer_copyright:     string
  welcome_message:      string
  dashboard_subtitle:   string
  ia_welcome_message:   string
  upgrade_footer_text:  string
  cta_downgrade_button: string
  cta_upgrade_title:    string
  cta_upgrade_subtitle: string
  cta_upgrade_button:   string
  whatsapp_url:         string
  instagram_url:        string
  telegram_url:         string
  email_suporte:        string
  youtube_url:          string
  instagram_icon_url:   string
  whatsapp_icon_url:    string
  telegram_icon_url:    string
  youtube_icon_url:     string
  tiktok_url:           string
  tiktok_icon_url:      string
  site_name:            string
  site_tagline:         string
  logo_url:             string
  primary_color:        string
  secondary_color:      string
  background_color:     string
  background_style:     string
  card_glow_enabled:    boolean
  // ── NOVO: Background customizável ──
  background_type:           string   // 'preset' | 'color' | 'image' | 'gradient'
  background_image_url:      string
  background_gradient:       string
  background_overlay_opacity: number  // 0-100
  background_blur:           number   // px
  background_position:       string   // grid 3×3: center | top left | bottom right ...
  // ── FIM: Background customizável ──
  hero_media_enabled:   boolean
  hero_media_type:      string
  hero_media_url:       string
  hero_media_position:  string
  hero_media_opacity:   number
  hero_media_animation: string
  hero_media_max_width: number
  hero_media_blur:      number
  landing_top_banner_enabled: boolean
  landing_top_banner_url:     string
  landing_top_banner_alt:     string
  landing_top_banner_link:    string
  landing_top_banner_height:        number
  landing_top_banner_position:      string
  landing_top_banner_opacity:       number
  landing_top_banner_fit:           string
  landing_top_banner_margin_top:    number
  landing_top_banner_margin_bottom: number
  landing_top_banner_radius:        number
  landing_top_banner_max_width:     number
  landing_top_banner_url_2:   string
  landing_top_banner_link_2:  string
  landing_top_banner_alt_2:   string
  landing_top_banner_url_3:   string
  landing_top_banner_link_3:  string
  landing_top_banner_alt_3:   string
  landing_top_banner_interval: number
  // ── banner do dashboard (área logada) — independente ──
  dashboard_banner_url:        string
  dashboard_banner_link:       string
  dashboard_banner_alt:        string
  dashboard_banner_url_2:      string
  dashboard_banner_link_2:     string
  dashboard_banner_alt_2:      string
  dashboard_banner_url_3:      string
  dashboard_banner_link_3:     string
  dashboard_banner_alt_3:      string
  dashboard_banner_interval:   number
  dashboard_banner_height:     number
  dashboard_banner_position:   string
  dashboard_banner_opacity:    number
  dashboard_banner_fit:        string
  dashboard_banner_radius:     number
  dashboard_banner_max_width:  number
  maintenance_mode:     boolean
  maintenance_message:  string
  // ── desconto promocional do plano anual (lido pela landing) ──
  desconto_anual_ativo:   boolean
  desconto_anual_percent: number
  // ── preços dos planos (normal riscado + lançamento cobrado) — ver lib/precos.ts ──
  preco_lancamento_ativo: boolean
  preco_start_normal: number
  preco_start_lancamento: number
  preco_pro_normal: number
  preco_pro_lancamento: number
  preco_elite_normal: number
  preco_elite_lancamento: number
  // ── textos editáveis das seções da landing ──
  features_tag:        string
  features_title:      string
  features_subtitle:   string
  como_funciona_tag:   string
  como_funciona_title: string
  passo_1_titulo: string
  passo_1_desc:   string
  passo_2_titulo: string
  passo_2_desc:   string
  passo_3_titulo: string
  passo_3_desc:   string
  passo_4_titulo: string
  passo_4_desc:   string
  stat_1_num: string
  stat_1_label: string
  stat_2_num: string
  stat_2_label: string
  stat_3_num: string
  stat_3_label: string
  stat_4_num: string
  stat_4_label: string
  depoimentos_tag:     string
  depoimentos_title:   string
  depo_1_nome:  string
  depo_1_papel: string
  depo_1_texto: string
  depo_2_nome:  string
  depo_2_papel: string
  depo_2_texto: string
  depo_3_nome:  string
  depo_3_papel: string
  depo_3_texto: string
}

// ─── FALLBACKS ────────────────────────────────────────────────────────────────

const FALLBACKS: AppSettings = {
  hero_badge:           '1ª FASE DA OAB • IA + GAMIFICAÇÃO',
  hero_headline:        'Estude como **um tigre.** Treine como **um mestre.**',
  hero_subtitle:        'Questões, simulados e XP a cada acerto — até o nível Mestre TigerJus.',
  hero_quote:           'Não basta estudar Direito. É preciso pensar como um Tigre.',
  hero_cta_primary:     'COMEÇAR AGORA',
  final_cta_title:      'Pronto para pensar como um Tigre?',
  final_cta_subtitle:   'Junte-se aos estudantes que utilizam o TigerJus',
  final_cta_button:     'COMEÇAR AGORA',
  final_cta_footer:     'Sem cartão de crédito · Pagamento via Pix · Cancele quando quiser',
  footer_copyright:     '© 2025 TigerJus',
  welcome_message:      '🔥 Bem-vindo de volta! Continue sua jornada jurídica.',
  dashboard_subtitle:   'Comece seus estudos hoje.',
  ia_welcome_message:   'Olá! Sou o TigerJus AI — seu tutor jurídico de alta performance. 🐯⚖️\n\nO que você quer aprender hoje?',
  upgrade_footer_text:  'A partir de R$ {start}/mês · Cancele quando quiser',
  cta_downgrade_button: 'Continuar no plano gratuito',
  cta_upgrade_title:    'Desbloqueie o TigerJus Premium',
  cta_upgrade_subtitle: 'Mais questões, simulados completos e, no plano Elite, a IA TigerJus.',
  cta_upgrade_button:   'DESBLOQUEAR AGORA',
  whatsapp_url:         '',
  instagram_url:        '',
  telegram_url:         '',
  email_suporte:        '',
  youtube_url:          '',
  instagram_icon_url:   '',
  whatsapp_icon_url:    '',
  telegram_icon_url:    '',
  youtube_icon_url:     '',
  tiktok_url:           '',
  tiktok_icon_url:      '',
  site_name:            'TigerJus',
  site_tagline:         'Estude como um Tigre.',
  logo_url:             '',
  primary_color:        '#D4A843',
  secondary_color:      '#E8621A',
  background_color:     '#0a0a0a',
  background_style:     'tigre',
  card_glow_enabled:    true,
  // ── NOVO: Background customizável (fallbacks) ──
  background_type:           'preset',  // padrão: usar o preset do background_style
  background_image_url:      '',
  background_gradient:       '',
  background_overlay_opacity: 70,
  background_blur:           0,
  background_position:       'center',
  // ── FIM ──
  hero_media_enabled:   false,
  hero_media_type:      'image',
  hero_media_url:       '',
  hero_media_position:  'right',
  hero_media_opacity:   90,
  hero_media_animation: 'float',
  hero_media_max_width: 650,
  hero_media_blur:      0,
  landing_top_banner_enabled: false,
  landing_top_banner_url:     '',
  landing_top_banner_alt:     '',
  landing_top_banner_link:    '',
  landing_top_banner_height:        300,
  landing_top_banner_position:      'center',
  landing_top_banner_opacity:       100,
  landing_top_banner_fit:           'cover',
  landing_top_banner_margin_top:    60,
  landing_top_banner_margin_bottom: 0,
  landing_top_banner_radius:        0,
  landing_top_banner_max_width:     0,
  landing_top_banner_url_2:   '',
  landing_top_banner_link_2:  '',
  landing_top_banner_alt_2:   '',
  landing_top_banner_url_3:   '',
  landing_top_banner_link_3:  '',
  landing_top_banner_alt_3:   '',
  landing_top_banner_interval: 5,
  // ── banner do dashboard (área logada) — independente ──
  dashboard_banner_url:        '',
  dashboard_banner_link:       '',
  dashboard_banner_alt:        '',
  dashboard_banner_url_2:      '',
  dashboard_banner_link_2:     '',
  dashboard_banner_alt_2:      '',
  dashboard_banner_url_3:      '',
  dashboard_banner_link_3:     '',
  dashboard_banner_alt_3:      '',
  dashboard_banner_interval:   5,
  dashboard_banner_height:     120,
  dashboard_banner_position:   'center',
  dashboard_banner_opacity:    100,
  dashboard_banner_fit:        'cover',
  dashboard_banner_radius:     14,
  dashboard_banner_max_width:  0,
  maintenance_mode:     false,
  maintenance_message:  'Voltamos em breve.',
  desconto_anual_ativo:   true,
  desconto_anual_percent: DESCONTO_ANUAL_PADRAO,
  preco_lancamento_ativo: PRECOS_PADRAO.lancamentoAtivo,
  preco_start_normal: PRECOS_PADRAO.normal.start, preco_start_lancamento: PRECOS_PADRAO.lancamento.start,
  preco_pro_normal: PRECOS_PADRAO.normal.pro, preco_pro_lancamento: PRECOS_PADRAO.lancamento.pro,
  preco_elite_normal: PRECOS_PADRAO.normal.elite, preco_elite_lancamento: PRECOS_PADRAO.lancamento.elite,
  features_tag:        '🐯 A PLATAFORMA',
  features_title:      'Tudo que você precisa para **estudar melhor.**',
  features_subtitle:   'Uma experiência completa que combina tecnologia, disciplina e performance jurídica.',
  como_funciona_tag:   '📍 COMO FUNCIONA',
  como_funciona_title: 'Sua jornada no **TigerJus.**',
  passo_1_titulo: 'Crie sua conta',
  passo_1_desc:   'Cadastro em 30 segundos. Sem cartão. Começa grátis.',
  passo_2_titulo: 'Escolha seu foco',
  passo_2_desc:   'Disciplinas, questões comentadas e simulados no estilo OAB.',
  passo_3_titulo: 'Estude com IA',
  passo_3_desc:   'Quizzes, resumos, flashcards e tutor jurídico integrado.',
  passo_4_titulo: 'Chegue mais preparado',
  passo_4_desc:   'Suba de nível, acompanhe o ranking e veja onde treinar mais.',
  // Auditoria 15/12/2026: sem alegações numéricas nem depoimentos sem comprovação na página pública.
  // (A landing usa três textos subjetivos fixos na fileira de estatísticas e não exibe depoimentos.)
  stat_1_num: '', stat_1_label: '', stat_2_num: '', stat_2_label: '',
  stat_3_num: '', stat_3_label: '', stat_4_num: '', stat_4_label: '',
  depoimentos_tag: '', depoimentos_title: '',
  depo_1_nome: '', depo_1_papel: '', depo_1_texto: '',
  depo_2_nome: '', depo_2_papel: '', depo_2_texto: '',
  depo_3_nome: '', depo_3_papel: '', depo_3_texto: '',
}

// ─── NORMALIZAÇÃO ─────────────────────────────────────────────────────────────

function normalizeBoolean(value: unknown): boolean {
  if (value === true) return true
  if (value === 1) return true
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase()
    return v === 'true' || v === '1' || v === 'yes' || v === 'on'
  }
  return false
}

function normalizeNumber(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : fallback
}

function normalizeText(value: unknown, fallback: string): string {
  const text = String(value ?? '')
  return text || fallback
}

// ─── CONTEXT ──────────────────────────────────────────────────────────────────

interface SettingsCtx {
  settings: AppSettings
  loaded:   boolean
  refresh:  () => Promise<void>
}

const AppSettingsContext = createContext<SettingsCtx>({
  settings: FALLBACKS,
  loaded:   false,
  refresh:  async () => {},
})

export function useAppSettings() {
  return useContext(AppSettingsContext)
}

// Regra do JSouza (27/12/2026): o TigerJus nunca promete nem garante aprovação na OAB.
// Um texto do painel que fale em aprovar o aluno não vai para o site: entra o texto padrão no lugar.
function prometeAprovacao(texto: string): boolean {
  return /aprov(e|a|ad[oa]s?|aç(ão|ões))(?![\p{L}])/iu.test(texto) && !/(não|nem|nenhum\S*|sem)\s[^.]{0,30}(garant|promess|promet)/iu.test(texto)
}

// ─── PROVIDER ─────────────────────────────────────────────────────────────────

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(FALLBACKS)
  const [loaded, setLoaded]     = useState(false)

  const refresh = useCallback(async () => {
    try {
      const { data, error } = await supabasePublic
        .from('app_settings')
        .select('key, value, type')
        .eq('ativo', true)

      if (error) {
        console.error('[AppSettings] erro:', error.message)
        setLoaded(true)
        return
      }

      if (!data || data.length === 0) {
        setLoaded(true)
        return
      }

      const merged = { ...FALLBACKS }

      for (const row of data) {
        const key = row.key as keyof AppSettings
        if (!(key in FALLBACKS)) continue
        const raw = row.value
        const fallbackValue = FALLBACKS[key]
        if (row.type === 'boolean') {
          ;(merged as any)[key] = normalizeBoolean(raw)
        } else if (row.type === 'number') {
          ;(merged as any)[key] = normalizeNumber(raw, Number(fallbackValue))
        } else {
          const texto = normalizeText(raw, String(fallbackValue))
          ;(merged as any)[key] = prometeAprovacao(texto) ? fallbackValue : texto
        }
      }

      setSettings(merged)
      setLoaded(true)

      if (typeof document !== 'undefined') {
        const root = document.documentElement
        if (merged.primary_color)    root.style.setProperty('--gold',       merged.primary_color)
        if (merged.secondary_color)  root.style.setProperty('--orange',     merged.secondary_color)
        // ── CORREÇÃO: background_color agora afeta o fundo real do site (--tj-bg) ──
        // O ThemeProvider tem prioridade quando background_type !== 'preset'.
        // Mantemos --deep-black também para compatibilidade com componentes legados.
        // CORREÇÃO 16/12: o valor salvo no admin pode não ser uma cor válida (ex.: um pedaço de
        // gradiente "135deg, #1e0a3c 0%, ..."). Uma cor inválida em --deep-black deixava o fundo
        // TRANSPARENTE (= branco) no checkout, login e outras telas. Agora só aplicamos quando
        // o tipo de fundo é 'color' E o valor é uma cor válida; senão o fundo preto padrão fica.
        const corFundo = String(merged.background_color || '').trim()
        const corValida = !!corFundo && typeof CSS !== 'undefined' && CSS.supports('color', corFundo)
        if (merged.background_type === 'color' && corValida) {
          root.style.setProperty('--deep-black', corFundo)
          root.style.setProperty('--tj-bg', corFundo)
        } else {
          root.style.removeProperty('--deep-black')
        }
      }
    } catch (err) {
      console.error('[AppSettings] erro inesperado:', err)
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return (
    <AppSettingsContext.Provider value={{ settings, loaded, refresh }}>
      {children}
    </AppSettingsContext.Provider>
  )
}
