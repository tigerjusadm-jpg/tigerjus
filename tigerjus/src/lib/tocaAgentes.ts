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
  { slug: 'arara', nome: 'Arara', emoji: '🦜', imagem: '/toca/arara.webp', status: 'desligado', implementado: true,
    missao: 'Boas-vindas: apresenta o TigerJus e os primeiros passos.', quando: 'Dias 0, 1 e 3 após o cadastro, às 8h' },
  { slug: 'onca', nome: 'Onça', emoji: '🐆', imagem: '/toca/onca.webp', status: 'desligado', implementado: true,
    missao: 'Reativação: chama de volta quem sumiu.', quando: '3, 7 e 14 dias sem acessar, às 8h' },
  { slug: 'coruja', nome: 'Coruja', emoji: '🦉', imagem: '/toca/coruja.webp', status: 'desligado', implementado: true,
    missao: 'Guarda da streak: avisa quem ainda não estudou hoje.', quando: 'Todo dia, às 18h (horário de Rondônia)' },
  { slug: 'aguia', nome: 'Águia', emoji: '🦅', imagem: '/toca/aguia.webp', status: 'em_breve',
    missao: 'Radar OAB: prazos, próximo exame e provas novas no banco.', quando: 'Quando houver novidade' },
  { slug: 'elefante', nome: 'Elefante', emoji: '🐘', imagem: '/toca/elefante.webp', status: 'desligado', implementado: true,
    missao: 'Relatório semanal: acertos, pontos fracos e evolução.', quando: 'Segunda-feira, às 8h' },
  { slug: 'macaco', nome: 'Macaco', emoji: '🐒', imagem: '/toca/macaco.webp', status: 'em_breve',
    missao: 'Truques do app: mostra funções que o aluno ainda não usou.', quando: 'Semanal' },
  { slug: 'beija-flor', nome: 'Beija-flor', emoji: '🐦', imagem: '/toca/beija-flor.webp', status: 'em_breve',
    missao: 'Questão do Dia: um desafio rápido para manter o ritmo.', quando: 'Diário (opcional)' },
  { slug: 'jacare', nome: 'Jacaré', emoji: '🐊', imagem: '/toca/jacare.webp', status: 'em_breve',
    missao: 'Ranking semanal: mostra quem está logo acima.', quando: 'Domingo' },
  { slug: 'tucano', nome: 'Tucano', emoji: '🦢', imagem: '/toca/tucano.webp', status: 'em_breve',
    missao: 'Embaixador: lembra o programa de indicação.', quando: 'Para alunos engajados' },
  { slug: 'lobo-guara', nome: 'Lobo-guará', emoji: '🐺', imagem: '/toca/lobo-guara.webp', status: 'desligado',
    missao: 'Conversão: convida alunos gratuitos para o premium.', quando: 'Desligado até começar as vendas' },
]
