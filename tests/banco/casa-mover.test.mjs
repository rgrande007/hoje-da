// Mudar um gasto entre Meu e Casa: nunca nos dois lugares, nunca em nenhum, e o Pessoal de um fora do alcance do outro.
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

const s = situacao => ({ situacao });
// Sem `pedido`, uma intenção nova a cada chamada.
let pedidos = 1000;
// `visto`: [valor, categoria, descrição, data], como o aparelho mostra. Sem ele, o que está no banco agora.
const noPessoal = async (quem, n) => { const [l] = (await admin('select valor_centavos, categoria, descricao, data from lancamentos where id = $1 and dono = $2', [id(n), quem.uid])); return l ? Object.values(l) : [1, 'x', '', '2027-04-10T12:00:00-03:00']; };
const paraCasa = async (quem, n, pedido = ++pedidos, visto) => chamar(quem, 'select casa_mover_para_casa($1, $2, $3, $4, $5, $6) r', [id(n), id(pedido), ...(visto ?? await noPessoal(quem, n))]);
const paraMeu = (quem, n, v = 1, ciclo = quem.uid) => chamar(quem, 'select casa_mover_para_meu($1, $2, $3) r', [id(n), v, ciclo]);
const quais = (quem, ...ns) => chamar(quem, 'select casa_quais($1) r', [ns.map(id)]);
// O mesmo upsert de src/dados/api.js.
const salvarMeu = (quem, n, { valor = 5000, tipo = 'gasto', dia = '2027-04-10', origem = 'tela', categoria = 'mercado', descricao = 'segredo', ciclo = quem.uid } = {}) =>
  como(quem, `insert into lancamentos (id, ciclo_id, tipo, valor_centavos, categoria, descricao, data, origem) values ($1, $2, $3, $4, $5, $6, $7, $8)
    on conflict (id) do update set id = excluded.id, ciclo_id = excluded.ciclo_id, tipo = excluded.tipo, valor_centavos = excluded.valor_centavos,
      categoria = excluded.categoria, descricao = excluded.descricao, data = excluded.data, origem = excluded.origem`,
  [id(n), ciclo, tipo, valor, categoria, descricao, `${dia}T12:00:00-03:00`, origem]);
const apagarMeu = (quem, n) => como(quem, 'delete from lancamentos where id = $1', [id(n)]);
const RECUSADO = e => e.code === '23505' && e.message === 'lancamento indisponivel' && !e.detail;
// Em quantos lugares o gasto conta, e quanto.
const onde = async n => ({
  meu: (await admin('select valor_centavos v from lancamentos where id = $1', [id(n)])).map(l => l.v),
  casa: (await admin('select valor_centavos v from casa_lancamentos where id = $1', [id(n)])).map(l => l.v),
});

beforeEach(async () => {
  await preparar();
  for (const quem of [A, B, C, E]) {
    await banco.admin("insert into ciclos (id, dono, inicio, dias, valor_livre_centavos) values ($1, $1, '2027-04-01', 30, 100000)", [quem.uid]);
  }
});

test('o app antigo e quem não tem casa gravam, regravam e apagam no Pessoal como antes', async () => {
  for (const quem of [A, E]) {
    const n = quem === A ? 1 : 2;
    await salvarMeu(quem, n);
    await salvarMeu(quem, n, { valor: 7000 });
    assert.deepEqual((await onde(n)).meu, [7000]);
    await apagarMeu(quem, n);
    assert.deepEqual((await onde(n)).meu, []);
    await salvarMeu(quem, n); // desfazer
  }
  assert.equal((await linhas('casa_apagados')).length, 0);
});

test('Meu → Casa: sai do Pessoal, B passa a ler, e repetir responde movido sem segundo efeito', async () => {
  await salvarMeu(A, 1);
  assert.deepEqual(await paraCasa(A, 1, 501), s('movido'));
  assert.deepEqual(await onde(1), { meu: [], casa: [5000] });
  const [l] = (await ler(B)).lancamentos;
  assert.deepEqual([l.descricao, l.pago_por, l.criado_por, l.dia], ['segredo', A.uid, A.uid, '2027-04-10']);
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1, 501)), s('movido'));
  assert.deepEqual(await nadaMuda(() => paraCasa(B, 1)), s('sumiu'));
  await editar(B, 1, 1, 5000, { pagoPor: B }); // B corrige quem pagou antes de A reenviar
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1, 501)), s('movido'));
});

