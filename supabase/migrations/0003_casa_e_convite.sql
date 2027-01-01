-- Área Casa: a casa, as duas pessoas dela e o convite. Só acrescenta: nenhuma tabela
-- nem política do Pessoal muda, e o app anterior continua funcionando.
-- Quem é da casa lê as tabelas; gravar, só pelas funções `casa_*`. Elas não passam pelo
-- acesso por linha, então cada uma confere quem chamou e filtra pela casa dessa pessoa.

create table casas (
  id uuid primary key,
  dia_inicio smallint not null default 1 check (dia_inicio between 1 and 28),
  dia_acerto smallint not null default 10 check (dia_acerto between 1 and 28),
  meta_centavos integer check (meta_centavos > 0),
  planejado_categorias jsonb not null default '{}' check (jsonb_typeof(planejado_categorias) = 'object'),
  grupos_categorias jsonb not null default '{}' check (jsonb_typeof(grupos_categorias) = 'object'),
  alterada_por uuid, -- quem mudou os ajustes por último
  criado_em timestamptz not null default now()
);
-- Nome e foto são cópias: `perfis` é privado. E-mail nunca é copiado.
create table casa_membros (
  casa_id uuid not null references casas on delete cascade,
  pessoa uuid not null references auth.users on delete restrict,
  posicao smallint not null check (posicao in (1, 2)),
  nome text check (length(nome) <= 60),
  foto_url text check (length(foto_url) <= 500 and foto_url ~ '^https://\S+$'),
  entrou_em timestamptz not null default now(),
  saiu_em timestamptz, -- sempre nulo nesta etapa; quem sair continua como pagador do que já houve
  primary key (casa_id, pessoa)
);
create unique index casa_membros_uma_casa on casa_membros (pessoa) where saiu_em is null;
create unique index casa_membros_duas_pessoas on casa_membros (casa_id, posicao) where saiu_em is null;
-- O código do convite não é guardado, só o SHA-256 dele. O `id` nasce no aparelho, a cada toque em "Criar link", e
-- não abre nada: serve para um pedido repetido ou atrasado não criar, trocar nem cancelar um link mais novo.
create table casa_convites (
  codigo_sha256 bytea primary key,
  id uuid not null unique,
  casa_id uuid not null references casas on delete cascade,
  criado_por uuid not null,
  vence_em timestamptz not null default now() + interval '7 days',
  usado_em timestamptz, usado_por uuid, cancelado_em timestamptz
);
-- O que o tempo real transmite: só "a casa mudou".
create table casa_sinais (casa_id uuid primary key references casas on delete cascade, versao bigint not null default 0);

create function privado.hoje() returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;
create function privado.minha_casa() returns uuid language sql stable security definer set search_path = '' as $$
  select casa_id from public.casa_membros where pessoa = auth.uid() and saiu_em is null
$$;
-- Ordem das travas, igual em toda função: pessoa (só ao criar ou aceitar), casa (duas, por id), convite.
-- A da pessoa impede que dois aparelhos dela criem ou aceitem casas ao mesmo tempo.
create function privado.travar_pessoa() returns void language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('casa:' || auth.uid()::text, 0))
$$;
-- Sem autorização: erro. Autorizado e sem casa: null, e quem chamou responde `sem_casa`.
create function privado.exigir_casa() returns uuid language plpgsql security definer set search_path = '' as $$
declare v_casa uuid;
begin
  if not privado.autorizado() then raise exception 'sem acesso' using errcode = '42501'; end if;
  loop
    v_casa := privado.minha_casa();
    perform 1 from public.casas where id = v_casa for update;
    -- Se a pessoa trocou de casa durante a espera, trava a nova: a devolvida está sempre travada.
    exit when v_casa is not distinct from privado.minha_casa();
  end loop;
  return v_casa;
end $$;
create function privado.sinalizar(p_casa uuid) returns void language sql security definer set search_path = '' as $$
  update public.casa_sinais set versao = versao + 1 where casa_id = p_casa
