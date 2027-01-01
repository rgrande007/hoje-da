// Fechar, pagar, desfazer e reabrir o mês da Casa. Valores inventados, em centavos.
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
const s = (situacao, falta) => falta === undefined ? { situacao } : { situacao, falta };
// Lança em abril o que cada um pagou e passa para maio.
async function abril(deA, deB) {
  if (deA) await lancar(A, 1, deA);
  if (deB) await lancar(B, 2, deB);
  await hoje('2027-05-01');
  await abrir(A);
}
const transferencias = async () => (await admin('select de, para, valor_centavos v from casa_transferencias order by em')).map(t => [t.de === A.uid ? 'A' : 'B', t.para === A.uid ? 'A' : 'B', t.v]);
const estado = async () => (await mes('2027-04-01')).estado;

test('fechar: cedo no último dia, mudou com totais diferentes, e no dia seguinte fecha', async () => {
  await lancar(A, 1, 201000);
  await lancar(B, 2, 385000);
  await chamar(A, `select casa_ajustar('{"dia_acerto": 8}', 1) r`);
  await banco.admin(`update casas set planejado_categorias = '{"mercado": 100}', grupos_categorias = '{"pets": "desejos"}' where id = $1`, [CASA]);
  await hoje('2027-04-30');
  assert.deepEqual(await nadaMuda(() => fechar(A, 201000, 385000)), s('cedo'));
  await hoje('2027-05-01');
  await abrir(A);
  for (const [p1, p2] of [[201000, 385001], [385000, 201000], [null, null]]) {
    assert.deepEqual(await nadaMuda(() => fechar(A, p1, p2)), { situacao: 'mudou', versao: 1, pago_1: 201000, pago_2: 385000 });
  }
  assert.deepEqual(await fechar(B, 201000, 385000), s('fechado', 92000));
  const m = await mes('2027-04-01');
  assert.deepEqual([m.estado, m.pessoa_1, m.pessoa_2, m.pago_1_centavos, m.pago_2_centavos, m.fechado_por, m.escolha], ['fechado', A.uid, B.uid, 201000, 385000, B.uid, null]);
  assert.deepEqual([m.planejado_categorias, m.grupos_categorias], [{ mercado: 100 }, { pets: 'desejos' }]);
  assert.deepEqual(await admin('select pagar_ate::text p from casa_meses where id = $1', [m.id]), [{ p: '2027-05-08' }]);
  for (const quem of [A, B]) assert.deepEqual(await nadaMuda(() => fechar(quem, 201000, 385000)), { situacao: 'ja_fechado', estado: 'fechado', falta: 92000 });
});

test('conta sem valor: falta_preencher antes dos totais, e também no mês em que cabe escolher', async () => {
  const luz = { descricao: 'Luz', categoria: 'luz', dia: 15, quem_paga: B.uid, primeira_competencia: '2027-04', valor_centavos: 20000, variavel: true };
  await chamar(A, 'select casa_conta_criar($1, $2, $3) r', [CASA, id(60), JSON.stringify(luz)]);
  await abril(5000, 0);
  const falta = { situacao: 'falta_preencher', contas: ['Luz'] };
  for (const [p1, p2] of [[5000, 0], [1, 1]]) assert.deepEqual(await nadaMuda(() => fechar(A, p1, p2)), falta);
  await banco.admin("update casa_membros set entrou_em = '2027-05-01T12:00:00-03:00' where pessoa = $1", [B.uid]);
  for (const escolha of [null, 'dividir', 'sem_acerto']) assert.deepEqual(await nadaMuda(() => fechar(A, 5000, 0, escolha)), falta);
  const [o] = await admin("select id from casa_ocorrencias where competencia = '2027-04'");
  assert.deepEqual(await chamar(B, 'select casa_preencher($1, 1, 9000, $2, null) r', [o.id, B.uid]), s('preenchida'));
  assert.deepEqual(await fechar(A, 5000, 0), { situacao: 'mudou', versao: 1, pago_1: 5000, pago_2: 9000 });
  assert.deepEqual(await fechar(A, 5000, 9000, 'dividir'), s('fechado', 2000));
});

test('com uma pessoa só, falta_pessoa', async () => {
  await preparar({ comB: false });
  await abril(5000, 0);
  assert.deepEqual(await nadaMuda(() => fechar(A, 5000, 0)), s('falta_pessoa'));
});