test('aparelho atrasado: o Pessoal recusa o que está na Casa, o que espera decisão e o que foi apagado', async () => {
  await salvarMeu(A, 1);
  await paraCasa(A, 1);
  for (const quem of [A, B, C]) await nadaMuda(() => assert.rejects(salvarMeu(quem, 1), RECUSADO));
  // Nem trocando o id de outra linha.
  await salvarMeu(A, 2);
  await nadaMuda(() => assert.rejects(como(A, 'update lancamentos set id = $1 where id = $2', [id(1), id(2)]), RECUSADO));
  await apagar(B, 1);
  await nadaMuda(() => assert.rejects(salvarMeu(A, 1), RECUSADO));
  // Num lote, nada entra, e o que é bom passa sozinho depois.
  await hoje('2027-05-01');
  await abrir(A);
  await fechar(A, 0, 0);
  await lancar(A, 3, 100);
  await nadaMuda(() => assert.rejects(salvarMeu(A, 3), RECUSADO));
});

test('Meu → Casa com dados fora do padrão da Casa', async () => {
  await salvarMeu(A, 1, { origem: 'importado', categoria: null, descricao: 'd'.repeat(300) });
  await salvarMeu(A, 2, { origem: 'ia', categoria: ' ' });
  await salvarMeu(A, 3, { origem: 'conta_fixa' });
  for (const n of [1, 2, 3]) assert.deepEqual(await paraCasa(A, n), s('movido'));
  assert.deepEqual((await linhas('casa_lancamentos')).map(l => [l.origem, l.categoria, l.descricao.length]), [['tela', 'outros', 200], ['ia', 'outros', 7], ['tela', 'mercado', 7]]);
});

test('Meu → Casa recusado: nada muda e o gasto continua no Pessoal', async () => {
  await salvarMeu(A, 1, { tipo: 'extra' });
  await salvarMeu(A, 2, { dia: '2027-04-13' });
  await salvarMeu(A, 3, { dia: '2027-03-31' });
  await banco.admin("insert into ciclos (id, dono, inicio, dias, valor_livre_centavos, encerrado_em) values ($1, $2, '2027-04-01', 5, 1, now())", [id(70), A.uid]);
  await salvarMeu(A, 4, { ciclo: id(70) });
  await salvarMeu(A, 5);
  for (const [n, r] of [[1, 'nao_pode'], [2, 'nao_pode'], [3, 'antes_do_inicio'], [4, 'nao_pode'], [99, 'sumiu']]) {
    assert.deepEqual(await nadaMuda(() => paraCasa(A, n)), s(r), String(n));
  }
  await hoje('2027-05-01');
  await abrir(A);
  await fechar(A, 0, 0);
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 5)), s('mes_fechado'));
});

test('Meu → Casa com o id já usado em outra casa: nao_pode, sem erro bruto', async () => {
  await salvarMeu(A, 1);
  await banco.admin('alter table casa_lancamentos disable trigger all');
  await banco.admin("insert into casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, data, pago_por) select $1, casa_id, id, 1, 'x', now(), $2 from casa_meses where casa_id = $3",
    [id(1), C.uid, casaDe(C)]);
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1)), s('nao_pode'));
});

test('B não alcança o Pessoal de A pelo id: nem o que nunca saiu, nem o que voltou', async () => {
  await salvarMeu(A, 1); // nunca saiu
  await salvarMeu(A, 2);
  await paraCasa(A, 2);
  assert.deepEqual(await paraMeu(A, 2), s('movido'));
  for (const n of [1, 2]) {
    assert.deepEqual(await nadaMuda(() => paraCasa(B, n)), s('sumiu'));
    assert.deepEqual(await nadaMuda(() => paraMeu(B, n)), s('sumiu'));
  }
  assert.deepEqual(await nadaMuda(() => quais(B, 1)), []);
  assert.deepEqual(await nadaMuda(() => editar(B, 2, 1, 1)), s('apagado')); // não diz que virou Pessoal
  assert.deepEqual(await nadaMuda(() => apagar(B, 2)), s('apagado'));
  assert.deepEqual(await nadaMuda(() => lancar(B, 2, 1)), s('apagado'));
  assert.deepEqual(await nadaMuda(() => editar(B, 1, 1, 1)), s('sumiu'));
});

