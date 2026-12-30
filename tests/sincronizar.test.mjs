// Envio da fila, download do estado e importação (src/dados/sincronizar.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { garantirIds } from '../src/dados/converter.js';
import { calcularOperacoes, criarFila } from '../src/dados/fila.js';
import { baixarEstado, enviarFila, importarLocal, resumoLocal } from '../src/dados/sincronizar.js';

// Banco falso: recusa o que o Postgres recusaria (0001_base.sql).
function apiFalsa() {
  const tabelas = { ciclos: new Map(), lancamentos: new Map() };
  let perfil = null;
  let seq = 0;
  const api = {
    tabelas,
    chamadas: [],
    falha: null, // (chamada) => erro a lançar, ou nada
    async salvar(tabela, linhas) {
      registrar('salvar', tabela, linhas.map(l => l.id));
      if (new Set(linhas.map(l => l.id)).size !== linhas.length) throw new Error('mesma linha duas vezes no upsert');
      if (tabela === 'lancamentos' && linhas.some(l => !tabelas.ciclos.has(l.ciclo_id))) {
        throw new Error('chave estrangeira: ciclo não existe');
      }
      for (const linha of linhas) {
        const antiga = tabelas[tabela].get(linha.id);
        const nova = { ...antiga, ...structuredClone(linha) };
        if (tabela === 'lancamentos' && !antiga) nova.seq = ++seq;
        tabelas[tabela].set(linha.id, nova);
      }
    },
    async apagar(tabela, ids) {
      registrar('apagar', tabela, ids);
      for (const id of ids) {
        tabelas[tabela].delete(id);
        if (tabela !== 'ciclos') continue;
        for (const l of [...tabelas.lancamentos.values()]) {
          if (l.ciclo_id === id) tabelas.lancamentos.delete(l.id);
        }
      }
    },
    async listar(tabela) {
      registrar('listar', tabela, []);
      return structuredClone([...tabelas[tabela].values()]);
    },
    async lerPerfil() {
      registrar('lerPerfil', 'perfis', []);
      return perfil && { ...perfil };
    },
    async salvarPerfil(campos) {
      registrar('salvarPerfil', 'perfis', []);
      perfil = { ...perfil, ...campos };
    },
    copia: () => structuredClone({
      ciclos: [...tabelas.ciclos.values()], lancamentos: [...tabelas.lancamentos.values()], perfil,
    }),
  };
  function registrar(metodo, tabela, ids) {
    const chamada = { metodo, tabela, ids };
    const erro = api.falha?.(chamada);
    if (erro) throw erro;
    api.chamadas.push(chamada);
  }
  return api;
}

const semRede = () => Object.assign(new Error('Failed to fetch'), { semRede: true });
const falharEm = (metodo, tabela, erro = semRede()) =>
  c => c.metodo === metodo && c.tabela === tabela ? erro : null;

function memoria() {
  const dados = new Map();
  return {
    getItem: k => dados.has(k) ? dados.get(k) : null,
    setItem: (k, v) => { dados.set(k, String(v)); },
  };
}

function filaCom(ops) {
  const fila = criarFila(memoria(), 'fila');
  fila.acrescentar(ops);
  return fila;
}

const tx = (id, tipo, valor, data) => ({ id, tipo, valor, descricao: id, categoria: 'outros', data });

// Como está no aparelho antes da etapa 1: ids que não são UUID e ciclo atual sem id.
const local = () => ({
  configurado: true,
  valorMensal: 3000,
  diasDoMes: 30,
  dataInicio: '2026-12-05T03:00:00.000Z',
  transacoes: [ // o app guarda o mais novo primeiro
    tx('c', 'extra', 150, '2026-12-08T15:00:00.000Z'),
    tx('b', 'gasto', 19.99, '2026-12-07T15:00:00.000Z'),
  ],
  ciclosAnteriores: [{
    id: 'velho', dataInicio: '2026-11-05T03:00:00.000Z', dataFim: '2026-12-05T03:00:00.000Z',
    diasDoMes: 30, valorMensal: 2000, totalGastos: 10, totalEntradas: 0, saldoFinal: 1990,
    transacoes: [tx('a', 'gasto', 10, '2026-11-10T15:00:00.000Z')],
  }],
});

const operacoes = () => calcularOperacoes(null, garantirIds(local()));
const descricoes = api => [...api.tabelas.lancamentos.values()].sort((a, b) => a.seq - b.seq).map(l => l.descricao);

test('enviarFila esvazia a fila quando tudo dá certo', async () => {
  const api = apiFalsa();
  const ops = operacoes();
  const fila = filaCom(ops);
  assert.deepEqual(await enviarFila(api, fila), { enviadas: ops.length, pendentes: 0 });
  assert.equal(fila.tamanho(), 0);
  assert.deepEqual(api.chamadas.map(c => [c.metodo, c.tabela, c.ids.length]),
    [['salvar', 'ciclos', 2], ['salvar', 'lancamentos', 3]]);
  assert.deepEqual(descricoes(api), ['a', 'b', 'c']);
});

