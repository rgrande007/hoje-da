// Sincronização de uma pessoa com sessão (src/dados/sessaoSync.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveBase, chaveEstado, chaveFila } from '../src/dados/cache.js';
import { estadoParaLinhas } from '../src/dados/converter.js';
import { avisoDeEnvio, avisoDeIgnorados, criarSincronizador } from '../src/dados/sessaoSync.js';
import { baixarEstado } from '../src/dados/sincronizar.js';
import { apiFalsa, falharEm, memoria, semRede } from './apoio-sync.mjs';

const uid = '00000000-0000-4000-8000-00000000000a';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const VAZIO = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };
const tx = (n, valor = 10, extra = {}) => ({
  id: id(n), tipo: 'gasto', valor, descricao: `t${n}`, categoria: 'outros', data: `2026-12-${String(n % 28 + 1).padStart(2, '0')}T15:00:00.000Z`, ...extra,
});
const ciclo = (transacoes = [], extra = {}) => ({
  configurado: true, cicloId: id(900), valorMensal: 3000, diasDoMes: 30, dataInicio: '2026-12-01T03:00:00.000Z',
  transacoes, ciclosAnteriores: [], ...extra,
});

const recusa = () => Object.assign(new Error('row-level security'), { code: '42501' });
const guardado = (arm, chave) => JSON.parse(arm.getItem(chave));
const parar = () => new Promise(r => setTimeout(r)); // deixa terminar o envio que registrarMudanca dispara
const linhasDe = async api => estadoParaLinhas(await baixarEstado(api));
const mutacoes = api => api.chamadas.filter(c => /salvar|apagar/.test(c.metodo)).map(c => [c.metodo, c.tabela, c.ids.length]);

// Um aparelho com sessão. `mudar` faz o que o app faz: salva o estado e depois registra a mudança.
async function aparelho({ api = apiFalsa(), arm = memoria(), estado, ...opcoes } = {}) {
  if (!(await api.lerPerfil())) await api.salvarPerfil({ nome: 'x' });
  const sinc = criarSincronizador({ api, armazenamento: arm, uid, ...opcoes });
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

// ─── Cada ação do app e as operações que ela gera ───────────────────────────
const A1 = tx(1), A2 = tx(2);
const arquivado = { id: id(900), dataInicio: '2026-12-01T03:00:00.000Z', dataFim: '2026-12-20T03:00:00.000Z', diasDoMes: 30, valorMensal: 3000, transacoes: [A2, A1], totalGastos: 20, totalEntradas: 0, saldoFinal: 2980 };
const encerrado = { ...VAZIO, saldoAnterior: 50, ciclosAnteriores: [arquivado] };
const ACOES = [
  ['iniciar ciclo', { ...VAZIO }, ciclo(), [['salvar', 'ciclos', 1]]],
  ['adicionar', ciclo([A1]), ciclo([A2, A1]), [['salvar', 'lancamentos', 1]]],
  ['editar', ciclo([A2, A1]), ciclo([A2, { ...A1, valor: 5 }]), [['salvar', 'lancamentos', 1]]],
  ['excluir', ciclo([A2, A1]), ciclo([A2]), [['apagar', 'lancamentos', 1]]],
  ['desfazer exclusão', ciclo([A2]), ciclo([A2, A1]), [['salvar', 'lancamentos', 1]]],
  ['editar ciclo', ciclo([A1]), ciclo([A1], { valorMensal: 4000 }), [['salvar', 'ciclos', 1]]],
  ['novo ciclo', ciclo([A2, A1]), encerrado, [['salvar', 'ciclos', 1], ['salvarPerfil', 'perfis', 0]]],
  ['cancelar novo ciclo', encerrado, ciclo([A2, A1]), [['salvar', 'ciclos', 1], ['salvarPerfil', 'perfis', 0]]],
  ['iniciar o ciclo seguinte', encerrado, ciclo([], { cicloId: id(901), ciclosAnteriores: [arquivado] }), [['salvar', 'ciclos', 1], ['salvarPerfil', 'perfis', 0]]],
  ['restaurar backup', ciclo([A1]), ciclo([tx(3)], { cicloId: id(902) }), [['salvar', 'ciclos', 1], ['salvar', 'lancamentos', 1], ['apagar', 'lancamentos', 1], ['apagar', 'ciclos', 1]]],
  ['recomeçar do zero', ciclo([A2, A1]), { ...VAZIO }, [['apagar', 'lancamentos', 2], ['apagar', 'ciclos', 1]]],
];
for (const [nome, antes, depois, esperado] of ACOES) {
  test(`ação "${nome}": operações enviadas e banco igual ao aparelho`, async () => {
    const ap = await aparelho({ estado: antes });
    await ap.mudar(depois);
    assert.deepEqual(mutacoes(ap.api), esperado);
    assert.deepEqual(await linhasDe(ap.api), estadoParaLinhas(ap.estado));
    assert.equal(ap.sinc.situacao().pendentes, 0);
  });
}

test('completa os ids, guarda antes de enviar e não gera nada ao receber o estado de volta', async () => {
  const ap = await aparelho({ estado: { ...ciclo([{ ...A1, id: 'tx-antigo' }]), cicloId: undefined } });
  assert.match(ap.estado.cicloId, /^[0-9a-f-]{36}$/);
  assert.deepEqual(guardado(ap.arm, chaveEstado(uid)), ap.estado);
  assert.ok(ap.api.tabelas.lancamentos.has(ap.estado.transacoes[0].id));
  assert.equal(ap.sinc.registrarMudanca(ap.estado), ap.estado);
  await parar();
  assert.deepEqual(mutacoes(ap.api), []);
});

// ─── Download ───────────────────────────────────────────────────────────────
test('o estado baixado entra no lugar do local e não gera operações', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  await (await aparelho({ api: ap.api, estado: ciclo([A1]) })).mudar(ciclo([A2, { ...A1, valor: 7 }]));
  ap.api.chamadas.length = 0;
  await ap.sincronizar();
  assert.deepEqual(ap.estado.transacoes.map(t => [t.id, t.valor]), [[A2.id, 10], [A1.id, 7]]);
  assert.deepEqual(guardado(ap.arm, chaveEstado(uid)), ap.estado);
  await ap.sincronizar();
  assert.deepEqual(mutacoes(ap.api), []);
});

