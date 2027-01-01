// Quem lê e quem grava na Casa, e a certeza de que o Pessoal de um continua fora do alcance do outro.
// As conferências por catálogo percorrem tudo o que se chama `casa*`: valem para as próximas migrações.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { criarBanco } from './pg.mjs';

const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
const [A, B, C, D, E] = ['a', 'b', 'c', 'd', 'e'].map(pessoa); // D fora da lista; E autorizada e sem casa
const ANON = { uid: null, email: null };
const CASA_1 = '10000000-0000-4000-8000-000000000001';
const CASA_2 = '10000000-0000-4000-8000-000000000002';
const LIVRE = '10000000-0000-4000-8000-000000000009';
const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SEM_PERMISSAO = { code: '42501', message: /permission denied/ };
const SEM_ACESSO = { code: '42501', message: 'sem acesso' };

// O que a casa 1 tem, preenchido na preparação; e os mesmos campos com ids que não existem.
const DA_CASA_1 = { casa: CASA_1, lancamento: id(1), espera: id(2), pagamento: id(3), convite: id(6), conta: id(7) };
const DE_NINGUEM = { casa: id(90), lancamento: id(91), espera: id(92), pagamento: id(93), mes: id(94), aberto: id(95), convite: id(96), conta: id(97), ocorrencia: id(98) };

// Uma chamada válida de cada função. Função nova sem linha aqui faz o teste falhar.
const chamadas = ids => ({
  casa_criar: ["select casa_criar($1, 'x', null, 5, 6, 700) r", [LIVRE]],
  casa_convidar: ['select casa_convidar($1, $1) r', [ids.convite]],
  casa_cancelar_convite: ['select casa_cancelar_convite($1) r', [ids.convite]],
  casa_ver_convite: ["select casa_ver_convite('x') r"],
  casa_aceitar: ["select casa_aceitar('x', 'x', null, true) r"],
  casa_ajustar: [`select casa_ajustar('{"dia_inicio": 7}', 1) r`],
  casa_me_atualizar: ["select casa_me_atualizar('x', 'x') r"],
  casa_abrir: ['select casa_abrir() r'],
  casa_lancar: ["select casa_lancar($1, $2, 1, 'x', '', now(), $3) r", [ids.casa, ids.lancamento, A.uid]],
  casa_editar: ["select casa_editar($1, 1, 1, 'x', '', now(), $2) r", [ids.lancamento, A.uid]],
  casa_apagar: ['select casa_apagar($1, 1) r', [ids.lancamento]],
  casa_resolver_item: ["select casa_resolver_item($1, 'descartar') r", [ids.espera]],
  casa_mover_para_casa: ["select casa_mover_para_casa($1, $1, 1, 'x', '', now()) r", [ids.lancamento]],
  casa_mover_para_meu: ['select casa_mover_para_meu($1, 1, $2) r', [ids.lancamento, C.uid]],
  casa_quais: ['select casa_quais($1) r', [[ids.lancamento, ids.espera]]],
  casa_fechar: ['select casa_fechar($1, 1, 0, 0) r', [ids.aberto]],
  casa_pagar: ['select casa_pagar($1, 1, $2, 1, 1) r', [ids.mes, ids.pagamento]],
  casa_planejar: [`select casa_planejar('{"mercado": 90000}', '{"pets": "desejos"}') r`],
  casa_reabrir: ['select casa_reabrir($1, 1) r', [ids.mes]],
  casa_desfazer_pagamento: ['select casa_desfazer_pagamento($1, 1, $2) r', [ids.mes, ids.pagamento]],
  casa_conta_criar: [`select casa_conta_criar($1, $2, jsonb_build_object('descricao', 'x', 'categoria', 'x', 'dia', 1, 'valor_centavos', 1, 'primeira_competencia', '2020-01', 'quem_paga', auth.uid())) r`, [ids.casa, ids.conta]],
  casa_conta_mudar: [`select casa_conta_mudar($1, 1, 1, 'proximos', '{"valor_centavos": 7}') r`, [ids.ocorrencia]],
  casa_conta_encerrar: ["select casa_conta_encerrar($1, 1, 1, 'proximos') r", [ids.ocorrencia]],
  casa_preencher: ['select casa_preencher($1, 1, 7, auth.uid(), null) r', [ids.ocorrencia]],
  casa_ler: ['select casa_ler() r'],
  casa_ler_mes: ['select casa_ler_mes($1) r', [ids.mes]],
});
let CHAMADAS;
const SEM_PRECISAR_DE_CASA = { casa_criar: 'criada', casa_ver_convite: 'invalido', casa_aceitar: 'invalido' };
// Rodam como quem chama: fora da lista e sem casa não há erro, e não vem nada.
const NADA_DO_MES = { lancamentos: [], ocorrencias: [], transferencias: [] };
const NADA = { ...NADA_DO_MES, versao: null, casa: null, convite: null, membros: [], meses: [], contas: [], resolver: [] };
const LEITURAS = { casa_ler: NADA, casa_ler_mes: NADA_DO_MES };
const semHora = ({ agora, hoje, ...resto }) => resto;
const conferirLeituras = async quem => {
  for (const [nome, nada] of Object.entries(LEITURAS)) assert.deepEqual(semHora(await chamar(quem, ...CHAMADAS[nome])), nada, nome);
};
const CHAMAM_E_GRAVAM = () => Object.entries(CHAMADAS).filter(([nome]) => !(nome in LEITURAS));

