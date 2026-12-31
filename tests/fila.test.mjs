// Diferença entre estados e fila local (src/dados/fila.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { garantirIds } from '../src/dados/converter.js';
import { calcularOperacoes, contarIgnorados, criarFila } from '../src/dados/fila.js';
import { memoria } from './apoio-sync.mjs';

const tx = (n, tipo, valor, data) =>
  ({ id: `00000000-0000-4000-8000-0000000000${n}`, tipo, valor, descricao: '', categoria: 'outros', data });

const gasto = tx('01', 'gasto', 19.99, '2026-12-07T15:00:00.000Z');
const extra = tx('02', 'extra', 150, '2026-12-08T15:00:00.000Z');
const novoGasto = tx('03', 'gasto', 0.1 + 0.2, '2026-12-09T15:00:00.000Z');

// Já com ids, como o estado que o app guarda depois do garantirIds.
const base = () => garantirIds({
  configurado: true,
  valorMensal: 3000,
  diasDoMes: 30,
  dataInicio: '2026-12-05T03:00:00.000Z',
  transacoes: [extra, gasto], // o app guarda o mais novo primeiro
  ciclosAnteriores: [],
});

const resumo = ops => ops.map(o => [o.tipo, o.tabela, o.linha?.id ?? o.id]);

// Como o handleNovoMes vai deixar o estado (o ciclo arquivado mantém o id).
const encerrar = (s, saldoAnterior = 0) => ({
  configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], saldoAnterior,
  ciclosAnteriores: [...s.ciclosAnteriores, {
    id: s.cicloId, dataInicio: s.dataInicio, dataFim: '2026-12-28T12:00:00.000Z',
    diasDoMes: s.diasDoMes, valorMensal: s.valorMensal, transacoes: s.transacoes,
    totalGastos: 19.99, totalEntradas: 150, saldoFinal: 3130.01,
  }],
});

test('lançamento novo gera um salvar', () => {
  const antes = base();
  const ops = calcularOperacoes(antes, { ...antes, transacoes: [novoGasto, ...antes.transacoes] });
  assert.deepEqual(resumo(ops), [['salvar', 'lancamentos', novoGasto.id]]);
  assert.equal(ops[0].linha.valor_centavos, 30);
  assert.equal(ops[0].linha.ciclo_id, antes.cicloId);
});

test('lançamento editado gera um salvar com o mesmo id', () => {
  const antes = base();
  const ops = calcularOperacoes(antes, { ...antes, transacoes: [extra, { ...gasto, descricao: 'Feira' }] });
  assert.deepEqual(resumo(ops), [['salvar', 'lancamentos', gasto.id]]);
  assert.equal(ops[0].linha.descricao, 'Feira');
});

test('lançamento removido gera um apagar', () => {
  const antes = base();
  const ops = calcularOperacoes(antes, { ...antes, transacoes: [extra] });
  assert.deepEqual(ops, [{ tipo: 'apagar', tabela: 'lancamentos', id: gasto.id }]);
});

test('novo ciclo: salva o ciclo arquivado, o novo ciclo e nenhum lançamento a mais', () => {
  const antes = base();
  const encerrado = encerrar(antes);
  const fechou = calcularOperacoes(antes, encerrado);
  assert.deepEqual(resumo(fechou), [['salvar', 'ciclos', antes.cicloId]]);
  assert.equal(fechou[0].linha.encerrado_em, '2026-12-28T12:00:00.000Z');

  const novo = garantirIds({
    ...encerrado, configurado: true, valorMensal: 2500, dataInicio: '2026-12-28T13:00:00.000Z',
  });
  assert.deepEqual(resumo(calcularOperacoes(encerrado, novo)), [['salvar', 'ciclos', novo.cicloId]]);
  assert.deepEqual(resumo(calcularOperacoes(antes, novo)),
    [['salvar', 'ciclos', antes.cicloId], ['salvar', 'ciclos', novo.cicloId]]);
});

test('estados iguais não geram operações', () => {
  const s = base();
  assert.deepEqual(calcularOperacoes(s, s), []);
});

