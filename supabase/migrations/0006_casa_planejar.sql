-- Planejado e grupos da Casa. As colunas já existem em `casas` (0003), e fechar um mês já guarda uma cópia delas nele (0004):
-- o que se planeja hoje não muda um mês fechado. Só acrescenta uma função.

-- Só as categorias que a pessoa mudou: { categoria: centavos } e { categoria: 'essencial' | 'desejos' }; `null` tira. Cada
-- uma troca só a dela: as duas pessoas em categorias diferentes não se apagam, e na mesma vale o último pedido. Por isso
-- repetir um pedido é inofensivo, e não há versão.
create function casa_planejar(p_planejado jsonb, p_grupos jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_plano jsonb := coalesce(p_planejado, '{}'); v_grupos jsonb := coalesce(p_grupos, '{}');
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  -- O erro da própria tabela traria a linha inteira da casa. `null` em JSON chega como texto 'null', e não é um mapa.
  if jsonb_typeof(v_plano) <> 'object' or jsonb_typeof(v_grupos) <> 'object' then raise exception 'valor invalido' using errcode = '23514'; end if;
  if exists (select 1 from jsonb_each(v_plano) e where length(trim(e.key)) not between 1 and 60
       or (jsonb_typeof(e.value) = 'null' or jsonb_typeof(e.value) = 'number' and e.value::text ~ '^[1-9][0-9]{0,7}$') is not true)
     or exists (select 1 from jsonb_each(v_grupos) e where length(trim(e.key)) not between 1 and 60
       or (jsonb_typeof(e.value) = 'null' or e.value in ('"essencial"', '"desejos"')) is not true) then
    raise exception 'valor invalido' using errcode = '23514';
  end if;
  select jsonb_strip_nulls(planejado_categorias || v_plano), jsonb_strip_nulls(grupos_categorias || v_grupos) into v_plano, v_grupos
    from public.casas where id = v_casa;
  if (select count(*) from jsonb_object_keys(v_plano)) > 200 or (select count(*) from jsonb_object_keys(v_grupos)) > 200 then
    raise exception 'valor invalido' using errcode = '23514';
  end if;
  update public.casas set planejado_categorias = v_plano, grupos_categorias = v_grupos
    where id = v_casa and (planejado_categorias, grupos_categorias) is distinct from (v_plano, v_grupos);
  if found then perform privado.sinalizar(v_casa); end if;
  return jsonb_build_object('situacao', 'salvo');
end $$;

-- Fim de cada migração da Casa: as funções novas perdem o que o Supabase e o Postgres concedem sozinhos.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'casa\_%' loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
-- Concede antes e nunca revoga de `authenticated`: as políticas do Pessoal chamam `autorizado()` a cada
-- pedido, e o app aberto falharia no intervalo se o arquivo não rodasse numa transação só.
grant execute on function privado.autorizado(), privado.hoje(), privado.minha_casa() to authenticated;
revoke execute on all functions in schema privado from public, anon;
