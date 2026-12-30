// Conversão entre o estado do app e as linhas do banco (src/dados/converter.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ehUuid, garantirIds, estadoParaLinhas, linhasParaEstado } from '../src/dados/converter.js';

const { carregar } = createRequire(import.meta.url)('./extrair.js');
// O sanitizeState real do app: o estado de exemplo passa por ele, como o que vem do localStorage.
const { sanitizeState } = carregar(['novoId', 'sanitizeState']);
const limpar = s => JSON.parse(JSON.stringify(sanitizeState(JSON.parse(JSON.stringify(s)))));

const tx = (id, tipo, valor, data, categoria = 'alimentacao', descricao = '') =>
  ({ id, tipo, valor, descricao, categoria, data });

// Ciclo arquivado com os campos que handleNovoMes grava.
const arquivado = (mes, n) => ({
  dataInicio: `2026-${mes}-05T03:00:00.000Z`,
  dataFim: `2026-${mes}-28T22:14:09.123Z`,
  diasDoMes: 30,
  valorMensal: 3000,
  transacoes: [
    tx(`00000000-0000-4000-8000-0000000000${n}1`, 'extra', 200, `2026-${mes}-20T15:00:00.000Z`, 'salario', 'Bico'),
    tx(`tx-antigo-${n}`, 'gasto', 45.9, `2026-${mes}-10T15:00:00.000Z`, 'transporte', 'Ônibus'),
  ],
  totalGastos: 45.9,
  totalEntradas: 200,
  saldoFinal: n === 1 ? -120.35 : 3154.1,
});

// 1 ciclo atual e 2 arquivados, como handleIniciar/handleEntrada deixam o estado.
const estadoExemplo = () => limpar({
  configurado: true,
  valorMensal: 3154.1,
  diasDoMes: 31,
  dataInicio: '2026-12-05T03:00:00.000Z',
  transacoes: [
    tx('11111111-1111-4111-8111-111111111111', 'gasto', 19.99, '2026-12-08T21:37:42.517Z', 'lazer', 'Cinema'),
    tx('tx-lq2x-abc12345', 'gasto', 0.3, '2026-12-07T15:00:00.000Z'),
    // mesmo horário (meio-dia): a ordem do app é o mais novo primeiro
    tx('22222222-2222-4222-8222-222222222222', 'extra', 150, '2026-12-07T15:00:00.000Z', 'outros', 'Venda'),
  ],
  ciclosAnteriores: [arquivado('10', 1), arquivado('11', 2)],
});

const idaEVolta = s => linhasParaEstado(estadoParaLinhas(s));

test('ida e volta devolve o mesmo estado', () => {
  const s = garantirIds(estadoExemplo());
  assert.deepEqual(idaEVolta(s), s);
});

test('as linhas usam exatamente as colunas das tabelas', () => {
  const { ciclos, lancamentos, saldoPendenteCentavos } = estadoParaLinhas(garantirIds(estadoExemplo()));
  assert.equal(ciclos.length, 3);
  assert.equal(lancamentos.length, 7);
  assert.equal(saldoPendenteCentavos, 0);
  for (const c of ciclos) {
    assert.deepEqual(Object.keys(c), ['id', 'inicio', 'dias', 'valor_livre_centavos', 'encerrado_em',
      'total_gastos_centavos', 'total_entradas_centavos', 'saldo_final_centavos']);
  }
  for (const l of lancamentos) {
    assert.deepEqual(Object.keys(l), ['id', 'ciclo_id', 'tipo', 'valor_centavos', 'categoria', 'descricao', 'data', 'origem']);
    assert.equal(l.origem, 'tela');
    assert.ok(ciclos.some(c => c.id === l.ciclo_id));
  }
  const atual = ciclos.filter(c => c.encerrado_em === null);
  assert.equal(atual.length, 1);
  assert.equal(atual[0].valor_livre_centavos, 315410);
  assert.equal(atual[0].total_gastos_centavos, null);
});

test('19,99 e 0,1 + 0,2 viram 1999 e 30 centavos e voltam iguais', () => {
  const s = garantirIds(estadoExemplo());
  s.transacoes[0].valor = 19.99;
  s.transacoes[1].valor = 0.1 + 0.2;
  const linhas = estadoParaLinhas(s);
  const [a, b] = linhas.lancamentos.filter(l => l.ciclo_id === s.cicloId);
  assert.equal(a.valor_centavos, 1999);
  assert.equal(b.valor_centavos, 30);
  const volta = linhasParaEstado(linhas);
  assert.equal(volta.transacoes[0].valor, 19.99);
  assert.equal(volta.transacoes[1].valor, 0.3);
});

test('garantirIds troca id que não é UUID e mantém os que são', () => {
  const s = estadoExemplo();
  const copia = JSON.parse(JSON.stringify(s));
  const r = garantirIds(s);
  assert.deepEqual(s, copia, 'não altera o estado recebido');
  assert.ok(ehUuid(r.cicloId));
  assert.ok(r.ciclosAnteriores.every(c => ehUuid(c.id)));
  assert.equal(r.transacoes[0].id, '11111111-1111-4111-8111-111111111111');
  assert.ok(ehUuid(r.transacoes[1].id));
  assert.equal(r.ciclosAnteriores[0].transacoes[0].id, '00000000-0000-4000-8000-000000000011');
  assert.ok(ehUuid(r.ciclosAnteriores[0].transacoes[1].id));
});

test('ehUuid', () => {
  assert.equal(ehUuid('11111111-1111-4111-8111-111111111111'), true);
  assert.equal(ehUuid('tx-lq2x-abc12345'), false);
  assert.equal(ehUuid(undefined), false);
  assert.equal(ehUuid(123), false);
});