test('Casa → Meu: some para B em todas as tabelas, conta uma vez, e o reenvio antigo não o traz de volta', async () => {
  await lancar(A, 1, 4321, { descricao: 'presente secreto', categoria: 'lazer' });
  assert.deepEqual(await nadaMuda(() => paraMeu(B, 1)), s('nao_pagou'));
  assert.deepEqual(await paraMeu(A, 1), s('movido'));
  assert.deepEqual(await onde(1), { meu: [4321], casa: [] });
  const vistas = (await admin("select relname t from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'casa%' and relname not in ('casa_apagados', 'casa_pedidos', 'casa_convites')")).map(r => r.t);
  for (const t of [...vistas, 'lancamentos']) assert.doesNotMatch(JSON.stringify((await como(B, `select * from ${t}`)).rows), /secreto|4321|lazer/, t);
  assert.doesNotMatch(JSON.stringify(await ler(B)), /secreto|4321|lazer/);
  assert.deepEqual(await nadaMuda(() => paraMeu(A, 1)), s('movido'));
  assert.deepEqual(await nadaMuda(() => lancar(A, 1, 4321)), s('apagado'));
  await salvarMeu(A, 1, { valor: 4400 }); // agora é um gasto pessoal como outro
  assert.deepEqual(await onde(1), { meu: [4400], casa: [] });
});

test('Casa → Meu recusado: versão, ciclo, mês e conta', async () => {
  await lancar(A, 1, 5000);
  await editar(A, 1, 1, 6000);
  for (const v of [1, null]) {
    const r = await nadaMuda(() => paraMeu(A, 1, v));
    assert.deepEqual([r.situacao, r.atual.valor_centavos], ['mudou', 6000]);
  }
  await banco.admin("insert into ciclos (id, dono, inicio, dias, valor_livre_centavos, encerrado_em) values ($1, $2, '2027-04-01', 5, 1, now())", [id(70), A.uid]);
  for (const ciclo of [B.uid, id(70), id(99), null]) assert.deepEqual(await nadaMuda(() => paraMeu(A, 1, 2, ciclo)), s('sem_ciclo'));
  // Uma ocorrência de verdade, ligada à mão a este lançamento.
  await banco.admin(`insert into casa_contas (id, casa_id, descricao, categoria, dia, quem_paga, valor_centavos, primeira_competencia, criado_por) values ($1, $2, 'x', 'x', 30, $3, 1, '2027-04', $3)`, [id(50), CASA, A.uid]);
  await banco.admin(`insert into casa_ocorrencias (id, casa_id, mes_id, conta_id, competencia, dia, descricao, categoria, quem_paga, variavel, previsto_centavos)
    select $1, casa_id, id, $1, '2027-04', '2027-04-30', 'x', 'x', $2, false, 1 from casa_meses where casa_id = $3`, [id(50), A.uid, CASA]);
  await banco.admin('update casa_lancamentos set ocorrencia_id = $1', [id(50)]);
  assert.deepEqual(await nadaMuda(() => paraMeu(A, 1, 2)), s('e_conta'));
  await banco.admin('update casa_lancamentos set ocorrencia_id = null');
  await banco.admin('delete from casa_ocorrencias');
  await banco.admin('delete from casa_contas');
  await hoje('2027-05-01');
  await abrir(A);
  await fechar(A, 6000, 0);
  assert.deepEqual(await nadaMuda(() => paraMeu(A, 1, 2)), s('mes_fechado'));
});

test('ida, volta, ida e apagar: sempre num lugar só', async () => {
  await salvarMeu(A, 1);
  for (const [f, meu, casa] of [[() => paraCasa(A, 1), [], [5000]], [() => paraMeu(A, 1), [5000], []], [() => paraCasa(A, 1), [], [5000]]]) {
    assert.deepEqual(await f(), s('movido'));
    assert.deepEqual(await onde(1), { meu, casa });
  }
  assert.deepEqual(await apagar(A, 1, 2), s('apagado'));
  assert.deepEqual(await onde(1), { meu: [], casa: [] });
  await nadaMuda(() => assert.rejects(salvarMeu(A, 1), RECUSADO));
});