let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
const chamar = async (quem, sql, params) => (await como(quem, sql, params)).rows[0].r;
const tabelasDaCasa = async () => (await admin(
  "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'casa%' order by 1")).map(r => r.relname);
const tabelasQueSeLeem = async () => (await tabelasDaCasa()).filter(t => !['casa_apagados', 'casa_pedidos'].includes(t));
// Tudo o que a Casa guarda, para provar que uma tentativa não mudou nada.
async function retrato(casa) {
  const tudo = {};
  for (const t of await tabelasDaCasa()) {
    tudo[t] = await admin(`select to_jsonb(t) l from ${t} t ${casa ? `where ${t === 'casas' ? 'id' : 'casa_id'} = '${casa}'` : ''} order by 1`);
  }
  return tudo;
}

before(async () => {
  banco = await criarBanco();
  for (const quem of [A, B, C, D, E]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
    if (quem !== D) await banco.admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
    await banco.admin('insert into perfis (id, nome) values ($1, $2)', [quem.uid, 'Pessoal']);
    await banco.admin('insert into ciclos (id, dono, inicio, dias, valor_livre_centavos) values ($1, $1, now(), 30, 100000)', [quem.uid]);
    await banco.admin("insert into lancamentos (id, dono, ciclo_id, tipo, valor_centavos, data) values ($1, $1, $1, 'gasto', 1000, now())", [quem.uid]);
  }
  await chamar(A, "select casa_criar($1, 'Pessoa A', 'https://exemplo.test/a.png', 1, 10, 500000) r", [CASA_1]);
  const { codigo } = await chamar(A, 'select casa_convidar($1, null) r', [DA_CASA_1.convite]);
  assert.equal((await chamar(B, "select casa_aceitar($1, 'Pessoa B', null) r", [codigo])).situacao, 'aceito');
  await chamar(C, "select casa_criar($1, 'Pessoa C', null, 1, 10, null) r", [CASA_2]);
  await chamar(C, 'select casa_convidar(gen_random_uuid(), null) r');

  // A casa 1 com um mês pago, um lançamento à espera, um apagado, um mês aberto e um lançamento nele.
  const hoje = dia => banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`);
  const lancar = (n, dia) => chamar(A, "select casa_lancar($1, $2, 1000, 'mercado', 'da casa 1', $3, $4) r", [CASA_1, id(n), `${dia}T12:00:00-03:00`, A.uid]);
  const [{ inicio, fim, depois }] = await admin('select inicio::text, fim::text, (fim + 1)::text depois from casa_meses where casa_id = $1', [CASA_1]);
  await hoje(fim);
  await lancar(4, inicio);
  await hoje(depois);
  await chamar(A, 'select casa_abrir() r');
  const meses = await admin('select id from casa_meses where casa_id = $1 order by inicio', [CASA_1]);
  [DA_CASA_1.mes, DA_CASA_1.aberto] = meses.map(m => m.id);
  await banco.admin("update casa_membros set entrou_em = '2020-01-01'");
  assert.equal((await chamar(A, 'select casa_fechar($1, 1, 1000, 0) r', [DA_CASA_1.mes])).situacao, 'fechado');
  assert.equal((await chamar(A, 'select casa_pagar($1, 2, $2, -500, 500) r', [DA_CASA_1.mes, DA_CASA_1.pagamento])).situacao, 'pago');
  assert.equal((await lancar(2, inicio)).situacao, 'para_resolver');
  await lancar(5, depois);
  await chamar(B, 'select casa_apagar($1, 1) r', [id(5)]);
  assert.equal((await lancar(1, depois)).situacao, 'lancado');
  // E uma conta variável, sem valor neste mês.
  assert.equal((await chamar(A, 'select casa_conta_criar($1, $2, $3) r', [CASA_1, DA_CASA_1.conta, JSON.stringify({ descricao: 'Luz da casa 1', categoria: 'luz', dia: 15,
    quem_paga: B.uid, primeira_competencia: depois.slice(0, 7), valor_centavos: 20000, variavel: true })])).situacao, 'criada');
  [{ id: DA_CASA_1.ocorrencia }] = await admin('select id from casa_ocorrencias');
  await chamar(C, 'select casa_abrir() r');
  CHAMADAS = chamadas(DA_CASA_1);
});

test('casa_apagados e casa_pedidos não são lidas por ninguém', async () => {
  for (const quem of [A, B, C, D, E, ANON]) {
    for (const tabela of ['casa_apagados', 'casa_pedidos']) await assert.rejects(como(quem, `select id from ${tabela}`), SEM_PERMISSAO);
  }
  assert.equal((await admin('select 1 from casa_apagados')).length, 1);
});

test('as duas pessoas leem a casa, uma à outra e o sinal', async () => {
  for (const quem of [A, B]) {
    assert.deepEqual((await como(quem, 'select id, meta_centavos from casas')).rows, [{ id: CASA_1, meta_centavos: 500000 }]);
    assert.deepEqual((await como(quem, 'select pessoa, posicao, nome from casa_membros order by posicao')).rows,
      [{ pessoa: A.uid, posicao: 1, nome: 'Pessoa A' }, { pessoa: B.uid, posicao: 2, nome: 'Pessoa B' }]);
    assert.deepEqual((await como(quem, 'select casa_id from casa_sinais')).rows, [{ casa_id: CASA_1 }]);
  }
});

test('membro da mesma casa não lê nem muda o Pessoal do outro', async () => {
  const pessoal = () => admin(`select to_jsonb(p) p, to_jsonb(c) c, to_jsonb(l) l
    from perfis p join ciclos c on c.dono = p.id join lancamentos l on l.dono = p.id order by p.id`);
  const antes = await pessoal();
  for (const [eu, outro] of [[B, A], [A, B]]) {
    for (const [tabela, coluna, mudanca] of [['perfis', 'id', "nome = 'x'"], ['ciclos', 'dono', 'dias = 1'], ['lancamentos', 'dono', 'valor_centavos = 1']]) {
      assert.equal((await como(eu, `select * from ${tabela} where ${coluna} = $1`, [outro.uid])).rows.length, 0, tabela);
      assert.equal((await como(eu, `select * from ${tabela}`)).rows.length, 1, tabela);
      assert.equal((await como(eu, `update ${tabela} set ${mudanca} where ${coluna} = $1`, [outro.uid])).affectedRows, 0, tabela);
      assert.equal((await como(eu, `delete from ${tabela} where ${coluna} = $1`, [outro.uid])).affectedRows, 0, tabela);
    }
    await assert.rejects(como(eu, "insert into lancamentos (id, dono, ciclo_id, tipo, valor_centavos, data) values ($1, $2, $2, 'gasto', 1, now())",
      [LIVRE, outro.uid]), /row-level security/);
  }
  assert.deepEqual(await pessoal(), antes);
});

test('C, de outra casa, não vê nada da casa 1; D, fora da lista, e E, sem casa, não veem nada', async () => {
  for (const quem of [D, E]) await conferirLeituras(quem);
  assert.ok(!JSON.stringify(await chamar(C, 'select casa_ler() r')).includes(CASA_1));
  for (const tabela of await tabelasQueSeLeem()) {
    const coluna = tabela === 'casas' ? 'id' : 'casa_id';
    const ver = async quem => (await como(quem, `select ${coluna} casa from ${tabela}`)).rows;
    assert.ok((await ver(C)).every(r => r.casa === CASA_2), tabela);
    assert.equal((await como(C, `select ${coluna} from ${tabela} where ${coluna} = $1`, [CASA_1])).rows.length, 0, tabela);
    assert.deepEqual(await ver(D), [], tabela);
    assert.deepEqual(await ver(E), [], tabela);
    await assert.rejects(ver(ANON), SEM_PERMISSAO, tabela);
  }
});

test('membro que perde a autorização deixa de ler e de chamar, sem sair da casa', async () => {
  await banco.admin('delete from privado.emails_autorizados where email = $1', [B.email]);
  try {
    await conferirLeituras(B);
    for (const tabela of await tabelasQueSeLeem()) {
      assert.deepEqual((await como(B, `select ${tabela === 'casas' ? 'id' : 'casa_id'} from ${tabela}`)).rows, [], tabela);
    }
    for (const [nome, [sql, params]] of CHAMAM_E_GRAVAM()) await assert.rejects(como(B, sql, params), SEM_ACESSO, nome);
  } finally {
    await banco.admin('insert into privado.emails_autorizados values ($1)', [B.email]);
  }
});

test('ninguém grava direto nas tabelas da Casa', async () => {
  const antes = await retrato();
  for (const tabela of await tabelasDaCasa()) {
    const coluna = tabela === 'casas' ? 'id' : 'casa_id';
    for (const quem of [A, B, C, D, E, ANON]) {
      for (const sql of [`insert into ${tabela} default values`, `update ${tabela} set ${coluna} = ${coluna}`,
        `delete from ${tabela}`, `truncate ${tabela} cascade`]) {
        await assert.rejects(como(quem, sql), SEM_PERMISSAO, `${quem.email}: ${sql}`);
      }
    }
  }
  assert.deepEqual(await retrato(), antes);
});

test('nem o código guardado nem quem usou o convite podem ser lidos, nem por quem convidou', async () => {
  for (const colunas of ['*', 'codigo_sha256', 'usado_por']) {
    await assert.rejects(como(C, `select ${colunas} from casa_convites`), SEM_PERMISSAO, colunas);
  }
  await assert.rejects(como(C, "select 1 from casa_convites where codigo_sha256 = 'x'"), SEM_PERMISSAO);
  assert.equal((await como(C, 'select vence_em, criado_por, usado_em, cancelado_em from casa_convites')).rows.length, 1);
});

test('toda tabela pública tem acesso por linha e anon não tem nenhum privilégio', async () => {
  assert.deepEqual(await admin("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity"), []);
  assert.deepEqual(await admin("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')"), []);
  assert.deepEqual(await admin(`select table_name, privilege_type from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')`), []);
  assert.deepEqual(await admin(`select table_name, column_name from information_schema.role_column_grants
    where table_schema = 'public' and grantee in ('anon', 'PUBLIC')`), []);
  assert.deepEqual(await admin(`select table_name, privilege_type from information_schema.role_column_grants
    where table_schema = 'public' and table_name like 'casa%' and grantee = 'authenticated' and privilege_type <> 'SELECT'`), []);
  assert.deepEqual(await admin(`select tablename, policyname from pg_policies
    where schemaname = 'public' and tablename like 'casa%' and (cmd <> 'SELECT' or roles <> '{authenticated}')`), []);
});

