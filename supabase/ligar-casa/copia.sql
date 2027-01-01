-- A cópia dos dados do Pessoal, numa linha só: antes de ligar a Casa. Só lê. O resultado tem dados das pessoas e a lista de
-- acesso: guardar fora do repositório.
select jsonb_build_object(
  'feita_em', now(),
  'quantos', jsonb_build_object('perfis', (select count(*) from public.perfis), 'ciclos', (select count(*) from public.ciclos),
    'lancamentos', (select count(*) from public.lancamentos)),
  'emails_autorizados', (select coalesce(jsonb_agg(e.email order by e.email), '[]') from privado.emails_autorizados e),
  'perfis', (select coalesce(jsonb_agg(to_jsonb(p) order by p.id), '[]') from public.perfis p),
  'ciclos', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]') from public.ciclos c),
  'lancamentos', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]') from public.lancamentos l)
) as copia;