test('empate e mês vazio: quites, pago, sem transferência', async () => {
  await abril(5000, 5000);
  assert.deepEqual(await fechar(A, 5000, 5000), s('quites', 0));
  assert.equal(await estado(), 'pago');
  assert.deepEqual(await transferencias(), []);
  assert.deepEqual(await nadaMuda(() => pagar(A, 90, 0)), s('ja_pago'));
  assert.deepEqual(await nadaMuda(() => desfazer(A)), s('nao_pago'));
  await hoje('2027-06-01');
  await abrir(A);
  assert.deepEqual(await fechar(A, 0, 0, null, '2027-05-01'), s('quites', 0));
});

test('marcar pago duas vezes: ids diferentes ou o mesmo, uma transferência', async () => {
  await abril(201000, 385000);
  assert.deepEqual(await nadaMuda(() => pagar(A, 90, 92000)), s('nao_fechado'));
  await fechar(A, 201000, 385000);
  for (const falta of [91999, -92000, null]) assert.deepEqual(await nadaMuda(() => pagar(A, 90, falta)), { ...s('mudou', 92000), versao: 2 });
  assert.deepEqual(await pagar(B, 90, 92000), s('pago'));
  for (const [quem, n] of [[B, 90], [A, 91]]) assert.deepEqual(await nadaMuda(() => pagar(quem, n, 92000)), s('ja_pago'));
  assert.deepEqual(await transferencias(), [['A', 'B', 92000]]);
  const m = await mes('2027-04-01');
  assert.deepEqual([m.pago_por, (await linhas('casa_transferencias'))[0].marcado_por], [B.uid, B.uid]);
  await assert.rejects(chamar(A, 'select casa_pagar($1, 3, null, 1, 1) r', [m.id]), INVALIDO);
});

test('o pagamento não aconteceu: volta a fechado, e o reenvio atrasado do mesmo pagamento não paga de novo', async () => {
  await abril(201000, 385000);
  await fechar(A, 201000, 385000);
  await pagar(A, 90, 92000);
  assert.deepEqual(await desfazer(B), { situacao: 'desfeito', estado: 'fechado', falta: 92000 });
  assert.deepEqual(await nadaMuda(() => desfazer(B)), s('nao_pago'));
  const m = await mes('2027-04-01');
  assert.deepEqual([m.estado, m.pago_por, m.pago_em], ['fechado', null, null]);
  assert.deepEqual(await nadaMuda(() => pagar(A, 90, 92000)), { ...s('mudou', 92000), versao: 4 });
  assert.deepEqual(await pagar(A, 91, 92000), s('pago'));
  assert.deepEqual(await transferencias(), [['A', 'B', 92000]]);
});

test('id de pagamento de outra casa: resposta neutra, sem erro bruto', async () => {
  await abril(201000, 385000);
  await fechar(A, 201000, 385000);
  const [deC] = await admin('select id from casa_meses where casa_id = $1', [casaDe(C)]);
  await banco.admin('insert into casa_transferencias (id, casa_id, mes_id, de, para, valor_centavos, marcado_por) values ($1, $2, $3, $4, $5, 1, $4)',
    [id(90), casaDe(C), deC.id, C.uid, E.uid]);
  assert.deepEqual(await nadaMuda(() => pagar(A, 90, 92000)), s('id_em_uso'));
  assert.deepEqual(await nadaMuda(() => desfazer(A, 90)), s('nao_pago'));
});

test('reabrir e fechar sem mudar nada: quites; com 385000 dos dois: devolução de B para A', async () => {
  await abril(201000, 385000);
  await fechar(A, 201000, 385000);
  await pagar(A, 90, 92000);
  assert.deepEqual(await reabrir(B), s('reaberto'));
  assert.deepEqual(await nadaMuda(() => reabrir(B)), s('ja_aberto'));
  assert.deepEqual(await fechar(A, 201000, 385000), s('quites', 0));
  assert.deepEqual(await transferencias(), [['A', 'B', 92000]]);
  await reabrir(A);
  await lancar(A, 3, 184000);
  assert.deepEqual(await fechar(A, 385000, 385000), s('fechado', -92000));
  assert.deepEqual(await pagar(B, 91, -92000), s('pago'));
  assert.deepEqual(await transferencias(), [['A', 'B', 92000], ['B', 'A', 92000]]);
  // Desfazer tira só aquela.
  assert.deepEqual(await desfazer(A, 91), { situacao: 'desfeito', estado: 'fechado', falta: -92000 });
  assert.deepEqual(await transferencias(), [['A', 'B', 92000]]);
  assert.equal(await estado(), 'fechado');
});