test('sem diferença nas linhas não há o que trocar, mesmo com somas em ponto flutuante', async () => {
  const ap = await aparelho({ estado: { ...encerrado, saldoAnterior: 0.1 + 0.2, ciclosAnteriores: [{ ...arquivado, totalGastos: 0.1 + 0.7 }] } });
  assert.deepEqual(await ap.sincronizar(), { estado: null });
});

test('com a fila por enviar não baixa nada', async () => {
  for (const erro of [semRede(), recusa(), new Error('500')]) {
    const ap = await aparelho({ estado: ciclo([A1]) });
    ap.api.falha = falharEm('salvar', 'lancamentos', erro);
    await ap.mudar(ciclo([A2, A1]));
    assert.deepEqual(await ap.sincronizar(), { estado: null, erro });
    assert.ok(!ap.api.chamadas.some(c => c.metodo === 'listar'));
    assert.equal(ap.estado.transacoes.length, 2);
  }
});

test('mudança feita durante o download: o baixado é descartado e ela não se perde', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  const listar = ap.api.listar;
  const presos = [];
  ap.api.listar = async t => { const r = await listar(t); await new Promise(ok => presos.push(ok)); return r; };
  const pedido = ap.sinc.sincronizarAgora();
  await parar();
  assert.equal(presos.length, 2);
  await ap.mudar(ciclo([A2, A1]));
  ap.api.listar = listar;
  presos.forEach(soltar => soltar());
  assert.equal((await pedido).estado, null);
  await ap.sincronizar();
  assert.equal(ap.estado.transacoes.length, 2);
  assert.ok(ap.api.tabelas.lancamentos.has(A2.id));
});

test('estado ainda não registrado não pode ser substituído', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  assert.equal(ap.sinc.podeSubstituir(ap.estado), true);
  assert.equal(ap.sinc.podeSubstituir(ciclo([A2, A1])), false);
});

test('chamadas ao mesmo tempo dividem um só download', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  await Promise.all([ap.sinc.sincronizarAgora(), ap.sinc.sincronizarAgora()]);
  assert.equal(ap.api.chamadas.filter(c => c.metodo === 'lerPerfil').length, 1);
});

test('conta sem perfil (acesso retirado lê zero linhas) não apaga a cópia do aparelho', async () => {
  let recusas = 0;
  const ap = await aparelho({ estado: ciclo([A1]), aoRecusar: () => recusas++ });
  ap.api.lerPerfil = async () => null;
  ap.api.listar = async () => [];
  assert.equal((await ap.sincronizar()).estado, null);
  assert.equal(guardado(ap.arm, chaveEstado(uid)).transacoes.length, 1);
  assert.equal(recusas, 1);
});

