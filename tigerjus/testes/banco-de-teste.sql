-- Banco de ENSAIO, montado a partir do que o código usa. Não é cópia do banco real e só recebe dados inventados.
drop schema if exists public cascade; create schema public;
do $$ begin create role anon; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
do $$ begin create role service_role; exception when duplicate_object then null; end $$;
alter role service_role bypassrls; -- igual ao Supabase: o servidor passa pela trava de linha
grant usage on schema public to service_role, authenticated, anon;
create table profiles (id uuid primary key, email text, nome text, plano text default 'gratuito', role text default 'user',
  xp int default 0, nivel int default 1, streak int default 0, ultimo_acesso date, questoes_respondidas int default 0, questoes_corretas int default 0,
  ultima_questao_dia date, perfil_xp_dado boolean default false, telefone text, faculdade text, cidade text, uf text, periodo text,
  free_ia_used int default 0, last_ia_reset date, referral_code text, referred_by text);
create table assinaturas (id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id), plano text not null,
  status text not null, mp_payment_id text, valor numeric, inicio timestamptz, fim timestamptz, agendada boolean default false, created_at timestamptz default now());
create table admin_audit_logs (id bigserial primary key, user_id uuid, action_type text, target_type text, target_id text, ip_address text, metadata jsonb, created_at timestamptz default now());
create table jornada_eventos (id bigserial primary key, visitante text, user_id uuid, evento text, pagina text, meta jsonb, created_at timestamptz default now());
create table app_settings (id bigserial primary key, key text, value text, ativo boolean default true, tenant_id uuid);
create table carteira_transacoes (id uuid primary key default gen_random_uuid(), user_id uuid references profiles(id), tipo text, valor numeric, descricao text, referred_id uuid,
  payment_id text unique, valor_bruto numeric, valor_liquido numeric, percentual_aplicado numeric, ativos_no_mes int, created_at timestamptz default now());
create table xp_historico (id bigserial primary key, user_id uuid, xp int, motivo text, created_at timestamptz default now());
create table questoes_oab (id uuid primary key, resposta_correta text, comentario text);
create table questoes_usadas (user_id uuid, questao_id uuid, em timestamptz default now(), primary key (user_id, questao_id));
create table email_envios (id bigserial primary key, user_id uuid, destinatario text, tipo text, assunto text, agente text, status text, resend_id text, erro text, created_at timestamptz default now());
create function indicacao_suspeita(p_indicado uuid, p_indicador uuid) returns text language sql as $$ select null::text $$;
create function debitar_carteira(p_user uuid, p_valor numeric, p_tipo text, p_desc text) returns boolean language plpgsql as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if coalesce((select sum(valor) from carteira_transacoes where user_id = p_user), 0) < p_valor then return false; end if;
  insert into carteira_transacoes(user_id, tipo, valor, descricao) values (p_user, p_tipo, -p_valor, p_desc);
  return true;
end $$;
grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role;
