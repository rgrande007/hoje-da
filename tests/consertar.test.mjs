// Contas que já têm conflito de dois aparelhos (src/dados/consertar.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { consertar, idDoProximo } from '../src/dados/consertar.js';
import { linhasParaEstado } from '../src/dados/converter.js';

const uid = '00000000-0000-4000-8000-00000000000a';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const AGORA = Date.UTC(2026, 11, 20);
const ciclo = (cid, dia, extra = {}) => ({ id: cid, inicio: `2026-12-${dia}T03:00:00+00:00`, dias: 10, valor_livre_centavos: 100000, encerrado_em: null, total_gastos_centavos: null, total_entradas_centavos: null, saldo_final_centavos: null, criado_em: `2026-12-${dia}T12:00:00+00:00`, ...extra });
const fechado = (cid, dia, em, gastos, extra) => ciclo(cid, dia, { encerrado_em: `2026-12-${em}T15:00:00+00:00`, total_gastos_centavos: gastos, total_entradas_centavos: 0, saldo_final_centavos: 100000 - gastos, ...extra });
let n = 0;
const lanc = (cid, dia, valor) => ({ id: id(++n), ciclo_id: cid, tipo: 'gasto', valor_centavos: valor, categoria: null, descricao: 'x', data: `2026-12-${dia}T15:00:00+00:00`, origem: 'tela', seq: n });
const consertado = (dados, agora = AGORA) => {
  const r = consertar(dados, uid, agora);
  assert.equal(consertar(r, uid, agora).mudancas, null, 'consertar de novo não muda mais nada');
  assert.equal(r.lancamentos.length, dados.lancamentos.length);
  return { ...r, estado: linhasParaEstado({ ...r, saldoPendenteCentavos: 0 }) };
};
const A = id(900), B = id(901), C = id(902);

test('dois ciclos abertos do mesmo dia (de antes desta versão): os lançamentos ficam juntos num só', () => {
  const { estado, ciclos } = consertado({ ciclos: [fechado(A, '01', '10', 1000), ciclo(B, '10'), ciclo(C, '10', { criado_em: '2026-12-10T12:05:00+00:00' })],
    lancamentos: [lanc(A, '05', 1000), lanc(B, '11', 700), lanc(C, '11', 900)] });
  assert.deepEqual([estado.cicloId, estado.transacoes.length, estado.ciclosAnteriores.length], [C, 2, 1]);
  assert.equal(ciclos.filter(c => !c.encerrado_em).length, 1);
});

test('dois abertos em dias diferentes: o mais antigo é encerrado, com os totais dele', () => {
  const { estado, mudancas } = consertado({ ciclos: [ciclo(A, '01'), ciclo(B, '10')], lancamentos: [lanc(A, '05', 1000), lanc(A, '12', 300), lanc(B, '11', 700)] });
  assert.equal(estado.cicloId, B);
  assert.deepEqual(estado.transacoes.map(t => t.valor), [3, 7]); // o do dia 12 é do ciclo do dia 12
  assert.deepEqual([estado.ciclosAnteriores[0].totalGastos, estado.ciclosAnteriores[0].saldoFinal], [10, 990]);
  assert.deepEqual(mudancas.ciclos.map(c => c.id), [A]);
});

test('ciclo encerrado pelo conserto: o lançamento que chega depois também conta nos totais dele', () => {
  const um = consertado({ ciclos: [ciclo(A, '01'), ciclo(B, '10')], lancamentos: [lanc(A, '05', 1000)] });
  const { estado } = consertado({ ciclos: um.ciclos, lancamentos: [...um.lancamentos, lanc(A, '06', 500)] });
  assert.deepEqual([estado.ciclosAnteriores[0].totalGastos, estado.ciclosAnteriores[0].saldoFinal, estado.valorMensal], [15, 985, 1000]);
});

test('ciclo recém-criado: pode ser uma cópia sendo recuperada, e nada é juntado ainda', () => {
  const dados = { ciclos: [ciclo(A, '01'), ciclo(B, '01', { criado_em: new Date(AGORA - 60000).toISOString() })], lancamentos: [lanc(A, '05', 1000)] };
  assert.equal(consertar(dados, uid, AGORA).mudancas, null);
  assert.equal(consertado(dados, AGORA + 120000).ciclos.filter(c => !c.encerrado_em).length, 1);
});