$$;
-- Refeita na 0004 e na 0005, quando há o que contar.
create function privado.dados_da_casa(p_casa uuid) returns integer language sql stable security definer set search_path = '' as $$
  select 0
$$;
create function privado.contas_da_casa(p_casa uuid) returns integer language sql stable security definer set search_path = '' as $$
  select 0
$$;
-- Confere antes de gravar: o erro da própria tabela traria a linha inteira da casa.
create function privado.conferir_ajustes(p_dia_inicio int, p_dia_acerto int, p_meta int) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if (p_dia_inicio between 1 and 28 and p_dia_acerto between 1 and 28 and coalesce(p_meta, 1) > 0) is not true then
    raise exception 'valor invalido' using errcode = '23514';
  end if;
end $$;

-- Nome e foto vêm do aparelho e aparecem para a outra pessoa. Nome longo demais é recusado; foto longa
-- demais ou que não seja https fica vazia, para não impedir ninguém de entrar.
create function privado.nome_valido(p_nome text) returns text language plpgsql immutable set search_path = '' as $$
begin
  if length(p_nome) > 60 then raise exception 'valor invalido' using errcode = '23514'; end if;
  return p_nome;
end $$;
create function privado.foto_valida(p_foto text) returns text language sql immutable set search_path = '' as $$
  select case when length(p_foto) <= 500 and p_foto ~ '^https://\S+$' then p_foto end
$$;
-- O mesmo que `autorizado()`, para quem não é quem está chamando: aqui o e-mail vem da conta.
create function privado.pessoa_autorizada(p_pessoa uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u join privado.emails_autorizados e on e.email = lower(u.email) where u.id = p_pessoa)
$$;

create function casa_criar(p_id uuid, p_nome text, p_foto text, p_dia_inicio int, p_dia_acerto int, p_meta int) returns jsonb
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
  insert into public.casa_sinais (casa_id) values (v_id);
  return jsonb_build_object('situacao', 'criada');
end $$;

-- `p_atual` é o convite aberto que a pessoa via, ou nulo: só esse é trocado. Um pedido que chega depois de outro link
-- ter sido criado responde `mudou`. Repetido, `ja_criado`: o código só sai uma vez, e quem o perdeu cria outro.
create function casa_convidar(p_id uuid, p_atual uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_c public.casa_convites; v_codigo text; v_vence timestamptz;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if p_id is null then raise exception 'valor invalido' using errcode = '23514'; end if;
  if (select count(*) from public.casa_membros where casa_id = v_casa and saiu_em is null) > 1 then
    return jsonb_build_object('situacao', 'cheia');
  end if;
  if exists (select 1 from public.casa_convites where id = p_id and casa_id = v_casa) then
    return jsonb_build_object('situacao', 'ja_criado');
  end if;
  select * into v_c from public.casa_convites
    where casa_id = v_casa and usado_em is null and cancelado_em is null and vence_em > now();
  if v_c.id is not null and v_c.id is distinct from p_atual then
    return jsonb_build_object('situacao', 'mudou', 'atual', jsonb_build_object('id', v_c.id, 'criado_por', v_c.criado_por, 'vence_em', v_c.vence_em));
  end if;
  -- 64 dígitos hexadecimais, 244 bits sorteados. Sai daqui uma vez só.
  v_codigo := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.casa_convites (codigo_sha256, id, casa_id, criado_por)
    values (sha256(convert_to(v_codigo, 'UTF8')), p_id, v_casa, auth.uid()) on conflict (id) do nothing returning vence_em into v_vence;
  if v_vence is null then return jsonb_build_object('situacao', 'id_em_uso'); end if; -- de outra casa: não diz de qual
  update public.casa_convites set cancelado_em = now()
    where casa_id = v_casa and id <> p_id and usado_em is null and cancelado_em is null;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'criado', 'codigo', v_codigo, 'vence_em', v_vence);
end $$;