for (const [quem, valor, totais, falta, nova] of [[B, 10000, [201000, 395000], 5000, ['A', 'B', 5000]], [A, 30000, [231000, 385000], -15000, ['B', 'A', 15000]]]) {
  test(`reaberto depois de pago, com mais ${valor} de ${quem === A ? 'A' : 'B'}: só a diferença`, async () => {
    await abril(201000, 385000);
    await fechar(A, 201000, 385000);
    await pagar(A, 90, 92000);
    await reabrir(A);
    await lancar(quem, 3, valor);
    assert.deepEqual(await fechar(B, ...totais), s('fechado', falta));
    // O reenvio do primeiro pagamento, com o valor antigo ou com o novo, não registra nada.
    for (const f of [92000, falta]) assert.deepEqual(await nadaMuda(() => pagar(A, 90, f)), { ...s('registrado', falta), versao: 5 });
    assert.deepEqual(await pagar(A, 91, falta), s('pago'));
    assert.deepEqual(await transferencias(), [['A', 'B', 92000], nova]);
  });
}

test('reabrir guarda totais e horário do fechamento, e fechar de novo não os apaga', async () => {
  await abril(201000, 385000);
  await fechar(A, 201000, 385000);
  const antes = await mes('2027-04-01');
  await reabrir(B);
  const conferir = m => assert.deepEqual([m.antes_1_centavos, m.antes_2_centavos, m.mudou_desde, m.reaberto_por], [201000, 385000, antes.fechado_em, B.uid]);
  let m = await mes('2027-04-01');
  conferir(m);
  assert.deepEqual([m.estado, m.pago_1_centavos, m.pago_2_centavos, m.pago_por], ['aberto', null, null, null]);
  await lancar(B, 3, 10000);
  await fechar(A, 201000, 395000);
  m = await mes('2027-04-01');
  conferir(m);
  assert.equal(m.pago_2_centavos, 395000);
});

test('casa sem uso por dois meses: os que faltam são criados uma vez, e os antigos continuam abertos', async () => {
  await hoje('2027-06-20');
  await abrir(B);
  assert.deepEqual(await admin('select inicio::text, estado from casa_meses where casa_id = $1 order by 1', [CASA]),
    [{ inicio: '2027-04-01', estado: 'aberto' }, { inicio: '2027-05-01', estado: 'aberto' }, { inicio: '2027-06-01', estado: 'aberto' }]);
  await nadaMuda(() => abrir(A));
});

test('mês que terminou antes de B entrar: escolher, dividir e sem acerto', async () => {
  await abril(100000, 0);
  await banco.admin("update casa_membros set entrou_em = '2027-05-01T09:00:00-03:00' where pessoa = $1", [B.uid]);
  await lancar(B, 2, 20000, { dia: '2027-04-20' }); // B completa o que pagou
  assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 20000)), s('escolher'));
  await nadaMuda(() => assert.rejects(fechar(A, 100000, 20000, 'x'), INVALIDO));

  assert.deepEqual(await fechar(B, 100000, 20000, 'sem_acerto'), s('quites', 0));
  for (const quem of [A, B]) {
    const m = (await ler(quem)).meses[0];
    // Cada um fica com o que pagou.
    assert.deepEqual([m.estado, m.escolha, m.fechado_por, m.pago_1_centavos, m.pago_2_centavos], ['pago', 'sem_acerto', B.uid, 100000, 20000]);
  }
  assert.deepEqual(await transferencias(), []);
  assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 20000, 'dividir')), { situacao: 'ja_fechado', estado: 'pago', falta: 0 });
  assert.deepEqual(await nadaMuda(() => desfazer(A)), s('nao_pago'));

  await reabrir(A);
  assert.equal((await mes('2027-04-01')).escolha, null);
  assert.deepEqual(await fechar(A, 100000, 20000, 'dividir'), s('fechado', -40000));
  assert.equal((await mes('2027-04-01')).escolha, 'dividir');
  await pagar(B, 90, -40000);
  await reabrir(A);
  assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 20000, 'sem_acerto')), s('nao_pode'));
  // Nem quando uma transferência anulou a outra.
  await banco.admin('insert into casa_transferencias (id, casa_id, mes_id, de, para, valor_centavos, marcado_por) values ($1, $2, $3, $4, $5, 40000, $4)',
    [id(91), CASA, (await mes('2027-04-01')).id, A.uid, B.uid]);
  assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 20000, 'sem_acerto')), s('nao_pode'));
});

