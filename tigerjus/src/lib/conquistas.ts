// Conquistas do TigerJus — fonte única (Início e Meu Perfil usam a mesma lista).
// Regras inalteradas; `img` = medalha hexagonal do skin, quando existe.
export type Conquista = { icon: string; nome: string; desc: string; ok: boolean; prog: string; img?: string; destaque?: boolean }

export function conquistasDe(profile: any): Conquista[] {
  const q = profile?.questoes_respondidas || 0
  const c = profile?.questoes_corretas || 0
  const taxa = q > 0 ? Math.round((c / q) * 100) : 0
  const streak = profile?.streak || 0
  const nivel = profile?.nivel || 1
  const xp = profile?.xp || 0
  return [
    { icon: '🐾', nome: 'Primeira Caçada', desc: 'Responda sua 1ª questão',        ok: q >= 1,                 prog: `${Math.min(q, 1)}/1`, img: '/icones3d/medalha-estrela.webp', destaque: true },
    { icon: '💯', nome: 'Centurião',       desc: '100 questões respondidas',        ok: q >= 100,               prog: `${Math.min(q, 100)}/100`, img: '/icones3d/conq-centuriao.webp' },
    { icon: '🎯', nome: 'Maratonista',     desc: '500 questões respondidas',        ok: q >= 500,               prog: `${Math.min(q, 500)}/500`, img: '/icones3d/medalha-livro.webp', destaque: true },
    { icon: '🏹', nome: 'Pontaria de Tigre', desc: '70% de acerto (mín. 20 q)',     ok: q >= 20 && taxa >= 70,  prog: q >= 20 ? `${taxa}%` : `${q}/20 q`, img: '/icones3d/conq-pontaria-de-tigre.webp', destaque: true },
    { icon: '🎖️', nome: 'Sniper',          desc: '85% de acerto (mín. 50 q)',       ok: q >= 50 && taxa >= 85,  prog: q >= 50 ? `${taxa}%` : `${q}/50 q`, img: '/icones3d/conq-sniper.webp', destaque: true },
    { icon: '🔥', nome: 'Fogo Diário',     desc: '3 dias seguidos',                 ok: streak >= 3,            prog: `${Math.min(streak, 3)}/3`, img: '/icones3d/conq-fogo-diario.webp' },
    { icon: '⚡', nome: 'Chama Eterna',    desc: '7 dias seguidos',                 ok: streak >= 7,            prog: `${Math.min(streak, 7)}/7`, img: '/icones3d/conq-chama-eterna.webp', destaque: true },
    { icon: '💎', nome: 'Inabalável',      desc: '30 dias seguidos',                ok: streak >= 30,           prog: `${Math.min(streak, 30)}/30`, img: '/icones3d/conq-inabalavel.webp' },
    { icon: '🐯', nome: 'Caçador',         desc: 'Alcance o nível 2',               ok: nivel >= 2,             prog: `nível ${nivel}`, img: '/icones3d/medalha-tigre.webp' },
    { icon: '👑', nome: 'Alpha',           desc: 'Alcance o nível 3',               ok: nivel >= 3,             prog: `nível ${nivel}`, img: '/icones3d/medalha-coroa.webp' },
    { icon: '🏆', nome: 'Tigre Supremo',   desc: 'Alcance o nível 4',               ok: nivel >= 4,             prog: `nível ${nivel}`, img: '/icones3d/medalha-trofeu.webp' },
    { icon: '🌟', nome: '5K de XP',        desc: 'Acumule 5.000 XP',                ok: xp >= 5000,             prog: `${xp.toLocaleString('pt-BR')} XP`, img: '/icones3d/conq-5k-de-xp.webp' },
  ]
}