-- Só o convite que a pessoa via. Repetir, ou cancelar um que outro já substituiu: `cancelado`, sem tocar no novo.
create function casa_cancelar_convite(p_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_c public.casa_convites;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  select * into v_c from public.casa_convites where id = p_id and casa_id = v_casa;
  if v_c.cancelado_em is not null then return jsonb_build_object('situacao', 'cancelado'); end if;
  -- De outra casa, inexistente, já usado ou vencido.
  if v_c.id is null or v_c.usado_em is not null or v_c.vence_em <= now() then return jsonb_build_object('situacao', 'nao_havia'); end if;
  update public.casa_convites set cancelado_em = now() where id = p_id and casa_id = v_casa;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'cancelado');
end $$;

-- Errado, usado por outra pessoa, cancelado, vencido e o da própria casa: a mesma resposta, como em `casa_aceitar`.
-- `tem_lancamentos` e `tem_mes_anterior` passam a contar na 0004.
create function casa_ver_convite(p_codigo text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
    'tem_lancamentos', false, 'tem_mes_anterior', false);
end $$;

-- A casa da pessoa só é trocada sem perguntar quando não há nada nela: nem lançamento, conta, meta, dia escolhido ou planejado, nem algo
-- que o aparelho ainda não enviou (`p_na_fila`). Senão, a resposta diz o que há.
create function casa_aceitar(p_codigo text, p_nome text, p_foto text, p_apagar_minha boolean default false, p_na_fila int default 0) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hash bytea := sha256(convert_to(coalesce(p_codigo, ''), 'UTF8'));
  v_eu uuid := auth.uid();
  v_minha uuid; v_casa uuid; v_c public.casa_convites; v_m public.casas; v_planejado boolean; v_dados integer; v_nome text;
begin
  if not privado.autorizado() then raise exception 'sem acesso' using errcode = '42501'; end if;
  v_nome := privado.nome_valido(p_nome);
  perform privado.travar_pessoa();
  select casa_id into v_casa from public.casa_convites where codigo_sha256 = v_hash;
  if v_casa is null then return jsonb_build_object('situacao', 'invalido'); end if;
  -- As duas casas na mesma ordem para todos: dois convites cruzados esperam, em vez de travar um ao outro.
  v_minha := privado.minha_casa();
  perform 1 from public.casas where id in (v_casa, v_minha) order by id for update;
  v_minha := privado.minha_casa(); -- de novo, já com as travas
  select * into v_c from public.casa_convites where codigo_sha256 = v_hash for update;
  -- Durante a espera, a casa do convite pode ter sido apagada por quem estava sozinho nela.
  if v_c.codigo_sha256 is null then return jsonb_build_object('situacao', 'invalido'); end if;
  if v_c.usado_por = v_eu and v_minha = v_casa then return jsonb_build_object('situacao', 'aceito'); end if; -- resposta perdida
  if v_c.usado_em is not null or v_c.cancelado_em is not null or v_c.vence_em <= now() or v_minha = v_casa
     -- o convite vale enquanto quem convidou estiver na casa (quem saiu não volta pelo próprio link) e autorizado
     or not privado.pessoa_autorizada(v_c.criado_por)
     or not exists (select 1 from public.casa_membros where casa_id = v_casa and pessoa = v_c.criado_por and saiu_em is null) then
    return jsonb_build_object('situacao', 'invalido');
  end if;
  if (select count(*) from public.casa_membros where casa_id = v_casa and saiu_em is null) > 1 then
    return jsonb_build_object('situacao', 'cheia');
  end if;
  if v_minha is not null then
    if (select count(*) from public.casa_membros where casa_id = v_minha) > 1 then
      return jsonb_build_object('situacao', 'tem_casa_com_outra_pessoa');
    end if;
    v_dados := privado.dados_da_casa(v_minha);
    select * into v_m from public.casas where id = v_minha;
    v_planejado := v_m.planejado_categorias <> '{}' or v_m.grupos_categorias <> '{}';
    if p_apagar_minha is not true -- nulo também não apaga
       and (v_dados > 0 or v_m.meta_centavos is not null or (v_m.dia_inicio, v_m.dia_acerto) <> (1, 10) or v_planejado or p_na_fila > 0) then
      return jsonb_build_object('situacao', 'tem_casa_com_dados', 'itens', v_dados, 'contas', privado.contas_da_casa(v_minha),
        'meta_centavos', v_m.meta_centavos, 'dias', (v_m.dia_inicio, v_m.dia_acerto) <> (1, 10), 'planejado', v_planejado, 'na_fila', greatest(coalesce(p_na_fila, 0), 0));
    end if;
    delete from public.casas where id = v_minha;
  end if;
  insert into public.casa_membros (casa_id, pessoa, posicao, nome, foto_url)
    select v_casa, v_eu, case when exists (select 1 from public.casa_membros where casa_id = v_casa and posicao = 1 and saiu_em is null) then 2 else 1 end, v_nome, privado.foto_valida(p_foto)
    on conflict (casa_id, pessoa) do update set saiu_em = null, entrou_em = now(), posicao = excluded.posicao, nome = excluded.nome, foto_url = excluded.foto_url;
  update public.casa_convites set usado_em = now(), usado_por = v_eu where codigo_sha256 = v_hash;
  perform privado.sinalizar(v_casa);
  return jsonb_build_object('situacao', 'aceito');
