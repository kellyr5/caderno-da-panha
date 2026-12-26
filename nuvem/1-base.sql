-- Caderno da Panha: rode no SQL Editor de um projeto Supabase só para a lavoura.
-- Antes: 1) crie as contas em Authentication > Users > Add user, marcando "Auto Confirm User";
--        2) desligue "Allow new users to sign up" em Authentication > Sign In / Providers.
-- Para incluir mais alguém depois: crie a conta e rode este arquivo de novo. Rodar de novo não apaga nada.

create schema if not exists privado;
revoke all on schema privado from public;
grant usage on schema privado to authenticated;

create table if not exists privado.membros (usuario uuid primary key references auth.users(id) on delete cascade);
alter table privado.membros enable row level security;   -- sem políticas: o app não lê nem altera

create or replace function privado.eh_da_familia() returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from privado.membros where usuario = (select auth.uid())) $$;
revoke all on function privado.eh_da_familia() from public;
grant execute on function privado.eh_da_familia() to authenticated;

create table if not exists public.registros (
  lista text not null check (length(lista) <= 30),
  id text not null check (length(id) <= 60),
  dados jsonb not null default '{}' check (pg_column_size(dados) < 100000),
  apagado boolean not null default false,
  servidor_em timestamptz not null default now(),
  primary key (lista, id)
);
create index if not exists registros_hora on public.registros (servidor_em, lista, id);

create or replace function privado.marca_hora() returns trigger
language plpgsql set search_path = '' as
$$ begin new.servidor_em := clock_timestamp(); return new; end $$;
drop trigger if exists registros_hora on public.registros;
create trigger registros_hora before insert or update on public.registros for each row execute function privado.marca_hora();

alter table public.registros enable row level security;
revoke all on public.registros from anon, authenticated;
grant select, insert, update on public.registros to authenticated;   -- sem delete: apagar é só uma marca
drop policy if exists familia on public.registros;
create policy familia on public.registros for all to authenticated
  using ((select privado.eh_da_familia())) with check ((select privado.eh_da_familia()));

insert into privado.membros (usuario) select id from auth.users where email_confirmed_at is not null on conflict do nothing;

-- Confira: só devem aparecer pessoas da família.
select u.email as quem_tem_acesso from privado.membros m join auth.users u on u.id = m.usuario order by 1;