test('lançamento que chega ao ciclo já juntado vai para o que ficou', () => {
  const vazio = { encerrado_em: '2026-12-10T03:00:00+00:00', valor_livre_centavos: 0, total_gastos_centavos: 0, total_entradas_centavos: 0, saldo_final_centavos: 0 };
  const { estado } = consertado({ ciclos: [ciclo(B, '10', vazio), ciclo(C, '10')], lancamentos: [lanc(B, '12', 500)] });
  assert.deepEqual([estado.transacoes.length, estado.ciclosAnteriores.length], [1, 0]);
});

test('o gêmeo que começa antes: o ciclo que fica passa a cobrir os lançamentos dele', () => {
  const levou = idDoProximo(uid, A, true), zero = idDoProximo(uid, A, false);
  const { estado } = consertado({ ciclos: [fechado(A, '01', '10', 0), ciclo(zero, '10'), ciclo(levou, '12')], lancamentos: [lanc(zero, '10', 500)] });
  assert.deepEqual([estado.dataInicio, estado.diasDoMes, estado.transacoes.length], ['2026-12-10T03:00:00.000Z', 12, 1]);
});

test('o único ciclo aberto nunca é juntado a um encerrado; com outro aberto, é', () => {
  const x = idDoProximo(uid, A, true), y = idDoProximo(uid, A, false), z = idDoProximo(uid, x, true);
  const dados = { ciclos: [fechado(A, '01', '10', 0), fechado(x, '10', '12', 0), ciclo(y, '10')], lancamentos: [lanc(y, '11', 500)] };
  assert.equal(consertado(dados).estado.cicloId, y);
  const { estado } = consertado({ ...dados, ciclos: [...dados.ciclos, ciclo(z, '12')] });
  assert.deepEqual([estado.cicloId, estado.ciclosAnteriores.length], [z, 2]);
  // Do mesmo dia, sem parentesco: também não.
  assert.equal(consertado({ ciclos: [fechado(A, '10', '10', 0), ciclo(B, '10')], lancamentos: [] }).estado.cicloId, B);
});

test('a diferença atravessa os ciclos seguintes até o atual', () => {
  const b = idDoProximo(uid, A, true), c = idDoProximo(uid, b, true);
  const { estado } = consertado({ ciclos: [fechado(A, '01', '05', 0), fechado(b, '05', '10', 0), ciclo(c, '10')], lancamentos: [lanc(A, '03', 2500)] });
  assert.deepEqual([estado.ciclosAnteriores.map(x => x.saldoFinal), estado.valorMensal], [[975, 975], 975]);
});

test('dois ciclos nasceram do mesmo: o que levou o saldo é acertado, mesmo com o outro na frente', () => {
  const levou = idDoProximo(uid, A, true), zero = idDoProximo(uid, A, false);
  const { ciclos } = consertado({ ciclos: [fechado(A, '01', '10', 0), ciclo(zero, '10'), fechado(levou, '11', '12', 0)], lancamentos: [lanc(A, '03', 2500)] });
  assert.deepEqual(ciclos.map(c => c.valor_livre_centavos), [100000, 100000, 97500]);
});

test('dois abertos, e o que vem depois é o anterior do outro: o conserto não falha', () => {
  const filho = idDoProximo(uid, B, true);
  const { ciclos } = consertado({ ciclos: [ciclo(filho, '05'), ciclo(B, '10')], lancamentos: [] });
  assert.equal(ciclos.filter(c => !c.encerrado_em).length, 1);
});

test('totais antigos que não fecham ficam como estão: não dá para saber para onde foi o saldo', () => {
  assert.equal(consertar({ ciclos: [fechado(A, '01', '10', 5000), ciclo(B, '10')], lancamentos: [lanc(A, '05', 1000)] }, uid, AGORA).mudancas, null);
  assert.equal(consertar({ ciclos: [fechado(A, '01', '10', 5000)], lancamentos: [lanc(A, '05', 1000)] }, uid, AGORA).mudancas, null);
});
