-- Área Casa: meses, lançamentos, acerto e a mudança de um gasto entre Meu e Casa. Só acrescenta: do Pessoal, muda
-- apenas um gatilho em `lancamentos`, que recusa gravar ali o que está ou foi apagado na Casa.
-- O acesso é o da 0003: leitura pelas políticas, gravação só pelas funções `casa_*`, que filtram pela casa de quem
-- chamou. Id de outra pessoa, de outra casa e inexistente dão a mesma resposta, e nenhum erro traz dado da linha.
-- Um pedido repetido ou atrasado nunca tem segundo efeito, e uma tela antiga nunca grava por cima de um valor novo:
-- cada lançamento, cada mês e a casa têm `versao`, e o que não tem linha para conferir leva um id por intenção.

create table casa_meses (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references casas on delete cascade,
  inicio date not null, fim date not null check (fim >= inicio),
  meta_centavos integer check (meta_centavos > 0),
  percentual smallint not null default 50 check (percentual = 50),
  estado text not null default 'aberto' check (estado in ('aberto','fechado','pago')),
  -- só em mês que terminou antes de a segunda pessoa entrar
  escolha text check (escolha in ('dividir','sem_acerto')),
  pessoa_1 uuid, pessoa_2 uuid,                       -- quem eram as posições 1 e 2 no fechamento
  pago_1_centavos bigint, pago_2_centavos bigint,     -- somas: não cabem sempre em integer
  -- o fechamento anterior, gravado ao reabrir
  antes_1_centavos bigint, antes_2_centavos bigint, mudou_desde timestamptz,
  planejado_categorias jsonb, grupos_categorias jsonb,
  pagar_ate date,
  fechado_por uuid, fechado_em timestamptz, pago_por uuid, pago_em timestamptz,
  reaberto_por uuid, reaberto_em timestamptz,
  versao integer not null default 1,                  -- sobe a cada mudança de estado
  check (escolha is distinct from 'sem_acerto' or estado = 'pago'),
  unique (casa_id, inicio), unique (id, casa_id)
);
create table casa_lancamentos (
  id uuid primary key,
  casa_id uuid not null, mes_id uuid not null,
  valor_centavos integer not null check (valor_centavos between 1 and 99999999),
  categoria text not null, descricao text not null default '' check (length(descricao) <= 200),
  data timestamptz not null,
  dia date generated always as ((data at time zone 'America/Sao_Paulo')::date) stored,
  pago_por uuid not null, criado_por uuid, alterado_por uuid,
  origem text not null default 'tela' check (origem in ('tela','ia','conta_fixa')),
  ocorrencia_id uuid unique,
  versao integer not null default 1,
  criado_em timestamptz not null default now(), alterado_em timestamptz not null default now(),
  foreign key (mes_id, casa_id) references casa_meses (id, casa_id) on delete cascade,
  foreign key (casa_id, pago_por) references casa_membros (casa_id, pessoa) deferrable initially deferred
);
create table casa_transferencias (
  id uuid primary key, casa_id uuid not null, mes_id uuid not null,
  de uuid not null, para uuid not null check (para <> de),
  valor_centavos bigint not null check (valor_centavos > 0),
  marcado_por uuid not null, em timestamptz not null default now(),
  foreign key (mes_id, casa_id) references casa_meses (id, casa_id) on delete cascade
);
create table casa_resolver (
  id uuid primary key, casa_id uuid not null references casas on delete cascade,
  valor_centavos integer not null check (valor_centavos between 1 and 99999999), categoria text not null, descricao text not null,
  data timestamptz not null, pago_por uuid not null, criado_por uuid not null, chegou_em timestamptz not null default now()
);
-- Só ids: quem reenvia um item apagado não o traz de volta. Ninguém lê pela API.
-- Sem chave para `casas`: vale também depois de a casa ser apagada. `pagamento` é o que foi desfeito.
create table casa_apagados (
  id uuid primary key, casa_id uuid not null,
  motivo text not null check (motivo in ('apagado','virou_meu','pagamento')),
  versao integer, -- a do lançamento que virou Meu: se ele voltar, continua a contagem
  por uuid, em timestamptz not null default now()
);
-- Pedidos de Meu → Casa já atendidos: o id nasce no aparelho a cada intenção. Ninguém lê pela API.
create table casa_pedidos (
  pessoa uuid, id uuid, casa_id uuid not null, lancamento uuid not null, em timestamptz not null default now(),
  primary key (pessoa, id)
);
alter table casas add column versao integer not null default 1; -- sobe quando os ajustes mudam
create index on casa_lancamentos (mes_id);
create index on casa_transferencias (mes_id);
create index on casa_resolver (casa_id);

-- As contas de `src/dados/regrasCasa.js`: tests/casos-casa.mjs confere os dois lados.
-- Positivo: a pessoa 1 passa para a 2. A divisão inteira arredonda em direção a zero, a favor de quem transfere.
create function privado.acerto(p1 bigint, p2 bigint) returns bigint language sql immutable set search_path = '' as $$
  select (p2 - p1) / 2