test('toda função casa_* é negada a anon e a public e tem search_path fixo', async () => {
  const funcoes = await admin(`select p.proname nome, has_function_privilege('anon', p.oid, 'execute') anon,
      has_function_privilege('authenticated', p.oid, 'execute') logado,
      exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0) publico,
      coalesce('search_path=""' = any (p.proconfig), false) fixo, p.prosecdef definer
    from pg_proc p where p.pronamespace = 'public'::regnamespace order by 1`);
  assert.deepEqual(funcoes.map(f => f.nome), Object.keys(CHAMADAS).sort(), 'função nova: acrescente em CHAMADAS');
  for (const { nome, ...f } of funcoes) {
    assert.deepEqual(f, { anon: false, logado: true, publico: false, fixo: true, definer: !(nome in LEITURAS) }, nome);
  }
});

test('do schema privado, quem está logado só executa o que as políticas usam, e ninguém o alcança pelo nome', async () => {
  const funcoes = await admin(`select p.proname nome, has_function_privilege('authenticated', p.oid, 'execute') logado,
      has_function_privilege('anon', p.oid, 'execute') anon, coalesce('search_path=""' = any (p.proconfig), false) fixo
    from pg_proc p where p.pronamespace = 'privado'::regnamespace order by 1`);
  assert.deepEqual(funcoes.filter(f => f.logado).map(f => f.nome), ['autorizado', 'hoje', 'minha_casa']);
  assert.ok(funcoes.every(f => !f.anon && f.fixo));
  for (const quem of [A, D, ANON]) {
    for (const sql of ['select privado.minha_casa()', 'select privado.exigir_casa()', `select privado.sinalizar('${CASA_1}')`, `select privado.dados_da_casa('${CASA_1}')`]) {
      await assert.rejects(como(quem, sql), SEM_PERMISSAO, sql);
    }
  }
});

