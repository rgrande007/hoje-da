// Grupos e planejado por categoria: ida e volta na conta (src/dados/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveBase, chaveEstado, chaveFila, chaveImportacao } from '../src/dados/cache.js';
import { criarFila } from '../src/dados/fila.js';
import { preferenciasDoEstado, preferenciasDoPerfil } from '../src/dados/converter.js';
import { calcularOperacoes } from '../src/dados/fila.js';
import { lerOferta, trazerDados } from '../src/dados/primeiroAcesso.js';
import { avisoDeEnvio, criarSincronizador, textoDoBloqueio } from '../src/dados/sessaoSync.js';
import { prepararRestauracao } from '../src/dados/sincronizar.js';
import { apiFalsa, falharEm, memoria, semRede, guardado } from './apoio-sync.mjs';

const uid = '00000000-0000-4000-8000-00000000000a';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const VAZIO = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], ciclosAnteriores: [] };
const tx = n => ({ id: id(n), tipo: 'gasto', valor: 10, descricao: `t${n}`, categoria: 'outros', data: `2026-12-${String(n + 1).padStart(2, '0')}T15:00:00.000Z` });
const ciclo = (transacoes = [], extra = {}) => ({
  configurado: true, cicloId: id(900), valorMensal: 3000, diasDoMes: 30, dataInicio: '2026-12-01T03:00:00.000Z', transacoes, ciclosAnteriores: [], ...extra,
});
const parar = () => new Promise(r => setTimeout(r));
const PLANO = { planejadoCategorias: { comer_fora: 150, lazer: 80.5 }, gruposCategorias: { pets: 'desejos' } };
const NO_BANCO = { planejado_categorias: { comer_fora: 15000, lazer: 8050 }, grupos_categorias: { pets: 'desejos' } };

async function aparelho({ api = apiFalsa(), arm = memoria(), estado } = {}) {
  if (!(await api.lerPerfil())) await api.salvarPerfil({ nome: 'x' });
  const sinc = criarSincronizador({ api, armazenamento: arm, uid });
  const ap = {
    api, arm, sinc, estado: null,
    async mudar(novo) {
      arm.setItem(chaveEstado(uid), JSON.stringify(novo));
      ap.estado = sinc.registrarMudanca(novo);
      await parar();
    },
    async sincronizar() {
      const r = await sinc.sincronizarAgora();
      if (r.estado && sinc.podeSubstituir(ap.estado)) ap.estado = sinc.registrarMudanca(r.estado);
      await parar();
      return r;
    },
  };
  if (estado) await ap.mudar(estado);
  api.chamadas.length = 0;
  return ap;
}
const colunas = perfil => ({ planejado_categorias: perfil.planejado_categorias, grupos_categorias: perfil.grupos_categorias });
const doEstado = e => ({ planejadoCategorias: e.planejadoCategorias, gruposCategorias: e.gruposCategorias });
const enviado = ops => ops.map(o => [o.tipo, o.tabela, o.linha]);

test('centavos inteiros no banco e reais no estado; o que não vale some e a categoria desconhecida fica', () => {
  const estado = {
    planejadoCategorias: { lazer: 19.99, saude: 0.1 + 0.2, antiga: 40, a: 0, b: -5, c: 'x', d: null, e: 0.001, f: 1e12, g: NaN, h: '' },
    gruposCategorias: { pets: 'desejos', antiga: 'essencial', lazer: 'futuro', saude: null },
  };
  const linhas = preferenciasDoEstado(estado);
  assert.deepEqual(linhas, { planejado_categorias: { lazer: 1999, saude: 30, antiga: 4000 }, grupos_categorias: { pets: 'desejos', antiga: 'essencial' } });
  assert.deepEqual(preferenciasDoPerfil(linhas), { planejadoCategorias: { lazer: 19.99, saude: 0.3, antiga: 40 }, gruposCategorias: { pets: 'desejos', antiga: 'essencial' } });
});

test('estado ou perfil sem os campos não diz nada sobre eles: não é o mesmo que vazio', () => {
  assert.deepEqual(preferenciasDoEstado(ciclo()), {});
  for (const perfil of [null, {}, { saldo_pendente_centavos: 5 }, { planejado_categorias: null, grupos_categorias: [] }]) assert.deepEqual(preferenciasDoPerfil(perfil), {});
  assert.deepEqual(preferenciasDoPerfil({ planejado_categorias: {}, grupos_categorias: {} }), { planejadoCategorias: {}, gruposCategorias: {} });
});