$$;
-- O primeiro dia combinado depois do fim do mês.
create function privado.prazo_do_acerto(p_fim date, p_dia int) returns date language sql immutable set search_path = '' as $$
  select (date_trunc('month', p_fim::timestamp)
    + case when p_dia > extract(day from p_fim) then interval '0' else interval '1 month' end)::date + (p_dia - 1)
$$;

create function privado.mes_que_contem(p_dia date, p_inicio int) returns table (inicio date, fim date)
language sql immutable set search_path = '' as $$
  select i, (i + interval '1 month')::date - 1
  from (select (date_trunc('month', p_dia - (p_inicio - 1))::date + (p_inicio - 1)) as i) x
$$;
-- Termina na véspera do primeiro início que esteja a 15 dias ou mais do começo.
create function privado.proximo_mes(p_fim date, p_inicio int) returns table (inicio date, fim date)
language sql immutable set search_path = '' as $$
  select p_fim + 1, m.fim from privado.mes_que_contem(p_fim + 15, p_inicio) m
$$;

-- ORDEM DAS TRAVAS, igual em toda função, para nenhuma esperar pela outra em círculo:
--   1. a pessoa (`travar_pessoa`, só ao criar ou aceitar)
--   2. as casas, por id (`exigir_casa`; as duas de `casa_aceitar`)
--   3. o id do lançamento ou do pagamento (`travar_id`; quem precisa de `criar_meses` a chama antes)
--   4. as linhas (convite, mês, ciclo, lançamento: o ciclo antes, porque apagar um ciclo leva os lançamentos dele)
-- O Pessoal só usa a 3 e a 4. Com a casa travada, só há uma gravação por vez em cada casa.

-- Trava por id, a mesma na gravação do Pessoal e na mudança de área: sem ela, as duas ao mesmo tempo deixariam o gasto nos dois lugares.
create function privado.travar_id(p_id uuid) returns void language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(p_id::text, 0))
$$;
-- De um item que saiu da Casa: esta pessoa não pode tê-lo no Pessoal, porque foi apagado ou virou Meu de outra.
-- As duas coisas dão a mesma resposta: a outra pessoa não fica sabendo que o gasto virou Pessoal.
create function privado.fora_do_alcance(p_motivo text, p_por uuid, p_pessoa uuid) returns boolean language sql immutable set search_path = '' as $$
  select p_motivo = 'apagado' or p_motivo = 'virou_meu' and p_por is distinct from p_pessoa
$$;
create function privado.recusar_o_que_e_da_casa() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform privado.travar_id(new.id);
  if exists (select 1 from public.casa_lancamentos where id = new.id)
     or exists (select 1 from public.casa_resolver where id = new.id) -- ainda pode entrar na Casa
     or exists (select 1 from public.casa_apagados where id = new.id and privado.fora_do_alcance(motivo, por, new.dono)) then
    raise exception 'lancamento indisponivel' using errcode = '23505';
  end if;
  return new;
end $$;
create trigger lancamento_que_e_da_casa before insert on lancamentos
  for each row execute function privado.recusar_o_que_e_da_casa();
-- O app nunca troca o id de uma linha, mas a API aceita, e seria um desvio da regra acima.
create trigger lancamento_que_vira_da_casa before update of id on lancamentos
  for each row when (old.id is distinct from new.id) execute function privado.recusar_o_que_e_da_casa();

-- O id já existe em algum lugar, de quem quer que seja. Só com `travar_id` a resposta continua valendo.
create function privado.id_em_uso(p_id uuid) returns boolean language sql volatile security definer set search_path = '' as $$
  select exists (select 1 from public.casa_lancamentos where id = p_id) or exists (select 1 from public.casa_resolver where id = p_id)
    or exists (select 1 from public.casa_apagados where id = p_id) or exists (select 1 from public.lancamentos where id = p_id)
    or exists (select 1 from public.casa_transferencias where id = p_id)
$$;
-- Confere antes de gravar: os erros das tabelas trariam a linha e os ids. Quem pagou precisa estar na casa;
-- `p_pagador_atual`: quem já constava pode continuar, mesmo tendo saído. O teto é R$ 999.999,99.
create function privado.conferir_lancamento(p_casa uuid, p_id uuid, p_valor int, p_categoria text, p_data timestamptz, p_pago_por uuid, p_pagador_atual uuid default null)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (p_id is not null and p_valor between 1 and 99999999 and btrim(p_categoria) <> '' and length(p_categoria) <= 60 and p_data is not null
      and (p_pago_por = p_pagador_atual
        or exists (select 1 from public.casa_membros where casa_id = p_casa and pessoa = p_pago_por and saiu_em is null))) is not true then
    raise exception 'valor invalido' using errcode = '23514';
  end if;