test('nenhuma coluna da Casa guarda e-mail', async () => {
  assert.deepEqual(await admin(`select table_name, column_name from information_schema.columns
    where table_schema = 'public' and table_name like 'casa%' and column_name ~* 'mail'`), []);
  assert.doesNotMatch(JSON.stringify(await retrato()), /@exemplo\.test/);
});

test('só casa_sinais está na publicação do tempo real', async () => {
  assert.deepEqual(await admin("select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime'"),
    [{ schemaname: 'public', tablename: 'casa_sinais' }]);
  assert.deepEqual((await admin("select column_name c from information_schema.columns where table_name = 'casa_sinais' order by 1")).map(r => r.c),
    ['casa_id', 'versao']);
});

test('nenhuma função atende quem não tem login ou está fora da lista, e nada muda', async () => {
  const antes = await retrato();
  for (const [nome, [sql, params]] of Object.entries(CHAMADAS)) {
    await assert.rejects(como(ANON, sql, params), { code: '42501', message: `permission denied for function ${nome}` });
    if (!(nome in LEITURAS)) await assert.rejects(como(D, sql, params), SEM_ACESSO, nome);
  }
  await conferirLeituras(D);
  assert.deepEqual(await retrato(), antes);
});

test('C chama todas as funções com ids da casa 1: a resposta é a de ids que não existem, e a casa 1 não muda', async () => {
  const antes = await retrato(CASA_1);
  const deNinguem = chamadas(DE_NINGUEM);
  assert.deepEqual(await chamar(C, ...CHAMADAS.casa_cancelar_convite), await chamar(C, ...deNinguem.casa_cancelar_convite));
  for (const nome of ['casa_lancar', 'casa_editar', 'casa_apagar', 'casa_resolver_item', 'casa_mover_para_casa', 'casa_mover_para_meu', 'casa_quais',
    'casa_fechar', 'casa_pagar', 'casa_reabrir', 'casa_desfazer_pagamento', 'casa_ler_mes',
    'casa_conta_criar', 'casa_conta_mudar', 'casa_conta_encerrar', 'casa_preencher']) {
    const resposta = await chamar(C, ...CHAMADAS[nome]);
    assert.deepEqual(resposta, await chamar(C, ...deNinguem[nome]), nome);
    assert.deepEqual(resposta, nome === 'casa_quais' ? [] : LEITURAS[nome] ?? { situacao: ['casa_lancar', 'casa_conta_criar'].includes(nome) ? 'outra_casa' : 'sumiu' }, nome);
  }
  for (const [sql, params] of Object.values(CHAMADAS)) await como(C, sql, params);
  // Pelo id da própria conta também não, nem criando na casa dela uma conta com o mesmo id.
  for (const [nome, sql] of [['casa_conta_mudar', "select casa_conta_mudar($1, 1, 1, 'proximos', '{\"dia\": 1}') r"], ['casa_conta_encerrar', "select casa_conta_encerrar($1, 1, 1, 'proximos') r"]]) {
    assert.deepEqual(await chamar(C, sql, [DA_CASA_1.conta]), { situacao: 'sumiu' }, nome);
  }
  assert.deepEqual(await chamar(C, CHAMADAS.casa_conta_criar[0], [CASA_2, DA_CASA_1.conta]), { situacao: 'id_em_uso' });
  // Id de outra casa dentro das mudanças não leva a outra casa.
  await chamar(C, 'select casa_ajustar($1, versao) r from casas', [JSON.stringify({ id: CASA_1, casa_id: CASA_1, dia_inicio: 9 })]);
  assert.deepEqual(await retrato(CASA_1), antes);
  assert.equal((await admin('select dia_inicio from casas where id = $1', [CASA_2]))[0].dia_inicio, 9);
});