test('só as categorias que mudaram vão para a fila (null remove), cada coluna numa operação, e a ordem das chaves não conta', () => {
  const antes = ciclo([], PLANO);
  assert.deepEqual(calcularOperacoes(antes, { ...antes, planejadoCategorias: { lazer: 80.5, comer_fora: 150 } }), []);
  assert.deepEqual(calcularOperacoes(antes, { ...antes, planejadoCategorias: { ...PLANO.planejadoCategorias, saude: 0 } }), []);
  assert.deepEqual(enviado(calcularOperacoes(antes, { ...antes, planejadoCategorias: { comer_fora: 150 } })), [['salvar', 'perfis', { planejado_categorias: { lazer: null } }]]);
  assert.deepEqual(enviado(calcularOperacoes(antes, { ...antes, planejadoCategorias: {}, gruposCategorias: {} })),
    [['salvar', 'perfis', { planejado_categorias: { comer_fora: null, lazer: null } }], ['salvar', 'perfis', { grupos_categorias: { pets: null } }]]);
  assert.deepEqual(enviado(calcularOperacoes(antes, { ...antes, planejadoCategorias: { ...PLANO.planejadoCategorias, saude: 99 } })), [['salvar', 'perfis', { planejado_categorias: { saude: 9900 } }]]);
  // sem o campo (cache antigo, conta sem as colunas): nada é apagado
  const { planejadoCategorias, gruposCategorias, ...sem } = antes;
  assert.deepEqual(calcularOperacoes(antes, sem), []);
  assert.deepEqual(calcularOperacoes(sem, { ...sem, planejadoCategorias: {}, gruposCategorias: {} }), []);
});

test('definir, mudar e remover: a conta fica igual ao aparelho, e outro aparelho recebe', async () => {
  const a = await aparelho({ estado: ciclo([tx(1)]) });
  const b = await aparelho({ api: a.api, estado: ciclo([tx(1)]) });
  for (const [estado, banco] of [
    [PLANO, NO_BANCO],
    [{ ...PLANO, planejadoCategorias: { comer_fora: 200 } }, { ...NO_BANCO, planejado_categorias: { comer_fora: 20000 } }],
    [{ planejadoCategorias: {}, gruposCategorias: {} }, { planejado_categorias: {}, grupos_categorias: {} }],
  ]) {
    await a.mudar({ ...a.estado, ...estado });
    assert.deepEqual(colunas(await a.api.lerPerfil()), banco);
    await b.sincronizar();
    assert.deepEqual(doEstado(b.estado), estado);
    assert.equal(b.sinc.situacao().pendentes + a.sinc.situacao().pendentes, 0);
  }
  assert.equal((await a.api.lerPerfil()).saldo_pendente_centavos, undefined, 'nenhum saldo foi escrito');
});

test('sem internet o planejado espera na fila com os lançamentos e vai na ordem', async () => {
  const ap = await aparelho({ estado: ciclo([tx(1)]) });
  ap.api.falha = c => /salvar/.test(c.metodo) ? semRede() : null;
  await ap.mudar({ ...ap.estado, ...PLANO });
  await ap.mudar({ ...ap.estado, transacoes: [tx(2), tx(1)] });
  await ap.mudar({ ...ap.estado, planejadoCategorias: { saude: 10 } });
  assert.equal(ap.sinc.situacao().pendentes, 4);
  ap.api.falha = null;
  await ap.sincronizar();
  assert.deepEqual(colunas(await ap.api.lerPerfil()), { planejado_categorias: { saude: 1000 }, grupos_categorias: { pets: 'desejos' } });
  assert.ok(ap.api.tabelas.lancamentos.has(id(2)));
});

