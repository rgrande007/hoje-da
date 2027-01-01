-- Área Casa: contas do mês e parcelas. Só acrescenta; o acesso é o da 0003, e a ordem das travas, a da 0004.
-- A conta é o modelo (nome, dia, valor, desde quando). A ocorrência é a conta num mês, com a própria cópia do nome, da
-- categoria e de quem paga: mudar a conta nunca reescreve um mês fechado. O lançamento de uma ocorrência é um só.
-- Pedido repetido ou atrasado não tem segundo efeito, e tela antiga não grava por cima: a conta e a ocorrência têm
-- `versao`, e a da ocorrência também sobe quando o lançamento dela muda.

create table casa_contas (
  id uuid primary key, casa_id uuid not null references casas on delete cascade,
  descricao text not null check (length(descricao) <= 200), categoria text not null check (length(categoria) <= 60),
  dia smallint not null check (dia between 1 and 31), quem_paga uuid not null,
  variavel boolean not null default false,
  -- fixa: o valor; variável: o previsto; parcelada: o de cada parcela que ainda virá, mais a sobra numa delas
  valor_centavos integer not null check (valor_centavos between 1 and 99999999),
  sobra_centavos integer not null default 0 check (sobra_centavos >= 0),
  sobra_em smallint, -- o número da parcela que leva a sobra
  -- A compra inteira. Sempre: total = fora_centavos + o que vale cada parcela já criada e não dispensada + as que ainda
  -- serão criadas (`privado.por_vir`). Mudar ou tirar uma só refaz a soma. `privado.conferir_soma` recusa gravar o contrário.
  total_centavos bigint check (total_centavos >= 0),
  fora_centavos bigint not null default 0, -- as que nunca entram: de antes do app (parcela_inicial) e as de `de_fora`
  parcelas smallint check (parcelas between 2 and 120),
  parcela_inicial smallint not null default 1,
  -- `competencia` é a vez da conta, uma por mês do calendário. Também numera as parcelas.
  primeira_competencia text not null check (primeira_competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  ultima_competencia text check (ultima_competencia ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  -- Trocar o dia pode pôr a conta do outro lado do início do mês da casa: a competência passa a ser a do mês do
  -- calendário mais este número, para nenhum mês ficar com duas ou com nenhuma.
  deslocamento smallint not null default 0,
  fora_dos_meses uuid[] not null default '{}', -- os que nunca a recebem: já estavam fechados quando a conta nasceu, ou são de antes do dia novo
  -- Parcelas que nunca entram, ditas ao criar: caíam em mês já fechado, ou de antes da casa. [{competencia, parcela, valor_centavos}]
  de_fora jsonb not null default '[]',
  reais_desde text, -- só na variável: os valores reais desta competência em diante valem mais que o previsto digitado
  versao integer not null default 1,
  criado_por uuid not null, alterado_por uuid, criado_em timestamptz not null default now(),
  check ((parcelas is null) = (total_centavos is null)),
  check (parcelas is null or (not variavel and parcela_inicial between 1 and parcelas)),
  foreign key (casa_id, quem_paga) references casa_membros (casa_id, pessoa) deferrable initially deferred
);
create table casa_ocorrencias (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null, mes_id uuid not null,
  conta_id uuid not null references casa_contas on delete cascade, -- só com a casa: nenhuma função apaga uma conta
  competencia text not null, dia date not null,
  descricao text not null, categoria text not null, quem_paga uuid not null,
  variavel boolean not null, previsto_centavos integer not null check (previsto_centavos between 1 and 99999999),
  parcela smallint, no_dia_a_dia boolean not null default false, dispensada boolean not null default false,
  -- O que alguém disse só deste mês (categoria, descricao, quem_paga, valor_centavos). Uma mudança feita em outro mês
  -- não passa por cima desses campos; os outros acompanham a conta.
  ajustados text[] not null default '{}',
  versao integer not null default 1,
  unique (conta_id, competencia),
  foreign key (mes_id, casa_id) references casa_meses (id, casa_id) on delete cascade
);
create index on casa_contas (casa_id);
create index on casa_ocorrencias (mes_id);
alter table casa_lancamentos add foreign key (ocorrencia_id) references casa_ocorrencias (id) deferrable initially deferred;
create trigger ocorrencia_em_mes_aberto before insert or update or delete on casa_ocorrencias
  for each row execute function privado.so_mes_aberto();

-- O primeiro dia `p_dia` do calendário (ou o último do mês, se ele não tem esse dia) a partir de `p_desde`.
create function privado.primeiro_dia(p_dia int, p_desde date) returns date language sql stable set search_path = '' as $$
  select min(x.d) from (select least(g::date + (p_dia - 1), (g + interval '1 month')::date - 1) as d
    from generate_series(date_trunc('month', p_desde::timestamp), date_trunc('month', p_desde::timestamp) + interval '1 month', interval '1 month') g) x
  where x.d >= p_desde
$$;
-- As contas de `src/dados/regrasCasa.js`: casa-regras-iguais.test.mjs confere os dois lados.
create function privado.valor_da_vez(p_conta public.casa_contas, p_parcela int) returns int language sql immutable set search_path = '' as $$
  select p_conta.valor_centavos + case when p_parcela = p_conta.sobra_em then p_conta.sobra_centavos else 0 end
$$;
create function privado.somar_competencia(p_competencia text, p_n int) returns text language sql stable set search_path = '' as $$
  select to_char(make_date(left(p_competencia, 4)::int, right(p_competencia, 2)::int, 1) + make_interval(months => p_n), 'YYYY-MM')
$$;
create function privado.numero_da_competencia(p_competencia text) returns int language sql immutable set search_path = '' as $$
  select left(p_competencia, 4)::int * 12 + right(p_competencia, 2)::int
$$;
create function privado.ocorrencias(p_conta public.casa_contas, p_inicio date, p_fim date)
returns table (competencia text, dia date, parcela int, valor int) language sql stable set search_path = '' as $$
  select o.comp, o.d, o.n, privado.valor_da_vez(p_conta, o.n)
  from (
    select x.comp, least(x.m + (p_conta.dia - 1), (x.m + interval '1 month')::date - 1) as d,
      case when p_conta.parcelas is not null then p_conta.parcela_inicial
        + privado.numero_da_competencia(x.comp) - privado.numero_da_competencia(p_conta.primeira_competencia) end as n
    from (select g::date as m, privado.somar_competencia(to_char(g, 'YYYY-MM'), p_conta.deslocamento) as comp
      from generate_series(date_trunc('month', p_inicio::timestamp), date_trunc('month', p_fim::timestamp), interval '1 month') g) x
  ) o
  where o.d between p_inicio and p_fim and o.comp >= p_conta.primeira_competencia
    and o.comp <= coalesce(p_conta.ultima_competencia, '9999-12') and (o.n is null or o.n <= p_conta.parcelas)
$$;

-- As vezes da conta que ainda não foram criadas e serão, até `p_ate`: as dos meses abertos (com `mes_id`) e as de depois do
-- último mês da casa. É a única regra de quais existem: `gerar` cria por ela, e a divisão da compra conta por ela. Só para a
-- frente da última ocorrência: o trabalho é o dos meses novos, por mais meses abertos que haja.
create function privado.a_criar(p_conta public.casa_contas, p_ate date) returns table (mes_id uuid, competencia text, dia date, parcela int, valor int)
language sql stable security definer set search_path = '' as $$
  select m.id, o.competencia, o.dia, o.parcela, o.valor
  from (select min(inicio) as inicio, max(fim) as fim from public.casa_meses where casa_id = p_conta.casa_id) k
    cross join (select max(a.competencia) as comp, max(a.dia) as dia from public.casa_ocorrencias a where a.conta_id = p_conta.id) u
    cross join lateral privado.ocorrencias(p_conta, coalesce(u.dia + 1, k.inicio), p_ate) o
    left join public.casa_meses m on m.casa_id = p_conta.casa_id and o.dia between m.inicio and m.fim
  where o.competencia > coalesce(u.comp, '') and (o.dia > k.fim or m.estado = 'aberto' and m.id <> all(p_conta.fora_dos_meses))
$$;
-- As parcelas que ainda serão criadas, até a última.
create function privado.por_vir(p_conta public.casa_contas) returns table (parcela int, valor int) language sql stable security definer set search_path = '' as $$
  select o.parcela, o.valor from (select max(fim) as fim from public.casa_meses where casa_id = p_conta.casa_id) k
    cross join lateral privado.a_criar(p_conta, (greatest(k.fim, (p_conta.primeira_competencia || '-01')::date) + interval '150 months')::date) o
    where p_conta.parcelas is not null
$$;

-- No fim da transação, a compra tem de somar o total, ou nada dela é gravado. Vale para toda escrita que mexe na conta.
-- `gerar` só cria o que a soma já contava, e por isso não confere: abrir o app nunca depende disto.
create function privado.soma_das_parcelas(p_conta public.casa_contas) returns bigint language sql stable security definer set search_path = '' as $$
  select p_conta.fora_centavos + coalesce((select sum(valor) from privado.por_vir(p_conta)), 0)
    + coalesce((select sum(coalesce(l.valor_centavos, o.previsto_centavos)) from public.casa_ocorrencias o
        left join public.casa_lancamentos l on l.ocorrencia_id = o.id where o.conta_id = p_conta.id and not o.dispensada), 0)
$$;
create function privado.conferir_soma() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_c public.casa_contas; v_conta uuid;
begin
  if tg_table_name = 'casa_contas' then v_conta := new.id;
  elsif tg_table_name = 'casa_ocorrencias' then v_conta := old.conta_id;
  else select conta_id into v_conta from public.casa_ocorrencias where id = old.ocorrencia_id; end if;
  select * into v_c from public.casa_contas where id = v_conta and parcelas is not null; -- a casa apagada leva a conta junto
  if found and v_c.total_centavos <> privado.soma_das_parcelas(v_c) then
    raise exception 'as parcelas nao somam o total' using errcode = '23514';
  end if;
  return null;
end $$;
-- Só o que mexe na soma confere: mudar um nome ou quem paga nunca esbarra num total errado que já estivesse lá.
create constraint trigger soma_da_conta_nova after insert on casa_contas deferrable initially deferred
  for each row when (new.parcelas is not null) execute function privado.conferir_soma();
create constraint trigger soma_da_conta after update on casa_contas deferrable initially deferred
  for each row when (new.parcelas is not null and (old.dia, old.valor_centavos, old.sobra_centavos, old.sobra_em, old.total_centavos, old.fora_centavos, old.parcelas,
      old.parcela_inicial, old.primeira_competencia, old.ultima_competencia, old.deslocamento, old.fora_dos_meses)
    is distinct from (new.dia, new.valor_centavos, new.sobra_centavos, new.sobra_em, new.total_centavos, new.fora_centavos, new.parcelas,
      new.parcela_inicial, new.primeira_competencia, new.ultima_competencia, new.deslocamento, new.fora_dos_meses)) execute function privado.conferir_soma();
create constraint trigger soma_da_ocorrencia after update on casa_ocorrencias deferrable initially deferred
  for each row when (old.parcela is not null and (old.conta_id, old.competencia, old.dia, old.parcela, old.previsto_centavos, old.dispensada)
    is distinct from (new.conta_id, new.competencia, new.dia, new.parcela, new.previsto_centavos, new.dispensada)) execute function privado.conferir_soma();
create constraint trigger soma_da_ocorrencia_tirada after delete on casa_ocorrencias deferrable initially deferred
  for each row when (old.parcela is not null) execute function privado.conferir_soma();
create constraint trigger soma_do_lancamento after update on casa_lancamentos deferrable initially deferred
  for each row when (old.ocorrencia_id is not null and (old.ocorrencia_id, old.valor_centavos) is distinct from (new.ocorrencia_id, new.valor_centavos))
  execute function privado.conferir_soma();
create constraint trigger soma_do_lancamento_tirado after delete on casa_lancamentos deferrable initially deferred
  for each row when (old.ocorrencia_id is not null) execute function privado.conferir_soma();

-- Cria o que falta nos meses abertos. Repetir não muda nada, e só o que mudou é sinalizado. Quem chama já tem a casa
-- travada: a segunda pessoa a abrir espera, e então vê tudo pronto; os índices únicos são a segunda garantia.
create function privado.gerar(p_casa uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_o int; v_l int;
begin
  insert into public.casa_ocorrencias (casa_id, mes_id, conta_id, competencia, dia, descricao, categoria, quem_paga, variavel, previsto_centavos, parcela, no_dia_a_dia)
    select p_casa, o.mes_id, c.id, o.competencia, o.dia, c.descricao, c.categoria, c.quem_paga, c.variavel,
      -- A variável prevê o último valor real; no começo, ou depois de alguém mudar o previsto, o digitado.
      coalesce(case when c.variavel then (select l.valor_centavos from public.casa_lancamentos l join public.casa_ocorrencias a on a.id = l.ocorrencia_id
        where a.conta_id = c.id and a.competencia < o.competencia and a.competencia >= coalesce(c.reais_desde, '') order by a.competencia desc limit 1) end, o.valor),
      o.parcela, false -- só casa_conta_criar marca uma: a da compra de hoje ou de antes
    from public.casa_contas c
    cross join lateral privado.a_criar(c, (select max(fim) from public.casa_meses where casa_id = p_casa)) o
    where c.casa_id = p_casa
    on conflict (conta_id, competencia) do nothing;
  get diagnostics v_o = row_count;
  insert into public.casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, descricao, data, pago_por, origem, ocorrencia_id)
    select gen_random_uuid(), p_casa, o.mes_id, o.previsto_centavos, o.categoria, o.descricao,
      (o.dia + time '12:00') at time zone 'America/Sao_Paulo', o.quem_paga, 'conta_fixa', o.id
    from public.casa_ocorrencias o join public.casa_meses m on m.id = o.mes_id and m.estado = 'aberto'
    where o.casa_id = p_casa and m.casa_id = p_casa and not o.variavel and not o.dispensada and o.dia <= privado.hoje()
      and not exists (select 1 from public.casa_lancamentos l where l.ocorrencia_id = o.id)
    on conflict (ocorrencia_id) do nothing;
  get diagnostics v_l = row_count;
  if v_o + v_l > 0 then perform privado.sinalizar(p_casa); end if;
end $$;

-- Lê o que veio do aparelho sem deixar um erro do Postgres sair com o valor. Só as chaves enviadas ficam preenchidas;
-- nulo quer dizer que alguma é desconhecida ou inválida.
create function privado.inteiro(p jsonb, p_min int, p_max bigint) returns bigint language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p) = 'number' and p::text ~ '^\d{1,15}$' then
    case when p::text::bigint between p_min and p_max then p::text::bigint end end
$$;
create function privado.dados_da_conta(p_casa uuid, p_dados jsonb, p_pagador_atual uuid default null) returns public.casa_contas
language plpgsql stable security definer set search_path = '' as $$
declare v public.casa_contas; k text; j jsonb; t text; v_bom boolean;
begin
  if jsonb_typeof(p_dados) is distinct from 'object' then return null; end if;
  v.casa_id := p_casa;
  for k, j in select * from jsonb_each(p_dados) loop
    t := case when jsonb_typeof(j) = 'string' then j #>> '{}' end;
    case k
      when 'descricao' then v.descricao := t; v_bom := btrim(t) <> '' and length(t) <= 200;
      when 'categoria' then v.categoria := t; v_bom := btrim(t) <> '' and length(t) <= 60;
      when 'dia' then v.dia := privado.inteiro(j, 1, 31); v_bom := v.dia is not null;
      when 'valor_centavos' then v.valor_centavos := privado.inteiro(j, 1, 99999999); v_bom := v.valor_centavos is not null;
      when 'total_centavos' then v.total_centavos := privado.inteiro(j, 1, 120 * 99999999::bigint); v_bom := v.total_centavos is not null;
      when 'parcelas' then v.parcelas := privado.inteiro(j, 2, 120); v_bom := v.parcelas is not null;
      when 'parcela_inicial' then v.parcela_inicial := privado.inteiro(j, 1, 120); v_bom := v.parcela_inicial is not null;
      when 'variavel' then v_bom := jsonb_typeof(j) = 'boolean'; if v_bom then v.variavel := j::text::boolean; end if;
      when 'primeira_competencia' then v.primeira_competencia := t; v_bom := t ~ '^[1-9]\d{3}-(0[1-9]|1[0-2])$';
      when 'quem_paga' then
        v_bom := t ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
        if v_bom then
          v.quem_paga := t::uuid;
          v_bom := v.quem_paga = p_pagador_atual
            or exists (select 1 from public.casa_membros where casa_id = p_casa and pessoa = v.quem_paga and saiu_em is null);
        end if;
      else return null;
    end case;
    if v_bom is not true then return null; end if;
  end loop;
  return v;
end $$;
-- Pelo menos um centavo em cada parcela, e nenhuma acima do teto de um lançamento. A primeira é a maior.
create function privado.parcelas_validas(p_total bigint, p_n int) returns boolean language sql immutable set search_path = '' as $$
  select p_total >= p_n and p_total / p_n + p_total % p_n <= 99999999
$$;
-- O que a tela precisa ver quando a resposta é `mudou`.
create function privado.conta_agora(p_conta uuid, p_ocorrencia uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('conta', (select to_jsonb(c) from public.casa_contas c where id = p_conta),
    'ocorrencia', (select to_jsonb(o) from public.casa_ocorrencias o where id = p_ocorrencia),
    'lancamento', (select to_jsonb(l) from public.casa_lancamentos l where ocorrencia_id = p_ocorrencia))
$$;
-- Quais dos campos pedidos (os não nulos de `p_v`; o valor, em `p_valor`) ainda não estão assim naquele mês.
create function privado.diferentes(p_o public.casa_ocorrencias, p_v public.casa_contas, p_valor int) returns text[] language sql stable security definer set search_path = '' as $$
  select array_remove(array[
    case when p_v.categoria <> coalesce(l.categoria, p_o.categoria) then 'categoria' end,
    case when p_v.descricao <> coalesce(l.descricao, p_o.descricao) then 'descricao' end,
    case when p_v.dia is not null and least(p_v.dia, extract(day from date_trunc('month', p_o.dia::timestamp) + interval '1 month' - interval '1 day')) <> extract(day from p_o.dia) then 'dia' end,
    case when p_v.quem_paga <> coalesce(l.pago_por, p_o.quem_paga) then 'quem_paga' end,
    case when p_valor <> coalesce(l.valor_centavos, p_o.previsto_centavos) then 'valor_centavos' end], null)
  from (select 1) x left join public.casa_lancamentos l on l.ocorrencia_id = p_o.id
$$;
create function privado.juntar_campos(p_a text[], p_b text[]) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct c order by c), '{}') from unnest(p_a || p_b) c
$$;
create function privado.tirar_campos(p_a text[], p_b text[]) returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(c order by c), '{}') from unnest(p_a) c where c <> all(p_b)
$$;
-- Põe `p_campos` numa ocorrência: no lançamento, se já entrou (e o previsto fica, para a cota não mudar); senão, no previsto.
create function privado.por_na_ocorrencia(p_o public.casa_ocorrencias, p_v public.casa_contas, p_valor int, p_campos text[], p_ajustados text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_lancada boolean; v_mudam text[] := privado.diferentes(p_o, p_v, p_valor);
begin
  if not v_mudam && p_campos and p_ajustados = p_o.ajustados then return; end if;
  update public.casa_lancamentos set versao = versao + 1, alterado_por = auth.uid(), alterado_em = now(),
      categoria = case when 'categoria' = any(p_campos) then p_v.categoria else categoria end,
      descricao = case when 'descricao' = any(p_campos) then p_v.descricao else descricao end,
      pago_por = case when 'quem_paga' = any(p_campos) then p_v.quem_paga else pago_por end,
      valor_centavos = case when 'valor_centavos' = any(p_campos) then p_valor else valor_centavos end
    where ocorrencia_id = p_o.id and casa_id = p_o.casa_id and v_mudam && p_campos;
  v_lancada := exists (select 1 from public.casa_lancamentos where ocorrencia_id = p_o.id);
  update public.casa_ocorrencias set versao = versao + 1, ajustados = p_ajustados,
      categoria = case when 'categoria' = any(p_campos) then p_v.categoria else categoria end,
      descricao = case when 'descricao' = any(p_campos) then p_v.descricao else descricao end,
      quem_paga = case when 'quem_paga' = any(p_campos) then p_v.quem_paga else quem_paga end,
      previsto_centavos = case when 'valor_centavos' = any(p_campos) and not v_lancada then p_valor else previsto_centavos end
    where id = p_o.id and casa_id = p_o.casa_id;
end $$;
-- Depois de mudar ou tirar uma parcela: o total passa a ser o que é cobrado. Conta tudo de novo, e não a diferença: se um
-- total errado existir, apagar ou encerrar o conserta, em vez de ser recusado.
create function privado.refazer_total(p_conta uuid) returns void language sql security definer set search_path = '' as $$
  update public.casa_contas c set total_centavos = x.soma, alterado_por = auth.uid(), versao = c.versao + 1
    from (select a.id, privado.soma_das_parcelas(a) as soma from public.casa_contas a where a.id = p_conta and a.parcelas is not null) x
    where c.id = x.id and c.total_centavos <> x.soma
$$;
-- O que "este e os próximos" não mudou, de `p_desde` em diante: [{competencia, descricao, campos}].
-- Um mês seguinte já fechado não muda, e vai com `fechado: true` e só os campos que teriam mudado se estivesse aberto: nem
-- o dia nem o que alguém disse só daquele mês. Lê o que está valendo, e não o que a chamada fez: o reenvio responde igual.
-- Com `p_v` nula (encerrar), é tudo o que não saiu, com os campos ajustados.
create function privado.ficaram(p_conta uuid, p_desde text, p_v public.casa_contas) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('competencia', o.competencia, 'descricao', coalesce(l.descricao, o.descricao), 'campos', to_jsonb(f.campos))
    || case when m.estado = 'aberto' then '{}' else '{"fechado": true}'::jsonb end order by o.competencia), '[]')
  from public.casa_contas c join public.casa_ocorrencias o on o.conta_id = c.id and o.competencia >= p_desde and not o.dispensada
    join public.casa_meses m on m.id = o.mes_id
    left join public.casa_lancamentos l on l.ocorrencia_id = o.id
    cross join lateral (select case when p_v.casa_id is null then o.ajustados
      else privado.diferentes(o, p_v, case when p_v.valor_centavos is null and p_v.total_centavos is null then null
        when c.parcelas is not null then privado.valor_da_vez(c, o.parcela) else p_v.valor_centavos end) end as campos) d
    cross join lateral (select case when p_v.casa_id is null or m.estado = 'aberto' then d.campos
      else privado.tirar_campos(d.campos, o.ajustados || array['dia']) end as campos) f
  where c.id = p_conta and (p_v.casa_id is null or f.campos <> '{}')