end $$;
create function privado.guardar_apagado(p_id uuid, p_casa uuid, p_motivo text, p_versao int default null) returns void language sql security definer set search_path = '' as $$
  insert into public.casa_apagados (id, casa_id, motivo, versao, por) values (p_id, p_casa, p_motivo, p_versao, auth.uid())
    on conflict (id) do update set motivo = excluded.motivo, versao = excluded.versao, casa_id = excluded.casa_id, por = excluded.por, em = now()
$$;

create function privado.so_mes_aberto() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Quando a casa inteira é apagada, o mês já não existe aqui, e a linha pode sair.
  if tg_op <> 'INSERT' and exists (select 1 from public.casa_meses where id = old.mes_id and estado <> 'aberto')
     or tg_op <> 'DELETE' and exists (select 1 from public.casa_meses where id = new.mes_id and estado <> 'aberto') then
    raise exception 'mes fechado' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger lancamento_em_mes_aberto before insert or update or delete on casa_lancamentos
  for each row execute function privado.so_mes_aberto();

-- Cria os meses que faltam, até o que contém hoje. Só sinaliza quando criou.
create function privado.criar_meses(p_casa uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v_c public.casas; v_fim date; v_criou boolean := false;
begin
  select * into v_c from public.casas where id = p_casa;
  select max(fim) into v_fim from public.casa_meses where casa_id = p_casa;
  if v_fim is null then
    insert into public.casa_meses (casa_id, inicio, fim, meta_centavos)
      select p_casa, m.inicio, m.fim, v_c.meta_centavos from privado.mes_que_contem(privado.hoje(), v_c.dia_inicio) m
      returning fim into v_fim;
    v_criou := true;
  end if;
  while v_fim < privado.hoje() loop
    insert into public.casa_meses (casa_id, inicio, fim, meta_centavos)
      select p_casa, m.inicio, m.fim, v_c.meta_centavos from privado.proximo_mes(v_fim, v_c.dia_inicio) m
      returning fim into v_fim;
    v_criou := true;
  end loop;
  if v_criou then perform privado.sinalizar(p_casa); end if;
end $$;

-- O que falta passar num mês já fechado, com as pessoas e os totais guardados nele. Positivo: da 1 para a 2.
create function privado.falta_do_mes(p_mes uuid) returns bigint language sql stable security definer set search_path = '' as $$
  select case when m.escolha = 'sem_acerto' then 0 else privado.acerto(m.pago_1_centavos, m.pago_2_centavos)
      - coalesce((select sum(case when t.de = m.pessoa_1 then t.valor_centavos else -t.valor_centavos end)
          from public.casa_transferencias t where t.mes_id = m.id), 0)::bigint end
  from public.casa_meses m where m.id = p_mes and m.estado <> 'aberto'
$$;
-- Guarda o fechamento em `antes_*` e tira do mês o que só vale fechado. `pessoa_1` e `pessoa_2` ficam: são de quem
-- eram os totais de antes. Num mês aberto, quem são as duas pessoas vem dos membros.
create function privado.reabrir_mes(p_mes uuid) returns void language sql security definer set search_path = '' as $$
  update public.casa_meses set estado = 'aberto', escolha = null,
    antes_1_centavos = pago_1_centavos, antes_2_centavos = pago_2_centavos, mudou_desde = fechado_em,
    pago_1_centavos = null, pago_2_centavos = null, planejado_categorias = null, grupos_categorias = null,
    pago_por = null, pago_em = null, reaberto_por = auth.uid(), reaberto_em = now(), versao = versao + 1
    where id = p_mes and estado <> 'aberto'
$$;

create function casa_abrir() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa();
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  perform privado.criar_meses(v_casa);
  return jsonb_build_object('situacao', 'pronta', 'versao', (select versao from public.casa_sinais where casa_id = v_casa));
end $$;

-- As respostas de repetição vêm antes da conferência: o reenvio vale mesmo que quem pagou tenha saído.
create function casa_lancar(p_casa uuid, p_id uuid, p_valor int, p_categoria text, p_descricao text, p_data timestamptz, p_pago_por uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_dia date := (p_data at time zone 'America/Sao_Paulo')::date; v_mes public.casa_meses;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if p_casa is distinct from v_casa then return jsonb_build_object('situacao', 'outra_casa'); end if;
  perform privado.criar_meses(v_casa);
  perform privado.travar_id(p_id);
  if exists (select 1 from public.casa_lancamentos where id = p_id and casa_id = v_casa) then return jsonb_build_object('situacao', 'ja_lancado'); end if;
  if exists (select 1 from public.casa_resolver where id = p_id and casa_id = v_casa) then return jsonb_build_object('situacao', 'para_resolver'); end if;
  if exists (select 1 from public.casa_apagados where id = p_id and casa_id = v_casa and motivo <> 'pagamento') then return jsonb_build_object('situacao', 'apagado'); end if;
  -- No Pessoal de quem chamou, no de outra pessoa ou em outra casa: a mesma resposta, que não diz onde.
  if privado.id_em_uso(p_id) then return jsonb_build_object('situacao', 'id_em_uso'); end if;
  perform privado.conferir_lancamento(v_casa, p_id, p_valor, p_categoria, p_data, p_pago_por);
  if v_dia > privado.hoje() then return jsonb_build_object('situacao', 'data_futura'); end if;
  select * into v_mes from public.casa_meses where casa_id = v_casa and v_dia between inicio and fim;
  if v_mes.id is null then return jsonb_build_object('situacao', 'antes_do_inicio'); end if;
  if v_mes.estado <> 'aberto' then
    insert into public.casa_resolver (id, casa_id, valor_centavos, categoria, descricao, data, pago_por, criado_por)
      values (p_id, v_casa, p_valor, p_categoria, left(coalesce(p_descricao, ''), 200), p_data, p_pago_por, auth.uid());
    perform privado.sinalizar(v_casa);
    return jsonb_build_object('situacao', 'para_resolver');
  end if;
  insert into public.casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, descricao, data, pago_por, criado_por)
    values (p_id, v_casa, v_mes.id, p_valor, p_categoria, left(coalesce(p_descricao, ''), 200), p_data, p_pago_por, auth.uid());
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'lancado');
end $$;