// ─── O saldo do ciclo anterior é outra coisa ────────────────────────────────
const encerrado = (extra = {}) => ({ ...VAZIO, saldoAnterior: 50, ciclosAnteriores: [{ id: id(900), dataInicio: '2026-12-01T03:00:00.000Z', dataFim: '2026-12-20T03:00:00.000Z', diasDoMes: 30, valorMensal: 3000, transacoes: [tx(1)], totalGastos: 10, totalEntradas: 0, saldoFinal: 2990 }], ...extra });
const recusada = () => Object.assign(new Error('recusado'), { code: '23514' });

test('saldo e planejado na mesma mudança chegam os dois, sem se misturar', async () => {
  const ap = await aparelho({ estado: ciclo([tx(1)]) });
  await ap.mudar(encerrado(PLANO));
  assert.deepEqual(await ap.api.lerPerfil(), { nome: 'x', saldo_pendente_centavos: 5000, ...NO_BANCO });
  await ap.sincronizar();
  assert.deepEqual([ap.estado.saldoAnterior, doEstado(ap.estado)], [50, PLANO]);
});

test('descartar um planejado recusado devolve o planejado de antes e não toca no saldo', async () => {
  const ap = await aparelho({ estado: encerrado(PLANO) });
  ap.api.falha = falharEm('salvarPerfil', 'perfis', recusada());
  await ap.mudar({ ...ap.estado, planejadoCategorias: { saude: 10 } });
  await ap.mudar({ ...ap.estado, planejadoCategorias: { saude: 20 } });
  const { bloqueada } = ap.sinc.situacao();
  assert.deepEqual([bloqueada.linha, bloqueada.antes], [
    { planejado_categorias: { comer_fora: null, lazer: null, saude: 1000 } }, { planejado_categorias: { ...NO_BANCO.planejado_categorias, saude: null } }]);
  assert.match(textoDoBloqueio(bloqueada, {}).item, /planejado/i);
  assert.doesNotMatch(JSON.stringify(textoDoBloqueio(bloqueada, {})), /saldo/);
  const { depois } = await ap.sinc.descartarBloqueada(bloqueada);
  assert.deepEqual([depois.saldoAnterior, doEstado(depois)], [50, PLANO]);
  assert.equal(ap.sinc.situacao().pendentes, 0);
});

test('descartar um saldo ou um lançamento recusado mantém o planejado e a operação dele', async () => {
  const ap = await aparelho({ estado: encerrado() });
  ap.api.falha = falharEm('salvarPerfil', 'perfis', recusada());
  await ap.mudar({ ...ap.estado, saldoAnterior: 70 });
  await ap.mudar({ ...ap.estado, ...PLANO });
  const { bloqueada } = ap.sinc.situacao();
  assert.match(textoDoBloqueio(bloqueada, {}).item, /saldo do ciclo anterior/);
  const { depois } = await ap.sinc.descartarBloqueada(bloqueada);
  assert.deepEqual([depois.saldoAnterior, doEstado(depois)], [50, PLANO]);
  assert.deepEqual(criarFila(ap.arm, chaveFila(uid)).ler().map(o => Object.keys(o.linha)[0]), ['planejado_categorias', 'grupos_categorias']);

  const outro = await aparelho({ estado: ciclo([tx(1)], PLANO) });
  outro.api.falha = falharEm('salvar', 'lancamentos', recusada());
  await outro.mudar({ ...outro.estado, transacoes: [tx(2), tx(1)] });
  const r = await outro.sinc.descartarBloqueada(outro.sinc.situacao().bloqueada);
  assert.deepEqual([r.depois.transacoes.length, doEstado(r.depois)], [1, PLANO]);
});

test('descartar um ciclo novo recusado tira o saldo dele, nunca um planejado de outra mudança', async () => {
  const ap = await aparelho({ estado: encerrado() });
  ap.api.falha = c => c.metodo === 'salvar' && c.tabela === 'ciclos' ? recusada() : null;
  await ap.mudar(ciclo([], { cicloId: id(901), ciclosAnteriores: ap.estado.ciclosAnteriores }));
  await ap.mudar({ ...ap.estado, ...PLANO });
  const { depois } = await ap.sinc.descartarBloqueada(ap.sinc.situacao().bloqueada);
  assert.deepEqual([depois.configurado, depois.saldoAnterior, doEstado(depois)], [false, 50, PLANO]);
  ap.api.falha = null;
  await ap.sincronizar();
  assert.deepEqual([await ap.api.lerPerfil()].map(p => [p.saldo_pendente_centavos, p.planejado_categorias]), [[5000, NO_BANCO.planejado_categorias]]);
});