end $$;

-- Só as chaves enviadas mudam. `meta_centavos` nula tira a meta; chave desconhecida é ignorada.
create function casa_ajustar(p_mudancas jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_c public.casas; v_inicio int; v_acerto int; v_meta int;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  if jsonb_typeof(p_mudancas) is distinct from 'object' then raise exception 'valor invalido' using errcode = '22023'; end if;
  select * into v_c from public.casas where id = v_casa;
  v_inicio := case when p_mudancas ? 'dia_inicio' then (p_mudancas ->> 'dia_inicio')::int else v_c.dia_inicio end;
  v_acerto := case when p_mudancas ? 'dia_acerto' then (p_mudancas ->> 'dia_acerto')::int else v_c.dia_acerto end;
  v_meta := case when p_mudancas ? 'meta_centavos' then (p_mudancas ->> 'meta_centavos')::int else v_c.meta_centavos end;
  perform privado.conferir_ajustes(v_inicio, v_acerto, v_meta);
  update public.casas set alterada_por = auth.uid(), dia_inicio = v_inicio, dia_acerto = v_acerto, meta_centavos = v_meta
    where id = v_casa and (dia_inicio, dia_acerto, meta_centavos) is distinct from (v_inicio, v_acerto, v_meta);
  if found then perform privado.sinalizar(v_casa); end if;
  return jsonb_build_object('situacao', 'salvo');
end $$;

create function casa_me_atualizar(p_nome text, p_foto text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_casa uuid := privado.exigir_casa(); v_nome text; v_foto text;
begin
  if v_casa is null then return jsonb_build_object('situacao', 'sem_casa'); end if;
  v_nome := privado.nome_valido(p_nome);
  v_foto := privado.foto_valida(p_foto);
  update public.casa_membros set nome = v_nome, foto_url = v_foto
    where casa_id = v_casa and pessoa = auth.uid() and (nome, foto_url) is distinct from (v_nome, v_foto);
  if found then perform privado.sinalizar(v_casa); end if;
  return jsonb_build_object('situacao', 'salvo');
end $$;

alter table casas enable row level security;
alter table casa_membros enable row level security;
alter table casa_convites enable row level security;
alter table casa_sinais enable row level security;

create policy casas_da_casa on casas for select to authenticated
  using (privado.autorizado() and id = (select privado.minha_casa()));
create policy casa_membros_da_casa on casa_membros for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
create policy casa_convites_da_casa on casa_convites for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));
create policy casa_sinais_da_casa on casa_sinais for select to authenticated
  using (privado.autorizado() and casa_id = (select privado.minha_casa()));

-- O Supabase libera tabelas novas para anon e authenticated: revoga, e concede só a leitura.
revoke all on casas, casa_membros, casa_convites, casa_sinais from anon, authenticated;
grant select on casas, casa_membros, casa_sinais to authenticated;
-- Sem o código nem quem usou: `select *` nesta tabela é negado.
grant select (id, casa_id, criado_por, vence_em, usado_em, cancelado_em) on casa_convites to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.casa_sinais;
  end if;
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
