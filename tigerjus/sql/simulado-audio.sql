-- Simulado em áudio (Elite): onde cada aluno parou e a pasta fechada dos áudios. Pode rodar mais de uma vez.
create table if not exists public.simulado_audio_progresso (
  user_id uuid not null references public.profiles(id) on delete cascade,
  simulado int not null check (simulado > 0),
  bloco int not null check (bloco > 0),
  segundo numeric not null check (segundo >= 0),
  em timestamptz not null default now(),
  primary key (user_id, simulado)
);
-- Só o servidor lê e grava: sem nenhuma política, o navegador não alcança a tabela.
alter table public.simulado_audio_progresso enable row level security;
revoke all on public.simulado_audio_progresso from anon, authenticated;
grant select, insert, update, delete on public.simulado_audio_progresso to service_role;
-- Pasta fechada: o áudio só abre com o endereço temporário que o servidor entrega.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('simulado-audio', 'simulado-audio', false)
    on conflict (id) do update set public = false;
  end if;
end $$;
