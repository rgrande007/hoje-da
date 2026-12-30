import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';

const A = { uid: '00000000-0000-0000-0000-00000000000a', email: 'a@exemplo.test' };
const B = { uid: '00000000-0000-0000-0000-00000000000b', email: 'b@exemplo.test' };
const C = { uid: '00000000-0000-0000-0000-00000000000c', email: 'c@exemplo.test' };
const ANON = { uid: null, email: null };

const CICLO = { A: '10000000-0000-0000-0000-00000000000a', B: '10000000-0000-0000-0000-00000000000b', C: '10000000-0000-0000-0000-00000000000c' };
const LANC = { A: '20000000-0000-0000-0000-00000000000a', B: '20000000-0000-0000-0000-00000000000b', C: '20000000-0000-0000-0000-00000000000c' };
const NOVO = '30000000-0000-0000-0000-000000000001';

const RECUSA_RLS = /row-level security/;
const SEM_PERMISSAO = /permission denied/;

const INSERIR_CICLO = `insert into ciclos (id, dono, inicio, dias, valor_livre_centavos)
  values ($1, $2, now(), 30, 100000)`;
const INSERIR_LANC = `insert into lancamentos (id, dono, ciclo_id, tipo, valor_centavos, data)
  values ($1, $2, $3, $4, $5, now())`;

let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const lancamentoDeB = async () =>
  (await banco.admin('select * from lancamentos where id = $1', [LANC.B])).rows[0];

before(async () => {
  banco = await criarBanco();
  // A e B estão na lista; C não. C tem linhas próprias, gravadas pelo admin.
  for (const [letra, quem] of Object.entries({ A, B, C })) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
    if (quem !== C) await banco.admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
    await banco.admin('insert into perfis (id, nome) values ($1, $2)', [quem.uid, letra]);
    await banco.admin(INSERIR_CICLO, [CICLO[letra], quem.uid]);
    await banco.admin(INSERIR_LANC, [LANC[letra], quem.uid, CICLO[letra], 'gasto', 1000]);
  }
});

test('A lê, grava, altera e apaga o que é seu', async () => {
  // dono omitido: o padrão é quem está logado
  await como(A, `insert into lancamentos (id, ciclo_id, tipo, valor_centavos, data)
    values ($1, $2, 'extra', 500, now())`, [NOVO, CICLO.A]);
  const { rows } = await como(A, 'select dono from lancamentos where id = $1', [NOVO]);
  assert.equal(rows[0].dono, A.uid);
  assert.equal((await como(A, 'update lancamentos set valor_centavos = 700 where id = $1', [NOVO])).affectedRows, 1);
  assert.equal((await como(A, 'delete from lancamentos where id = $1', [NOVO])).affectedRows, 1);
  assert.equal((await como(A, "update perfis set nome = 'A' where id = $1", [A.uid])).affectedRows, 1);
});

test('e-mail do login com maiúsculas continua autorizado', async () => {
  const { rows } = await como({ uid: A.uid, email: 'A@Exemplo.TEST' }, 'select id from lancamentos');
  assert.deepEqual(rows.map(r => r.id), [LANC.A]);
});

test('A não lê lançamentos de B', async () => {
  const { rows } = await como(A, 'select id from lancamentos');
  assert.deepEqual(rows.map(r => r.id), [LANC.A]);
});

test('A não altera nem apaga lançamento de B', async () => {
  const antes = await lancamentoDeB();
  assert.equal((await como(A, 'update lancamentos set valor_centavos = 1 where id = $1', [LANC.B])).affectedRows, 0);
  assert.equal((await como(A, 'delete from lancamentos where id = $1', [LANC.B])).affectedRows, 0);
  assert.deepEqual(await lancamentoDeB(), antes);
});

