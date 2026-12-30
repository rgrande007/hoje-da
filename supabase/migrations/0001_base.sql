-- Etapa 1: perfis, ciclos e lançamentos, com acesso por linha.

-- Quem pode usar o app. Fica fora do schema public: a API não a expõe.
-- A lista é preenchida à mão no projeto; o check recusa maiúsculas, que
-- nunca casariam com a comparação feita em privado.autorizado().
create schema privado;
create table privado.emails_autorizados (
  email text primary key check (email = lower(email))
);
revoke all on schema privado from anon, authenticated;

create function privado.autorizado() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from privado.emails_autorizados
                 where email = lower(auth.jwt() ->> 'email'))
$$;
grant execute on function privado.autorizado() to authenticated;

create table perfis (
  id uuid primary key references auth.users on delete cascade,
  nome text,
  foto_url text,
  modo text check (modo in ('so_eu','com_outra_pessoa')),
  saldo_pendente_centavos integer not null default 0,
  criado_em timestamptz not null default now()
);

create table ciclos (
  id uuid primary key,
  dono uuid not null default auth.uid() references auth.users on delete cascade,
  inicio timestamptz not null,
  dias integer not null check (dias > 0),
  valor_livre_centavos integer not null check (valor_livre_centavos >= 0),
  encerrado_em timestamptz,
  total_gastos_centavos integer,
  total_entradas_centavos integer,
  saldo_final_centavos integer,
  criado_em timestamptz not null default now(),
  unique (id, dono)
);

create table lancamentos (
  id uuid primary key,
  dono uuid not null default auth.uid() references auth.users on delete cascade,
  ciclo_id uuid not null,
  tipo text not null check (tipo in ('gasto','extra')),
  valor_centavos integer not null check (valor_centavos > 0),
  categoria text,
  descricao text not null default '',
  data timestamptz not null,
  origem text not null default 'tela' check (origem in ('tela','ia','conta_fixa','importado')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- Ordem de registro: desempata lançamentos com o mesmo horário. Só o banco escreve.
  seq bigint generated always as identity,
  -- O lançamento e o ciclo são da mesma pessoa, mesmo sem acesso por linha.
  foreign key (ciclo_id, dono) references ciclos (id, dono) on delete cascade
);
create index on lancamentos (dono, ciclo_id);

alter table perfis enable row level security;
alter table ciclos enable row level security;
alter table lancamentos enable row level security;

create policy perfis_do_dono on perfis for all to authenticated
  using (privado.autorizado() and id = auth.uid())
  with check (privado.autorizado() and id = auth.uid());

create policy ciclos_do_dono on ciclos for all to authenticated
  using (privado.autorizado() and dono = auth.uid())
  with check (privado.autorizado() and dono = auth.uid());

-- O ciclo também precisa ser de quem grava (a chave estrangeira composta
-- garante o mesmo no esquema, para quem não passa pelo acesso por linha).
create policy lancamentos_do_dono on lancamentos for all to authenticated
  using (privado.autorizado() and dono = auth.uid())
  with check (
    privado.autorizado() and dono = auth.uid()
    and exists (select 1 from ciclos c
                where c.id = lancamentos.ciclo_id and c.dono = auth.uid())
  );

-- O Supabase libera tabelas novas para anon e authenticated por padrão,
-- inclusive truncate, que ignora o acesso por linha. Revoga e concede só o uso.
revoke all on perfis, ciclos, lancamentos from anon, authenticated;
grant select, insert, update, delete on perfis, ciclos, lancamentos to authenticated;