test('enviarFila: só agrupa vizinhas iguais, separa id repetido e usa salvarPerfil', async () => {
  const api = apiFalsa();
  const s = garantirIds(local());
  const [c1, c2, l1, l2] = calcularOperacoes(null, s);
  const editado = { ...l1, linha: { ...l1.linha, descricao: 'editado' } };
  const fila = filaCom([
    c1, c2, l1, editado,
    { tipo: 'salvar', tabela: 'perfis', linha: { saldo_pendente_centavos: 5 } },
    l2,
    { tipo: 'apagar', tabela: 'lancamentos', id: l1.linha.id },
    { tipo: 'apagar', tabela: 'lancamentos', id: l2.linha.id },
  ]);
  assert.equal((await enviarFila(api, fila)).pendentes, 0);
  assert.deepEqual(api.chamadas.map(c => [c.metodo, c.ids.length]),
    [['salvar', 2], ['salvar', 1], ['salvar', 1], ['salvarPerfil', 0], ['salvar', 1], ['apagar', 2]]);
  assert.equal(api.copia().perfil.saldo_pendente_centavos, 5);
});

test('falha no meio: o que foi enviado sai da fila, o resto fica', async () => {
  const api = apiFalsa();
  const ops = operacoes();
  const fila = filaCom(ops);
  const erro = semRede();
  api.falha = falharEm('salvar', 'lancamentos', erro);
  assert.deepEqual(await enviarFila(api, fila), { enviadas: 2, pendentes: 3, erro });
  assert.deepEqual(fila.ler(), ops.slice(2));
});

test('depois de uma falha, nada que vem atrás é enviado', async () => {
  const api = apiFalsa();
  await enviarFila(api, filaCom(operacoes()));
  const [ciclo] = api.tabelas.ciclos.keys();
  const entrada = operacoes()[2];
  const fila = filaCom([
    { ...entrada, linha: { ...entrada.linha, ciclo_id: ciclo } },
    { tipo: 'apagar', tabela: 'ciclos', id: ciclo },
  ]);
  api.chamadas.length = 0;
  api.falha = falharEm('salvar', 'lancamentos', new Error('recusado'));
  const resultado = await enviarFila(api, fila);
  assert.equal(resultado.enviadas, 0);
  assert.equal(resultado.pendentes, 2);
  assert.deepEqual(api.chamadas, []);
  assert.ok(api.tabelas.ciclos.has(ciclo));
});

test('sem rede: nada sai da fila e não lança erro', async () => {
  const api = apiFalsa();
  const ops = operacoes();
  const fila = filaCom(ops);
  api.falha = semRede;
  const resultado = await enviarFila(api, fila);
  assert.equal(resultado.erro.semRede, true);
  assert.equal(resultado.enviadas, 0);
  assert.deepEqual(fila.ler(), ops);
});

test('sessão expirada (erro da api): fila intacta', async () => {
  const api = apiFalsa();
  const ops = operacoes();
  const fila = filaCom(ops);
  const erro = new Error('JWT expired');
  api.falha = () => erro;
  assert.deepEqual(await enviarFila(api, fila), { enviadas: 0, pendentes: ops.length, erro });
  assert.deepEqual(fila.ler(), ops);
});

test('enviar a mesma fila duas vezes não duplica linhas', async () => {
  const api = apiFalsa();
  const ops = operacoes();
  await enviarFila(api, filaCom(ops));
  const uma = api.copia();
  assert.equal((await enviarFila(api, filaCom(ops))).pendentes, 0);
  assert.deepEqual(api.copia(), uma);
});

test('dois envios ao mesmo tempo não retiram da fila o que não foi enviado', async () => {
  const api = apiFalsa();
  const fila = filaCom(operacoes());
  const [a, b] = await Promise.all([enviarFila(api, fila), enviarFila(api, fila)]);
  assert.deepEqual(a, b);
  assert.equal(api.chamadas.length, 2);
  assert.equal(api.tabelas.lancamentos.size, 3);
  // Terminado o envio, um novo começa do zero.
  fila.acrescentar([{ tipo: 'salvar', tabela: 'perfis', linha: { saldo_pendente_centavos: 1 } }]);
  assert.deepEqual(await enviarFila(api, fila), { enviadas: 1, pendentes: 0 });
});

test('baixarEstado reconstrói o estado enviado', async () => {
  const api = apiFalsa();
  const estado = garantirIds(local());
  await enviarFila(api, filaCom(calcularOperacoes(null, estado)));
  assert.deepEqual(await baixarEstado(api), estado);
});

test('baixarEstado traz o saldo pendente do perfil', async () => {
  const api = apiFalsa();
  await api.salvarPerfil({ saldo_pendente_centavos: -8745 });
  const estado = await baixarEstado(api);
  assert.equal(estado.configurado, false);
  assert.equal(estado.saldoAnterior, -87.45);
});