test('operação de saldo anotada por uma versão anterior, sem `antes`, continua sendo de saldo', async () => {
  const arm = memoria(), api = apiFalsa();
  await api.salvarPerfil({ saldo_pendente_centavos: 0 });
  arm.setItem(chaveEstado(uid), JSON.stringify(encerrado()));
  arm.setItem(chaveBase(uid), JSON.stringify(encerrado()));
  arm.setItem(chaveFila(uid), JSON.stringify([{ tipo: 'salvar', tabela: 'perfis', linha: { saldo_pendente_centavos: 5000 }, em: 1 }]));
  const ap = await aparelho({ api, arm });
  await ap.sincronizar();
  assert.equal((await api.lerPerfil()).saldo_pendente_centavos, 5000);
});

// ─── Dois aparelhos da mesma pessoa ─────────────────────────────────────────
const planejar = (ap, planejado, grupos) => ap.mudar({ ...ap.estado,
  planejadoCategorias: { ...ap.estado.planejadoCategorias, ...planejado }, ...(grupos && { gruposCategorias: { ...ap.estado.gruposCategorias, ...grupos } }) });
const semChave = (mapa, chave) => Object.fromEntries(Object.entries(mapa).filter(([k]) => k !== chave));
async function doisAparelhos(plano = PLANO) {
  const a = await aparelho({ estado: ciclo([tx(1)], plano) });
  const b = await aparelho({ api: a.api, estado: ciclo([tx(1)], plano) });
  return { a, b, api: a.api };
}

test('o que um aparelho planejou não some quando o outro, ainda sem baixar, planeja outra categoria', async () => {
  const { a, b, api } = await doisAparelhos({ planejadoCategorias: {}, gruposCategorias: {} });
  await planejar(b, { saude: 99 }, { saude: 'desejos' });
  await planejar(a, { lazer: 50 }, { pets: 'desejos' });
  assert.deepEqual(colunas(await api.lerPerfil()), { planejado_categorias: { saude: 9900, lazer: 5000 }, grupos_categorias: { saude: 'desejos', pets: 'desejos' } });
  for (const ap of [a, b]) {
    await ap.sincronizar();
    assert.deepEqual(doEstado(ap.estado), { planejadoCategorias: { saude: 99, lazer: 50 }, gruposCategorias: { saude: 'desejos', pets: 'desejos' } });
  }
});

test('remover num aparelho tira só aquela categoria e mantém a que o outro mudou', async () => {
  const { a, b, api } = await doisAparelhos();
  await planejar(b, { saude: 99 });
  await a.mudar({ ...a.estado, planejadoCategorias: semChave(a.estado.planejadoCategorias, 'lazer'), gruposCategorias: {} });
  assert.deepEqual(colunas(await api.lerPerfil()), { planejado_categorias: { comer_fora: 15000, saude: 9900 }, grupos_categorias: {} });
  await b.sincronizar();
  assert.deepEqual(doEstado(b.estado), { planejadoCategorias: { comer_fora: 150, saude: 99 }, gruposCategorias: {} });
});

test('na mesma categoria vale o último envio, e não a última mudança', async () => {
  const { a, b, api } = await doisAparelhos();
  api.falha = c => /salvar/.test(c.metodo) ? semRede() : null;
  await planejar(a, { lazer: 10 });
  api.falha = null;
  await planejar(b, { lazer: 20 });
  assert.equal((await api.lerPerfil()).planejado_categorias.lazer, 2000);
  await a.sincronizar();
  assert.equal((await api.lerPerfil()).planejado_categorias.lazer, 1000);
});

test('repetir um envio cuja resposta se perdeu dá no mesmo, com a mudança do outro aparelho no meio', async () => {
  const { a, b, api } = await doisAparelhos();
  const salvarPerfil = api.salvarPerfil;
  api.salvarPerfil = async campos => { await salvarPerfil(campos); throw semRede(); };
  await a.mudar({ ...a.estado, planejadoCategorias: { comer_fora: 150, pets: 30 } });
  assert.equal(a.sinc.situacao().pendentes, 1);
  api.salvarPerfil = salvarPerfil;
  await planejar(b, { saude: 99 });
  await a.sincronizar();
  assert.deepEqual((await api.lerPerfil()).planejado_categorias, { comer_fora: 15000, pets: 3000, saude: 9900 });
  assert.equal(a.sinc.situacao().pendentes, 0);
});

