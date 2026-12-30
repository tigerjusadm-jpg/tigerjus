-- TigerCast (só Elite): questões em áudio sorteadas, sem repetir até o aluno ouvir todas. Pode rodar mais de uma vez.
-- Só cria coisa nova. Tudo ou nada: se algo falhar, nada fica pela metade.
begin;
create table if not exists public.tigercast_questoes (
  id text primary key check (id ~ '^[0-9]+-[0-9]+$'),      -- exame-questão; o arquivo é <id>.m4a
  materia text not null,
  duracao numeric not null check (duracao > 0),
  resposta numeric not null check (resposta > 0 and resposta < duracao),
  ativa boolean not null default false,                     -- só entra no sorteio depois de conferida
  em timestamptz not null default now()
);
create table if not exists public.tigercast_ouvidas (
  user_id uuid not null references public.profiles(id) on delete cascade,
  questao text not null references public.tigercast_questoes(id) on delete cascade,
  rodada int not null check (rodada > 0),
  em timestamptz not null default now(),
  primary key (user_id, rodada, questao)
);
create table if not exists public.tigercast_estado (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  rodada int not null default 1 check (rodada > 0),
  questao text references public.tigercast_questoes(id) on delete set null,
  segundo numeric not null default 0 check (segundo >= 0),
  em timestamptz not null default now()
);
-- Só o servidor lê e grava: sem nenhuma política, o navegador não alcança as tabelas.
alter table public.tigercast_questoes enable row level security;
alter table public.tigercast_ouvidas enable row level security;
alter table public.tigercast_estado enable row level security;
revoke all on public.tigercast_questoes, public.tigercast_ouvidas, public.tigercast_estado from anon, authenticated;
grant select, insert, update, delete on public.tigercast_questoes, public.tigercast_ouvidas, public.tigercast_estado to service_role;

-- As próximas do aluno. A ordem é um sorteio fixo por aluno e rodada; questão nova entra sozinha no meio.
create or replace function public.tigercast_fila(p_user uuid, p_n int) returns jsonb
language plpgsql set search_path = public, pg_temp as $$
declare e tigercast_estado; v_total int; v_ouvidas int; v_fila jsonb; v_antes text;
begin
  insert into tigercast_estado (user_id) values (p_user) on conflict do nothing;
  select * into e from tigercast_estado where user_id = p_user for update;
  select count(*) into v_total from tigercast_questoes where ativa;
  select count(*) into v_ouvidas from tigercast_ouvidas o join tigercast_questoes t on t.id = o.questao and t.ativa where o.user_id = p_user and o.rodada = e.rodada;
  if v_total > 0 and v_ouvidas >= v_total then   -- ouviu todas: sorteio novo
    update tigercast_estado set rodada = rodada + 1, questao = null, segundo = 0, em = now() where user_id = p_user returning * into e;
    v_ouvidas := 0;
  end if;
  -- a última ouvida não abre a rodada seguinte
  select o.questao into v_antes from tigercast_ouvidas o where o.user_id = p_user and o.rodada = e.rodada - 1 and v_ouvidas = 0 order by o.em desc limit 1;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'materia', f.materia, 'duracao', f.duracao, 'resposta', f.resposta) order by f.ordem), '[]') into v_fila from (
    select t.id, t.materia, t.duracao, t.resposta,
      row_number() over (order by (t.id is not distinct from e.questao) desc, (t.id is not distinct from v_antes), md5(p_user::text || e.rodada || t.id)) ordem
    from tigercast_questoes t
    where t.ativa and not exists (select 1 from tigercast_ouvidas o where o.user_id = p_user and o.rodada = e.rodada and o.questao = t.id)
    order by ordem limit least(greatest(p_n, 1), 10)) f;
  return jsonb_build_object('total', v_total, 'ouvidas', v_ouvidas, 'rodada', e.rodada, 'segundo', case when v_fila->0->>'id' = e.questao then e.segundo else 0 end, 'fila', v_fila);
end $$;

-- Guarda onde parou; com p_terminou, marca a questão como ouvida. Devolve false se a questão não existe.
create or replace function public.tigercast_marcar(p_user uuid, p_questao text, p_segundo numeric, p_terminou boolean) returns boolean
language plpgsql set search_path = public, pg_temp as $$
declare e tigercast_estado; q tigercast_questoes;
begin
  select * into q from tigercast_questoes where id = p_questao;
  if not found then return false; end if;
  insert into tigercast_estado (user_id) values (p_user) on conflict do nothing;
  select * into e from tigercast_estado where user_id = p_user for update;
  if p_terminou then
    insert into tigercast_ouvidas (user_id, questao, rodada) values (p_user, q.id, e.rodada) on conflict do nothing;
    update tigercast_estado set questao = null, segundo = 0, em = now() where user_id = p_user and questao is not distinct from q.id;
  elsif not exists (select 1 from tigercast_ouvidas where user_id = p_user and rodada = e.rodada and questao = q.id) then
    update tigercast_estado set questao = q.id, segundo = least(greatest(round(p_segundo, 1), 0), q.duracao), em = now() where user_id = p_user;
  end if;
  return true;
end $$;
revoke all on function public.tigercast_fila(uuid, int), public.tigercast_marcar(uuid, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.tigercast_fila(uuid, int), public.tigercast_marcar(uuid, text, numeric, boolean) to service_role;

-- Pasta fechada: o áudio só abre com o endereço temporário que o servidor entrega.
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('tigercast', 'tigercast', false)
    on conflict (id) do update set public = false;
  end if;
end $$;
commit;

-- A última linha da tela precisa dizer "TigerCast pronto".
select case when to_regclass('public.tigercast_questoes') is not null and to_regclass('public.tigercast_ouvidas') is not null and to_regclass('public.tigercast_estado') is not null
  and not has_table_privilege('anon', 'public.tigercast_questoes', 'select') and not has_table_privilege('authenticated', 'public.tigercast_estado', 'select')
  and not has_function_privilege('authenticated', 'public.tigercast_fila(uuid, int)', 'execute') and has_function_privilege('service_role', 'public.tigercast_fila(uuid, int)', 'execute')
  then 'TigerCast pronto' else 'Algo faltou: avise o Claude' end as resultado;