-- Quem está em `casa_apagados` responde `apagado` nos dois motivos: a outra pessoa não fica sabendo que virou Pessoal.
create function casa_editar(p_id uuid, p_versao int, p_valor int, p_categoria text, p_descricao text, p_data timestamptz, p_pago_por uuid) returns jsonb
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
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'salvo');
end $$;

create function casa_apagar(p_id uuid, p_versao int) returns jsonb language plpgsql security definer set search_path = '' as $$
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
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'apagado');
end $$;

-- O que chegou com o mês já fechado: reabre o mês e lança, ou descarta. Descartar é só de quem lançou, para o gasto
-- de um não sumir pela mão do outro; se quem lançou saiu da casa, quem ficou pode.
create function casa_resolver_item(p_id uuid, p_acao text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_r public.casa_resolver; v_mes uuid;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if (p_acao in ('reabrir_e_lancar', 'descartar')) is not true then raise exception 'valor invalido' using errcode = '23514'; end if;
  perform privado.travar_id(p_id);
  select * into v_r from public.casa_resolver where id = p_id and casa_id = v_casa for update;
  if v_r.id is null then -- já resolvido: só confirma o que de fato aconteceu
    return jsonb_build_object('situacao', case
      when p_acao = 'reabrir_e_lancar' and exists (select 1 from public.casa_lancamentos where id = p_id and casa_id = v_casa) then 'lancado'
      when p_acao = 'descartar' and exists (select 1 from public.casa_apagados where id = p_id and casa_id = v_casa and privado.fora_do_alcance(motivo, por, auth.uid())) then 'descartado'
      else 'sumiu' end);
  end if;
  if p_acao = 'descartar' and v_r.criado_por <> auth.uid()
     and exists (select 1 from public.casa_membros where casa_id = v_casa and pessoa = v_r.criado_por and saiu_em is null) then
    return jsonb_build_object('situacao', 'so_quem_lancou');
  end if;
  delete from public.casa_resolver where id = p_id and casa_id = v_casa;
  if p_acao = 'descartar' then
    perform privado.guardar_apagado(p_id, v_casa, 'apagado');
  else
    select id into strict v_mes from public.casa_meses
      where casa_id = v_casa and (v_r.data at time zone 'America/Sao_Paulo')::date between inicio and fim;
    perform privado.reabrir_mes(v_mes);
    insert into public.casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, descricao, data, pago_por, criado_por)
      values (p_id, v_casa, v_mes, v_r.valor_centavos, v_r.categoria, v_r.descricao, v_r.data, v_r.pago_por, v_r.criado_por);
  end if;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', case p_acao when 'descartar' then 'descartado' else 'lancado' end);
end $$;