// calcularOperacoes não chama garantirIds: depende de quem chama ter guardado os ids.
test('ids estáveis depois de garantirIds não geram operações à toa', () => {
  const s = garantirIds({ ...base(), cicloId: undefined, transacoes: [{ ...gasto, id: 'tx-antigo' }] });
  const recarregado = garantirIds(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(calcularOperacoes(s, recarregado), []);
});

test('diferença só de soma em ponto flutuante não gera operação', () => {
  const antes = encerrar(base());
  const depois = structuredClone(antes);
  depois.ciclosAnteriores[0].saldoFinal = 3130.0100000000002;
  assert.deepEqual(calcularOperacoes(antes, depois), []);
});

test('ciclo vem antes dos lançamentos dele, e os lançamentos vão do mais antigo ao mais novo', () => {
  const s = base();
  assert.deepEqual(resumo(calcularOperacoes(null, s)), [
    ['salvar', 'ciclos', s.cicloId],
    ['salvar', 'lancamentos', gasto.id],
    ['salvar', 'lancamentos', extra.id],
  ]);
});

test('"recomeçar do zero" apaga lançamentos antes dos ciclos', () => {
  const antes = encerrar(base(), -87.45);
  const zero = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };
  assert.deepEqual(calcularOperacoes(antes, zero), [
    { tipo: 'salvar', tabela: 'perfis', linha: { saldo_pendente_centavos: 0 } },
    { tipo: 'apagar', tabela: 'lancamentos', id: gasto.id },
    { tipo: 'apagar', tabela: 'lancamentos', id: extra.id },
    { tipo: 'apagar', tabela: 'ciclos', id: antes.ciclosAnteriores[0].id },
  ]);
});

test('perfis só é salvo quando o saldo pendente muda, depois de ciclos e lançamentos', () => {
  const antes = base();
  const ops = calcularOperacoes(antes, encerrar(antes, 12.34));
  assert.deepEqual(ops.map(o => o.tabela), ['ciclos', 'perfis']);
  assert.deepEqual(ops[1], { tipo: 'salvar', tabela: 'perfis', linha: { saldo_pendente_centavos: 1234 } });
  const igual = encerrar(antes, 12.34);
  assert.deepEqual(calcularOperacoes(igual, igual), []);
});

test('lançamento que o banco recusa é contado e não apaga o que já estava salvo', () => {
  const antes = base();
  const depois = { ...antes, transacoes: [extra, { ...gasto, valor: 0.004 }] };
  assert.deepEqual(calcularOperacoes(antes, depois), []);
  assert.equal(contarIgnorados(depois), 1);
  assert.equal(contarIgnorados(antes), 0);
});

test('lançamentos que mudam de ciclo: salva o ciclo novo, regrava os lançamentos e só então apaga o antigo', () => {
  const antes = base();
  const depois = { ...antes, cicloId: '00000000-0000-4000-8000-0000000000aa' };
  const ops = calcularOperacoes(antes, depois);
  assert.deepEqual(resumo(ops), [
    ['salvar', 'ciclos', depois.cicloId],
    ['salvar', 'lancamentos', gasto.id],
    ['salvar', 'lancamentos', extra.id],
    ['apagar', 'ciclos', antes.cicloId],
  ]);
  assert.ok(ops.slice(1, 3).every(o => o.linha.ciclo_id === depois.cicloId));
});

test('ciclos sem data não geram operações depois do garantirIds', () => {
  const s = garantirIds({
    ...base(), dataInicio: null,
    ciclosAnteriores: [{ transacoes: [] }],
  });
  assert.deepEqual(calcularOperacoes(s, s), []);
});

const op = n => ({ tipo: 'apagar', tabela: 'lancamentos', id: String(n) });

test('fila sobrevive a recarregar (lê do armazenamento)', () => {
  const armazenamento = memoria();
  const fila = criarFila(armazenamento, 'fila');
  assert.deepEqual(fila.ler(), []);
  fila.acrescentar([op(1)]);
  fila.acrescentar([op(2), op(3)]);
  const depois = criarFila(armazenamento, 'fila');
  assert.deepEqual(depois.ler(), [op(1), op(2), op(3)]);
  assert.equal(depois.tamanho(), 3);
});

test('fila com conteúdo corrompido no armazenamento volta vazia, sem lançar erro', () => {
  for (const lixo of ['{quebrado', '{"a":1}', 'null', '"texto"']) {
    const fila = criarFila(memoria({ fila: lixo }), 'fila');
    assert.deepEqual(fila.ler(), [], lixo);
    assert.equal(fila.tamanho(), 0);
    fila.acrescentar([op(1)]);
    assert.deepEqual(fila.ler(), [op(1)]);
  }
});

test('conteúdo corrompido da versão anterior fica como está: ninguém grava por cima', () => {
  const armazenamento = memoria({ fila: '{quebrado' });
  const fila = criarFila(armazenamento, 'fila');
  fila.acrescentar([op(1), op(2)]);
  fila.retirar(1);
  assert.equal(armazenamento.getItem('fila'), '{quebrado');
  assert.deepEqual(fila.ler(), [op(2)]);
});

