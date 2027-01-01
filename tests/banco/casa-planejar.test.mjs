// Planejado e grupos da Casa. Valores inventados, em centavos.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';

const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
const [A, B, C, D] = ['a', 'b', 'c', 'd'].map(pessoa); // C em outra casa; D sem casa
const casaDe = quem => quem.uid.replace(/^0/, '1');
const CASA = casaDe(A);

let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const chamar = async (quem, sql, params) => (await como(quem, sql, params)).rows[0].r;
const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
const hoje = dia => banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`);
const planejar = (quem, plano, grupos) => chamar(quem, 'select casa_planejar($1, $2) r', [plano === null ? null : JSON.stringify(plano), grupos === null ? null : JSON.stringify(grupos)]);
const plano = async (quem = A) => { const { casa } = await chamar(quem, 'select casa_ler() r'); return [casa.planejado_categorias, casa.grupos_categorias]; };
const versao = async () => Number((await admin('select versao from casa_sinais where casa_id = $1', [CASA]))[0].versao);
const SALVO = { situacao: 'salvo' };

beforeEach(async () => {
  banco = await criarBanco();
  await hoje('2027-04-12');
  for (const q of [A, B, C, D]) {
    await admin('insert into auth.users (id, email) values ($1, $2)', [q.uid, q.email]);
    await admin('insert into privado.emails_autorizados values ($1)', [q.email]);
  }
  for (const q of [A, C]) await chamar(q, `select casa_criar($1, 'Pessoa', null, 1, 10, 600000) r`, [casaDe(q)]);
  const { codigo } = await chamar(A, 'select casa_convidar(gen_random_uuid(), null) r');
  await chamar(B, `select casa_aceitar($1, 'Bia', null) r`, [codigo]);
  await admin(`update casa_membros set entrou_em = '2027-04-01' where casa_id = $1`, [CASA]);
});

test('as duas pessoas planejam categorias diferentes, e as duas ficam', async () => {
  assert.deepEqual(await Promise.all([planejar(A, { mercado: 90000 }, {}), planejar(B, { lazer: 20000 }, { pets: 'desejos' })]), [SALVO, SALVO]);
  assert.deepEqual(await plano(), [{ mercado: 90000, lazer: 20000 }, { pets: 'desejos' }]);
  assert.deepEqual(await plano(B), await plano());
});

test('só as mudadas: `null` tira, na mesma vale o último, e o resto fica', async () => {
  await planejar(A, { mercado: 90000, luz: 20000 }, { pets: 'desejos', lazer: 'essencial' });
  await planejar(B, { luz: 25000, mercado: null, agua: null }, { pets: null });
  assert.deepEqual(await plano(), [{ luz: 25000 }, { lazer: 'essencial' }]);
  assert.deepEqual(await planejar(A, null, null), SALVO);
  assert.deepEqual(await plano(), [{ luz: 25000 }, { lazer: 'essencial' }]);
});

test('o outro aparelho é avisado uma vez, e repetir o pedido não avisa', async () => {
  const antes = await versao();
  await planejar(A, { mercado: 90000 }, {});
  assert.equal(await versao(), antes + 1);
  assert.deepEqual(await planejar(A, { mercado: 90000 }, {}), SALVO);
  assert.deepEqual(await planejar(A, {}, { lazer: null }), SALVO);
  assert.equal(await versao(), antes + 1);
});

test('o mês fechado guarda o planejado e os grupos dele; o reaberto volta a usar os de agora', async () => {
  await planejar(A, { mercado: 90000 }, { lazer: 'essencial' });
  await hoje('2027-05-02');
  const ler = async () => (await chamar(A, 'select casa_ler() r')).meses.find(m => m.inicio === '2027-04-01');
  await chamar(A, 'select casa_abrir() r');
  const abril = await ler();
  assert.equal(abril.planejado_categorias, null);
  await chamar(A, 'select casa_fechar($1, $2, 0, 0) r', [abril.id, abril.versao]);
  await planejar(B, { mercado: 50000 }, { lazer: null });
  const fechado = await ler();
  assert.deepEqual([fechado.planejado_categorias, fechado.grupos_categorias], [{ mercado: 90000 }, { lazer: 'essencial' }]);
  assert.equal(fechado.versao, abril.versao + 1);
  await chamar(A, 'select casa_reabrir($1, $2) r', [fechado.id, fechado.versao]);
  assert.equal((await ler()).planejado_categorias, null);
});

test('dado errado não entra, e a mensagem não traz nada da casa', async () => {
  await planejar(A, { mercado: 90000 }, {});
  const ruins = [[{ luz: 0 }, {}], [{ luz: -1 }, {}], [{ luz: 10.5 }, {}], [{ luz: '100' }, {}], [{ luz: 100000000 }, {}], [{ luz: true }, {}], [{ luz: {} }, {}], [[], {}], ['x', {}], [1, {}],
    [{ '': 100 }, {}], [{ ' ': 100 }, {}], [{ ['x'.repeat(61)]: 100 }, {}], [{}, { luz: 'outro' }], [{}, { luz: 1 }], [{}, []], [{}, { '': 'desejos' }],
    [Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`c${i}`, 1])), {}]];
  for (const [p, g] of ruins) {
    await assert.rejects(planejar(A, p, g), e => e.code === '23514' && e.message === 'valor invalido' && !e.detail, JSON.stringify([p, g]).slice(0, 60));
  }
  assert.deepEqual(await plano(), [{ mercado: 90000 }, {}]);
  await planejar(A, { luz: 99999999, futura: 1 }, {}); // o teto do app, e uma categoria que este app não conhece
  assert.deepEqual((await plano())[0], { mercado: 90000, luz: 99999999, futura: 1 });
});

test('só quem é da casa planeja, e só a própria', async () => {
  await planejar(A, { mercado: 90000 }, {});
  await planejar(C, { mercado: 10000 }, {});
  assert.deepEqual([(await plano(A))[0], (await plano(C))[0]], [{ mercado: 90000 }, { mercado: 10000 }]);
  assert.deepEqual(await planejar(D, { mercado: 1 }, {}), { situacao: 'sem_casa' });
  const fora = { uid: '00000000-0000-4000-8000-0000000000ff', email: 'fora@exemplo.test' };
  await assert.rejects(planejar(fora, { mercado: 1 }, {}), e => e.code === '42501');
  await assert.rejects(banco.como(null, null, `select casa_planejar('{}', '{}')`), e => e.code === '42501');
  await assert.rejects(como(A, `update casas set planejado_categorias = '{}'`), e => e.code === '42501');
});
