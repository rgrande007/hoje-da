-- Último recurso: põe de volta as linhas da cópia que sumiram. Não mexe nas que existem, e não apaga nada. Trocar COLE_A_COPIA
-- pelo conteúdo de copia.sql. Um gasto que hoje está na Casa não volta ao Pessoal: o banco recusa, e nada é gravado.
begin;
create temp table a_copia on commit drop as select $copia$COLE_A_COPIA$copia$::jsonb as c;
insert into public.perfis select r.* from a_copia, jsonb_populate_recordset(null::public.perfis, c -> 'perfis') r on conflict (id) do nothing;
insert into public.ciclos select r.* from a_copia, jsonb_populate_recordset(null::public.ciclos, c -> 'ciclos') r on conflict (id) do nothing;
insert into public.lancamentos overriding system value
  select r.* from a_copia, jsonb_populate_recordset(null::public.lancamentos, c -> 'lancamentos') r on conflict (id) do nothing;
commit;