test('A não insere lançamento em nome de B', async () => {
  await assert.rejects(como(A, INSERIR_LANC, [NOVO, B.uid, CICLO.B, 'gasto', 100]), RECUSA_RLS);
  await assert.rejects(como(A, INSERIR_LANC, [NOVO, B.uid, CICLO.A, 'gasto', 100]), RECUSA_RLS);
  await assert.rejects(como(A, 'update lancamentos set dono = $1 where id = $2', [B.uid, LANC.A]), RECUSA_RLS);
});

test('A não pendura lançamento em ciclo de B', async () => {
  await assert.rejects(como(A, INSERIR_LANC, [NOVO, A.uid, CICLO.B, 'gasto', 100]), RECUSA_RLS);
  await assert.rejects(como(A, 'update lancamentos set ciclo_id = $1 where id = $2', [CICLO.B, LANC.A]), RECUSA_RLS);
});

test('A não lê perfil nem ciclo de B', async () => {
  assert.deepEqual((await como(A, 'select id from perfis')).rows, [{ id: A.uid }]);
  assert.deepEqual((await como(A, 'select id from ciclos')).rows, [{ id: CICLO.A }]);
});

test('A não altera, apaga nem cria perfil ou ciclo em nome de B', async () => {
  assert.equal((await como(A, "update perfis set nome = 'x' where id = $1", [B.uid])).affectedRows, 0);
  assert.equal((await como(A, 'delete from perfis where id = $1', [B.uid])).affectedRows, 0);
  assert.equal((await como(A, 'update ciclos set dias = 1 where id = $1', [CICLO.B])).affectedRows, 0);
  assert.equal((await como(A, 'delete from ciclos where id = $1', [CICLO.B])).affectedRows, 0);
  await assert.rejects(como(A, INSERIR_CICLO, [NOVO, B.uid]), RECUSA_RLS);
});

test('C, fora da lista, não lê nem grava nada', async () => {
  for (const tabela of ['perfis', 'ciclos', 'lancamentos']) {
    assert.deepEqual((await como(C, `select * from ${tabela}`)).rows, [], tabela);
    assert.equal((await como(C, `delete from ${tabela}`)).affectedRows, 0, tabela);
  }
  assert.equal((await como(C, "update perfis set nome = 'x'")).affectedRows, 0);
  assert.equal((await como(C, 'update ciclos set dias = 1')).affectedRows, 0);
  assert.equal((await como(C, 'update lancamentos set valor_centavos = 1')).affectedRows, 0);
  await assert.rejects(como(C, INSERIR_CICLO, [NOVO, C.uid]), RECUSA_RLS);
  await assert.rejects(como(C, INSERIR_LANC, [NOVO, C.uid, CICLO.C, 'gasto', 100]), RECUSA_RLS);
});

test('sem login (anon) não lê nada', async () => {
  for (const tabela of ['perfis', 'ciclos', 'lancamentos']) {
    await assert.rejects(como(ANON, `select * from ${tabela}`), SEM_PERMISSAO, tabela);
  }
});

test('quem está logado não pode esvaziar as tabelas (truncate ignora o acesso por linha)', async () => {
  for (const tabela of ['perfis', 'ciclos', 'lancamentos']) {
    await assert.rejects(como(A, `truncate ${tabela} cascade`), SEM_PERMISSAO, tabela);
  }
});

test('ninguém lê a lista de e-mails autorizados', async () => {
  for (const quem of [A, C, ANON]) {
    await assert.rejects(como(quem, 'select * from privado.emails_autorizados'), SEM_PERMISSAO);
  }
});

test('valor zero, negativo ou tipo desconhecido são recusados', async () => {
  const restricao = /violates check constraint/;
  await assert.rejects(como(A, INSERIR_LANC, [NOVO, A.uid, CICLO.A, 'gasto', 0]), restricao);
  await assert.rejects(como(A, INSERIR_LANC, [NOVO, A.uid, CICLO.A, 'gasto', -100]), restricao);
  await assert.rejects(como(A, INSERIR_LANC, [NOVO, A.uid, CICLO.A, 'transferencia', 100]), restricao);
});
