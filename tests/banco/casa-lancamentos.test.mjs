// Lançar, editar, apagar e resolver na Casa: reenvios, versões, mês fechado e ids de outras pessoas.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';

const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
const [A, B, C, E] = ['a', 'b', 'c', 'e'].map(pessoa); // C em outra casa; E autorizada e sem casa
const casaDe = quem => quem.uid.replace(/^0/, '1');
const CASA = casaDe(A);
const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const INVALIDO = e => e.code === '23514' && e.message === 'valor invalido' && !e.detail;

let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const chamar = async (quem, sql, params) => (await como(quem, sql, params)).rows[0].r;
const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
const hoje = dia => banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`);
const versao = async (casa = CASA) => Number((await admin('select versao from casa_sinais where casa_id = $1', [casa]))[0].versao);
const mes = async (inicio, casa = CASA) => (await admin('select *, inicio::text, fim::text from casa_meses where casa_id = $1 and inicio = $2', [casa, inicio]))[0];
const linhas = tabela => admin(`select * from ${tabela} order by 1`);
const TABELAS = ['casas', 'casa_membros', 'casa_sinais', 'casa_meses', 'casa_lancamentos', 'casa_transferencias', 'casa_resolver', 'casa_apagados', 'casa_pedidos', 'casa_contas', 'casa_ocorrencias', 'lancamentos'];
const tudo = async () => JSON.stringify(await Promise.all(TABELAS.map(linhas)));
const nadaMuda = async f => { const antes = await tudo(); const r = await f(); assert.equal(await tudo(), antes); return r; };

const lancar = (quem, n, valor, { dia = '2027-04-12', hora = '12:00', categoria = 'mercado', descricao = 'compra', pagoPor = quem, casa = CASA } = {}) =>
  chamar(quem, 'select casa_lancar($1, $2, $3, $4, $5, $6, $7) r', [casa, id(n), valor, categoria, descricao, `${dia}T${hora}:00-03:00`, pagoPor.uid]);
const editar = (quem, n, v, valor, { dia = '2027-04-12', categoria = 'mercado', descricao = 'compra', pagoPor = A } = {}) =>
  chamar(quem, 'select casa_editar($1, $2, $3, $4, $5, $6, $7) r', [id(n), v, valor, categoria, descricao, `${dia}T12:00:00-03:00`, pagoPor.uid]);
const apagar = (quem, n, v = 1) => chamar(quem, 'select casa_apagar($1, $2) r', [id(n), v]);
const resolver = (quem, n, acao) => chamar(quem, 'select casa_resolver_item($1, $2) r', [id(n), acao]);
const abrir = quem => chamar(quem, 'select casa_abrir() r');
const ler = quem => chamar(quem, 'select casa_ler() r');
// Sem `v`, a versão é a atual do mês, como numa tela em dia.
const fechar = async (quem, p1, p2, escolha = null, inicio = '2027-04-01', v) => {
  const m = await mes(inicio);
  return chamar(quem, 'select casa_fechar($1, $2, $3, $4, $5) r', [m.id, v === undefined ? m.versao : v, p1, p2, escolha]);
};
const doMes = async (quem, chamada, v, ...resto) => {
  const m = await mes('2027-04-01');
  return chamar(quem, `select ${chamada} r`, [m.id, v === undefined ? m.versao : v, ...resto]);
};
// Sem `valor`, o que faltava, inteiro.
const pagar = (quem, n, falta, v, valor = Math.abs(falta) || 1) => doMes(quem, 'casa_pagar($1, $2, $3, $4, $5)', v, id(n), falta, valor);
const reabrir = (quem, v) => doMes(quem, 'casa_reabrir($1, $2)', v);
const desfazer = (quem, n = 90, v) => doMes(quem, 'casa_desfazer_pagamento($1, $2, $3)', v, id(n));

// Uma casa com A (posição 1) e B (2), criada em 12 de abril de 2027, e outra só com C.
async function preparar({ comB = true } = {}) {
  banco = await criarBanco();
  await hoje('2027-04-12');
  for (const quem of [A, B, C, E]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
    await banco.admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
  }
  for (const quem of [A, C]) await chamar(quem, "select casa_criar($1, 'Pessoa', null, 1, 10, 500000) r", [casaDe(quem)]);
  if (comB) await entrar(B);
  await banco.admin("update casa_membros set entrou_em = '2027-04-01T12:00:00-03:00'");
}
async function entrar(quem) {
  const { codigo } = await chamar(A, 'select casa_convidar(gen_random_uuid(), null) r');
  assert.deepEqual(await chamar(quem, "select casa_aceitar($1, 'Pessoa', null) r", [codigo]), { situacao: 'aceito' });
}

beforeEach(() => preparar());
const s = situacao => ({ situacao });

test('reenvio: o mesmo id duas vezes é uma linha só; apagado pelo outro, não volta', async () => {
  assert.deepEqual(await lancar(A, 1, 5000), s('lancado'));
  assert.deepEqual(await nadaMuda(() => lancar(A, 1, 5000)), s('ja_lancado'));
  assert.deepEqual(await apagar(B, 1), s('apagado'));
  assert.deepEqual(await nadaMuda(() => apagar(B, 1)), s('apagado'));
  assert.deepEqual(await nadaMuda(() => lancar(A, 1, 5000)), s('apagado'));
  assert.equal((await linhas('casa_lancamentos')).length, 0);
});

test('autor, quem alterou e quem apagou vêm do login, e a descrição é cortada em 200', async () => {
  await lancar(A, 1, 5000, { pagoPor: B, descricao: 'x'.repeat(300) });
  let [l] = await linhas('casa_lancamentos');
  assert.deepEqual([l.criado_por, l.pago_por, l.alterado_por, l.descricao.length, l.origem, l.versao], [A.uid, B.uid, null, 200, 'tela', 1]);
  assert.deepEqual(await editar(B, 1, 1, 6000), s('salvo'));
  [l] = await linhas('casa_lancamentos');
  assert.deepEqual([l.criado_por, l.pago_por, l.alterado_por, l.valor_centavos, l.versao], [A.uid, A.uid, B.uid, 6000, 2]);
  await apagar(B, 1, 2);
  assert.equal((await linhas('casa_apagados'))[0].por, B.uid);
});

test('edição repetida depois de a resposta se perder: salvo, sem mudar a versão, até com o mês já fechado', async () => {
  await lancar(A, 1, 5000);
  const longa = { descricao: 'y'.repeat(250) };
  assert.deepEqual(await editar(A, 1, 1, 7000, longa), s('salvo'));
  assert.deepEqual(await nadaMuda(() => editar(A, 1, 1, 7000, longa)), s('salvo'));
  await hoje('2027-05-01');
  await abrir(A);
  await fechar(B, 7000, 0);
  assert.deepEqual(await nadaMuda(() => editar(A, 1, 1, 7000, longa)), s('salvo'));
});

test('edição com versão antiga: o segundo recebe o valor do primeiro, e nada muda', async () => {
  await lancar(A, 1, 5000);
  await editar(A, 1, 1, 6000);
  for (const v of [1, 3, null]) {
    const r = await nadaMuda(() => editar(B, 1, v, 9000));
    assert.equal(r.situacao, 'mudou');
    assert.deepEqual([r.atual.valor_centavos, r.atual.alterado_por, r.atual.versao], [6000, A.uid, 2]);
  }
});

test('apagar contra editar, nas duas ordens', async () => {
  await lancar(A, 1, 5000);
  await editar(A, 1, 1, 6000);
  const r = await nadaMuda(() => apagar(B, 1, 1));
  assert.deepEqual([r.situacao, r.atual.valor_centavos], ['mudou', 6000]);
  assert.equal((await nadaMuda(() => apagar(B, 1, null))).situacao, 'mudou');
  assert.deepEqual(await apagar(B, 1, 2), s('apagado'));
  assert.deepEqual(await nadaMuda(() => editar(A, 1, 2, 7000)), s('apagado'));
});

test('id de casa que não é mais a da pessoa: outra_casa, nada gravado', async () => {
  for (const casa of [casaDe(C), id(999), null]) assert.deepEqual(await nadaMuda(() => lancar(A, 1, 5000, { casa })), s('outra_casa'));
});

test('o primeiro lançamento do mês não depende de casa_abrir; data depois de hoje é recusada', async () => {
  await hoje('2027-06-03');
  assert.deepEqual(await lancar(A, 1, 5000, { dia: '2027-06-02' }), s('lancado'));
  assert.deepEqual((await admin('select inicio::text from casa_meses where casa_id = $1 order by 1', [CASA])).map(m => m.inicio), ['2027-04-01', '2027-05-01', '2027-06-01']);
  assert.deepEqual(await nadaMuda(() => lancar(A, 2, 5000, { dia: '2027-06-04' })), s('data_futura'));
  assert.deepEqual(await nadaMuda(() => editar(A, 1, 1, 5000, { dia: '2027-06-04' })), s('data_futura'));
  assert.deepEqual(await nadaMuda(() => lancar(A, 2, 5000, { dia: '2027-03-31' })), s('antes_do_inicio'));
  assert.deepEqual(await nadaMuda(() => editar(A, 1, 1, 5000, { dia: '2027-03-31' })), s('antes_do_inicio'));
  await hoje('2027-07-01'); // editar também cria o mês que falta
  assert.deepEqual(await editar(A, 1, 1, 5000, { dia: '2027-07-01' }), s('salvo'));
  assert.equal((await linhas('casa_lancamentos'))[0].mes_id, (await mes('2027-07-01')).id);
});

test('datas sem fim não entram', async () => {
  for (const [data, r] of [['infinity', 'data_futura'], ['-infinity', 'antes_do_inicio']]) {
    assert.deepEqual(await nadaMuda(() => chamar(A, "select casa_lancar($1, $2, 1, 'x', '', $3, $4) r", [CASA, id(1), data, A.uid])), s(r));
  }
});

test('às 23h30 de Brasília do último dia, o lançamento é do mês que termina', async () => {
  await hoje('2027-05-01');
  await lancar(A, 1, 5000, { dia: '2027-04-30', hora: '23:30' });
  await lancar(A, 2, 5000, { dia: '2027-05-01', hora: '00:10' });
  const l = await admin('select dia::text, mes_id from casa_lancamentos order by id');
  assert.deepEqual(l, [{ dia: '2027-04-30', mes_id: (await mes('2027-04-01')).id }, { dia: '2027-05-01', mes_id: (await mes('2027-05-01')).id }]);
});

test('casa_abrir repetido: a versão só muda quando cria mês', async () => {
  assert.equal((await abrir(A)).versao, await nadaMuda(versao));
  await hoje('2027-06-15');
  const antes = await versao();
  const r = await abrir(A);
  assert.deepEqual(r, { situacao: 'pronta', casa: CASA, versao: antes + 1 });
  for (const quem of [A, B]) assert.deepEqual(await nadaMuda(() => abrir(quem)), r);
  assert.equal((await admin('select 1 from casa_meses where casa_id = $1', [CASA])).length, 3);
});

test('ajustar: os meses que faltam nascem com o dia e a meta antigos; o corrente só muda a meta', async () => {
  await hoje('2027-06-15');
  const ajustar = m => chamar(A, 'select casa_ajustar($1, 1) r', [JSON.stringify(m)]);
  assert.deepEqual(await ajustar({ dia_inicio: 10, meta_centavos: 700000 }), s('salvo'));
  assert.deepEqual(await admin('select inicio::text, fim::text, meta_centavos from casa_meses where casa_id = $1 order by 1', [CASA]), [
    { inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: 500000 }, { inicio: '2027-05-01', fim: '2027-05-31', meta_centavos: 500000 },
    { inicio: '2027-06-01', fim: '2027-06-30', meta_centavos: 700000 }]);
  await nadaMuda(() => ajustar({ dia_inicio: 10, meta_centavos: 700000 }));
  await hoje('2027-07-01');
  await abrir(B);
  const m = await mes('2027-07-01');
  assert.deepEqual([m.fim, m.meta_centavos], ['2027-08-09', 700000]);
});

test('chega depois do fechamento: espera em casa_resolver, fora das somas, e os dois veem', async () => {
  await lancar(A, 1, 5000);
  await hoje('2027-05-02');
  await abrir(A);
  await fechar(A, 5000, 0);
  const antes = await mes('2027-04-01');
  assert.deepEqual(await lancar(B, 2, 3000), s('para_resolver'));
  assert.deepEqual(await nadaMuda(() => lancar(B, 2, 3000)), s('para_resolver'));
  assert.deepEqual(await mes('2027-04-01'), antes);
  for (const quem of [A, B]) assert.deepEqual((await ler(quem)).resolver.map(r => [r.id, r.criado_por]), [[id(2), B.uid]]);
  assert.deepEqual(await nadaMuda(() => editar(A, 2, 1, 1)), s('sumiu'));
  assert.deepEqual(await nadaMuda(() => apagar(A, 2)), s('sumiu'));

  assert.deepEqual(await resolver(A, 2, 'reabrir_e_lancar'), s('lancado'));
  assert.deepEqual(await nadaMuda(() => resolver(A, 2, 'reabrir_e_lancar')), s('lancado'));
  assert.deepEqual(await nadaMuda(() => lancar(B, 2, 3000)), s('ja_lancado'));
  assert.deepEqual(await nadaMuda(() => resolver(B, 2, 'descartar')), s('sumiu'));
  const m = await mes('2027-04-01');
  assert.deepEqual([m.estado, m.reaberto_por, m.antes_1_centavos, m.antes_2_centavos], ['aberto', A.uid, 5000, 0]);
  const l = (await linhas('casa_lancamentos'))[1];
  assert.deepEqual([l.criado_por, l.pago_por, l.valor_centavos], [B.uid, B.uid, 3000]);
  assert.equal((await linhas('casa_resolver')).length, 0);
});

test('descartar: não entra, não volta, e repetir confirma', async () => {
  await hoje('2027-05-02');
  await abrir(A);
  await fechar(A, 0, 0);
  await lancar(B, 2, 3000);
  assert.deepEqual(await resolver(B, 2, 'descartar'), s('descartado'));
  assert.deepEqual(await nadaMuda(() => resolver(B, 2, 'descartar')), s('descartado'));
  assert.deepEqual(await nadaMuda(() => resolver(B, 2, 'reabrir_e_lancar')), s('sumiu'));
  assert.deepEqual(await nadaMuda(() => lancar(B, 2, 3000)), s('apagado'));
  assert.equal((await mes('2027-04-01')).estado, 'pago');
  for (const acao of ['x', null]) await assert.rejects(resolver(A, 2, acao), INVALIDO);
});

test('mês reaberto por fora: o item que espera entra sem mexer no fechamento guardado', async () => {
  await hoje('2027-05-02');
  await abrir(A);
  await fechar(A, 0, 0);
  await lancar(B, 2, 3000);
  await reabrir(B);
  const antes = await mes('2027-04-01');
  assert.deepEqual(await resolver(A, 2, 'reabrir_e_lancar'), s('lancado'));
  assert.deepEqual(await mes('2027-04-01'), antes);
});

test('mês fechado recusa editar e apagar, por função e direto na tabela', async () => {
  await lancar(A, 1, 5000);
  await hoje('2027-05-02');
  await lancar(A, 2, 100, { dia: '2027-05-01' });
  await fechar(A, 5000, 0);
  assert.deepEqual(await nadaMuda(() => editar(B, 1, 1, 9000)), s('mes_fechado'));
  assert.deepEqual(await nadaMuda(() => apagar(B, 1)), s('mes_fechado'));
  assert.deepEqual(await nadaMuda(() => editar(B, 2, 1, 100, { dia: '2027-04-20' })), s('mes_fechado')); // do aberto para o fechado
  const abril = (await mes('2027-04-01')).id;
  const fechado = { code: '23514', message: 'mes fechado' };
  await assert.rejects(banco.admin('update casa_lancamentos set valor_centavos = 1 where id = $1', [id(1)]), fechado);
  await assert.rejects(banco.admin('update casa_lancamentos set mes_id = $1 where id = $2', [abril, id(2)]), fechado);
  await assert.rejects(banco.admin('delete from casa_lancamentos where id = $1', [id(1)]), fechado);
  await assert.rejects(banco.admin("insert into casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, data, pago_por) values ($1, $2, $3, 1, 'x', '2027-04-02', $4)",
    [id(3), CASA, abril, A.uid]), fechado);
});

test('lançamento de uma conta não muda de mês, mas aceita outros valores', async () => {
  await lancar(A, 1, 5000);
  await hoje('2027-05-02');
  await banco.admin('alter table casa_lancamentos drop constraint if exists casa_lancamentos_ocorrencia_id_fkey');
  await banco.admin('update casa_lancamentos set ocorrencia_id = $1', [id(50)]);
  await abrir(A);
  assert.deepEqual(await nadaMuda(() => editar(A, 1, 1, 5000, { dia: '2027-05-01' })), s('e_conta'));
  assert.deepEqual(await editar(A, 1, 1, 5500, { dia: '2027-04-20' }), s('salvo'));
});

test('valores inválidos: erro sem nenhum dado, e nada muda', async () => {
  await lancar(A, 1, 5000);
  const ruins = [[0], [-1], [null], [1, { categoria: '' }], [1, { categoria: ' ' }], [1, { categoria: null }], [1, { categoria: 'x'.repeat(61) }],
    [1, { categoria: ' '.repeat(60) + 'x' }],
    [100000000], [2147483647], [1, { pagoPor: C }], [1, { pagoPor: E }], [1, { pagoPor: { uid: null } }], [1, { pagoPor: { uid: id(999) } }]];
  await nadaMuda(async () => {
    for (const [valor, resto] of ruins) {
      await assert.rejects(lancar(A, 2, valor, resto), INVALIDO, JSON.stringify([valor, resto]));
      await assert.rejects(editar(A, 1, 1, valor, resto), INVALIDO, JSON.stringify([valor, resto]));
    }
    await assert.rejects(chamar(A, "select casa_lancar($1, null, 1, 'x', '', now(), $2) r", [CASA, A.uid]), INVALIDO);
    await assert.rejects(chamar(A, "select casa_lancar($1, $2, 1, 'x', '', null, $3) r", [CASA, id(2), A.uid]), INVALIDO);
  });
});

test('quem pagou e saiu continua no lançamento ao editar, mas não entra em lançamento novo', async () => {
  await lancar(B, 1, 5000);
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  assert.deepEqual(await editar(A, 1, 1, 6000, { pagoPor: B }), s('salvo'));
  await assert.rejects(lancar(A, 2, 1, { pagoPor: B }), INVALIDO);
  assert.deepEqual(await nadaMuda(() => editar(B, 1, 2, 1)), s('sem_casa')); // e quem saiu não mexe mais
  assert.deepEqual(await nadaMuda(() => apagar(B, 1, 2)), s('sem_casa'));
});

test('id que já existe em outro lugar: a mesma resposta em todos, sem erro bruto, e nada muda', async () => {
  const deC = { casa: casaDe(C) };
  await lancar(C, 10, 100, deC); // na casa de C
  await lancar(C, 11, 100, deC);
  await apagar(C, 11); // apagado lá
  await banco.admin("insert into casa_resolver (id, casa_id, valor_centavos, categoria, descricao, data, pago_por, criado_por) values ($1, $2, 1, 'x', '', now(), $3, $3)",
    [id(12), casaDe(C), C.uid]);
  for (const [n, quem] of [[13, A], [14, B], [15, C]]) { // no Pessoal de cada um
    await banco.admin('insert into ciclos (id, dono, inicio, dias, valor_livre_centavos) values ($1, $1, now(), 30, 1)', [quem.uid]);
    await banco.admin("insert into lancamentos (id, dono, ciclo_id, tipo, valor_centavos, data) values ($1, $2, $2, 'gasto', 1, now())", [id(n), quem.uid]);
  }
  for (const n of [10, 11, 12, 13, 14, 15]) assert.deepEqual(await nadaMuda(() => lancar(A, n, 5000)), s('id_em_uso'), String(n));
});

test('versão: só muda quando algo visível mudou', async () => {
  let v = await versao();
  const muda = async f => { await f(); assert.equal(await versao(), ++v); };
  await muda(() => lancar(A, 1, 100));
  await muda(() => editar(A, 1, 1, 200));
  await muda(() => apagar(B, 1, 2));
});

test('o retrato: meses abertos e os três últimos, sem o código do convite, igual para os dois', async () => {
  for (const [n, d] of [[1, '2027-04-10'], [2, '2027-05-10'], [3, '2027-06-10'], [4, '2027-07-10'], [5, '2027-08-10']]) {
    await hoje(d);
    await lancar(A, n, 1000, { dia: d });
  }
  let r = await ler(A);
  assert.deepEqual(Object.keys(r).sort(), ['agora', 'casa', 'contas', 'convite', 'hoje', 'lancamentos', 'membros', 'meses', 'ocorrencias', 'resolver', 'transferencias', 'versao']);
  assert.deepEqual([r.hoje, r.casa.id, r.versao, r.convite, r.contas, r.ocorrencias], ['2027-08-10', CASA, await versao(), null, [], []]);
  assert.deepEqual(r.membros.map(m => m.pessoa), [A.uid, B.uid]);
  assert.equal(r.lancamentos.length, 5);
  assert.deepEqual([r.lancamentos[0].dia, r.lancamentos[0].valor_centavos], ['2027-04-10', 1000]);
  await fechar(A, 1000, 0);
  r = await ler(A);
  assert.deepEqual(r.lancamentos.map(l => l.id), [2, 3, 4, 5].map(id));
  assert.deepEqual(r.meses.map(m => m.inicio), ['2027-04-01', '2027-05-01', '2027-06-01', '2027-07-01', '2027-08-01']);
  assert.deepEqual({ ...await ler(B), agora: 0 }, { ...r, agora: 0 });
  const lerMes = async (quem, m) => chamar(quem, 'select casa_ler_mes($1) r', [m]);
  const abril = (await mes('2027-04-01')).id;
  assert.deepEqual((await lerMes(B, abril)).lancamentos.map(l => l.id), [id(1)]);
  const vazio = { lancamentos: [], ocorrencias: [], transferencias: [] };
  for (const [quem, m] of [[C, abril], [E, abril], [A, id(999)], [A, null]]) assert.deepEqual(await lerMes(quem, m), vazio);

  await chamar(C, 'select casa_convidar(gen_random_uuid(), null) r');
  const deC = await ler(C);
  assert.deepEqual(Object.keys(deC.convite).sort(), ['criado_por', 'id', 'vence_em']);
  assert.ok(!JSON.stringify(deC).includes(CASA));
  const semCasa = await ler(E);
  assert.deepEqual([semCasa.casa, semCasa.versao, semCasa.membros, semCasa.meses, semCasa.lancamentos], [null, null, [], [], []]);
});

test('só quem lançou descarta o que chegou tarde; a outra pessoa pode lançá-lo', async () => {
  await lancar(A, 1, 5000);
  await hoje('2027-05-01');
  await abrir(A);
  await fechar(A, 5000, 0);
  // Quem lançou é quem conta, não quem pagou.
  for (const n of [2, 3, 4]) assert.deepEqual(await lancar(B, n, 1000, { pagoPor: A }), s('para_resolver'));
  assert.deepEqual(await nadaMuda(() => resolver(A, 2, 'descartar')), s('so_quem_lancou'));
  assert.deepEqual(await resolver(B, 2, 'descartar'), s('descartado'));
  assert.deepEqual(await nadaMuda(() => resolver(A, 2, 'descartar')), s('descartado')); // já não existe, e nada muda
  assert.deepEqual(await resolver(A, 3, 'reabrir_e_lancar'), s('lancado'));
  assert.deepEqual(await nadaMuda(() => resolver(A, 3, 'descartar')), s('sumiu'));
  // Quem lançou saiu da casa: quem ficou pode descartar.
  assert.deepEqual(await nadaMuda(() => resolver(A, 4, 'descartar')), s('so_quem_lancou'));
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  assert.deepEqual(await resolver(A, 4, 'descartar'), s('descartado'));
});