test('recusa de permissão no envio pede nova conferência do acesso; falta de rede não', async () => {
  let recusas = 0;
  const ap = await aparelho({ estado: ciclo(), aoRecusar: () => recusas++ });
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await ap.mudar(ciclo([A1]));
  assert.equal(recusas, 0);
  ap.api.falha = falharEm('salvar', 'lancamentos', recusa());
  await ap.sincronizar();
  assert.equal(recusas, 1);
});

test('lançamento que o banco não aceita continua no aparelho depois do download, sem operações', async () => {
  const estranho = tx(5, 0.001);
  const antigo = tx(6, 0.001);
  const ap = await aparelho({ estado: ciclo([estranho, A1], { ciclosAnteriores: [{ ...arquivado, id: id(800), transacoes: [antigo] }] }) });
  assert.equal(ap.sinc.situacao().ignorados, 2);
  await (await aparelho({ api: ap.api })).api.salvar('lancamentos', [{ ...estadoParaLinhas(ciclo([A2])).lancamentos[0] }]);
  ap.api.chamadas.length = 0;
  await ap.sincronizar();
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [estranho.id, A2.id, A1.id]);
  assert.deepEqual(ap.estado.ciclosAnteriores[0].transacoes.map(t => t.id), [antigo.id]);
  assert.deepEqual(mutacoes(ap.api), []);
});

// ─── Sem rede e reabertura ──────────────────────────────────────────────────
test('sem rede: guarda, e na volta envia antes de baixar, inclusive o que outro aparelho lançou', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = () => semRede();
  await ap.mudar(ciclo([A2, A1]));
  assert.equal(ap.sinc.situacao().lancamentosPendentes, 1);
  ap.api.falha = null;
  await (await aparelho({ api: ap.api, estado: ciclo([A1]) })).mudar(ciclo([tx(3), A1]));
  ap.api.chamadas.length = 0;
  await ap.sincronizar();
  assert.deepEqual(ap.api.chamadas.map(c => c.metodo).slice(0, 2), ['salvar', 'listar']);
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [tx(3).id, A2.id, A1.id]);
  assert.equal(ap.sinc.situacao().pendentes, 0);
});

test('app fechado sem rede: ao reabrir, a fila continua e é enviada', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = () => semRede();
  await ap.mudar(ciclo([A2, A1]));
  ap.api.falha = null;
  const depois = await aparelho({ api: ap.api, arm: ap.arm, estado: guardado(ap.arm, chaveEstado(uid)) });
  await depois.sincronizar();
  assert.equal(depois.estado.transacoes.length, 2);
  assert.ok(ap.api.tabelas.lancamentos.has(A2.id));
});

test('app fechado depois de salvar e antes de registrar: a reabertura encontra a mudança', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.arm.setItem(chaveEstado(uid), JSON.stringify(ciclo([A2])));
  const depois = await aparelho({ api: ap.api, arm: ap.arm, estado: guardado(ap.arm, chaveEstado(uid)) });
  await depois.sincronizar();
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()], [A2.id]);
  assert.deepEqual(depois.estado.transacoes.map(t => t.id), [A2.id]);
});

test('fila que não pôde ser gravada: nada é baixado por cima e a mudança vai na tentativa seguinte', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  const setItem = ap.arm.setItem;
  ap.arm.setItem = (k, v) => { if (k === chaveFila(uid)) throw new Error('cheio'); setItem(k, v); };
  await ap.mudar(ciclo([A2, A1]));
  assert.equal((await ap.sincronizar()).estado, null);
  assert.equal(ap.sinc.situacao().pendentes, 1);
  assert.equal(guardado(ap.arm, chaveBase(uid)).transacoes.length, 1);
  ap.arm.setItem = setItem;
  await ap.sincronizar();
  assert.ok(ap.api.tabelas.lancamentos.has(A2.id));
  assert.equal(ap.sinc.situacao().pendentes, 0);
});

test('estado que não coube no aparelho não vira exclusão na próxima abertura', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  const setItem = ap.arm.setItem;
  ap.arm.setItem = (k, v) => { if (k === chaveEstado(uid)) throw new Error('cheio'); setItem(k, v); };
  ap.estado = ap.sinc.registrarMudanca(ciclo([A2, A1]));
  await parar();
  assert.ok(ap.api.tabelas.lancamentos.has(A2.id));
  ap.arm.setItem = setItem;
  const depois = await aparelho({ api: ap.api, arm: ap.arm, estado: guardado(ap.arm, chaveEstado(uid)) });
  await depois.sincronizar();
  assert.equal(depois.estado.transacoes.length, 2);
});

test('envio passa pela trava entre abas', async () => {
  let usos = 0;
  const ap = await aparelho({ comTrava: fn => { usos++; return fn(); } });
  await ap.mudar(ciclo([A1]));
  assert.equal(usos, 1);
});