-- `p_pedido` nasce no aparelho a cada intenção e vai igual no reenvio. Atendido uma vez, não move de novo: `movido`
-- enquanto o gasto não está no Pessoal, e `pedido_antigo` se ele já voltou para lá, para o aparelho não o tirar.
-- Os outros são o gasto como a pessoa o viu. Se outro aparelho dela mudou algo, nada muda e vem `mudou`, com o de agora: um texto
-- do Pessoal nunca aparece na Casa sem ela ter visto que era ele que ia.
create function casa_mover_para_casa(p_id uuid, p_pedido uuid, p_valor int, p_categoria text, p_descricao text, p_data timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_eu uuid := auth.uid(); v_l public.lancamentos; v_dia date; v_mes public.casa_meses;
  v_atendido uuid; v_versao int;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if p_pedido is null then raise exception 'valor invalido' using errcode = '23514'; end if;
  perform privado.criar_meses(v_casa);
  perform privado.travar_id(p_id);
  select lancamento into v_atendido from public.casa_pedidos where pessoa = v_eu and id = p_pedido;
  if v_atendido is not null then
    if v_atendido is distinct from p_id then raise exception 'valor invalido' using errcode = '23514'; end if;
    return jsonb_build_object('situacao', case when exists (select 1 from public.lancamentos where id = p_id and dono = v_eu) then 'pedido_antigo' else 'movido' end);
  end if;
  perform 1 from public.ciclos where dono = v_eu and id = (select ciclo_id from public.lancamentos where id = p_id and dono = v_eu) for share;
  select * into v_l from public.lancamentos where id = p_id and dono = v_eu for update;
  if v_l.id is null then
    if not exists (select 1 from public.casa_lancamentos where id = p_id and casa_id = v_casa and criado_por = v_eu) then
      return jsonb_build_object('situacao', 'sumiu');
    end if;
    -- Outro aparelho já moveu. Este pedido também fica atendido: não pode mover depois, se o gasto voltar.
    insert into public.casa_pedidos (pessoa, id, casa_id, lancamento) values (v_eu, p_pedido, v_casa, p_id);
    return jsonb_build_object('situacao', 'movido');
  end if;
  -- O aparelho guarda a data em milissegundos.
  if (v_l.valor_centavos, v_l.categoria, v_l.descricao, date_trunc('milliseconds', v_l.data))
     is distinct from (p_valor, p_categoria, p_descricao, date_trunc('milliseconds', p_data)) then
    return jsonb_build_object('situacao', 'mudou', 'atual', to_jsonb(v_l));
  end if;
  v_dia := (v_l.data at time zone 'America/Sao_Paulo')::date;
  if v_l.tipo <> 'gasto' or v_dia > privado.hoje()
     or not exists (select 1 from public.ciclos where id = v_l.ciclo_id and dono = v_eu and encerrado_em is null)
     -- O gatilho do Pessoal impede que o id esteja nos dois lugares; se estivesse, o erro da tabela diria onde.
     or exists (select 1 from public.casa_lancamentos where id = p_id) or exists (select 1 from public.casa_resolver where id = p_id) then
    return jsonb_build_object('situacao', 'nao_pode');
  end if;
  if v_l.valor_centavos > 99999999 then return jsonb_build_object('situacao', 'valor_alto'); end if;
  select * into v_mes from public.casa_meses where casa_id = v_casa and v_dia between inicio and fim;
  if v_mes.id is null then return jsonb_build_object('situacao', 'antes_do_inicio'); end if;
  if v_mes.estado <> 'aberto' then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  -- Se já esteve na Casa, a versão continua de onde parou: uma tela antiga não acerta a nova.
  select versao into v_versao from public.casa_apagados where id = p_id and motivo = 'virou_meu';
  delete from public.lancamentos where id = p_id and dono = v_eu;
  delete from public.casa_apagados where id = p_id and casa_id = v_casa and motivo = 'virou_meu';
  -- Categoria vazia ou longa demais para a Casa entra como "outros": senão, nenhuma edição passaria depois.
  insert into public.casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, descricao, data, pago_por, criado_por, origem, versao)
    values (p_id, v_casa, v_mes.id, v_l.valor_centavos,
            case when btrim(v_l.categoria) <> '' and length(v_l.categoria) <= 60 then v_l.categoria else 'outros' end,
            left(v_l.descricao, 200), v_l.data, v_eu, v_eu, case v_l.origem when 'ia' then 'ia' else 'tela' end, coalesce(v_versao, 0) + 1);
  insert into public.casa_pedidos (pessoa, id, casa_id, lancamento) values (v_eu, p_pedido, v_casa, p_id);
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'movido');
end $$;

create function casa_mover_para_meu(p_id uuid, p_versao int, p_ciclo uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_eu uuid := auth.uid(); v_l public.casa_lancamentos;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  perform privado.travar_id(p_id);
  select * into v_l from public.casa_lancamentos where id = p_id and casa_id = v_casa for update;
  if v_l.id is null then
    return jsonb_build_object('situacao', case when exists (select 1 from public.lancamentos where id = p_id and dono = v_eu) then 'movido' else 'sumiu' end);
  end if;
  if v_l.pago_por <> v_eu then return jsonb_build_object('situacao', 'nao_pagou'); end if;
  if v_l.ocorrencia_id is not null then return jsonb_build_object('situacao', 'e_conta'); end if;
  if exists (select 1 from public.casa_meses where id = v_l.mes_id and estado <> 'aberto') then return jsonb_build_object('situacao', 'mes_fechado'); end if;
  if v_l.versao is distinct from p_versao then return jsonb_build_object('situacao', 'mudou', 'atual', to_jsonb(v_l)); end if;
  perform 1 from public.ciclos where id = p_ciclo and dono = v_eu and encerrado_em is null for share;
  if not found then return jsonb_build_object('situacao', 'sem_ciclo'); end if;
  delete from public.casa_lancamentos where id = p_id and casa_id = v_casa;
  perform privado.guardar_apagado(p_id, v_casa, 'virou_meu', v_l.versao);
  insert into public.lancamentos (id, dono, ciclo_id, tipo, valor_centavos, categoria, descricao, data, origem)
    values (p_id, v_eu, p_ciclo, 'gasto', v_l.valor_centavos, v_l.categoria, v_l.descricao, v_l.data, v_l.origem);
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'movido');
end $$;