test('autorizado e sem casa recebe sem_casa, e não erro', async () => {
  for (const [nome, [sql, params]] of Object.entries(CHAMADAS)) {
    if (nome in SEM_PRECISAR_DE_CASA || nome in LEITURAS || nome === 'casa_quais') continue;
    assert.deepEqual(await chamar(E, sql, params), { situacao: 'sem_casa', ...(nome === 'casa_abrir' && { casa: null }) }, nome);
  }
  assert.deepEqual(await chamar(E, ...CHAMADAS.casa_quais), []);
  for (const nome of ['casa_ver_convite', 'casa_aceitar', 'casa_criar']) {
    assert.equal((await chamar(E, ...CHAMADAS[nome])).situacao, SEM_PRECISAR_DE_CASA[nome], nome);
  }
});

test('nenhuma migração tira de quem está logado, nem por um instante, a execução de autorizado()', async () => {
  const pasta = new URL('../../supabase/migrations/', import.meta.url);
  for (const nome of (await readdir(pasta)).filter(n => n.endsWith('.sql') && n > '0002')) {
    const sql = (await readFile(new URL(nome, pasta), 'utf8')).replace(/--.*$/gm, '');
    for (const comando of sql.match(/\brevoke\b[^;]*;/gi) ?? []) {
      if (/schema\s+privado|autorizado/i.test(comando)) assert.doesNotMatch(comando, /authenticated/, `${nome}: ${comando}`);
    }
  }
});