test('ida e volta: a tela antiga de B não acerta a versão, nem para editar nem para apagar', async () => {
  await lancar(A, 1, 10000);
  await paraMeu(A, 1);
  await salvarMeu(A, 1, { valor: 25000 });
  await paraCasa(A, 1);
  for (const f of [() => editar(B, 1, 1, 10000), () => apagar(B, 1, 1), () => paraMeu(A, 1, 1)]) {
    const r = await nadaMuda(f);
    assert.deepEqual([r.situacao, r.atual.valor_centavos, r.atual.versao], ['mudou', 25000, 2]);
  }
  await paraMeu(A, 1, 2);
  await paraCasa(A, 1);
  assert.equal((await linhas('casa_lancamentos'))[0].versao, 3);
});

test('Meu → Casa que chega de novo depois de A trazer o gasto de volta: B não o lê, e o aparelho sabe que ele está no Pessoal', async () => {
  await salvarMeu(A, 1);
  await paraCasa(A, 1, 501);
  await paraMeu(A, 1);
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1, 501)), s('pedido_antigo'));
  assert.deepEqual(await onde(1), { meu: [5000], casa: [] });
  assert.deepEqual((await ler(B)).lancamentos, []);
  // O de outro aparelho, que encontrou o gasto já movido, também conta como atendido.
  await paraCasa(A, 1, 502);
  assert.deepEqual(await paraCasa(A, 1, 503), s('movido'));
  await paraMeu(A, 1, 2);
  for (const p of [502, 503]) assert.deepEqual(await nadaMuda(() => paraCasa(A, 1, p)), s('pedido_antigo'));
  // Uma intenção nova move.
  assert.deepEqual(await paraCasa(A, 1), s('movido'));
  await apagar(B, 1, 3);
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1, 502)), s('movido'));
  // Recusado não é atendido: o mesmo pedido pode valer depois. E um pedido é de um gasto só.
  await salvarMeu(A, 2, { dia: '2027-04-13' });
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 2, 504)), s('nao_pode'));
  await hoje('2027-04-13');
  assert.deepEqual(await paraCasa(A, 2, 504), s('movido'));
  await nadaMuda(() => assert.rejects(paraCasa(A, 1, 504), INVALIDO));
  await nadaMuda(() => assert.rejects(chamar(A, "select casa_mover_para_casa($1, null, 1, 'x', '', now()) r", [id(1)]), INVALIDO));
});

test('B não distingue o que virou Meu do que foi apagado, e não consegue recriá-lo no próprio Pessoal', async () => {
  for (const n of [1, 2]) await lancar(A, n, 5000);
  await paraMeu(A, 1);
  await apagar(A, 2);
  const respostas = async n => {
    const r = [];
    for (const f of [() => editar(B, n, 1, 1), () => apagar(B, n), () => lancar(B, n, 1), () => resolver(B, n, 'descartar'), () => resolver(B, n, 'reabrir_e_lancar'),
      () => paraCasa(B, n), () => paraMeu(B, n), async () => (await quais(B, n)).length, () => salvarMeu(B, n).catch(e => [e.code, e.message, e.detail])]) r.push(await nadaMuda(f));
    return r;
  };
  const virouMeu = await respostas(1);
  assert.deepEqual(virouMeu, await respostas(2));
  assert.equal(virouMeu[7], 1);
  await apagarMeu(A, 1); // A apaga do Pessoal
  assert.deepEqual(await respostas(1), virouMeu);
  await salvarMeu(A, 1); // e desfaz
  assert.deepEqual((await onde(1)).meu, [5000]);
  assert.deepEqual(await nadaMuda(() => resolver(A, 1, 'descartar')), s('sumiu'));
  assert.deepEqual(await quais(A, 1), []);
});

test('valor acima do teto não entra na Casa, e categoria longa demais entra como outros e pode ser editada', async () => {
  await salvarMeu(A, 1, { valor: 100000000 });
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1)), s('valor_alto'));
  await salvarMeu(A, 2, { valor: 99999999, categoria: 'c'.repeat(61) });
  assert.deepEqual(await paraCasa(A, 2), s('movido'));
  assert.equal((await linhas('casa_lancamentos'))[0].categoria, 'outros');
  assert.deepEqual(await editar(B, 2, 1, 5000, { categoria: 'outros' }), s('salvo'));
});