test('várias mudanças em espera na mesma coluna se juntam na ordem, sobre o que o outro aparelho gravou', async () => {
  const { a, b, api } = await doisAparelhos();
  api.falha = c => /salvar/.test(c.metodo) ? semRede() : null;
  await planejar(a, { lazer: 10, pets: 5 });
  await a.mudar({ ...a.estado, planejadoCategorias: semChave(a.estado.planejadoCategorias, 'pets') });
  await planejar(a, { lazer: 30 });
  await a.mudar({ ...a.estado, planejadoCategorias: semChave(a.estado.planejadoCategorias, 'comer_fora') });
  await planejar(a, { comer_fora: 7 });
  api.falha = null;
  await planejar(b, { saude: 99, pets: 44 });
  await a.sincronizar();
  assert.deepEqual((await api.lerPerfil()).planejado_categorias, { comer_fora: 700, lazer: 3000, saude: 9900 });
  assert.deepEqual(a.estado.planejadoCategorias, { comer_fora: 7, lazer: 30, saude: 99 });
});

test('perfil que não pôde ser lido segura o planejado, nada é gravado, e os lançamentos passam', async () => {
  for (const erro of [Object.assign(new Error('fora do ar'), { status: 503 }), semRede()]) {
    const { a, api } = await doisAparelhos();
    const antes = await api.lerPerfil();
    const lerPerfil = api.lerPerfil;
    api.lerPerfil = async () => { throw erro; };
    api.chamadas.length = 0;
    await a.mudar({ ...a.estado, planejadoCategorias: { saude: 99 }, gruposCategorias: { lazer: 'essencial' } });
    await a.mudar({ ...a.estado, transacoes: [tx(2), tx(1)] });
    assert.ok(api.tabelas.lancamentos.has(id(2)), 'o lançamento de trás passou');
    assert.ok(!api.chamadas.some(c => c.metodo === 'salvarPerfil'));
    const s = a.sinc.situacao();
    assert.deepEqual([s.pendentes, s.adiadas, s.ultimoErro, s.bloqueada], [2, 0, erro, null]);
    api.lerPerfil = lerPerfil;
    assert.deepEqual(await api.lerPerfil(), antes);
    await a.sincronizar();
    assert.deepEqual(colunas(await api.lerPerfil()), { planejado_categorias: { saude: 9900 }, grupos_categorias: { lazer: 'essencial' } });
  }
});

test('perfil incompleto não vira base para gravar: sem linha, sem a coluna ou com ela vazia', async () => {
  for (const perfil of [null, { nome: 'x' }, { nome: 'x', planejado_categorias: null }, { nome: 'x', planejado_categorias: [] }]) {
    const { a, api } = await doisAparelhos();
    const lerPerfil = api.lerPerfil;
    api.lerPerfil = async () => perfil;
    api.chamadas.length = 0;
    await planejar(a, { saude: 99 });
    assert.ok(!api.chamadas.some(c => c.metodo === 'salvarPerfil'), JSON.stringify(perfil));
    assert.equal(a.sinc.situacao().pendentes, 1);
    api.lerPerfil = lerPerfil;
    await a.sincronizar();
    assert.deepEqual((await api.lerPerfil()).planejado_categorias, { ...NO_BANCO.planejado_categorias, saude: 9900 });
  }
});

test('baixar com mudanças na fila mostra o que está na conta mais o que falta enviar', async () => {
  const { a, b, api } = await doisAparelhos();
  await planejar(b, { saude: 99, lazer: 1 }, { lazer: 'essencial' });
  const lerPerfil = api.lerPerfil;
  let lendo = 0;
  api.lerPerfil = async () => { const p = await lerPerfil(); return ++lendo % 2 ? semChave(semChave(p, 'planejado_categorias'), 'grupos_categorias') : p; };
  await a.mudar({ ...a.estado, planejadoCategorias: { lazer: 80.5, pets: 30 } }); // tira "comer_fora"
  assert.equal(a.sinc.situacao().adiadas, 1);
  lendo = 0;
  await a.sincronizar();
  assert.equal(a.sinc.situacao().adiadas, 1);
  assert.deepEqual(doEstado(a.estado), { planejadoCategorias: { saude: 99, lazer: 1, pets: 30 }, gruposCategorias: { pets: 'desejos', lazer: 'essencial' } });
});