test('garantirIds devolve o mesmo objeto quando não falta nada', () => {
  const s = garantirIds(estadoExemplo());
  assert.equal(garantirIds(s), s);
  const primeiroAcesso = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };
  assert.equal(garantirIds(primeiroAcesso), primeiroAcesso);
});

test('estado não configurado com saldo anterior vira saldo pendente', () => {
  // como handleNovoMes deixa o estado
  const s = garantirIds(limpar({
    configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [],
    saldoAnterior: -87.45, ciclosAnteriores: [arquivado('11', 2)],
  }));
  const linhas = estadoParaLinhas(s);
  assert.equal(linhas.saldoPendenteCentavos, -8745);
  assert.equal(linhas.ciclos.length, 1);
  assert.notEqual(linhas.ciclos[0].encerrado_em, null);
  assert.deepEqual(linhasParaEstado(linhas), s);
});

test('banco vazio devolve estado não configurado', () => {
  assert.deepEqual(linhasParaEstado({ ciclos: [], lancamentos: [], saldoPendenteCentavos: 0 }), {
    configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null,
    transacoes: [], saldoAnterior: 0, ciclosAnteriores: [],
  });
});

test('horário do lançamento volta idêntico (ISO)', () => {
  const s = garantirIds(estadoExemplo());
  const linhas = estadoParaLinhas(s);
  assert.equal(idaEVolta(s).transacoes[0].data, '2026-12-08T21:37:42.517Z');
  // o Postgres devolve timestamptz com "+00:00" em vez de "Z"
  const doBanco = v => v && v.replace('Z', '+00:00');
  const volta = linhasParaEstado({
    ...linhas,
    ciclos: linhas.ciclos.map(c => ({ ...c, inicio: doBanco(c.inicio), encerrado_em: doBanco(c.encerrado_em) })),
    lancamentos: linhas.lancamentos.map(l => ({ ...l, data: doBanco(l.data) })),
  });
  assert.deepEqual(volta, s);
});

test('linhas fora de ordem voltam ordenadas: arquivados por início, lançamentos do mais novo', () => {
  const s = garantirIds(estadoExemplo());
  s.transacoes.splice(2, 1); // sem empate de horário
  const { ciclos, lancamentos } = estadoParaLinhas(s);
  const volta = linhasParaEstado({ ciclos: [...ciclos].reverse(), lancamentos: [...lancamentos].reverse(), saldoPendenteCentavos: 0 });
  assert.deepEqual(volta, s);
});

test('descrição vazia e categoria ausente não quebram', () => {
  const s = garantirIds(limpar({
    configurado: true, valorMensal: 100, diasDoMes: 10, dataInicio: '2026-12-05T03:00:00.000Z',
    transacoes: [{ tipo: 'gasto', valor: '12.5', data: '2026-12-06T15:00:00.000Z' }],
  }));
  const linhas = estadoParaLinhas(s);
  assert.equal(linhas.lancamentos[0].descricao, '');
  assert.equal(linhas.lancamentos[0].categoria, null);
  assert.deepEqual(linhasParaEstado(linhas), s);
});

test('origem diferente de tela é preservada', () => {
  const s = garantirIds(estadoExemplo());
  s.transacoes[0].origem = 'importado';
  assert.equal(estadoParaLinhas(s).lancamentos.find(l => l.id === s.transacoes[0].id).origem, 'importado');
  assert.deepEqual(idaEVolta(s), s);
});

test('ciclo sem data de início ou de fim continua com o mesmo status', () => {
  const s = garantirIds(estadoExemplo());
  delete s.ciclosAnteriores[0].dataFim;
  s.ciclosAnteriores[1].dataInicio = null;
  s.dataInicio = null;
  const { ciclos } = estadoParaLinhas(s);
  assert.ok(ciclos.every(c => c.inicio), 'inicio é obrigatório no banco');
  assert.equal(ciclos.filter(c => c.encerrado_em === null).length, 1, 'arquivado não pode virar o atual');
});

test('mais de um ciclo aberto: o de início mais recente é o atual, os outros ficam arquivados', () => {
  const aberto = (id, inicio) => ({
    id, inicio, dias: 30, valor_livre_centavos: 100000, encerrado_em: null,
    total_gastos_centavos: null, total_entradas_centavos: null, saldo_final_centavos: null,
  });
  const lanc = (id, ciclo_id, tipo, valor_centavos) =>
    ({ id, ciclo_id, tipo, valor_centavos, categoria: 'outros', descricao: '', data: '2026-11-10T15:00:00.000Z', origem: 'tela' });
  const s = linhasParaEstado({
    ciclos: [aberto('novo', '2026-12-05T03:00:00.000Z'), aberto('velho', '2026-11-05T03:00:00.000Z')],
    lancamentos: [lanc('a', 'velho', 'gasto', 30000), lanc('b', 'velho', 'extra', 5000)],
    saldoPendenteCentavos: 0,
  });
  assert.equal(s.cicloId, 'novo');
  assert.deepEqual(s.transacoes, []);
  assert.equal(s.ciclosAnteriores.length, 1);
  const [v] = s.ciclosAnteriores;
  assert.equal(v.id, 'velho');
  assert.equal(v.dataFim, '2026-11-05T03:00:00.000Z');
  assert.equal(v.transacoes.length, 2);
  assert.equal(v.totalGastos, 300);
  assert.equal(v.totalEntradas, 50);
  assert.equal(v.saldoFinal, 750);
});
