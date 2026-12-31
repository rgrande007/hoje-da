// Migração 0002: grupos e planejado por categoria em `perfis`.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';

const A = { uid: '00000000-0000-4000-8000-00000000000a', email: 'a@exemplo.test' };
const B = { uid: '00000000-0000-4000-8000-00000000000b', email: 'b@exemplo.test' };
let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const perfilDe = async ({ uid }) => (await banco.admin('select * from perfis where id = $1', [uid])).rows[0];

beforeEach(async () => {
  banco = await criarBanco({ ate: '0001_base.sql' });
  for (const { uid, email } of [A, B]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [uid, email]);
    await banco.admin('insert into privado.emails_autorizados values ($1)', [email]);
    await banco.admin("insert into perfis (id, nome, modo, saldo_pendente_centavos) values ($1, 'x', 'so_eu', 4200)", [uid]);
  }
});

test('antes dela, gravar o planejado é recusado por coluna que não existe, e o resto do perfil não muda', async () => {
  await assert.rejects(como(A, `update perfis set planejado_categorias = '{}' where id = $1`, [A.uid]), e => e.code === '42703');
  assert.equal((await perfilDe(A)).saldo_pendente_centavos, 4200);
});

test('é só aditiva: os perfis que existem ficam iguais, com as duas colunas vazias', async () => {
  const antes = await perfilDe(A);
  await banco.migrar();
  assert.deepEqual(await perfilDe(A), { ...antes, planejado_categorias: {}, grupos_categorias: {} });
});

test('grava e lê o próprio planejado sem mexer no saldo; o app antigo continua gravando', async () => {
  await banco.migrar();
  const upsert = (coluna, valor) => como(A, `insert into perfis (id, ${coluna}) values ($1, $2) on conflict (id) do update set ${coluna} = excluded.${coluna}`, [A.uid, valor]);
  await upsert('planejado_categorias', { comer_fora: 15000 });
  await upsert('grupos_categorias', { pets: 'desejos' });
  await upsert('saldo_pendente_centavos', 100);
  const { planejado_categorias, grupos_categorias, saldo_pendente_centavos } = (await como(A, 'select * from perfis')).rows[0];
  assert.deepEqual([planejado_categorias, grupos_categorias, saldo_pendente_centavos], [{ comer_fora: 15000 }, { pets: 'desejos' }, 100]);
});

test('uma pessoa não lê nem muda o planejado e os grupos da outra', async () => {
  await banco.migrar();
  await banco.admin(`update perfis set planejado_categorias = '{"lazer":900}', grupos_categorias = '{"pets":"desejos"}' where id = $1`, [B.uid]);
  const deB = await perfilDe(B);
  assert.deepEqual((await como(A, 'select planejado_categorias, grupos_categorias from perfis')).rows, [{ planejado_categorias: {}, grupos_categorias: {} }]);
  assert.equal((await como(A, `select 1 from perfis where planejado_categorias ? 'lazer'`)).rows.length, 0);
  for (const coluna of ['planejado_categorias', 'grupos_categorias']) {
    assert.equal((await como(A, `update perfis set ${coluna} = '{}' where id = $1`, [B.uid])).affectedRows, 0);
    await assert.rejects(como(A, `insert into perfis (id, ${coluna}) values ($1, '{}') on conflict (id) do update set ${coluna} = excluded.${coluna}`, [B.uid]), /row-level security/);
    await assert.rejects(como({ uid: null }, `select ${coluna} from perfis`), /permission denied/);
  }
  assert.deepEqual(await perfilDe(B), deB);
});

test('só aceita objeto', async () => {
  await banco.migrar();
  for (const coluna of ['planejado_categorias', 'grupos_categorias']) {
    for (const valor of ['[]', '1', '"x"', 'null']) await assert.rejects(como(A, `update perfis set ${coluna} = $1::text::jsonb where id = $2`, [valor, A.uid]), /violates check constraint/, valor);
    await assert.rejects(como(A, `update perfis set ${coluna} = null where id = $1`, [A.uid]), /not-null/);
  }
});