test('categoria e grupo que este app não conhece continuam na conta', async () => {
  const { a, api } = await doisAparelhos();
  await api.salvarPerfil({ planejado_categorias: { ...NO_BANCO.planejado_categorias, futura: 700 }, grupos_categorias: { pets: 'desejos', futura: 'investir' } });
  await planejar(a, { saude: 99 }, { saude: 'desejos' });
  assert.deepEqual(colunas(await api.lerPerfil()), {
    planejado_categorias: { ...NO_BANCO.planejado_categorias, futura: 700, saude: 9900 }, grupos_categorias: { pets: 'desejos', futura: 'investir', saude: 'desejos' },
  });
});

test('descartar uma cópia recusada mantém a mudança do planejado que já esperava antes dela', async () => {
  const api = apiFalsa();
  const ap = await aparelho({ api, estado: ciclo([tx(1)], { planejadoCategorias: { comer_fora: 150 }, gruposCategorias: {} }) });
  api.semColunas = 'PGRST204';
  await planejar(ap, { lazer: 50 }, { pets: 'desejos' });
  assert.equal(ap.sinc.situacao().adiadas, 2);
  api.falha = c => c.metodo === 'salvar' && c.tabela === 'lancamentos' ? recusada() : null;
  await ap.mudar(prepararRestauracao({ ...ciclo([tx(4)]), planejadoCategorias: { lazer: 70, pets: 60 }, gruposCategorias: {} }, ap.estado, uid));
  const s = ap.sinc.situacao();
  assert.equal(s.mudancaInteira, true);
  const { depois } = await ap.sinc.descartarBloqueada(s.bloqueada);
  assert.deepEqual(doEstado(depois), { planejadoCategorias: { comer_fora: 150, lazer: 50 }, gruposCategorias: { pets: 'desejos' } });
  assert.deepEqual(criarFila(ap.arm, chaveFila(uid)).ler().map(o => o.linha), [{ planejado_categorias: { lazer: 5000 } }, { grupos_categorias: { pets: 'desejos' } }]);
  api.falha = api.semColunas = null;
  await ap.sincronizar();
  assert.deepEqual(colunas(await api.lerPerfil()), { planejado_categorias: { comer_fora: 15000, lazer: 5000 }, grupos_categorias: { pets: 'desejos' } });
});

test('descartar uma cópia recusada mantém também o planejado mudado depois em outra categoria', async () => {
  const ap = await aparelho({ estado: ciclo([tx(1)], PLANO) });
  ap.api.falha = c => c.metodo === 'salvar' && c.tabela === 'lancamentos' ? recusada() : null;
  await ap.mudar(prepararRestauracao({ ...ciclo([tx(4)]), planejadoCategorias: { comer_fora: 150, lazer: 70 }, gruposCategorias: {} }, ap.estado, uid));
  await planejar(ap, { lazer: 71, saude: 99 });
  const { depois } = await ap.sinc.descartarBloqueada(ap.sinc.situacao().bloqueada);
  assert.deepEqual(doEstado(depois), { planejadoCategorias: { ...PLANO.planejadoCategorias, saude: 99 }, gruposCategorias: PLANO.gruposCategorias });
  ap.api.falha = null;
  await ap.sincronizar();
  assert.deepEqual(colunas(await ap.api.lerPerfil()), { ...NO_BANCO, planejado_categorias: { ...NO_BANCO.planejado_categorias, saude: 9900 } });
});

