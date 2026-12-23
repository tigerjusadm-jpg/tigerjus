// Agentes da Toca do Tigre: cada animal da selva cuida de um tipo de mensagem.
// `implementado`: o agente já tem motor (lib/tocaRun.ts) e pode ser ligado no painel;
// o liga/desliga fica em public.toca_agentes. Os demais mostram `status` fixo.

export type AgenteToca = {
  slug: string
  nome: string
  emoji: string
  imagem: string
  missao: string
  quando: string
  status: 'ativo' | 'em_breve' | 'desligado'
  implementado?: boolean
}

export const TIGRE_CENTRAL = {
  slug: 'tigre',
  nome: 'Tigre',
  emoji: '🐯',
  imagem: '/toca/tigre.webp',
  missao: 'Comanda a Toca: decide quem recebe o quê e evita excesso de e-mails.',
}

export const AGENTES_TOCA: AgenteToca[] = [
  { slug: 'comunicado', nome: 'Tigre · Comunicado', emoji: '🐯', imagem: '/toca/tigre.webp', status: 'desligado', implementado: true,
    missao: 'Comunicado único para todos os alunos: convite para seguir o Instagram @tiger.jus e entrar no site. Cada aluno recebe uma vez só.', quando: 'Só quando você clicar em "Enviar agora"' },
  { slug: 'pix-pendente', nome: 'Tigre · Pix pendente', emoji: '🐯', imagem: '/toca/tigre.webp', status: 'desligado', implementado: true,
    missao: 'Recuperação de venda: lembra quem gerou o Pix e não pagou. No máximo 1 aviso a cada 7 dias.', quando: 'Às 8h e às 18h, de 1 h a 72 h depois do Pix' },
  { slug: 'arara', nome: 'Arara', emoji: '🦜', imagem: '/toca/arara.webp', status: 'desligado', implementado: true,
    missao: 'Boas-vindas: apresenta o TigerJus e os primeiros passos.', quando: 'Dias 0, 1 e 3 após o cadastro, às 8h' },
  { slug: 'onca', nome: 'Onça', emoji: '🐆', imagem: '/toca/onca.webp', status: 'desligado', implementado: true,
    missao: 'Reativação: chama de volta quem sumiu.', quando: '3, 7 e 14 dias sem acessar, às 8h' },
  { slug: 'coruja', nome: 'Coruja', emoji: '🦉', imagem: '/toca/coruja.webp', status: 'desligado', implementado: true,
    missao: 'Guarda da streak: avisa quem ainda não estudou hoje.', quando: 'Todo dia, às 18h (horário de Rondônia)' },
  { slug: 'beija-flor', nome: 'Beija-flor', emoji: '🐦', imagem: '/toca/beija-flor.webp', status: 'desligado', implementado: true,
    missao: 'Estímulo diário: "você está quase lá", com o XP que falta para o próximo nível e a meta do dia.', quando: '1 a 2 dias sem entrar, às 18h (no máximo 1 a cada 48 h)' },
  { slug: 'aguia', nome: 'Águia', emoji: '🦅', imagem: '/toca/aguia.webp', status: 'desligado', implementado: true,
    missao: 'Vencimento: avisa que o plano vai vencer, que venceu e como renovar sem perder dias.', quando: '3 dias antes, no dia e logo depois do vencimento, às 8h' },
  { slug: 'elefante', nome: 'Elefante', emoji: '🐘', imagem: '/toca/elefante.webp', status: 'desligado', implementado: true,
    missao: 'Relatório semanal: acertos, pontos fracos e evolução.', quando: 'Segunda-feira, às 8h' },
  { slug: 'tucano', nome: 'Tucano', emoji: '🪶', imagem: '/toca/tucano.webp', status: 'desligado', implementado: true,
    missao: 'Indicação: manda o link de indicação e explica os créditos e selos de Embaixador.', quando: 'Alunos ativos com conta há 7+ dias, 1 vez a cada 15 dias, às 8h' },
  { slug: 'jacare', nome: 'Jacaré', emoji: '🐊', imagem: '/toca/jacare.webp', status: 'desligado', implementado: true,
    missao: 'Desafio de Mestre: posição no ranking e desafio da semana para quem já é Mestre TigerJus.', quando: 'Quarta-feira, às 8h' },
  { slug: 'macaco', nome: 'Macaco', emoji: '🐒', imagem: '/toca/macaco.webp', status: 'desligado', implementado: true,
    missao: 'Vigia da IA: relatório ao administrador com perguntas, custo e alunos perto do teto.', quando: 'Todo dia, às 8h (só se houve uso)' },
  { slug: 'cortesia', nome: 'Tigre · Cortesia', emoji: '🐯', imagem: '/toca/tigre.webp', status: 'desligado', implementado: true,
    missao: 'Cortesia vale 30 dias: avisa 7 dias antes, convida para assinar ou subir de plano e, no fim, passa a conta para o grátis. Também avisa quem ficou mais de 30 dias sem entrar (7 dias de prazo; depois, Start).', quando: 'Todo dia, às 8h. Quem paga e os sócios ficam de fora' },
  { slug: 'lobo-guara', nome: 'Lobo-guará', emoji: '🐺', imagem: '/toca/lobo-guara.webp', status: 'desligado', implementado: true,
    missao: 'Elite: convida alunos do Gratuito, Start e Pro a migrar para o Elite (IA TIGER, Radar, Lei Seca).', quando: 'Alunos ativos, 1 vez a cada 15 dias, às 8h' },
]
