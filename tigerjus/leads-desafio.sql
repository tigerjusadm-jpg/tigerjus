-- Leads do Desafio OAB. Rodar uma vez no SQL Editor do Supabase do TigerJus, ANTES de publicar o site.
-- Só cria coisas novas; não altera nem apaga nada que já existe. Pode rodar de novo sem efeito.
-- Desfazer: drop function public.gravar_lead_desafio(jsonb); drop table public.leads_desafio;
create table if not exists public.leads_desafio (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email)),
  nome text not null,
  whatsapp text,                               -- 55 + DDD + número; só fica guardado com o aceite
  desafio int not null,
  acertos int not null,
  total int not null,
  reforcar text[] not null default '{}',       -- disciplinas em que errou, para o e-mail do resultado
  utm_source text, utm_medium text, utm_campaign text, -- da primeira vez que a pessoa chegou
  aceite_em timestamptz,                       -- prova do consentimento (LGPD): quando. Vazio = não aceitou ofertas
  aceite_texto text,                           -- e o texto exato que a pessoa aceitou
  aceites_anteriores jsonb not null default '[]',
  saiu_em timestamptz,                         -- pediu para não receber mais
  boas_vindas_em timestamptz, boas_vindas_falhas int not null default 0, boas_vindas_tentou timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  check (aceite_em is not null or whatsapp is null)
);
create index if not exists leads_desafio_atualizado on public.leads_desafio (atualizado_em desc);

-- Só o servidor do site lê e grava. Visitante e aluno não têm acesso nenhum.
alter table public.leads_desafio enable row level security;
revoke all on public.leads_desafio from public, anon, authenticated;
grant select, insert, update, delete on public.leads_desafio to service_role;

-- Um registro por e-mail: se já existe, atualiza. Guarda os aceites antigos e a primeira origem.
create or replace function public.gravar_lead_desafio(p jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.leads_desafio as l
    (email, nome, whatsapp, desafio, acertos, total, reforcar, utm_source, utm_medium, utm_campaign, aceite_em, aceite_texto)
  select lower(p->>'email'), p->>'nome', p->>'whatsapp', (p->>'desafio')::int, (p->>'acertos')::int, (p->>'total')::int,
    array(select jsonb_array_elements_text(p->'reforcar')), p->>'utm_source', p->>'utm_medium', p->>'utm_campaign', case when p->>'aceite_texto' is not null then now() end, p->>'aceite_texto'
  on conflict (email) do update set
    nome = excluded.nome,
    -- sem marcar a caixa desta vez, o aceite e o WhatsApp que já existiam continuam como estavam
    whatsapp = coalesce(excluded.whatsapp, l.whatsapp), desafio = excluded.desafio, acertos = excluded.acertos,
    total = excluded.total, reforcar = excluded.reforcar,
    utm_source = case when l.utm_source is null then excluded.utm_source else l.utm_source end,
    utm_medium = case when l.utm_source is null then excluded.utm_medium else l.utm_medium end,
    utm_campaign = case when l.utm_source is null then excluded.utm_campaign else l.utm_campaign end,
    aceites_anteriores = case when excluded.aceite_em is null or l.aceite_em is null or jsonb_array_length(l.aceites_anteriores) >= 50 then l.aceites_anteriores
      else l.aceites_anteriores || jsonb_build_object('em', l.aceite_em, 'texto', l.aceite_texto, 'whatsapp', l.whatsapp, 'saiu_em', l.saiu_em) end,
    aceite_em = coalesce(excluded.aceite_em, l.aceite_em), aceite_texto = coalesce(excluded.aceite_texto, l.aceite_texto),
    saiu_em = case when excluded.aceite_em is null then l.saiu_em end, atualizado_em = now();
$$;
revoke all on function public.gravar_lead_desafio(jsonb) from public, anon, authenticated;
grant execute on function public.gravar_lead_desafio(jsonb) to service_role;
