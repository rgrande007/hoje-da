-- Uma digital de cada tabela do Pessoal: igual antes e depois quer dizer que nenhuma linha mudou. Só lê.
select 'perfis' as tabela, count(*) as linhas, md5(coalesce(string_agg(t::text, '|' order by id), '')) as digital from public.perfis t
union all select 'ciclos', count(*), md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.ciclos t
union all select 'lancamentos', count(*), md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.lancamentos t
order by 1;
