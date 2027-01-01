-- Depois de ligar a Casa: cada linha que aparecer é um problema. Certo é não aparecer nenhuma. Só lê.
with tabelas as (
  select c.oid, c.relname::text as nome, c.relrowsecurity from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
), funcoes as (
  select p.oid, n.nspname || '.' || p.proname as nome, n.nspname as esquema, p.proname::text as curto, p.proconfig, p.prosecdef
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'privado' or n.nspname = 'public' and p.proname like 'casa\_%'
), esperadas(nome) as (
  select unnest(array['casas','casa_membros','casa_convites','casa_sinais','casa_meses','casa_lancamentos','casa_transferencias','casa_resolver',
    'casa_apagados','casa_pedidos','casa_contas','casa_ocorrencias'])
)
select 'falta a tabela' as problema, nome as onde from esperadas where nome not in (select nome from tabelas)
union all select 'falta a função', f from unnest(array['casa_criar','casa_aceitar','casa_abrir','casa_ler','casa_lancar','casa_fechar','casa_conta_criar','casa_planejar']) f
  where f not in (select curto from funcoes)
union all select 'função repetida', nome from funcoes where esquema = 'public' group by nome having count(*) > 1
union all select 'tabela sem acesso por linha', nome from tabelas where not relrowsecurity
union all select 'tabela aberta a quem não entrou', nome from tabelas
  where has_table_privilege('anon', oid, 'select, insert, update, delete, truncate, references, trigger') or has_any_column_privilege('anon', oid, 'select, insert, update, references')
union all select 'tabela da Casa que se grava direto', nome from tabelas where nome like 'casa%'
  and (has_table_privilege('authenticated', oid, 'insert, update, delete, truncate, references, trigger') or has_any_column_privilege('authenticated', oid, 'insert, update, references'))
union all select 'tabela da Casa que ninguém devia ler', nome from tabelas where nome in ('casa_apagados', 'casa_pedidos') and has_any_column_privilege('authenticated', oid, 'select')
union all select 'o código do convite pode ser lido', 'casa_convites' from tabelas
  where case when nome = 'casa_convites' then has_column_privilege('authenticated', oid, 'codigo_sha256', 'select') end
union all select 'função que atende quem não entrou', nome from funcoes where has_function_privilege('anon', oid, 'execute')
union all select 'função da Casa fechada a quem entrou', nome from funcoes where esquema = 'public' and not has_function_privilege('authenticated', oid, 'execute')
union all select 'função interna aberta', nome from funcoes
  where esquema = 'privado' and curto not in ('autorizado', 'hoje', 'minha_casa') and has_function_privilege('authenticated', oid, 'execute')
union all select 'o Pessoal perdeu o acesso', nome from funcoes where nome = 'privado.autorizado' and not has_function_privilege('authenticated', oid, 'execute')
union all select 'função sem search_path fixo', nome from funcoes where not coalesce('search_path=""' = any (proconfig), false)
union all select 'esquema privado aberto', r from unnest(array['anon', 'authenticated']) r where has_schema_privilege(r, 'privado', 'usage')
union all select 'tempo real: falta casa_sinais', 'supabase_realtime'
  where not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'casa_sinais')
union all select 'tempo real: tabela a mais', tablename::text from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename <> 'casa_sinais'
order by 1, 2;