test('a mesma pessoa com o id no próprio Pessoal não o lança também na Casa', async () => {
  await salvarMeu(A, 1);
  assert.deepEqual(await nadaMuda(() => lancar(A, 1, 5000)), s('id_em_uso'));
  assert.deepEqual(await onde(1), { meu: [5000], casa: [] });
});

test('o que outro aparelho mudou no Pessoal não vai para a Casa sem a pessoa ver: nada muda, e a resposta traz o de agora', async () => {
  const MEIO_DIA = '2027-04-10T12:00:00-03:00';
  await salvarMeu(A, 1, { descricao: 'presente' });
  for (const visto of [[5000, 'mercado', 'feira', MEIO_DIA], [4999, 'mercado', 'presente', MEIO_DIA], [5000, 'lazer', 'presente', MEIO_DIA], [5000, null, 'presente', MEIO_DIA],
    [5000, 'mercado', 'presente', '2027-04-10T12:00:00.001-03:00'], [null, null, null, null]]) {
    const r = await nadaMuda(() => paraCasa(A, 1, 700, visto));
    assert.deepEqual([r.situacao, r.atual.descricao, r.atual.valor_centavos], ['mudou', 'presente', 5000]);
  }
  // O pedido não foi gasto, e frações de milissegundo, que o aparelho não guarda, não contam como mudança.
  await admin("update lancamentos set data = data + interval '5 microseconds', categoria = null");
  assert.deepEqual(await paraCasa(A, 1, 700, [5000, null, 'presente', MEIO_DIA]), s('movido'));
  // Movido, o reenvio do mesmo pedido responde igual, com qualquer texto. Para a outra pessoa, nada é dito.
  assert.deepEqual(await nadaMuda(() => paraCasa(A, 1, 700, [1, 'x', 'y', MEIO_DIA])), s('movido'));
  await salvarMeu(A, 2);
  assert.deepEqual(await nadaMuda(() => paraCasa(B, 2, 701, [1, 'x', 'y', MEIO_DIA])), s('sumiu'));
});

test('casa_quais depois de sair da casa: o que a pessoa pôs lá, e só isso', async () => {
  for (const n of [1, 2, 3]) { await salvarMeu(A, n); await paraCasa(A, n); }
  await lancar(A, 4, 100);
  await lancar(B, 5, 100, { pagoPor: B });
  await apagar(B, 2); // de A, apagado por B
  await lancar(B, 6, 100, { pagoPor: B });
  await apagar(B, 6);
  await paraMeu(A, 3); // voltou: é do Pessoal
  await admin('update casa_membros set saiu_em = now() where pessoa = $1', [A.uid]);
  assert.deepEqual((await quais(A, 1, 2, 3, 4, 5, 6, 99)).sort(), [1, 2, 4].map(id));
  assert.deepEqual(await quais(C, 1, 2, 3, 4, 5, 6), []);
});

test('casa_quais: só o que está, espera ou foi apagado na própria casa', async () => {
  await lancar(A, 1, 100);
  await lancar(A, 2, 100);
  await apagar(A, 2);
  await lancar(A, 3, 100);
  await paraMeu(A, 3);
  await salvarMeu(A, 4);
  await lancar(C, 5, 100, { casa: casaDe(C) });
  await hoje('2027-05-01');
  await abrir(A);
  await fechar(A, 100, 0);
  await lancar(A, 6, 100);
  // O 3 virou Meu de A: para B, é igual a apagado.
  for (const [quem, lista] of [[A, [1, 2, 6]], [B, [1, 2, 3, 6]]]) assert.deepEqual((await nadaMuda(() => quais(quem, 1, 1, 2, 3, 4, 5, 6, 99))).sort(), lista.map(id));
  assert.deepEqual(await quais(C, 1, 2, 3, 4, 5, 6), [id(5)]);
  assert.deepEqual(await quais(E, 1, 2, 5), []);
  assert.deepEqual(await quais(A), []);
  assert.deepEqual(await chamar(A, 'select casa_quais(null) r'), []);
});