// ─── O app novo antes da migração ───────────────────────────────────────────
for (const codigo of ['PGRST204', '42703']) {
  test(`conta sem as colunas (${codigo}): o planejado espera, os lançamentos passam, e ele vai sozinho depois da migração`, async () => {
    const api = apiFalsa();
    api.semColunas = codigo;
    const ap = await aparelho({ api, estado: ciclo([tx(1)]) });
    await ap.mudar({ ...ap.estado, ...PLANO });
    await ap.mudar({ ...ap.estado, transacoes: [tx(2), tx(1)] });
    await ap.mudar({ ...ap.estado, planejadoCategorias: { saude: 12 } });
    assert.ok(api.tabelas.lancamentos.has(id(2)), 'o lançamento de trás passou');
    let s = ap.sinc.situacao();
    assert.deepEqual([s.pendentes, s.adiadas, s.ultimoErro, s.bloqueada, s.refazer], [3, 3, null, null, false]);
    assert.equal(avisoDeEnvio(s, Date.now() + 1e9), null, 'sem aviso: a pessoa não tem o que fazer');

    // outro aparelho lança; este continua baixando, sem perder o planejado
    const outro = await aparelho({ api, estado: ciclo([tx(2), tx(1)]) });
    await outro.mudar({ ...outro.estado, transacoes: [tx(3), tx(2), tx(1)] });
    await ap.sincronizar();
    assert.equal(ap.estado.transacoes.length, 3);
    const esperado = { planejadoCategorias: { saude: 12 }, gruposCategorias: PLANO.gruposCategorias };
    assert.deepEqual(doEstado(ap.estado), esperado);
    assert.ok(ap.sinc.jaBaixou());

    // o app fecha e reabre
    const reaberto = await aparelho({ api, arm: ap.arm });
    reaberto.estado = reaberto.sinc.registrarMudanca(guardado(ap.arm, chaveEstado(uid)));
    assert.deepEqual(doEstado(reaberto.estado), esperado);

    api.semColunas = null;
    await reaberto.sincronizar();
    assert.deepEqual(colunas(await api.lerPerfil()), { planejado_categorias: { saude: 1200 }, grupos_categorias: { pets: 'desejos' } });
    assert.deepEqual(doEstado(reaberto.estado), esperado);
    s = reaberto.sinc.situacao();
    assert.deepEqual([s.pendentes, s.adiadas], [0, 0]);
  });
}

test('sem as colunas, um lançamento recusado atrás do planejado continua sendo o que trava e o que se descarta', async () => {
  const api = apiFalsa();
  api.semColunas = 'PGRST204';
  const ap = await aparelho({ api, estado: ciclo([tx(1)]) });
  api.falha = falharEm('salvar', 'lancamentos', recusada());
  await ap.mudar({ ...ap.estado, ...PLANO });
  await ap.mudar({ ...ap.estado, transacoes: [tx(2), tx(1)] });
  const { bloqueada } = ap.sinc.situacao();
  assert.equal(bloqueada.linha.id, id(2));
  const { depois } = await ap.sinc.descartarBloqueada(bloqueada);
  assert.deepEqual([depois.transacoes.length, doEstado(depois)], [1, PLANO]);
  assert.equal(ap.sinc.situacao().pendentes, 2);
});

test('a migração aplicada entre o envio e o download não apaga o que ainda está na fila', async () => {
  const api = apiFalsa();
  api.semColunas = 'PGRST204';
  const ap = await aparelho({ api, estado: ciclo([tx(1)], PLANO) });
  const listar = api.listar;
  api.listar = async t => { // depois do envio, a conta já responde com as colunas vazias
    api.semColunas = null;
    await api.salvarPerfil({ planejado_categorias: {}, grupos_categorias: {} });
    return listar(t);
  };
  await ap.sincronizar();
  assert.deepEqual(doEstado(ap.estado), PLANO);
  api.listar = listar;
  await ap.sincronizar();
  assert.deepEqual(colunas(await api.lerPerfil()), NO_BANCO);
  assert.deepEqual(doEstado(ap.estado), PLANO);
});

test('coluna que falta no saldo não é adiada: continua sendo erro', async () => {
  const ap = await aparelho({ estado: encerrado() });
  ap.api.falha = falharEm('salvarPerfil', 'perfis', Object.assign(new Error('x'), { code: 'PGRST204' }));
  await ap.mudar({ ...ap.estado, saldoAnterior: 70 });
  const s = ap.sinc.situacao();
  assert.deepEqual([s.pendentes, s.adiadas, s.ultimoErro.code], [1, 0, 'PGRST204']);
});