-- Dos ids do aparelho, os que são ou foram da própria casa: não entram de novo no Pessoal ao recuperar uma cópia. De uma casa de que a
-- pessoa já saiu, só os que ela mesma pôs lá: continuam contando ali, e a resposta não diz nada que ela não saiba.
create function casa_quais(p_ids uuid[]) returns uuid[] language plpgsql stable security definer set search_path = '' as $$
declare v_casa uuid; v_eu uuid := auth.uid();
begin
  if not privado.autorizado() then raise exception 'sem acesso' using errcode = '42501'; end if;
  v_casa := privado.minha_casa();
  return array(select distinct i from unnest(p_ids) i
    where exists (select 1 from public.casa_lancamentos where id = i and (casa_id = v_casa or criado_por = v_eu))
       or exists (select 1 from public.casa_resolver where id = i and (casa_id = v_casa or criado_por = v_eu))
       or exists (select 1 from public.casa_apagados a where id = i and privado.fora_do_alcance(motivo, por, v_eu)
         and (casa_id = v_casa or exists (select 1 from public.casa_pedidos p where p.pessoa = v_eu and p.lancamento = i and p.casa_id = a.casa_id))));
end $$;

create function casa_fechar(p_mes uuid, p_versao int, p_pago_1 bigint, p_pago_2 bigint, p_escolha text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_casa uuid := privado.exigir_casa(); v_c public.casas; v_mes public.casa_meses; v_1 public.casa_membros; v_2 public.casa_membros;
  v_p1 bigint; v_p2 bigint; v_transf bigint; v_falta bigint; v_anterior boolean;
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

-- `p_id` nasce no aparelho, a cada toque; `p_falta` é a que a pessoa viu; `p_valor`, o que foi mesmo transferido, de
-- quem devia. Diferente da falta, o mês continua fechado com o resto: a mais, o resto é da outra pessoa para esta.
create function casa_pagar(p_mes uuid, p_versao int, p_id uuid, p_falta bigint, p_valor bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_mes public.casa_meses; v_falta bigint;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if (p_id is not null and p_valor between 1 and 99999999) is not true then raise exception 'valor invalido' using errcode = '23514'; end if;
  perform privado.travar_id(p_id);
  select * into v_mes from public.casa_meses where id = p_mes and casa_id = v_casa for update;
  if v_mes.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  if v_mes.estado = 'aberto' then return jsonb_build_object('situacao', 'nao_fechado'); end if;
  if v_mes.estado = 'pago' then return jsonb_build_object('situacao', 'ja_pago'); end if;
  v_falta := privado.falta_do_mes(p_mes);
  -- Este pagamento já está no mês: é um reenvio.
  if exists (select 1 from public.casa_transferencias where id = p_id and mes_id = p_mes and casa_id = v_casa) then
    return jsonb_build_object('situacao', 'registrado', 'versao', v_mes.versao, 'falta', v_falta);
  end if;
  -- Id de um pagamento desfeito, ou de outro mês da casa: também é um reenvio, e não paga outra vez.
  if (v_mes.versao, v_falta) is distinct from (p_versao, p_falta)
     or exists (select 1 from public.casa_transferencias where id = p_id and casa_id = v_casa)
     or exists (select 1 from public.casa_apagados where id = p_id and casa_id = v_casa and motivo = 'pagamento') then
    return jsonb_build_object('situacao', 'mudou', 'versao', v_mes.versao, 'falta', v_falta);
  end if;
  if privado.id_em_uso(p_id) then return jsonb_build_object('situacao', 'id_em_uso'); end if;
  insert into public.casa_transferencias (id, casa_id, mes_id, de, para, valor_centavos, marcado_por, em)
    values (p_id, v_casa, p_mes, case when v_falta > 0 then v_mes.pessoa_1 else v_mes.pessoa_2 end,
      case when v_falta > 0 then v_mes.pessoa_2 else v_mes.pessoa_1 end, p_valor, auth.uid(), clock_timestamp());
  v_falta := privado.falta_do_mes(p_mes);
  if v_falta <> 0 then
    update public.casa_meses set versao = versao + 1 where id = p_mes and casa_id = v_casa;
    perform privado.sinalizar(v_casa);
    return jsonb_build_object('situacao', 'registrado', 'versao', v_mes.versao + 1, 'falta', v_falta);
  end if;
  update public.casa_meses set estado = 'pago', pago_por = auth.uid(), pago_em = now(), versao = versao + 1 where id = p_mes and casa_id = v_casa;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'pago');
end $$;

create function casa_reabrir(p_mes uuid, p_versao int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_mes public.casa_meses;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  select * into v_mes from public.casa_meses where id = p_mes and casa_id = v_casa for update;
  if v_mes.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  if v_mes.estado = 'aberto' then return jsonb_build_object('situacao', 'ja_aberto'); end if;
  if v_mes.versao is distinct from p_versao then return jsonb_build_object('situacao', 'mudou', 'versao', v_mes.versao, 'estado', v_mes.estado); end if;
  perform privado.reabrir_mes(p_mes);
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'reaberto');
end $$;

-- "O pagamento não aconteceu": tira do mês fechado ou pago aquela transferência, mesmo que não seja a última, e
-- refaz a falta e o estado. A que já não existe responde `nao_pago`, antes da versão: é a repetição normal.
create function casa_desfazer_pagamento(p_mes uuid, p_versao int, p_pagamento uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_mes public.casa_meses; v_falta bigint; v_estado text;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  perform privado.travar_id(p_pagamento);
  select * into v_mes from public.casa_meses where id = p_mes and casa_id = v_casa for update;
  if v_mes.id is null then return jsonb_build_object('situacao', 'sumiu'); end if;
  if not exists (select 1 from public.casa_transferencias where id = p_pagamento and mes_id = p_mes and casa_id = v_casa) then
    return jsonb_build_object('situacao', 'nao_pago');
  end if;
  if v_mes.estado = 'aberto' then return jsonb_build_object('situacao', 'nao_fechado'); end if;
  if v_mes.versao is distinct from p_versao then
    return jsonb_build_object('situacao', 'mudou', 'versao', v_mes.versao, 'estado', v_mes.estado, 'falta', privado.falta_do_mes(p_mes));
  end if;
  delete from public.casa_transferencias where id = p_pagamento and casa_id = v_casa;
  perform privado.guardar_apagado(p_pagamento, v_casa, 'pagamento'); -- um reenvio atrasado não paga de novo
  v_falta := privado.falta_do_mes(p_mes);
  v_estado := case when v_falta = 0 then 'pago' else 'fechado' end;
  update public.casa_meses set estado = v_estado, pago_por = null, pago_em = null, versao = versao + 1 where id = p_mes and casa_id = v_casa;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'desfeito', 'estado', v_estado, 'falta', v_falta);
end $$;

-- Leitura: roda como quem chama, e o acesso por linha das tabelas decide o que vem. Fora da lista ou sem casa,
-- `casa` é null e as listas são vazias. O corpo `begin atomic` resolve os nomes agora: quem chama não precisa de
-- acesso ao esquema `privado`. `contas` e `ocorrencias` são preenchidas na 0005.
create function casa_ler() returns jsonb language sql stable security invoker set search_path = ''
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
    'contas', '[]'::jsonb, 'ocorrencias', '[]'::jsonb,
    'lancamentos', (select coalesce(jsonb_agg(to_jsonb(l) order by l.data, l.id), '[]') from public.casa_lancamentos l
      where l.mes_id in (select id from visiveis)),
    'transferencias', (select coalesce(jsonb_agg(to_jsonb(t) order by t.em, t.id), '[]') from public.casa_transferencias t),
    'resolver', (select coalesce(jsonb_agg(to_jsonb(r) order by r.chegou_em, r.id), '[]') from public.casa_resolver r));