test('fila sã não cria cópia', () => {
  const armazenamento = memoria();
  const fila = criarFila(armazenamento, 'fila');
  fila.acrescentar([op(1)]);
  fila.retirar(1);
  assert.equal(armazenamento.getItem('fila_corrompida'), null);
});

test('retirar(n) remove só os n primeiros', () => {
  const armazenamento = memoria();
  const fila = criarFila(armazenamento, 'fila');
  fila.acrescentar([op(1), op(2), op(3)]);
  fila.retirar(2);
  assert.deepEqual(criarFila(armazenamento, 'fila').ler(), [op(3)]);
  fila.retirar(0);
  assert.equal(fila.tamanho(), 1);
});

test('armazenamento cheio: acrescentar lança erro e a fila fica como estava', () => {
  const armazenamento = memoria();
  const fila = criarFila(armazenamento, 'fila');
  fila.acrescentar([op(1)]);
  armazenamento.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => fila.acrescentar([op(2)]), /QuotaExceededError/);
  assert.deepEqual(fila.ler(), [op(1)]);
});

// ─── Duas abas ──────────────────────────────────────────────────────────────
// Uma aba que ainda não viu o que a outra gravou: lê uma foto do armazenamento e grava no de verdade.
function abaAtrasada(real) {
  const chaves = Array.from({ length: real.length }, (_, i) => real.key(i)), foto = memoria(Object.fromEntries(chaves.map(k => [k, real.getItem(k)])));
  return { ...foto, get length() { return foto.length; }, setItem(k, v) { foto.setItem(k, v); real.setItem(k, v); }, removeItem(k) { foto.removeItem(k); real.removeItem(k); } };
}

test('duas abas: o que uma acrescenta não some quando a outra, atrasada, acrescenta, retira ou troca', () => {
  const real = memoria(), a = criarFila(real, 'fila');
  a.acrescentar([op(1), op(2)]);
  const b = criarFila(abaAtrasada(real), 'fila'), lidas = b.ler();
  a.acrescentar([op(3)]);
  b.retirar(lidas.slice(0, 1));
  assert.deepEqual(a.ler(), [op(2), op(3)]);
  b.ler();
  b.trocar([{ ...op(2), adiada: true }]);
  b.acrescentar([op(4)]);
  assert.deepEqual(a.ler().map(o => o.id).sort(), ['2', '3', '4']);
});

test('fila da versão anterior: vem antes, sai conforme é enviada, e a aba antiga continua podendo usá-la', () => {
  const real = memoria({ fila: JSON.stringify([op(1), op(2), op(3)]) }), fila = criarFila(real, 'fila');
  fila.acrescentar([op(4)]);
  const lidas = fila.ler();
  assert.deepEqual(lidas.map(o => o.id), ['1', '2', '3', '4']);
  real.setItem('fila', JSON.stringify([...JSON.parse(real.getItem('fila')), op(5)])); // a aba antiga
  fila.retirar(lidas.slice(0, 3));
  assert.deepEqual([JSON.parse(real.getItem('fila')), fila.ler()], [[op(5)], [op(5), op(4)]]);
  fila.trocar([op(4), { ...op(5), adiada: true }]);
  assert.deepEqual([real.getItem('fila'), fila.ler()], [null, [op(4), { ...op(5), adiada: true }]]);
});

test('aba antiga que grava no instante em que a nova retira: a operação dela volta', () => {
  const real = memoria({ fila: JSON.stringify([op(1)]) }), fila = criarFila(real, 'fila');
  fila.retirar(fila.ler());
  assert.equal(fila.mudouFora({ key: 'fila', newValue: JSON.stringify([op(1), op(2)]) }), true); // o aviso chega depois
  assert.deepEqual(fila.ler(), [op(2)]);
  fila.mudouFora({ key: 'fila', newValue: JSON.stringify([op(1), op(2)]) });
  assert.equal(fila.tamanho(), 1);
  assert.equal(fila.mudouFora({ key: 'outra', newValue: '[]' }), false);
});

test('a ordem não depende do relógio do aparelho', () => {
  const real = memoria(), agora = Date.now;
  try {
    criarFila(real, 'fila').acrescentar([op(1)]);
    Date.now = () => agora() - 864e5;
    criarFila(real, 'fila').acrescentar([op(2)]);
  } finally { Date.now = agora; }
  assert.deepEqual(criarFila(real, 'fila').ler(), [op(1), op(2)]);
});