test('mês em que os dois já estavam: sem acerto não pode, e dividir é o caminho normal', async () => {
  await abril(100000, 20000);
  await banco.admin("update casa_membros set entrou_em = '2027-04-30T23:30:00-03:00' where pessoa = $1", [B.uid]); // o último dia, em Brasília
  assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 20000, 'sem_acerto')), s('nao_pode'));
  assert.deepEqual(await fechar(A, 100000, 20000, 'dividir'), s('fechado', -40000));
  assert.equal((await mes('2027-04-01')).escolha, null);
});

test('gasto ou transferência de quem não está mais na casa: não fecha em silêncio', async () => {
  await abril(100000, 20000);
  await fechar(A, 100000, 20000);
  await pagar(B, 90, -40000);
  await reabrir(A);
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  await entrar(E); // o lugar de B
  await banco.admin("update casa_membros set entrou_em = '2027-04-01T12:00:00-03:00'");
  for (const totais of [[100000, 0], [100000, 20000]]) assert.deepEqual(await nadaMuda(() => fechar(A, ...totais)), s('pagador_de_fora'));
  await editar(A, 2, 1, 20000, { pagoPor: E });
  assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 20000)), s('pagador_de_fora')); // ainda há a transferência de B
  // O fechamento anterior continua dizendo quem eram as pessoas.
  const m = await mes('2027-04-01');
  assert.deepEqual([m.pessoa_1, m.pessoa_2, m.antes_2_centavos], [A.uid, B.uid, 20000]);
});

test('mês fechado é das pessoas da época, mesmo depois de uma sair e outra entrar', async () => {
  await abril(100000, 20000);
  await fechar(A, 100000, 20000);
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  await entrar(E);
  assert.deepEqual(await pagar(E, 90, -40000), s('pago'));
  assert.deepEqual(await transferencias(), [['B', 'A', 40000]]);
  const m = (await ler(E)).meses[0];
  assert.deepEqual([m.pessoa_1, m.pessoa_2], [A.uid, B.uid]);
  assert.equal((await ler(A)).membros.length, 3);
});

test('fechamento sem acerto que chega atrasado, depois de reabrirem: mudou, e nada fecha', async () => {
  await abril(100000, 0);
  await banco.admin("update casa_membros set entrou_em = '2027-05-01T09:00:00-03:00' where pessoa = $1", [B.uid]);
  const velho = () => fechar(A, 100000, 0, 'sem_acerto', '2027-04-01', 1);
  assert.deepEqual(await velho(), s('quites', 0));
  assert.deepEqual(await nadaMuda(velho), { situacao: 'ja_fechado', estado: 'pago', falta: 0 });
  await reabrir(B);
  for (const v of [1, 2, 4, null]) {
    assert.deepEqual(await nadaMuda(() => fechar(A, 100000, 0, 'sem_acerto', '2027-04-01', v)), { situacao: 'mudou', versao: 3, pago_1: 100000, pago_2: 0 });
  }
  assert.deepEqual(await fechar(B, 100000, 0, 'dividir'), s('fechado', -50000));
});

test('reabertura que chega atrasada, depois de fecharem de novo: mudou, e o mês continua fechado', async () => {
  await abril(100000, 20000);
  await fechar(A, 100000, 20000);
  const velha = () => reabrir(A, 2);
  assert.deepEqual(await velha(), s('reaberto'));
  assert.deepEqual(await nadaMuda(velha), s('ja_aberto'));
  await fechar(B, 100000, 20000);
  for (const f of [velha, () => reabrir(A, null)]) assert.deepEqual(await nadaMuda(f), { situacao: 'mudou', versao: 4, estado: 'fechado' });
  await pagar(B, 90, -40000);
  assert.deepEqual(await nadaMuda(() => reabrir(A, 4)), { situacao: 'mudou', versao: 5, estado: 'pago' });
});

