// ─── TIPOS ────────────────────────────────────────────────────────────────────

export interface ThemeTokens {
  // Backgrounds
  '--tj-bg':              string
  '--tj-bg-secondary':    string
  '--tj-bg-tertiary':     string
  // Cards
  '--tj-card-bg':         string
  '--tj-card-border':     string
  '--tj-card-hover-border': string
  '--tj-card-glow':       string
  // Borders
  '--tj-border':          string
  // Sidebar
  '--tj-sidebar-bg':      string
  '--tj-sidebar-border':  string
  // Glow
  '--tj-glow-color':      string
  '--tj-glow-strength':   string
  // Grid
  '--tj-grid-opacity':    string
  '--tj-grid-color':      string
  // Radial glow (hero)
  '--tj-radial-glow':     string
  // Blur
  '--tj-blur':            string
  // Texto — temável (dark = creme, claro = escuro)
  '--tj-text':            string
  '--tj-text-secondary':  string
}

export type ThemeName = 'tigre' | 'classic' | 'tech' | 'neon' | 'gold' | 'cyber' | 'minimal' | 'claro'

// ─── TEMAS ────────────────────────────────────────────────────────────────────

export const THEMES: Record<ThemeName, ThemeTokens> = {

  // ── TIGRE — identidade visual oficial (dez/2026) ──────────────────────────
  // Ônix + dourado/âmbar + toques de ciano, vidro e luz cinematográfica.
  // Os detalhes de vidro, cards e fundo ficam em globals.css
  // (bloco "IDENTIDADE TIGRE"), ativados por html[data-theme-name="tigre"].
  tigre: {
    '--tj-bg':                '#07090b',
    '--tj-bg-secondary':      '#0a0e11',
    '--tj-bg-tertiary':       '#0e1418',
    '--tj-card-bg':           'rgba(12,22,26,0.78)',
    '--tj-card-border':       'rgba(240,170,60,0.28)',
    '--tj-card-hover-border': 'rgba(255,190,80,0.7)',
    '--tj-card-glow':         'rgba(245,160,40,0.28)',
    '--tj-border':            'rgba(240,170,60,0.14)',
    '--tj-sidebar-bg':        'rgba(8,10,12,0.88)',
    '--tj-sidebar-border':    'rgba(240,170,60,0.22)',
    '--tj-glow-color':        'rgba(245,160,40,0.25)',
    '--tj-glow-strength':     '26px',
    '--tj-grid-opacity':      '0',
    '--tj-grid-color':        'transparent',
    '--tj-radial-glow':       'radial-gradient(ellipse 70% 45% at 85% 0%, rgba(240,150,40,0.12) 0%, transparent 70%)',
    '--tj-blur':              'none',
    '--tj-text':              '#F6EFE3',
    '--tj-text-secondary':    '#A39C90',
  },

  // ── TECH — tema principal ─────────────────────────────────────────────────
  // Inspiração: Linear, Cursor, Vercel
  // Atmosfera: inteligência artificial, precisão, velocidade
  tech: {
    '--tj-bg':                '#060a12',
    '--tj-bg-secondary':      '#0a1020',
    '--tj-bg-tertiary':       '#0d1428',
    '--tj-card-bg':           'rgba(12,20,40,0.85)',
    '--tj-card-border':       'rgba(99,130,200,0.18)',
    '--tj-card-hover-border': 'rgba(99,130,200,0.5)',
    '--tj-card-glow':         'rgba(99,130,200,0.12)',
    '--tj-border':            'rgba(99,130,200,0.15)',
    '--tj-sidebar-bg':        '#050810',
    '--tj-sidebar-border':    'rgba(99,130,200,0.15)',
    '--tj-glow-color':        'rgba(99,130,200,0.2)',
    '--tj-glow-strength':     '28px',
    '--tj-grid-opacity':      '0.8',
    '--tj-grid-color':        'rgba(99,130,200,0.055)',
    '--tj-radial-glow':       'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(99,130,200,0.14) 0%, rgba(212,168,67,0.04) 60%, transparent 100%)',
    '--tj-blur':              'blur(1px)',
    '--tj-text':              '#F5F0E8',
    '--tj-text-secondary':    '#8A8A82',
  },

  // ── CLASSIC — jurídico premium ────────────────────────────────────────────
  // Atmosfera: autoridade, seriedade, premium
  classic: {
    '--tj-bg':                '#050505',
    '--tj-bg-secondary':      '#0a0a0a',
    '--tj-bg-tertiary':       '#141414',
    '--tj-card-bg':           'rgba(20,20,20,0.9)',
    '--tj-card-border':       'rgba(255,255,255,0.06)',
    '--tj-card-hover-border': 'rgba(212,168,67,0.2)',
    '--tj-card-glow':         'rgba(212,168,67,0.04)',
    '--tj-border':            'rgba(255,255,255,0.06)',
    '--tj-sidebar-bg':        '#0a0a0a',
    '--tj-sidebar-border':    'rgba(212,168,67,0.08)',
    '--tj-glow-color':        'rgba(212,168,67,0.06)',
    '--tj-glow-strength':     '12px',
    '--tj-grid-opacity':      '0',
    '--tj-grid-color':        'rgba(212,168,67,0.02)',
    '--tj-radial-glow':       'radial-gradient(ellipse 60% 40% at 50% 0%, rgba(212,168,67,0.05) 0%, transparent 70%)',
    '--tj-blur':              'none',
    '--tj-text':              '#F5F0E8',
    '--tj-text-secondary':    '#8A8A82',
  },

  // ── GOLD — executivo premium ──────────────────────────────────────────────
  // Atmosfera: luxo, conquista, excelência
  gold: {
    '--tj-bg':                '#080600',
    '--tj-bg-secondary':      '#0d0a00',
    '--tj-bg-tertiary':       '#150e00',
    '--tj-card-bg':           'rgba(20,15,0,0.85)',
    '--tj-card-border':       'rgba(212,168,67,0.15)',
    '--tj-card-hover-border': 'rgba(212,168,67,0.4)',
    '--tj-card-glow':         'rgba(212,168,67,0.06)',
    '--tj-border':            'rgba(212,168,67,0.12)',
    '--tj-sidebar-bg':        '#070500',
    '--tj-sidebar-border':    'rgba(212,168,67,0.15)',
    '--tj-glow-color':        'rgba(212,168,67,0.2)',
    '--tj-glow-strength':     '24px',
    '--tj-grid-opacity':      '0.4',
    '--tj-grid-color':        'rgba(212,168,67,0.03)',
    '--tj-radial-glow':       'radial-gradient(ellipse 80% 60% at 50% 0%, rgba(212,168,67,0.1) 0%, transparent 70%)',
    '--tj-blur':              'none',
    '--tj-text':              '#F5F0E8',
    '--tj-text-secondary':    '#8A8A82',
  },

  // ── NEON — jovem e gamer controlado ──────────────────────────────────────
  // Atmosfera: energia, competição, gamificação
  neon: {
    '--tj-bg':                '#060612',
    '--tj-bg-secondary':      '#0a0a1c',
    '--tj-bg-tertiary':       '#0e0e24',
    '--tj-card-bg':           'rgba(10,10,28,0.85)',
    '--tj-card-border':       'rgba(139,92,246,0.15)',
    '--tj-card-hover-border': 'rgba(139,92,246,0.45)',
    '--tj-card-glow':         'rgba(139,92,246,0.06)',
    '--tj-border':            'rgba(139,92,246,0.12)',
    '--tj-sidebar-bg':        '#050510',
    '--tj-sidebar-border':    'rgba(139,92,246,0.15)',
    '--tj-glow-color':        'rgba(139,92,246,0.2)',
    '--tj-glow-strength':     '28px',
    '--tj-grid-opacity':      '0.7',
    '--tj-grid-color':        'rgba(139,92,246,0.04)',
    '--tj-radial-glow':       'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(139,92,246,0.1) 0%, transparent 70%)',
    '--tj-blur':              'none',
    '--tj-text':              '#F5F0E8',
    '--tj-text-secondary':    '#8A8A82',
  },

  // ── CYBER — IA + tecnologia ───────────────────────────────────────────────
  // Atmosfera: inteligência artificial, matrix, futuro
  cyber: {
    '--tj-bg':                '#040d08',
    '--tj-bg-secondary':      '#071208',
    '--tj-bg-tertiary':       '#0a180c',
    '--tj-card-bg':           'rgba(7,18,8,0.85)',
    '--tj-card-border':       'rgba(52,211,153,0.12)',
    '--tj-card-hover-border': 'rgba(52,211,153,0.35)',
    '--tj-card-glow':         'rgba(52,211,153,0.05)',
    '--tj-border':            'rgba(52,211,153,0.1)',
    '--tj-sidebar-bg':        '#030a06',
    '--tj-sidebar-border':    'rgba(52,211,153,0.1)',
    '--tj-glow-color':        'rgba(52,211,153,0.15)',
    '--tj-glow-strength':     '20px',
    '--tj-grid-opacity':      '0.8',
    '--tj-grid-color':        'rgba(52,211,153,0.035)',
    '--tj-radial-glow':       'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(52,211,153,0.07) 0%, transparent 70%)',
    '--tj-blur':              'none',
    '--tj-text':              '#F5F0E8',
    '--tj-text-secondary':    '#8A8A82',
  },

  // ── MINIMAL — máxima legibilidade ─────────────────────────────────────────
  // Atmosfera: foco, clareza, sem distração
  minimal: {
    '--tj-bg':                '#0a0a0a',
    '--tj-bg-secondary':      '#111111',
    '--tj-bg-tertiary':       '#181818',
    '--tj-card-bg':           'rgba(17,17,17,0.95)',
    '--tj-card-border':       'rgba(255,255,255,0.07)',
    '--tj-card-hover-border': 'rgba(255,255,255,0.15)',
    '--tj-card-glow':         'rgba(255,255,255,0)',
    '--tj-border':            'rgba(255,255,255,0.07)',
    '--tj-sidebar-bg':        '#0a0a0a',
    '--tj-sidebar-border':    'rgba(255,255,255,0.07)',
    '--tj-glow-color':        'rgba(255,255,255,0)',
    '--tj-glow-strength':     '0px',
    '--tj-grid-opacity':      '0',
    '--tj-grid-color':        'transparent',
    '--tj-radial-glow':       'none',
    '--tj-blur':              'none',
    '--tj-text':              '#F5F0E8',
    '--tj-text-secondary':    '#8A8A82',
  },

  // ── CLARO — fundo claro premium ───────────────────────────────────────────
  // Atmosfera: leveza, foco, EdTech moderno — a marca continua no dourado.
  // Único tema de fundo claro: bg off-white, cards brancos, texto escuro.
  claro: {
    '--tj-bg':                '#F4F3EF',
    '--tj-bg-secondary':      '#FBFAF7',
    '--tj-bg-tertiary':       '#FFFFFF',
    '--tj-card-bg':           '#FFFFFF',
    '--tj-card-border':       'rgba(0,0,0,0.08)',
    '--tj-card-hover-border': 'rgba(212,168,67,0.5)',
    '--tj-card-glow':         'rgba(212,168,67,0.05)',
    '--tj-border':            'rgba(0,0,0,0.08)',
    '--tj-sidebar-bg':        '#FFFFFF',
    '--tj-sidebar-border':    'rgba(0,0,0,0.07)',
    '--tj-glow-color':        'rgba(212,168,67,0.12)',
    '--tj-glow-strength':     '10px',
    '--tj-grid-opacity':      '0',
    '--tj-grid-color':        'transparent',
    '--tj-radial-glow':       'radial-gradient(ellipse 60% 40% at 50% 0%, rgba(212,168,67,0.06) 0%, transparent 70%)',
    '--tj-blur':              'none',
    '--tj-text':              '#1C1C1A',
    '--tj-text-secondary':    '#6A6A62',
  },
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

export function getTheme(name: string): ThemeTokens {
  return THEMES[name as ThemeName] ?? THEMES.tigre
}

export const THEME_OPTIONS: { value: ThemeName; label: string; desc: string }[] = [
  { value: 'tigre',    label: '🐯 Tigre',    desc: 'Identidade oficial — ônix, âmbar e vidro' },
  { value: 'tech',     label: '⚡ Tech',     desc: 'Linear + Cursor' },
  { value: 'classic',  label: '⚖️ Classic',  desc: 'Jurídico premium' },
  { value: 'gold',     label: '✨ Gold',     desc: 'Executivo premium' },
  { value: 'neon',     label: '🎮 Neon',     desc: 'Jovem e gamificado' },
  { value: 'cyber',    label: '🤖 Cyber',    desc: 'IA e tecnologia' },
  { value: 'minimal',  label: '🔲 Minimal',  desc: 'Máxima legibilidade' },
  { value: 'claro',    label: '☀️ Claro',    desc: 'Fundo claro premium' },
]