test('perfil sem as colunas não apaga o que há no aparelho, com a cópia aberta ou não', async () => {
  const api = apiFalsa();
  await api.salvarPerfil({ nome: 'x' });
  const ap = await aparelho({ api, estado: ciclo([tx(1)], PLANO) });
  const lerPerfil = api.lerPerfil;
  api.lerPerfil = async () => { const { planejado_categorias, grupos_categorias, ...resto } = await lerPerfil(); return resto; };
  await api.salvar('lancamentos', [{ id: id(5), ciclo_id: id(900), tipo: 'gasto', valor_centavos: 100, categoria: null, descricao: '', data: '2026-12-06T15:00:00.000Z' }]);
  await ap.sincronizar();
  assert.deepEqual([ap.estado.transacoes.length, doEstado(ap.estado)], [2, PLANO]);
});

// ─── Cópia recuperada e dados do aparelho ───────────────────────────────────
test('recuperar uma cópia leva o planejado dela para a conta', async () => {
  const ap = await aparelho({ estado: ciclo([tx(1)], PLANO) });
  const copia = { ...ciclo([tx(4)]), planejadoCategorias: { pets: 60 }, gruposCategorias: {} };
  await ap.mudar(prepararRestauracao(copia, ap.estado, uid));
  assert.deepEqual(colunas(await ap.api.lerPerfil()), { planejado_categorias: { pets: 6000 }, grupos_categorias: {} });
});

async function primeiroLogin({ api = apiFalsa(), antiga, conta }) {
  const arm = memoria();
  if (!(await api.lerPerfil())) await api.salvarPerfil({ nome: 'x', ...conta });
  const sinc = criarSincronizador({ api, armazenamento: arm, uid });
  const lerEstado = () => guardado(arm, chaveEstado(uid));
  await sinc.abrir(lerEstado());
  await trazerDados({ api, sinc, armazenamento: arm, uid, estado: lerOferta(arm, uid, () => antiga).estado, lerEstado });
  await parar();
  return { api, arm, sinc, lerEstado };
}

test('trazer os dados do aparelho leva o planejado e os grupos só se a conta não tem nenhum', async () => {
  const antiga = ciclo([tx(1)], PLANO);
  const nova = await primeiroLogin({ antiga });
  assert.deepEqual(colunas(await nova.api.lerPerfil()), NO_BANCO);
  assert.deepEqual(doEstado(nova.lerEstado()), PLANO);
  assert.equal(nova.arm.getItem(chaveImportacao(uid)), 'feita');

  const comPlano = await primeiroLogin({ antiga, conta: { planejado_categorias: { saude: 900 }, grupos_categorias: {} } });
  assert.deepEqual(colunas(await comPlano.api.lerPerfil()), { planejado_categorias: { saude: 900 }, grupos_categorias: { pets: 'desejos' } });
});

test('trazer os dados com a conta sem as colunas termina, e o planejado espera na fila', async () => {
  const api = apiFalsa();
  api.semColunas = 'PGRST204';
  const { arm, sinc, lerEstado } = await primeiroLogin({ api, antiga: ciclo([tx(1)], PLANO) });
  assert.deepEqual([arm.getItem(chaveImportacao(uid)), sinc.situacao().adiadas, doEstado(lerEstado())], ['feita', 2, PLANO]);
  api.semColunas = null;
  await sinc.sincronizarAgora();
  assert.deepEqual(colunas(await api.lerPerfil()), NO_BANCO);
});

test('sair e entrar de novo com a mesma conta mantém o que ainda não foi', async () => {
  const ap = await aparelho({ estado: ciclo([tx(1)]) });
  ap.api.falha = c => /salvar/.test(c.metodo) ? semRede() : null;
  await ap.mudar({ ...ap.estado, ...PLANO });
  assert.equal(ap.sinc.situacao().pendentes, 2, '"Sair agora?" avisa');
  ap.api.falha = null;
  const depois = await aparelho({ api: ap.api, arm: ap.arm });
  await depois.sinc.abrir(guardado(ap.arm, chaveEstado(uid)));
  assert.deepEqual(colunas(await ap.api.lerPerfil()), NO_BANCO);
});