test('desfazer que chega atrasado não tira o pagamento novo; com o mês reaberto, nada sai', async () => {
  await abril(100000, 20000);
  await fechar(A, 100000, 20000);
  await pagar(B, 90, -40000);
  const velho = () => desfazer(A, 90, 3);
  assert.equal((await velho()).situacao, 'desfeito');
  await pagar(B, 91, -40000);
  assert.deepEqual(await nadaMuda(velho), s('nao_pago'));
  assert.deepEqual(await nadaMuda(() => desfazer(A, 91, 3)), { situacao: 'mudou', versao: 5, estado: 'pago', falta: 0 });
  await reabrir(A);
  assert.deepEqual(await nadaMuda(() => desfazer(A, 91)), s('nao_fechado'));
  assert.deepEqual(await nadaMuda(() => desfazer(A, 99)), s('nao_pago'));
});

test('um pagamento que não aconteceu sai pelo id, mesmo não sendo o último e com o mês só fechado', async () => {
  await abril(201000, 385000);
  await fechar(A, 201000, 385000);
  await pagar(A, 90, 92000);
  await reabrir(A);
  await lancar(B, 3, 10000);
  await fechar(A, 201000, 395000); // falta 5000
  assert.deepEqual(await desfazer(B, 90), { situacao: 'desfeito', estado: 'fechado', falta: 97000 });
  await pagar(A, 91, 97000);
  await reabrir(A);
  await editar(B, 3, 1, 20000, { pagoPor: B });
  await fechar(A, 201000, 405000);
  await pagar(A, 92, 5000);
  assert.deepEqual(await desfazer(A, 91), { situacao: 'desfeito', estado: 'fechado', falta: 97000 }); // pago, e não era a última
  assert.deepEqual(await transferencias(), [['A', 'B', 5000]]);
  // Sem ela, a conta pode já estar certa.
  await reabrir(A);
  await editar(A, 3, 2, 10000, { pagoPor: B });
  await editar(A, 1, 1, 395000);
  assert.deepEqual(await fechar(A, 395000, 395000), s('fechado', -5000));
  assert.deepEqual(await desfazer(A, 92), { situacao: 'desfeito', estado: 'pago', falta: 0 });
  const m = await mes('2027-04-01');
  assert.deepEqual([m.estado, m.pago_por], ['pago', null]);
});

test('o id do pagamento não pode ser o de um lançamento, de quem quer que seja, e a resposta não diz qual', async () => {
  await lancar(A, 1, 1000);
  await lancar(A, 2, 1000);
  await apagar(A, 2);
  await lancar(C, 3, 1000, { casa: casaDe(C) });
  await abril(0, 0);
  await fechar(A, 1000, 0);
  for (const n of [1, 2, 3]) assert.deepEqual(await nadaMuda(() => pagar(B, n, -500)), s('id_em_uso'));
  await pagar(B, 90, -500);
  assert.deepEqual(await nadaMuda(() => lancar(A, 90, 1, { dia: '2027-05-01' })), s('id_em_uso'));
  await desfazer(B, 90);
  assert.deepEqual(await nadaMuda(() => lancar(A, 90, 1, { dia: '2027-05-01' })), s('id_em_uso')); // e não `apagado`: o gasto não se perde
  assert.deepEqual(await nadaMuda(() => apagar(A, 90)), s('sumiu'));
});

test('a soma do mês não estoura com gastos no teto', async () => {
  for (let n = 200; n < 250; n++) assert.deepEqual(await lancar(A, n, 99999999), s('lancado'));
  await abril(0, 0);
  const total = 50 * 99999999;
  assert.deepEqual(await fechar(A, total, 0), s('fechado', -Math.trunc(total / 2)));
  // Um pagamento tem o teto de um gasto: a diferença sai em partes.
  let falta = Math.trunc(total / 2);
  await nadaMuda(() => assert.rejects(pagar(B, 90, -falta), INVALIDO));
  for (let n = 90; falta > 0; n++) {
    const valor = Math.min(falta, 99999999);
    falta -= valor;
    assert.equal((await pagar(B, n, -falta - valor, undefined, valor)).situacao, falta ? 'registrado' : 'pago');
  }
  assert.equal((await ler(B)).meses[0].pago_1_centavos, total);
});

