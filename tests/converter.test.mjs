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

// O banco numera os lançamentos (`seq`) na ordem em que as linhas são inseridas.
const comoNoBanco = linhas => ({ ...linhas, lancamentos: linhas.lancamentos.map((l, i) => ({ ...l, seq: i + 1 })) });
const idaEVolta = s => linhasParaEstado(comoNoBanco(estadoParaLinhas(s)));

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
  const [a, b] = [0, 1].map(i => linhas.lancamentos.find(l => l.id === s.transacoes[i].id));
  assert.equal(a.valor_centavos, 1999);
  assert.equal(b.valor_centavos, 30);
  const volta = linhasParaEstado(comoNoBanco(linhas));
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
  assert.deepEqual(linhasParaEstado(comoNoBanco(linhas)), s);
});

test('banco vazio devolve estado não configurado', () => {
  assert.deepEqual(linhasParaEstado({ ciclos: [], lancamentos: [], saldoPendenteCentavos: 0 }), {
    configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null,
    transacoes: [], saldoAnterior: 0, ciclosAnteriores: [],
  });
});

test('horário do lançamento volta idêntico (ISO)', () => {
  const s = garantirIds(estadoExemplo());
  const linhas = comoNoBanco(estadoParaLinhas(s));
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
  const { ciclos, lancamentos } = comoNoBanco(estadoParaLinhas(s));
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

test('mesmo horário: a ordem vem de seq, não da ordem em que o banco devolve', () => {
  const data = '2026-12-07T15:00:00.000Z';
  const linha = (id, seq) =>
    ({ id, ciclo_id: 'c', tipo: 'gasto', valor_centavos: 100, categoria: null, descricao: '', data, origem: 'tela', seq });
  const ciclos = [{ id: 'c', inicio: data, dias: 30, valor_livre_centavos: 1000, encerrado_em: null }];
  const ids = lancamentos => linhasParaEstado({ ciclos, lancamentos, saldoPendenteCentavos: 0 }).transacoes.map(t => t.id);
  const [a, b, c] = [linha('a', 2), linha('b', 3), linha('c', 1)];
  // maior seq = registrado por último = primeiro da lista, como o app faz ao registrar
  assert.deepEqual(ids([a, b, c]), ['b', 'a', 'c']);
  assert.deepEqual(ids([c, b, a]), ['b', 'a', 'c']);
  // sem seq, desempata por id
  const semSeq = [a, b, c].map(({ seq, ...l }) => l);
  assert.deepEqual(ids([...semSeq].reverse()), ['a', 'b', 'c']);
});

test('as linhas não levam seq e vão do registro mais antigo para o mais novo', () => {
  const s = garantirIds(estadoExemplo());
  const { lancamentos } = estadoParaLinhas(s);
  assert.ok(lancamentos.every(l => !('seq' in l)));
  assert.deepEqual(lancamentos.filter(l => l.ciclo_id === s.cicloId).map(l => l.id), s.transacoes.map(t => t.id).reverse());
});

test('sem crypto.randomUUID (HTTP na rede local) os ids continuam sendo UUID', () => {
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    assert.equal(crypto.randomUUID, undefined);
    const s = garantirIds(estadoExemplo());
    const ids = [s.cicloId, ...s.ciclosAnteriores.map(c => c.id), s.transacoes[1].id];
    for (const id of ids) {
      assert.ok(ehUuid(id), id);
      assert.match(id, /^.{14}4.{4}[89ab]/, 'versão 4');
    }
    assert.equal(new Set(ids).size, ids.length);
  } finally {
    delete crypto.randomUUID;
  }
});

test('ciclo arquivado incompleto ainda gera linha que o banco aceita', () => {
  const s = garantirIds(limpar({
    configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [],
    ciclosAnteriores: [
      { transacoes: [tx('a', 'gasto', 10, '2026-10-10T15:00:00.000Z')] },
      { dataInicio: 'ontem', dataFim: 'x', diasDoMes: -3, valorMensal: -50, transacoes: [] },
      { dataInicio: '2026-09-05T03:00:00.000Z', diasDoMes: '29.6', valorMensal: 'abc', saldoFinal: 'abc' },
    ],
  }));
  const { ciclos, lancamentos } = estadoParaLinhas(s);
  assert.equal(ciclos.length, 3);
  assert.equal(lancamentos.length, 1);
  assert.deepEqual(ciclos.map(c => c.dias), [1, 1, 30]);
  assert.deepEqual(ciclos.map(c => c.valor_livre_centavos), [0, 0, 0]);
  assert.equal(ciclos[2].saldo_final_centavos, null);
  for (const c of ciclos) {
    assert.ok(!isNaN(Date.parse(c.inicio)) && !isNaN(Date.parse(c.encerrado_em)));
  }
});

test('lançamento que o banco recusaria fica fora das linhas e é devolvido em ignorados', () => {
  const s = garantirIds(estadoExemplo());
  const bom = s.transacoes[0];
  const ruins = [{ valor: 0 }, { valor: -5 }, { valor: 0.004 }, { valor: NaN }, { valor: Infinity },
    { valor: 'abc' }, { valor: 3e7 }, { tipo: 'outro' }, { data: 'ontem' }]
    .map(erro => ({ ...bom, id: crypto.randomUUID(), ...erro }));
  const { lancamentos, ignorados } = estadoParaLinhas({ ...s, transacoes: [bom, ...ruins] });
  assert.deepEqual(ignorados, ruins);
  assert.equal(lancamentos.length, 5); // o bom e os 4 arquivados
  assert.ok(lancamentos.every(l => l.valor_centavos > 0));
  assert.deepEqual(estadoParaLinhas(s).ignorados, []);
});

test('ciclos com o mesmo início: o aberto é o atual, depois encerramento e id decidem', () => {
  const ciclo = (id, encerrado_em) =>
    ({ id, inicio: '2026-12-05T03:00:00.000Z', dias: 30, valor_livre_centavos: 1000, encerrado_em });
  const ciclos = [ciclo('c', '2026-12-07T00:00:00.000Z'), ciclo('a', null), ciclo('e', '2026-12-06T00:00:00.000Z'),
    ciclo('d', '2026-12-07T00:00:00.000Z'), ciclo('b', null)];
  for (const entrada of [ciclos, [...ciclos].reverse()]) {
    const s = linhasParaEstado({ ciclos: entrada, lancamentos: [], saldoPendenteCentavos: 0 });
    assert.equal(s.cicloId, 'b');
    assert.deepEqual(s.ciclosAnteriores.map(c => c.id), ['e', 'c', 'd', 'a']);
  }
});

// Ciclo atual e arquivados sem data aproveitável.
const semDatas = () => ({
  configurado: true, valorMensal: 100, diasDoMes: 30, dataInicio: null, transacoes: [],
  ciclosAnteriores: [
    { transacoes: [] },
    { dataInicio: 'ontem', dataFim: '2026-10-28T12:00:00.000Z', transacoes: [] },
    { dataInicio: '2026-09-05T03:00:00.000Z', transacoes: [] },
  ],
});

test('estadoParaLinhas não lê o relógio: sem datas, as linhas são sempre iguais', async () => {
  const s = semDatas();
  const primeira = estadoParaLinhas(s);
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(estadoParaLinhas(s), primeira);
  assert.ok(primeira.ciclos.every(c => !isNaN(Date.parse(c.inicio))));
  assert.equal(primeira.ciclos.filter(c => c.encerrado_em === null).length, 1);
});

test('garantirIds completa as datas uma vez só e não altera o estado recebido', () => {
  const s = semDatas();
  const copia = structuredClone(s);
  const r = garantirIds(s);
  assert.deepEqual(s, copia);
  assert.ok(!isNaN(Date.parse(r.dataInicio)));
  const [a, b, c] = r.ciclosAnteriores;
  assert.ok(!isNaN(Date.parse(a.dataInicio)));
  assert.equal(a.dataFim, a.dataInicio);
  assert.equal(b.dataInicio, '2026-10-28T12:00:00.000Z');
  assert.equal(b.dataFim, '2026-10-28T12:00:00.000Z');
  assert.equal(c.dataFim, '2026-09-05T03:00:00.000Z');
  assert.equal(garantirIds(r), r);
});

test('data em número (backup editado à mão) vira texto ISO nas linhas', () => {
  const ms = Date.parse('2026-10-05T03:00:00.000Z');
  const iso = '2026-10-05T03:00:00.000Z';
  const s = garantirIds({
    configurado: true, valorMensal: 100, diasDoMes: 30, dataInicio: ms,
    transacoes: [{ tipo: 'gasto', valor: 1, descricao: '', data: ms }],
    ciclosAnteriores: [{ dataInicio: ms, dataFim: ms, transacoes: [] }],
  });
  const { ciclos, lancamentos } = estadoParaLinhas(s);
  assert.deepEqual(ciclos.map(c => [c.inicio, c.encerrado_em]), [[iso, iso], [iso, null]]);
  assert.equal(lancamentos[0].data, iso);
});