end;
create function casa_ler_mes(p_mes uuid) returns jsonb language sql stable security invoker set search_path = ''
begin atomic
  select jsonb_build_object(
    'lancamentos', (select coalesce(jsonb_agg(to_jsonb(l) order by l.data, l.id), '[]') from public.casa_lancamentos l where l.mes_id = p_mes),
    'ocorrencias', '[]'::jsonb,
    'transferencias', (select coalesce(jsonb_agg(to_jsonb(t) order by t.em, t.id), '[]') from public.casa_transferencias t where t.mes_id = p_mes));
end;

-- Funções da 0003 refeitas, agora que há meses e lançamentos. O que não está comentado é igual ao de lá.

-- Apagados, sinais, convites e meses vazios não contam.
create or replace function privado.dados_da_casa(p_casa uuid) returns integer language sql stable security definer set search_path = '' as $$
  select ((select count(*) from public.casa_lancamentos where casa_id = p_casa) + (select count(*) from public.casa_resolver where casa_id = p_casa))::int
$$;

create or replace function casa_criar(p_id uuid, p_nome text, p_foto text, p_dia_inicio int, p_dia_acerto int, p_meta int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_id; v_nome text;
begin
  if not privado.autorizado() then raise exception 'sem acesso' using errcode = '42501'; end if;
  perform privado.travar_pessoa();
  if privado.minha_casa() is not null then return jsonb_build_object('situacao', 'ja_tem'); end if;
  perform privado.conferir_ajustes(p_dia_inicio, p_dia_acerto, p_meta);
  v_nome := privado.nome_valido(p_nome);
  insert into public.casas (id, dia_inicio, dia_acerto, meta_centavos)
    values (v_id, p_dia_inicio, p_dia_acerto, p_meta) on conflict (id) do nothing;
  if not found then -- id de outra casa: segue com um novo. A resposta é a mesma, mas quem chamou vê, ao ler a casa, que o id é outro
    v_id := gen_random_uuid();
    insert into public.casas (id, dia_inicio, dia_acerto, meta_centavos) values (v_id, p_dia_inicio, p_dia_acerto, p_meta);
  end if;
  insert into public.casa_membros (casa_id, pessoa, posicao, nome, foto_url) values (v_id, auth.uid(), 1, v_nome, privado.foto_valida(p_foto));
  perform privado.criar_meses(v_id); -- o mês de hoje; antes do sinal, que começa em zero
  insert into public.casa_sinais (casa_id) values (v_id);
  return jsonb_build_object('situacao', 'criada');
end $$;

create or replace function casa_ver_convite(p_codigo text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_m public.casa_membros;
begin
  if not privado.autorizado() then raise exception 'sem acesso' using errcode = '42501'; end if;
  -- Quem já entrou por este link e não recebeu a resposta: saber disso não pode exigir pedir para entrar de novo.
  if exists (select 1 from public.casa_convites where codigo_sha256 = sha256(convert_to(coalesce(p_codigo, ''), 'UTF8'))
      and usado_por = auth.uid() and casa_id = privado.minha_casa()) then
    return jsonb_build_object('situacao', 'aceito');
  end if;
  select m.* into v_m
    from public.casa_convites c
    join public.casa_membros m on m.casa_id = c.casa_id and m.pessoa = c.criado_por and m.saiu_em is null
    where c.codigo_sha256 = sha256(convert_to(coalesce(p_codigo, ''), 'UTF8'))
      and c.usado_em is null and c.cancelado_em is null and c.vence_em > now()
      and c.casa_id is distinct from privado.minha_casa()
      and privado.pessoa_autorizada(c.criado_por);
  if v_m.casa_id is null then return jsonb_build_object('situacao', 'invalido'); end if;
  return jsonb_build_object('situacao', 'valido', 'nome', v_m.nome, 'foto_url', v_m.foto_url,
    'tem_lancamentos', privado.dados_da_casa(v_m.casa_id) > 0,
    -- terminou e ainda pode ser dividido
    'tem_mes_anterior', exists (select 1 from public.casa_meses where casa_id = v_m.casa_id and estado = 'aberto' and fim < privado.hoje()));
end $$;

-- Com a versão que a pessoa viu. A assinatura muda, e a antiga sai: com as duas, a API ainda aceitaria a sem versão.
drop function casa_ajustar(jsonb);
create function casa_ajustar(p_mudancas jsonb, p_versao int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_c public.casas; v_inicio int; v_acerto int; v_meta int;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if jsonb_typeof(p_mudancas) is distinct from 'object' then raise exception 'valor invalido' using errcode = '22023'; end if;
  select * into v_c from public.casas where id = v_casa;
  v_inicio := case when p_mudancas ? 'dia_inicio' then (p_mudancas ->> 'dia_inicio')::int else v_c.dia_inicio end;
  v_acerto := case when p_mudancas ? 'dia_acerto' then (p_mudancas ->> 'dia_acerto')::int else v_c.dia_acerto end;
  v_meta := case when p_mudancas ? 'meta_centavos' then (p_mudancas ->> 'meta_centavos')::int else v_c.meta_centavos end;
  perform privado.conferir_ajustes(v_inicio, v_acerto, v_meta);
  if (v_c.dia_inicio, v_c.dia_acerto, v_c.meta_centavos) is not distinct from (v_inicio, v_acerto, v_meta) then
    return jsonb_build_object('situacao', 'salvo'); -- já está assim: a repetição normal
  end if;
  if v_c.versao is distinct from p_versao then return jsonb_build_object('situacao', 'mudou', 'atual', to_jsonb(v_c)); end if;
  perform privado.criar_meses(v_casa); -- os que faltam, com o dia e a meta antigos
  update public.casas set alterada_por = auth.uid(), dia_inicio = v_inicio, dia_acerto = v_acerto, meta_centavos = v_meta, versao = versao + 1 where id = v_casa;
  -- A meta vale já no mês de hoje; o dia de início, só do próximo em diante.
  update public.casa_meses set meta_centavos = v_meta
    where casa_id = v_casa and estado = 'aberto' and privado.hoje() between inicio and fim;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'salvo');
end $$;

alter table casa_meses enable row level security;
alter table casa_lancamentos enable row level security;
alter table casa_transferencias enable row level security;
alter table casa_resolver enable row level security;
-- Sem política: só as funções as usam.
alter table casa_apagados enable row level security;
alter table casa_pedidos enable row level security;

create policy casa_meses_da_casa on casa_meses for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
create policy casa_lancamentos_da_casa on casa_lancamentos for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
create policy casa_transferencias_da_casa on casa_transferencias for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
create policy casa_resolver_da_casa on casa_resolver for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));

revoke all on casa_meses, casa_lancamentos, casa_transferencias, casa_resolver, casa_apagados, casa_pedidos from anon, authenticated;
grant select on casa_meses, casa_lancamentos, casa_transferencias, casa_resolver to authenticated;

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