test('pagamento de valor diferente: o mês continua fechado com o que falta, e o próximo cobre só isso', async () => {
  await abril(100000, 384000);
  await fechar(A, 100000, 384000); // falta 142000, de A para B
  const parte = () => pagar(A, 90, 142000, 2, 120000);
  assert.deepEqual(await parte(), { ...s('registrado', 22000), versao: 3 });
  assert.deepEqual(await nadaMuda(parte), { ...s('registrado', 22000), versao: 3 }); // a resposta perdida
  let m = await mes('2027-04-01');
  assert.deepEqual([m.estado, m.pago_por, m.pago_em], ['fechado', null, null]);
  // Quem ainda via 142000 não paga por cima, com a versão velha ou com a nova.
  for (const v of [2, 3]) assert.deepEqual(await nadaMuda(() => pagar(B, 91, 142000, v)), { ...s('mudou', 22000), versao: 3 });
  assert.deepEqual(await pagar(B, 91, 22000), s('pago'));
  assert.deepEqual(await nadaMuda(parte), s('ja_pago'));
  assert.deepEqual(await transferencias(), [['A', 'B', 120000], ['A', 'B', 22000]]);
  m = await mes('2027-04-01');
  assert.deepEqual([m.estado, m.pago_por], ['pago', B.uid]);
});

test('transferiu a mais: a diferença volta no sentido contrário', async () => {
  await abril(100000, 384000);
  await fechar(A, 100000, 384000);
  assert.deepEqual(await pagar(A, 90, 142000, undefined, 150000), { ...s('registrado', -8000), versao: 3 });
  assert.equal((await mes('2027-04-01')).estado, 'fechado');
  assert.deepEqual(await pagar(B, 91, -8000, undefined, 3000), { ...s('registrado', -5000), versao: 4 });
  assert.deepEqual(await pagar(B, 92, -5000), s('pago'));
  assert.deepEqual(await transferencias(), [['A', 'B', 150000], ['B', 'A', 3000], ['B', 'A', 5000]]);
});

test('desfazer um de vários pagamentos refaz o resto', async () => {
  await abril(100000, 384000);
  await fechar(A, 100000, 384000);
  await pagar(A, 90, 142000, undefined, 100000);
  await pagar(A, 91, 42000, undefined, 30000);
  await pagar(A, 92, 12000);
  assert.deepEqual(await desfazer(B, 90), { situacao: 'desfeito', estado: 'fechado', falta: 100000 });
  assert.deepEqual(await nadaMuda(() => pagar(A, 90, 142000, 2, 100000)), { ...s('mudou', 100000), versao: 6 }); // desfeito não volta
  assert.deepEqual(await desfazer(B, 91), { situacao: 'desfeito', estado: 'fechado', falta: 130000 });
  assert.deepEqual(await pagar(A, 93, 130000, undefined, 142000), { ...s('registrado', -12000), versao: 8 });
  // Tirado o que sobrava, a conta fica certa sem pagamento novo.
  assert.deepEqual(await desfazer(A, 92), { situacao: 'desfeito', estado: 'pago', falta: 0 });
  assert.deepEqual(await transferencias(), [['A', 'B', 142000]]);
});

test('o valor do pagamento é de 1 centavo até o teto de um gasto', async () => {
  await abril(100000, 384000);
  await fechar(A, 100000, 384000);
  for (const valor of [0, -1, 100000000, null]) await nadaMuda(() => assert.rejects(pagar(A, 90, 142000, undefined, valor), INVALIDO));
  assert.deepEqual(await pagar(A, 90, 142000, undefined, 1), { ...s('registrado', 141999), versao: 3 });
  assert.deepEqual(await admin("select pg_get_function_identity_arguments(oid) a from pg_proc where proname = 'casa_pagar'"),
    [{ a: 'p_mes uuid, p_versao integer, p_id uuid, p_falta bigint, p_valor bigint' }]);
});

test('tela antiga com a mesma falta também não paga: a versão do mês é que decide', async () => {
  await abril(100000, 20000);
  await fechar(A, 100000, 20000);
  await pagar(B, 90, -40000);
  await desfazer(A, 90); // B ainda não viu
  for (const v of [2, 3, null]) assert.deepEqual(await nadaMuda(() => pagar(B, 91, -40000, v)), { ...s('mudou', -40000), versao: 4 });
  assert.deepEqual(await pagar(B, 91, -40000, 4), s('pago'));
});