// ─── Primeira abertura ──────────────────────────────────────────────────────
test('abrir: aparelho sem dados recebe os da conta, sem operações depois', async () => {
  const { api } = await aparelho({ estado: ciclo([A1]) });
  const ap = await aparelho({ api });
  await ap.sinc.abrir();
  await ap.mudar(guardado(ap.arm, chaveEstado(uid)));
  assert.equal(ap.estado.transacoes.length, 1);
  assert.deepEqual(mutacoes(api), []);
});

test('abrir: conta nova guarda o estado vazio', async () => {
  const ap = await aparelho();
  await ap.sinc.abrir();
  assert.equal(guardado(ap.arm, chaveEstado(uid)).configurado, false);
});

test('abrir: falha ou falta de espaço lança e não deixa rastro que pareça uma conta vazia', async () => {
  const { api } = await aparelho({ estado: ciclo([A1]) });
  let recusas = 0;
  const ap = await aparelho({ api, aoRecusar: () => recusas++ });
  api.falha = falharEm('listar', 'ciclos');
  await assert.rejects(ap.sinc.abrir(), e => e.semRede);
  api.falha = falharEm('listar', 'ciclos', recusa());
  await assert.rejects(ap.sinc.abrir()); // sem pedir nova conferência, que chamaria abrir de novo
  assert.equal(recusas, 0);
  api.falha = null;
  const setItem = ap.arm.setItem;
  ap.arm.setItem = () => { throw new Error('cheio'); };
  await assert.rejects(ap.sinc.abrir());
  ap.arm.setItem = setItem;
  assert.equal(ap.arm.getItem(chaveEstado(uid)), null);
  await ap.mudar({ ...VAZIO });
  assert.equal(api.tabelas.lancamentos.size, 1);
});

test('abrir com o app já aberto não troca a base por baixo dele', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.sinc.assinar(() => {});
  await (await aparelho({ api: ap.api, estado: ciclo([A1]) })).mudar(ciclo([A2, A1]));
  await ap.sinc.abrir();
  await ap.mudar(ciclo([tx(3), A1]));
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()].sort(), [A1.id, A2.id, tx(3).id]);
});

test('base sem o estado no aparelho é ignorada: nada parece apagado', async () => {
  const { api, arm } = await aparelho({ estado: ciclo([A1]) });
  const outro = memoria();
  outro.setItem(chaveBase(uid), arm.getItem(chaveBase(uid)));
  const ap = await aparelho({ api, arm: outro });
  ap.sinc.registrarMudanca({ ...VAZIO });
  await parar();
  assert.equal(api.tabelas.lancamentos.size, 1);
});

// ─── Situação e avisos ──────────────────────────────────────────────────────
test('situação avisa os ouvintes e conta lançamentos, não operações', async () => {
  const ap = await aparelho({ estado: ciclo() });
  const vistas = [];
  const largar = ap.sinc.assinar(s => vistas.push(s));
  ap.api.falha = () => semRede();
  await ap.mudar(ciclo([A1]));
  await ap.mudar(ciclo([{ ...A1, valor: 3 }]));
  const s = vistas.at(-1);
  assert.deepEqual([s.pendentes, s.lancamentosPendentes, s.ultimoErro.semRede], [2, 1, true]);
  assert.ok(Date.now() - s.desde < 5000);
  largar();
  const n = vistas.length;
  await ap.mudar(ciclo());
  assert.equal(vistas.length, n);
});

test('avisoDeEnvio', () => {
  const s = extra => ({ pendentes: 2, lancamentosPendentes: 2, desde: 0, ultimoErro: null, ...extra });
  const texto = (extra, agora = 60000) => avisoDeEnvio(s(extra), agora)?.texto;
  assert.equal(texto({ pendentes: 0, ultimoErro: new Error() }), undefined);
  assert.equal(texto({}, 59999), undefined);
  assert.equal(texto({}), '2 lançamentos aguardando envio');
  assert.equal(texto({ lancamentosPendentes: 1, ultimoErro: semRede() }), '1 lançamento aguardando envio');
  assert.equal(texto({ lancamentosPendentes: 0 }), 'Alterações aguardando envio');
  assert.equal(texto({ ultimoErro: recusa() }, 1), 'Não foi possível enviar um lançamento. Toque para tentar de novo.');
  assert.match(avisoDeIgnorados(1), /^⚠️ 1 lançamento fica só neste aparelho/);
  assert.match(avisoDeIgnorados(2), /^⚠️ 2 lançamentos ficam só neste aparelho/);
});