$$;
-- Tira o lançamento de uma ocorrência e guarda o id. Sem `travar_id`: se nasceu com a conta, o id nunca esteve num Pessoal.
create function privado.tirar_lancamento(p_casa uuid, p_ocorrencia uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  delete from public.casa_lancamentos where ocorrencia_id = p_ocorrencia and casa_id = p_casa returning id into v_id;
  if v_id is not null then perform privado.guardar_apagado(v_id, p_casa, 'apagado'); end if;
end $$;

create function privado.em_mes_aberto(p_conta uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.casa_ocorrencias o join public.casa_meses m on m.id = o.mes_id where o.conta_id = p_conta and m.estado = 'aberto')
$$;

-- `em_mes_aberto` falso: a conta só começa depois, ou só cairia em mês já fechado, e aí não entra nele nem se ele reabrir.
-- `de_fora`: as parcelas que não entram, como eram ao criar. A conta que não é parcelada não perde nada: `[]`.
-- `p_id` nasce no aparelho. `p_casa`, como em `casa_lancar`: um pedido atrasado não cria a conta em outra casa.
create function casa_conta_criar(p_casa uuid, p_id uuid, p_dados jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v public.casa_contas; v_fora jsonb;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if p_casa is distinct from v_casa then return jsonb_build_object('situacao', 'outra_casa'); end if;
  if exists (select 1 from public.casa_contas where id = p_id and casa_id = v_casa) then
    return jsonb_build_object('situacao', 'ja_existe', 'em_mes_aberto', privado.em_mes_aberto(p_id), 'de_fora', (select de_fora from public.casa_contas where id = p_id));
  end if;
  v := privado.dados_da_conta(v_casa, p_dados);
  if (p_id is not null and v.descricao is not null and v.categoria is not null and v.dia is not null and v.quem_paga is not null
      and v.primeira_competencia is not null
      and case when v.parcelas is null then v.valor_centavos is not null and v.total_centavos is null and v.parcela_inicial is null
          else v.valor_centavos is null and v.variavel is not true and coalesce(v.parcela_inicial, 1) <= v.parcelas
            and privado.parcelas_validas(v.total_centavos, v.parcelas) end) is not true then
    return jsonb_build_object('situacao', 'dados_invalidos');
  end if;
  perform privado.criar_meses(v_casa);
  insert into public.casa_contas (id, casa_id, descricao, categoria, dia, quem_paga, variavel, valor_centavos, sobra_centavos, sobra_em, total_centavos,
      parcelas, parcela_inicial, primeira_competencia, fora_dos_meses, criado_por)
    values (p_id, v_casa, v.descricao, v.categoria, v.dia, v.quem_paga, coalesce(v.variavel, false), coalesce(v.valor_centavos, v.total_centavos / v.parcelas),
      coalesce(v.total_centavos % v.parcelas, 0), case when v.parcelas is not null then 1 end, v.total_centavos,
      v.parcelas, coalesce(v.parcela_inicial, 1), v.primeira_competencia,
      array(select id from public.casa_meses where casa_id = v_casa and estado <> 'aberto' and fim >= (v.primeira_competencia || '-01')::date), auth.uid())
    on conflict (id) do nothing;
  if not found then return jsonb_build_object('situacao', 'id_em_uso'); end if; -- de outra casa: não diz de qual
  perform privado.gerar(v_casa);
  -- A 1ª parcela com data até hoje é compra do dia dela. Com data adiante, é conta: fica separada o mês inteiro, também depois
  -- de entrar. Decidido uma vez, pelo dia da casa, e não muda com a data.
  update public.casa_ocorrencias set no_dia_a_dia = true where conta_id = p_id and casa_id = v_casa and parcela = 1 and dia <= privado.hoje();
  update public.casa_contas c set de_fora = case when c.parcelas is null then '[]' else (
      select coalesce(jsonb_agg(jsonb_build_object('competencia', o.competencia, 'parcela', o.parcela, 'valor_centavos', o.valor) order by o.parcela), '[]')
      from privado.ocorrencias(c, (c.primeira_competencia || '-01')::date, (select max(fim) from public.casa_meses where casa_id = v_casa)) o
      where not exists (select 1 from public.casa_ocorrencias a where a.conta_id = c.id and a.competencia = o.competencia)) end
    where c.id = p_id and c.casa_id = v_casa returning de_fora into v_fora;
  -- O que sobra da compra é o que nunca entra. Daqui em diante, este número não muda.
  update public.casa_contas c set fora_centavos = c.total_centavos - privado.soma_das_parcelas(c) where c.id = p_id and c.parcelas is not null;
  perform privado.sinalizar(v_casa); -- a conta aparece mesmo que só comece depois
  return jsonb_build_object('situacao', 'criada', 'em_mes_aberto', privado.em_mes_aberto(p_id), 'de_fora', v_fora);
end $$;

-- `p_dados` só com o que a pessoa mudou. `este`: descricao, categoria, quem_paga, valor_centavos. `proximos`: também dia e
-- total_centavos (de parcelada, no lugar de valor_centavos, que é o de cada parcela daqui em diante).
-- `p_ocorrencia` é a do mês que a pessoa vê; enquanto a conta não tem nenhuma em mês aberto, é o id da própria conta, com
-- `proximos`. `p_versao_conta` só importa em `proximos`.
--   Já lançada: muda o lançamento, e o previsto fica, para a cota não mudar. Ainda não: muda o previsto.
--   `proximos` numa variável já preenchida: o valor real deste mês fica, e o novo previsto vale dos próximos em diante.
--   Nos meses abertos seguintes: cada campo muda, menos se alguém o disse só daquele mês. O dia só muda nos meses que ainda
--   não foram criados. Mês fechado não muda. O que ficou vai em `ficaram`, também quando a chamada se repete.
--   Parcelada: o que muda do total é dividido entre esta e as próximas não ajustadas. Se não couber, ou se não sobrar
--   nenhuma, `nao_cabe`, e nada muda.
create function casa_conta_mudar(p_ocorrencia uuid, p_versao int, p_versao_conta int, p_alcance text, p_dados jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_proximos boolean := p_alcance = 'proximos'; v public.casa_contas;
  v_c public.casa_contas; n_c public.casa_contas; v_o public.casa_ocorrencias; v_d public.casa_ocorrencias; -- n_c: como a conta fica
  v_inicio date; v_antes date; v_depois date; v_primeira date; v_vez text; v_restam int[]; v_soma bigint; v_ficam bigint; v_resto bigint; v_n int; v_nao_cabe boolean := false;
  v_valor int; v_campos text[]; v_mudam text[]; v_ajustados text[]; v_real boolean;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if (p_alcance in ('este', 'proximos')) is not true then raise exception 'valor invalido' using errcode = '23514'; end if;
  perform privado.criar_meses(v_casa);
  perform privado.gerar(v_casa); -- antes: o resultado não depende de alguém ter aberto o app hoje
  select * into v_o from public.casa_ocorrencias where id = p_ocorrencia and casa_id = v_casa for update;
  select * into v_c from public.casa_contas where id = coalesce(v_o.conta_id, p_ocorrencia) and casa_id = v_casa for update;
  if v_c.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  if v_o.id is null and privado.em_mes_aberto(v_c.id) then
    return jsonb_build_object('situacao', 'mudou', 'atual', privado.conta_agora(v_c.id, null)); -- a primeira apareceu depois
  end if;
  v := privado.dados_da_conta(v_casa, p_dados, case when v_proximos then v_c.quem_paga else v_o.quem_paga end);
  if v.casa_id is null or p_dados ?| array['variavel', 'parcelas', 'parcela_inicial', 'primeira_competencia']
     or not v_proximos and (v_o.id is null or p_dados ?| array['dia', 'total_centavos'])
     or v.total_centavos is not null and (v.valor_centavos is not null or (v.total_centavos >= v_c.parcelas) is not true) then
    return jsonb_build_object('situacao', 'dados_invalidos');
  end if;
  v_real := v_o.variavel and exists (select 1 from public.casa_lancamentos where ocorrencia_id = v_o.id);
  v_campos := array(select k from jsonb_object_keys(p_dados) k where k in ('categoria', 'descricao', 'quem_paga', 'valor_centavos'))
    || case when v.total_centavos is not null then array['valor_centavos'] else '{}' end;

  n_c := v_c;
  if v_proximos then
    n_c.descricao := coalesce(v.descricao, v_c.descricao);
    n_c.categoria := coalesce(v.categoria, v_c.categoria);
    n_c.quem_paga := coalesce(v.quem_paga, v_c.quem_paga);
    if v.dia <> v_c.dia then
      n_c.dia := v.dia;
      -- Só depois do último mês criado. A vez que cairia ali no dia antigo passa para o primeiro dia novo: nenhuma se
      -- perde nem se repete. A conta que ainda nem começou não tem o que continuar: a primeira vez fica no mês do calendário
      -- dela, e entra já se ele cabe num mês aberto. Se cabe num mês fechado, passa para o seguinte, como as outras.
      select max(fim) + 1 into v_inicio from public.casa_meses where casa_id = v_casa;
      v_antes := privado.primeiro_dia(v_c.dia, v_inicio);
      v_depois := privado.primeiro_dia(v.dia, v_inicio);
      v_primeira := privado.primeiro_dia(v.dia, date_trunc('month', v_antes)::date);
      v_vez := privado.somar_competencia(to_char(v_antes, 'YYYY-MM'), v_c.deslocamento);
      if v_vez > v_c.primeira_competencia or v_vez = v_c.primeira_competencia and v_primeira < v_inicio and not exists (select 1 from public.casa_meses
          where casa_id = v_casa and v_primeira between inicio and fim and estado = 'aberto' and id <> all(v_c.fora_dos_meses)) then
        n_c.deslocamento := v_c.deslocamento + privado.numero_da_competencia(to_char(v_antes, 'YYYY-MM')) - privado.numero_da_competencia(to_char(v_depois, 'YYYY-MM'));
        -- O que tinha de entrar nos meses que já existem entrou (`gerar`, acima). A vez que ficou de fora de um deles não volta
        -- por outro com o dia novo.
        n_c.fora_dos_meses := array(select id from public.casa_meses where casa_id = v_casa order by inicio);
      end if;
    end if;
    if 'valor_centavos' = any(v_campos) and v_c.parcelas is null then
      n_c.valor_centavos := v.valor_centavos;
      if v_c.variavel then
        -- Pelo id da conta, vale do mês seguinte ao último dela: os valores reais de antes não passam por cima.
        n_c.reais_desde := case when v_real then privado.somar_competencia(v_o.competencia, 1) when v_o.id is not null then v_o.competencia
          else (select privado.somar_competencia(max(competencia), 1) from public.casa_ocorrencias where conta_id = v_c.id) end;
      end if;
    elsif 'valor_centavos' = any(v_campos) then
      -- O calendário (dia, deslocamento, meses de fora) já é o final em n_c: primeiro quais parcelas existem, depois a divisão.
      -- As que mudam: esta, as seguintes não ajustadas e as que ainda serão criadas. As outras ficam como estão.
      select array_agg(x.parcela order by x.parcela), sum(x.valor) into v_restam, v_soma from (
        select o.parcela, coalesce(l.valor_centavos, o.previsto_centavos) as valor from public.casa_ocorrencias o
          join public.casa_meses m on m.id = o.mes_id left join public.casa_lancamentos l on l.ocorrencia_id = o.id
          where o.conta_id = v_c.id and not o.dispensada
            and (o.id = v_o.id or o.competencia > v_o.competencia and m.estado = 'aberto' and 'valor_centavos' <> all(o.ajustados))
        union all select f.parcela, f.valor from privado.por_vir(n_c) f) x;
      v_n := coalesce(cardinality(v_restam), 0);
      v_ficam := privado.soma_das_parcelas(n_c) - coalesce(v_soma, 0); -- o que não muda, contado, e não tirado do total antigo
      v_resto := coalesce(v.total_centavos - v_ficam, v.valor_centavos::bigint * v_n);
      v_nao_cabe := v_n = 0 or v_resto < v_n or v_resto / v_n + v_resto % v_n > 99999999;
      if not v_nao_cabe then
        n_c.valor_centavos := v_resto / v_n; n_c.sobra_centavos := v_resto % v_n; n_c.sobra_em := v_restam[1];
        n_c.total_centavos := v_ficam + v_resto;
      end if;
    end if;
  end if;
  v_valor := case when 'valor_centavos' <> all(v_campos) or v_proximos and v_o.dispensada then null
    when v_proximos and v_c.parcelas is not null then privado.valor_da_vez(n_c, v_o.parcela) else v.valor_centavos end;
  if v_o.id is not null then
    if v_proximos and (v_real or v_o.dispensada) then v_campos := array_remove(v_campos, 'valor_centavos'); end if; -- fica como está neste mês
    v_mudam := array(select unnest(privado.diferentes(v_o, v, v_valor)) intersect select unnest(v_campos));
    v_ajustados := case when v_proximos then privado.tirar_campos(v_o.ajustados, v_campos) else privado.juntar_campos(v_o.ajustados, v_mudam) end;
  end if;

  if not v_nao_cabe and n_c is not distinct from v_c and coalesce(v_mudam, '{}') = '{}' and v_ajustados is not distinct from v_o.ajustados then -- já está assim: a repetição normal
    return jsonb_build_object('situacao', 'salvo', 'ficaram', case when v_proximos then privado.ficaram(v_c.id, v_o.competencia, v) else '[]' end);
  end if;
  if exists (select 1 from public.casa_meses where id = v_o.mes_id and estado <> 'aberto') then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  if v_o.id is not null and v_o.versao is distinct from p_versao or v_proximos and v_c.versao is distinct from p_versao_conta then
    return jsonb_build_object('situacao', 'mudou', 'atual', privado.conta_agora(v_c.id, v_o.id));
  end if;
  if v_nao_cabe then return jsonb_build_object('situacao', 'nao_cabe'); end if;

  if v_o.id is not null then perform privado.por_na_ocorrencia(v_o, v, v_valor, v_campos, v_ajustados); end if;
  if v_proximos then
    if v.valor_centavos is not null or v.total_centavos is not null then v_campos := privado.juntar_campos(v_campos, array['valor_centavos']); end if;
    for v_d in select o.* from public.casa_ocorrencias o join public.casa_meses m on m.id = o.mes_id and m.estado = 'aberto'
        where o.conta_id = v_c.id and o.competencia > v_o.competencia loop
      perform privado.por_na_ocorrencia(v_d, v, case when v_c.parcelas is null then v.valor_centavos else privado.valor_da_vez(n_c, v_d.parcela) end,
        privado.tirar_campos(v_campos, v_d.ajustados || case when v_d.dispensada then array['valor_centavos'] else '{}' end), v_d.ajustados);
    end loop;
    if n_c is distinct from v_c then
      update public.casa_contas set descricao = n_c.descricao, categoria = n_c.categoria, quem_paga = n_c.quem_paga, dia = n_c.dia, deslocamento = n_c.deslocamento, fora_dos_meses = n_c.fora_dos_meses,
        valor_centavos = n_c.valor_centavos, sobra_centavos = n_c.sobra_centavos, sobra_em = n_c.sobra_em, total_centavos = n_c.total_centavos,
        reais_desde = n_c.reais_desde, alterado_por = auth.uid(), versao = versao + 1 where id = v_c.id and casa_id = v_casa;
    end if;
  elsif 'valor_centavos' = any(v_mudam) and not v_o.dispensada then
    perform privado.refazer_total(v_c.id);
  end if;
  perform privado.gerar(v_casa); -- só há o que criar se a conta ainda não tinha ocorrência e o dia novo cabe no mês
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'salvo', 'ficaram', case when v_proximos then privado.ficaram(v_c.id, v_o.competencia, v) else '[]' end);
end $$;

-- `este`: "não teve este mês". `proximos`: a conta acaba, e saem este mês e os seguintes que já existem, menos os que
-- alguém preencheu ou ajustou à mão e já foram lançados: esses vão em `ficaram`, e só saem no próprio mês. O que veio antes fica.
-- `depois`: a conta acaba, mas este mês fica como está, tenha entrado ou não: saem só os seguintes, pela mesma regra.
-- Parcelada: o total passa a ser a soma do que ficou.
-- `p_ocorrencia` e as versões, como em `casa_conta_mudar`.
create function casa_conta_encerrar(p_ocorrencia uuid, p_versao int, p_versao_conta int, p_alcance text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_depois boolean := p_alcance = 'depois'; v_acaba boolean := p_alcance in ('proximos', 'depois'); v_desde text; v_ultima text; v_d record;
  v_c public.casa_contas; v_o public.casa_ocorrencias;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if (p_alcance in ('este', 'proximos', 'depois')) is not true then raise exception 'valor invalido' using errcode = '23514'; end if;
  perform privado.criar_meses(v_casa);
  perform privado.gerar(v_casa);
  select * into v_o from public.casa_ocorrencias where id = p_ocorrencia and casa_id = v_casa for update;
  select * into v_c from public.casa_contas where id = coalesce(v_o.conta_id, p_ocorrencia) and casa_id = v_casa for update;
  if v_c.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  if v_o.id is null and privado.em_mes_aberto(v_c.id) then
    return jsonb_build_object('situacao', 'mudou', 'atual', privado.conta_agora(v_c.id, null));
  end if;
  if v_o.id is null and p_alcance <> 'proximos' then return jsonb_build_object('situacao', 'dados_invalidos'); end if;
  v_ultima := case when v_o.id is null then (select max(competencia) from public.casa_ocorrencias where conta_id = v_c.id) end;
  v_ultima := coalesce(v_ultima, privado.somar_competencia(coalesce(v_o.competencia, v_c.primeira_competencia), case when v_depois then 0 else -1 end));
  v_desde := case when v_depois then privado.somar_competencia(v_o.competencia, 1) else v_o.competencia end; -- o que pode ter ficado sem sair
  if (v_depois or v_o.dispensada is not false) and (not v_acaba or v_c.ultima_competencia <= v_ultima) then
    return jsonb_build_object('situacao', 'salvo', 'ficaram', case when v_acaba then privado.ficaram(v_c.id, v_desde, null) else '[]' end); -- já está assim: a repetição normal
  end if;
  if exists (select 1 from public.casa_meses where id = v_o.mes_id and estado <> 'aberto') then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  if v_o.id is not null and v_o.versao is distinct from p_versao or v_acaba and v_c.versao is distinct from p_versao_conta then
    return jsonb_build_object('situacao', 'mudou', 'atual', privado.conta_agora(v_c.id, v_o.id));
  end if;
  for v_d in select o.id from public.casa_ocorrencias o
      join public.casa_meses m on m.id = o.mes_id and m.estado = 'aberto' left join public.casa_lancamentos l on l.ocorrencia_id = o.id
      where o.conta_id = v_c.id and not o.dispensada and (o.id = v_o.id and not v_depois or v_acaba and o.competencia > v_o.competencia
        and not (o.ajustados <> '{}' and l.id is not null)) loop
    perform privado.tirar_lancamento(v_casa, v_d.id);
    update public.casa_ocorrencias set dispensada = true, versao = versao + 1 where id = v_d.id and casa_id = v_casa;
  end loop;
  if v_acaba then
    update public.casa_contas set ultima_competencia = least(ultima_competencia, v_ultima), alterado_por = auth.uid(), versao = versao + 1
      where id = v_c.id and casa_id = v_casa;
  end if;
  perform privado.refazer_total(v_c.id);
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'salvo', 'ficaram', case when v_acaba then privado.ficaram(v_c.id, v_desde, null) else '[]' end);
end $$;

-- Põe o valor de uma conta que ainda não entrou: a variável, a fixa antes do dia dela ou a dispensada, que volta.
-- O lançamento é sempre do mês da conta: com `p_data` nula ou de outro mês, entra no dia da conta (ou hoje, se ele não chegou).
create function casa_preencher(p_ocorrencia uuid, p_versao int, p_valor int, p_pago_por uuid, p_data timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_o public.casa_ocorrencias; v_mes public.casa_meses; v_l public.casa_lancamentos;
  v_dia date := (p_data at time zone 'America/Sao_Paulo')::date; v_data timestamptz := p_data;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  perform privado.criar_meses(v_casa);
  perform privado.gerar(v_casa);
  select * into v_o from public.casa_ocorrencias where id = p_ocorrencia and casa_id = v_casa for update;
  if v_o.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  select * into v_l from public.casa_lancamentos where ocorrencia_id = p_ocorrencia and casa_id = v_casa;
  if v_l.id is not null then return jsonb_build_object('situacao', 'ja_preenchida', 'lancamento', to_jsonb(v_l)); end if;
  select * into v_mes from public.casa_meses where id = v_o.mes_id and casa_id = v_casa;
  if v_mes.estado <> 'aberto' then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  if v_o.versao is distinct from p_versao then return jsonb_build_object('situacao', 'mudou', 'atual', privado.conta_agora(v_o.conta_id, v_o.id)); end if;
  perform privado.conferir_lancamento(v_casa, p_ocorrencia, p_valor, v_o.categoria, now(), p_pago_por);
  if v_dia > privado.hoje() then return jsonb_build_object('situacao', 'data_futura'); end if;
  if (v_dia between v_mes.inicio and v_mes.fim) is not true then
    v_data := (least(v_o.dia, privado.hoje()) + time '12:00') at time zone 'America/Sao_Paulo';
  end if;
  insert into public.casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, descricao, data, pago_por, criado_por, ocorrencia_id)
    values (gen_random_uuid(), v_casa, v_o.mes_id, p_valor, v_o.categoria, v_o.descricao, v_data, p_pago_por, auth.uid(), v_o.id);
  update public.casa_ocorrencias set dispensada = false, quem_paga = p_pago_por, ajustados = privado.juntar_campos(ajustados, array['quem_paga', 'valor_centavos']), versao = versao + 1
    where id = v_o.id and casa_id = v_casa;
  perform privado.refazer_total(v_o.conta_id);
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'preenchida');
end $$;

-- Funções da 0004 refeitas, agora que há contas. O que não está comentado é igual ao de lá.

-- `casa`: o número da versão é de cada casa. Só com o id o aparelho percebe a troca de casa quando as versões coincidem.
create or replace function casa_abrir() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa();
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa', 'casa', null); end if;
  perform privado.criar_meses(v_casa);
  perform privado.gerar(v_casa);
  return jsonb_build_object('situacao', 'pronta', 'casa', v_casa, 'versao', (select versao from public.casa_sinais where casa_id = v_casa));
end $$;

-- Editar o lançamento de uma conta mexe na ocorrência dela: uma tela antiga da conta passa a responder `mudou`.
create or replace function casa_editar(p_id uuid, p_versao int, p_valor int, p_categoria text, p_descricao text, p_data timestamptz, p_pago_por uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_l public.casa_lancamentos; v_mes public.casa_meses;
  v_dia date := (p_data at time zone 'America/Sao_Paulo')::date; v_descricao text := left(coalesce(p_descricao, ''), 200);
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  perform privado.criar_meses(v_casa);
  perform privado.travar_id(p_id);
  select * into v_l from public.casa_lancamentos where id = p_id and casa_id = v_casa for update;
  if v_l.id is null then
    return jsonb_build_object('situacao', case when exists (select 1 from public.casa_apagados where id = p_id and casa_id = v_casa and motivo <> 'pagamento') then 'apagado' else 'sumiu' end);
  end if;
  -- Já está assim: é a própria edição, reenviada depois de a resposta se perder.
  if (v_l.valor_centavos, v_l.categoria, v_l.descricao, v_l.data, v_l.pago_por)
     is not distinct from (p_valor, p_categoria, v_descricao, p_data, p_pago_por) then
    return jsonb_build_object('situacao', 'salvo');
  end if;
  if exists (select 1 from public.casa_meses where id = v_l.mes_id and estado <> 'aberto') then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  if v_l.versao is distinct from p_versao then return jsonb_build_object('situacao', 'mudou', 'atual', to_jsonb(v_l)); end if;
  perform privado.conferir_lancamento(v_casa, p_id, p_valor, p_categoria, p_data, p_pago_por, v_l.pago_por);
  if v_dia > privado.hoje() then return jsonb_build_object('situacao', 'data_futura'); end if;
  select * into v_mes from public.casa_meses where casa_id = v_casa and v_dia between inicio and fim;
  if v_l.ocorrencia_id is not null and v_mes.id is distinct from v_l.mes_id then return jsonb_build_object('situacao', 'e_conta'); end if;
  if v_mes.id is null then return jsonb_build_object('situacao', 'antes_do_inicio'); end if;
  if v_mes.estado <> 'aberto' then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  update public.casa_lancamentos set mes_id = v_mes.id, valor_centavos = p_valor, categoria = p_categoria, descricao = v_descricao,
    data = p_data, pago_por = p_pago_por, alterado_por = auth.uid(), alterado_em = now(), versao = versao + 1
    where id = p_id and casa_id = v_casa;
  -- A cópia da ocorrência acompanha: se o lançamento for apagado e a conta voltar, o que a pessoa escreveu não se perde.
  update public.casa_ocorrencias set versao = versao + 1, categoria = p_categoria, descricao = v_descricao, quem_paga = p_pago_por, ajustados = privado.juntar_campos(ajustados, array_remove(array[
      case when v_l.categoria <> p_categoria then 'categoria' end, case when v_l.descricao <> v_descricao then 'descricao' end,
      case when v_l.pago_por <> p_pago_por then 'quem_paga' end, case when v_l.valor_centavos <> p_valor then 'valor_centavos' end], null))
    where id = v_l.ocorrencia_id and casa_id = v_casa;
  perform privado.refazer_total((select conta_id from public.casa_ocorrencias where id = v_l.ocorrencia_id));
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'salvo');
end $$;

-- Sem `dispensada`, o lançamento de uma conta voltaria sozinho na próxima abertura.
create or replace function casa_apagar(p_id uuid, p_versao int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_l public.casa_lancamentos;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  perform privado.travar_id(p_id);
  select * into v_l from public.casa_lancamentos where id = p_id and casa_id = v_casa for update;
  if v_l.id is null then
    return jsonb_build_object('situacao', case when exists (select 1 from public.casa_apagados where id = p_id and casa_id = v_casa and motivo <> 'pagamento') then 'apagado' else 'sumiu' end);
  end if;
  if exists (select 1 from public.casa_meses where id = v_l.mes_id and estado <> 'aberto') then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  if v_l.versao is distinct from p_versao then return jsonb_build_object('situacao', 'mudou', 'atual', to_jsonb(v_l)); end if;
  delete from public.casa_lancamentos where id = p_id and casa_id = v_casa;
  perform privado.guardar_apagado(p_id, v_casa, 'apagado');
  update public.casa_ocorrencias set dispensada = true, versao = versao + 1 where id = v_l.ocorrencia_id and casa_id = v_casa;
  perform privado.refazer_total((select conta_id from public.casa_ocorrencias where id = v_l.ocorrencia_id));
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'apagado');
end $$;

create or replace function casa_fechar(p_mes uuid, p_versao int, p_pago_1 bigint, p_pago_2 bigint, p_escolha text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_c public.casas; v_mes public.casa_meses; v_1 public.casa_membros; v_2 public.casa_membros;
  v_p1 bigint; v_p2 bigint; v_transf bigint; v_falta bigint; v_anterior boolean; v_contas jsonb;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if p_escolha not in ('dividir', 'sem_acerto') then raise exception 'valor invalido' using errcode = '23514'; end if;
  select * into v_mes from public.casa_meses where id = p_mes and casa_id = v_casa for update;
  if v_mes.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  if v_mes.estado <> 'aberto' then return jsonb_build_object('situacao', 'ja_fechado', 'estado', v_mes.estado, 'falta', privado.falta_do_mes(p_mes)); end if;
  if privado.hoje() <= v_mes.fim then return jsonb_build_object('situacao', 'cedo'); end if;
  select * into v_1 from public.casa_membros where casa_id = v_casa and posicao = 1 and saiu_em is null;
  select * into v_2 from public.casa_membros where casa_id = v_casa and posicao = 2 and saiu_em is null;
  if v_1.pessoa is null or v_2.pessoa is null then return jsonb_build_object('situacao', 'falta_pessoa'); end if;
  perform privado.gerar(v_casa); -- ninguém fecha um mês em que uma conta ainda não entrou
  select jsonb_agg(o.descricao order by o.dia, o.descricao, o.id) into v_contas from public.casa_ocorrencias o
    where o.mes_id = p_mes and o.casa_id = v_casa and not o.dispensada
      and not exists (select 1 from public.casa_lancamentos l where l.ocorrencia_id = o.id);
  if v_contas is not null then return jsonb_build_object('situacao', 'falta_preencher', 'contas', v_contas); end if;
  -- Aberto, o mês é dos membros de agora. O que é de outra pessoa ficaria fora das somas sem ninguém perceber.
  if exists (select 1 from public.casa_lancamentos where mes_id = p_mes and casa_id = v_casa and pago_por not in (v_1.pessoa, v_2.pessoa))
     or exists (select 1 from public.casa_transferencias where mes_id = p_mes and casa_id = v_casa
       and (de not in (v_1.pessoa, v_2.pessoa) or para not in (v_1.pessoa, v_2.pessoa))) then
    return jsonb_build_object('situacao', 'pagador_de_fora');
  end if;
  select coalesce(sum(valor_centavos) filter (where pago_por = v_1.pessoa), 0), coalesce(sum(valor_centavos) filter (where pago_por = v_2.pessoa), 0)
    into v_p1, v_p2 from public.casa_lancamentos where mes_id = p_mes and casa_id = v_casa;
  if (v_mes.versao, v_p1, v_p2) is distinct from (p_versao, p_pago_1, p_pago_2) then
    return jsonb_build_object('situacao', 'mudou', 'versao', v_mes.versao, 'pago_1', v_p1, 'pago_2', v_p2);
  end if;
  select coalesce(sum(case when de = v_1.pessoa then valor_centavos else -valor_centavos end), 0) into v_transf
    from public.casa_transferencias where mes_id = p_mes and casa_id = v_casa;
  v_anterior := v_mes.fim < (greatest(v_1.entrou_em, v_2.entrou_em) at time zone 'America/Sao_Paulo')::date;
  if v_anterior and p_escolha is null then return jsonb_build_object('situacao', 'escolher'); end if;
  if p_escolha = 'sem_acerto' and (not v_anterior
     or exists (select 1 from public.casa_transferencias where mes_id = p_mes and casa_id = v_casa)) then return jsonb_build_object('situacao', 'nao_pode'); end if;
  v_falta := case when p_escolha = 'sem_acerto' then 0 else privado.acerto(v_p1, v_p2) - v_transf end;
  select * into v_c from public.casas where id = v_casa;
  update public.casa_meses set
    estado = case when v_falta = 0 then 'pago' else 'fechado' end,
    escolha = case when v_anterior then p_escolha end,
    pessoa_1 = v_1.pessoa, pessoa_2 = v_2.pessoa, pago_1_centavos = v_p1, pago_2_centavos = v_p2,
    planejado_categorias = v_c.planejado_categorias, grupos_categorias = v_c.grupos_categorias,
    pagar_ate = privado.prazo_do_acerto(v_mes.fim, v_c.dia_acerto),
    fechado_por = auth.uid(), fechado_em = now(), versao = versao + 1
    where id = p_mes and casa_id = v_casa;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', case when v_falta = 0 then 'quites' else 'fechado' end, 'falta', v_falta);
end $$;

create or replace function privado.dados_da_casa(p_casa uuid) returns integer language sql stable security definer set search_path = '' as $$
  select ((select count(*) from public.casa_lancamentos where casa_id = p_casa) + (select count(*) from public.casa_resolver where casa_id = p_casa)
    + (select count(*) from public.casa_contas where casa_id = p_casa))::int
$$;
create or replace function privado.contas_da_casa(p_casa uuid) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.casa_contas where casa_id = p_casa
$$;

create or replace function casa_ler() returns jsonb language sql stable security invoker set search_path = ''
begin atomic
  with visiveis as (
    select m.id from public.casa_meses m where m.estado = 'aberto'
      or m.id in (select u.id from public.casa_meses u order by u.inicio desc limit 3)
  )
  select jsonb_build_object(
    'versao', (select s.versao from public.casa_sinais s),
    'agora', now(), 'hoje', privado.hoje(),
    'casa', (select to_jsonb(c) from public.casas c),
    -- As colunas pelo nome: o resto desta tabela não pode ser lido.
    'convite', (select jsonb_build_object('id', v.id, 'criado_por', v.criado_por, 'vence_em', v.vence_em) from public.casa_convites v
      where v.usado_em is null and v.cancelado_em is null and v.vence_em > now() order by v.vence_em desc limit 1),
    'membros', (select coalesce(jsonb_agg(to_jsonb(p) order by p.posicao, p.entrou_em), '[]') from public.casa_membros p),
    'meses', (select coalesce(jsonb_agg(to_jsonb(m) order by m.inicio), '[]') from public.casa_meses m),
    -- Todas, também as que já acabaram: `ultima_competencia` diz até quando.
    'contas', (select coalesce(jsonb_agg(to_jsonb(k) order by k.dia, k.descricao, k.id), '[]') from public.casa_contas k),
    'ocorrencias', (select coalesce(jsonb_agg(to_jsonb(o) order by o.dia, o.descricao, o.id), '[]') from public.casa_ocorrencias o
      where o.mes_id in (select id from visiveis)),
    'lancamentos', (select coalesce(jsonb_agg(to_jsonb(l) order by l.data, l.id), '[]') from public.casa_lancamentos l
      where l.mes_id in (select id from visiveis)),
    'transferencias', (select coalesce(jsonb_agg(to_jsonb(t) order by t.em, t.id), '[]') from public.casa_transferencias t),
    'resolver', (select coalesce(jsonb_agg(to_jsonb(r) order by r.chegou_em, r.id), '[]') from public.casa_resolver r));
end;
create or replace function casa_ler_mes(p_mes uuid) returns jsonb language sql stable security invoker set search_path = ''
begin atomic
  select jsonb_build_object(
    'lancamentos', (select coalesce(jsonb_agg(to_jsonb(l) order by l.data, l.id), '[]') from public.casa_lancamentos l where l.mes_id = p_mes),
    'ocorrencias', (select coalesce(jsonb_agg(to_jsonb(o) order by o.dia, o.descricao, o.id), '[]') from public.casa_ocorrencias o where o.mes_id = p_mes),
    'transferencias', (select coalesce(jsonb_agg(to_jsonb(t) order by t.em, t.id), '[]') from public.casa_transferencias t where t.mes_id = p_mes));
end;

alter table casa_contas enable row level security;
alter table casa_ocorrencias enable row level security;
create policy casa_contas_da_casa on casa_contas for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
create policy casa_ocorrencias_da_casa on casa_ocorrencias for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
revoke all on casa_contas, casa_ocorrencias from anon, authenticated;
grant select on casa_contas, casa_ocorrencias to authenticated;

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