test('importarLocal duas vezes deixa o banco igual a uma vez', async () => {
  const api = apiFalsa();
  const primeira = await importarLocal(api, local());
  const uma = api.copia();
  const segunda = await importarLocal(api, primeira.estadoComIds);
  assert.deepEqual(api.copia(), uma);
  assert.deepEqual(segunda, primeira);
  assert.deepEqual(
    { lancamentos: primeira.lancamentos, ciclos: primeira.ciclos, ignorados: primeira.ignorados },
    { lancamentos: 3, ciclos: 2, ignorados: 0 });
});

test('importarLocal interrompida e repetida termina completa', async () => {
  const api = apiFalsa();
  api.falha = falharEm('salvar', 'lancamentos');
  const erro = await importarLocal(api, local()).then(assert.fail, e => e);
  assert.equal(erro.semRede, true);
  assert.equal(api.tabelas.ciclos.size, 2);
  api.falha = null;
  await importarLocal(api, erro.estadoComIds);
  assert.equal(api.tabelas.ciclos.size, 2);
  assert.deepEqual(descricoes(api), ['a', 'b', 'c']);
  assert.deepEqual(await baixarEstado(api), {
    ...erro.estadoComIds,
    transacoes: erro.estadoComIds.transacoes.map(t => ({ ...t, origem: 'importado' })),
    ciclosAnteriores: erro.estadoComIds.ciclosAnteriores.map(c =>
      ({ ...c, transacoes: c.transacoes.map(t => ({ ...t, origem: 'importado' })) })),
  });
});

test('importarLocal marca origem "importado"', async () => {
  const api = apiFalsa();
  await importarLocal(api, local());
  assert.deepEqual([...api.tabelas.lancamentos.values()].map(l => l.origem), ['importado', 'importado', 'importado']);
});

test('importarLocal não altera o objeto recebido', async () => {
  const api = apiFalsa();
  const recebido = local();
  const { estadoComIds } = await importarLocal(api, recebido);
  assert.deepEqual(recebido, local());
  assert.notEqual(estadoComIds, recebido);
});

test('importarLocal informa quantos lançamentos o banco recusaria', async () => {
  const estado = local();
  estado.transacoes.push(tx('zero', 'gasto', 0.001, '2026-12-06T15:00:00.000Z'));
  const api = apiFalsa();
  const resultado = await importarLocal(api, estado);
  assert.equal(resultado.ignorados, 1);
  assert.equal(resultado.lancamentos, 3);
  assert.equal(api.tabelas.lancamentos.size, 3);
});

test('com ciclo aberto no banco, o ciclo atual do aparelho entra encerrado e com totais', async () => {
  const api = apiFalsa();
  const conta = garantirIds({ ...local(), transacoes: [], ciclosAnteriores: [] });
  await enviarFila(api, filaCom(calcularOperacoes(null, conta)));

  const antes = Date.now();
  const { estadoComIds } = await importarLocal(api, local());
  const abertos = [...api.tabelas.ciclos.values()].filter(c => !c.encerrado_em);
  assert.deepEqual(abertos.map(c => c.id), [conta.cicloId]);
  const importado = api.tabelas.ciclos.get(estadoComIds.cicloId);
  assert.ok(Date.parse(importado.encerrado_em) >= antes);
  assert.equal(importado.total_gastos_centavos, 1999);
  assert.equal(importado.total_entradas_centavos, 15000);
  assert.equal(importado.saldo_final_centavos, 313001);

  // Repetir não muda a data de encerramento.
  const uma = api.copia();
  await new Promise(resolve => setTimeout(resolve, 5));
  await importarLocal(api, estadoComIds);
  assert.deepEqual(api.copia(), uma);
});

test('importarLocal repetida não desfaz o que foi editado no banco', async () => {
  const api = apiFalsa();
  const { estadoComIds } = await importarLocal(api, local());
  const [linha] = api.tabelas.lancamentos.values();
  await api.salvar('lancamentos', [{ ...linha, descricao: 'corrigido' }]);
  await importarLocal(api, estadoComIds);
  assert.equal(api.tabelas.lancamentos.get(linha.id).descricao, 'corrigido');
});

test('importarLocal leva o saldo pendente, sem passar por cima do que a conta já tem', async () => {
  const semCiclo = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], saldoAnterior: 12.34 };
  const api = apiFalsa();
  await importarLocal(api, semCiclo);
  assert.equal(api.copia().perfil.saldo_pendente_centavos, 1234);
  await importarLocal(api, { ...semCiclo, saldoAnterior: 99 });
  assert.equal(api.copia().perfil.saldo_pendente_centavos, 1234);
});

test('resumoLocal conta ciclos e lançamentos que seriam importados', () => {
  const estado = local();
  estado.transacoes.push(tx('zero', 'gasto', 0, '2026-12-06T15:00:00.000Z'));
  assert.deepEqual(resumoLocal(estado), { lancamentos: 3, ciclos: 2 });
  assert.deepEqual(resumoLocal({ configurado: false }), { lancamentos: 0, ciclos: 0 });
});
