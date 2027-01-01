// Sincronização de uma pessoa com sessão (src/dados/sessaoSync.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { chaveBase, chaveEstado, chaveFila } from '../src/dados/cache.js';
import { apagarFila, criarFila } from '../src/dados/fila.js';
import { idDoProximo } from '../src/dados/consertar.js';
import { estadoParaLinhas } from '../src/dados/converter.js';
import { avisoDeEnvio, avisoDeIgnorados, criarSincronizador, textoDoBloqueio } from '../src/dados/sessaoSync.js';
import { baixarEstado } from '../src/dados/sincronizar.js';
import { apiFalsa, falharEm, memoria, semRede, guardado } from './apoio-sync.mjs';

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
    assert.ok(!ap.api.chamadas.some(c => c.metodo === 'listar' && c.tabela === 'lancamentos'));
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
  const { vez } = JSON.parse(ap.arm.getItem(chaveBase(uid)));
  ap.arm.setItem(chaveEstado(uid), JSON.stringify({ ...ciclo([A2]), vez }));
  const depois = await aparelho({ api: ap.api, arm: ap.arm, estado: guardado(ap.arm, chaveEstado(uid)) });
  await depois.sincronizar();
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()], [A2.id]);
  assert.deepEqual(depois.estado.transacoes.map(t => t.id), [A2.id]);
});

test('fila que não pôde ser gravada: nada é baixado por cima e a mudança vai na tentativa seguinte', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  const setItem = ap.arm.setItem;
  ap.arm.setItem = (k, v) => { if (k.startsWith(chaveFila(uid))) throw new Error('cheio'); setItem(k, v); };
  await ap.mudar(ciclo([A2, A1]));
  assert.equal((await ap.sincronizar()).estado, null);
  assert.equal(ap.sinc.situacao().pendentes, 1);
  assert.equal(guardado(ap.arm, chaveBase(uid)).transacoes.length, 1);
  ap.arm.setItem = setItem;
  await ap.sincronizar();
  assert.ok(ap.api.tabelas.lancamentos.has(A2.id));
  assert.equal(ap.sinc.situacao().pendentes, 0);
});

test('por enviar: conta o que outra aba acabou de anotar e o que não coube na fila, e não o que espera a conta', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  assert.equal(ap.sinc.porEnviar(), false);
  const outraAba = criarFila(ap.arm, chaveFila(uid));
  outraAba.acrescentar([{ tipo: 'salvar', tabela: 'lancamentos', linha: { id: A2.id }, em: 1 }]);
  assert.equal(ap.sinc.porEnviar(), true);
  outraAba.trocar(outraAba.ler().map(op => ({ ...op, adiada: true })));
  assert.equal(ap.sinc.porEnviar(), false);
  const outro = await aparelho({ estado: ciclo([A1]) });
  const setItem = outro.arm.setItem;
  outro.arm.setItem = (k, v) => { if (k.startsWith(chaveFila(uid))) throw new Error('cheio'); setItem(k, v); };
  await outro.mudar(ciclo([A2, A1]));
  assert.equal(outro.sinc.porEnviar(), true);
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

test('esquecerDownload: a conta volta a contar como não conferida até o próximo download', async () => {
  const ap = await aparelho();
  await ap.sinc.abrir();
  assert.equal(ap.sinc.jaBaixou(), true);
  ap.sinc.esquecerDownload();
  assert.equal(ap.sinc.jaBaixou(), false);
  await ap.sinc.abrir(guardado(ap.arm, chaveEstado(uid)));
  assert.equal(ap.sinc.jaBaixou(), true);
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
  assert.equal(texto({ ultimoErro: recusa(), bloqueada: {} }, 1), 'Um item não pôde ser salvo. Toque para ver.');
  assert.equal(texto({ ultimoErro: new Error('500'), bloqueada: null }, 1), 'Ainda não deu para salvar na sua conta. Toque para tentar de novo.'); // o toque só tenta de novo
  assert.match(avisoDeIgnorados(1), /^⚠️ 1 lançamento fica só neste aparelho/);
  assert.match(avisoDeIgnorados(2), /^⚠️ 2 lançamentos ficam só neste aparelho/);
});

// ─── Envio recusado: a pessoa pode descartar ────────────────────────────────
const recusarId = alvo => c => c.metodo === 'salvar' && c.ids.includes(alvo) ? recusa() : null;
const filaDe = ap => criarFila(ap.arm, chaveFila(uid)).ler();

// O app aplica o estado devolvido, que passa de novo por registrarMudanca.
async function descartar(ap) {
  const troca = await ap.sinc.descartarBloqueada(ap.sinc.situacao().bloqueada);
  assert.equal(troca.antes, ap.estado);
  ap.estado = ap.sinc.registrarMudanca(troca.depois);
}

test('descartar tira só a operação recusada e o lançamento dela; o resto segue', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = recusarId(A2.id);
  await ap.mudar(ciclo([A2, A1]));
  await ap.mudar(ciclo([tx(3), A2, { ...A1, valor: 4 }]));
  const antes = filaDe(ap);
  assert.equal(ap.sinc.situacao().bloqueada.linha.id, A2.id);

  await descartar(ap);
  assert.deepEqual(filaDe(ap), antes.slice(1));
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [tx(3).id, A1.id]);
  assert.deepEqual(guardado(ap.arm, chaveEstado(uid)), ap.estado);
  assert.deepEqual(guardado(ap.arm, chaveBase(uid)), ap.estado);
  assert.equal(ap.sinc.situacao().bloqueada, null);

  ap.api.chamadas.length = 0;
  await ap.sincronizar();
  assert.deepEqual(filaDe(ap), []);
  assert.ok(!ap.api.chamadas.some(c => c.ids.includes(A2.id)));
  assert.deepEqual([...ap.api.tabelas.lancamentos.values()].map(l => [l.id, l.valor_centavos]), [[A1.id, 400], [tx(3).id, 1000]]);
});

test('numa leva, a operação apontada como recusada é a culpada, e as boas antes dela são enviadas', async () => {
  const ap = await aparelho({ estado: ciclo() });
  ap.api.falha = recusarId(id(4));
  await ap.mudar(ciclo([6, 5, 4, 3, 2, 1].map(n => tx(n))));
  assert.equal(ap.sinc.situacao().bloqueada.linha.id, id(4));
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()], [id(1), id(2), id(3)]);
  await descartar(ap);
  await ap.sincronizar();
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()], [1, 2, 3, 5, 6].map(id));
});

test('sem rede, erro do servidor ou sessão encerrada não permitem descartar', async () => {
  for (const erro of [semRede(), Object.assign(recusa(), { semRede: true }), new Error('Sessão encerrada'), Object.assign(new Error('fora do ar'), { code: '' }), Object.assign(new Error('cheio'), { code: 22 })]) {
    const ap = await aparelho({ estado: ciclo([A1]) });
    ap.api.falha = falharEm('salvar', 'lancamentos', erro);
    await ap.mudar(ciclo([A2, A1]));
    assert.equal(ap.sinc.situacao().bloqueada, null, erro.message);
    assert.equal(await ap.sinc.descartarBloqueada(filaDe(ap)[0]), null);
    assert.equal(filaDe(ap).length, 1);
  }
});

test('se a operação mostrada já não é a da frente, nada é descartado', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = recusarId(A2.id);
  await ap.mudar(ciclo([A2, A1]));
  const mostrada = ap.sinc.situacao().bloqueada;
  ap.api.falha = null;
  ap.sinc.sincronizarAgora(); // ainda enviando quando a pessoa toca em descartar
  assert.equal(await ap.sinc.descartarBloqueada(mostrada), null);
  assert.ok(ap.api.tabelas.lancamentos.has(A2.id));
});

const resumo = ap => filaDe(ap).map(op => [op.tipo, op.tabela, op.linha?.id ?? op.id]);

test('descartar um lançamento novo leva também as operações seguintes dele; as outras são enviadas', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = recusarId(A2.id);
  await ap.mudar(ciclo([A2, A1]));
  await ap.mudar(ciclo([{ ...A2, valor: 7 }, A1]));
  await ap.mudar(ciclo([tx(3), { ...A2, valor: 7 }, A1]));
  await ap.mudar(ciclo([tx(3), A1]));
  assert.equal(filaDe(ap).length, 4);
  await descartar(ap);
  assert.deepEqual(resumo(ap), [['salvar', 'lancamentos', tx(3).id]]);
  ap.api.falha = null;
  await ap.sincronizar();
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()], [A1.id, tx(3).id]);
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [tx(3).id, A1.id]);
});

test('descartar um ciclo novo leva os lançamentos dele e devolve o saldo; o resto é enviado', async () => {
  const ap = await aparelho({ estado: encerrado });
  const estranho = tx(9, 0.001);
  ap.api.falha = recusarId(id(901));
  const novo = (transacoes, arq = arquivado) => ciclo(transacoes, { cicloId: id(901), ciclosAnteriores: [arq] });
  await ap.mudar(novo([]));
  await ap.mudar(novo([tx(7)]));
  await ap.mudar(novo([estranho, tx(8), tx(7)]));
  await ap.mudar(novo([estranho, tx(8), tx(7)], { ...arquivado, transacoes: [A2] }));
  assert.equal(ap.sinc.situacao().lancamentosDoBloqueio, 3);
  await descartar(ap);
  assert.deepEqual(resumo(ap), [['apagar', 'lancamentos', A1.id]]);
  assert.equal(ap.estado.configurado, false);
  assert.equal(ap.estado.saldoAnterior, 50);
  assert.deepEqual(ap.estado.ciclosAnteriores.map(c => [c.id, c.transacoes.map(t => t.id)]), [[arquivado.id, [A2.id]]]);
  await ap.sincronizar();
  assert.deepEqual([...ap.api.tabelas.ciclos.keys()], [arquivado.id]);
  assert.deepEqual([...ap.api.tabelas.lancamentos.keys()], [A2.id]);
  assert.equal((await ap.api.lerPerfil()).saldo_pendente_centavos, 5000);
});

test('descartar uma edição recusada devolve o lançamento salvo, sem operação nova', async () => {
  const ap = await aparelho({ estado: ciclo([A2, A1]) });
  ap.api.falha = recusarId(A1.id);
  await ap.mudar(ciclo([A2, { ...A1, valor: 5 }]));
  await ap.mudar(ciclo([A2, { ...A1, valor: 6 }]));
  await ap.mudar(ciclo([tx(3), A2, { ...A1, valor: 6 }]));
  await descartar(ap);
  assert.deepEqual(resumo(ap), [['salvar', 'lancamentos', tx(3).id]]);
  assert.deepEqual(ap.estado.transacoes.map(t => [t.id, t.valor]), [[tx(3).id, 10], [A2.id, 10], [A1.id, 10]]);
  await ap.sincronizar();
  assert.deepEqual(await linhasDe(ap.api), estadoParaLinhas(ap.estado));
});

test('descartar uma exclusão recusada devolve o lançamento na hora', async () => {
  const ap = await aparelho({ estado: ciclo([A2, A1]) });
  ap.api.falha = falharEm('apagar', 'lancamentos', recusa());
  await ap.mudar(ciclo([A2]));
  await descartar(ap);
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [A2.id, A1.id]);
  assert.deepEqual(filaDe(ap), []);
});

test('descartar a mudança recusada de um ciclo salvo devolve o ciclo, com os lançamentos', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = recusarId(id(900));
  await ap.mudar(ciclo([A1], { valorMensal: 4000 }));
  assert.equal(ap.sinc.situacao().lancamentosDoBloqueio, 0);
  await descartar(ap);
  assert.equal(ap.estado.valorMensal, 3000);
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [A1.id]);

  await ap.mudar({ ...encerrado, ciclosAnteriores: [{ ...arquivado, transacoes: [A1] }] });
  assert.equal(filaDe(ap).length, 2); // o encerramento e o saldo que ele levaria
  await descartar(ap);
  assert.deepEqual(filaDe(ap), []);
  assert.deepEqual([ap.estado.configurado, ap.estado.cicloId], [true, id(900)]);

  ap.api.falha = falharEm('apagar', 'ciclos', recusa());
  await ap.mudar({ ...VAZIO });
  await descartar(ap);
  assert.deepEqual([ap.estado.cicloId, ap.estado.valorMensal], [id(900), 3000]);
});

test('textoDoBloqueio diz qual é o item e o que acontece', () => {
  const formatos = { dinheiro: v => `R$ ${v}`, dia: () => '30/12' };
  const linha = { id: 'x', tipo: 'gasto', valor_centavos: 1050, descricao: 'padaria', data: '2026-12-30T15:00:00.000Z' };
  const texto = (op, junto) => textoDoBloqueio(op, formatos, { junto });
  const salvar = (tabela, antes, l = linha) => ({ tipo: 'salvar', tabela, linha: l, antes });
  assert.deepEqual(texto(salvar('lancamentos', null)), {
    item: 'Gasto “padaria”, R$ 10.5, 30/12', botao: 'Descartar este lançamento',
    consequencia: 'Ele sai deste aparelho e não será salvo na sua conta.',
  });
  assert.equal(texto(salvar('lancamentos', null, { ...linha, tipo: 'extra', descricao: '' })).item, 'Entrada sem descrição, R$ 10.5, 30/12');
  assert.deepEqual(texto(salvar('lancamentos', linha, { ...linha, valor_centavos: 200 })), {
    item: 'Alteração em gasto “padaria”, R$ 2, 30/12', botao: 'Descartar esta alteração',
    consequencia: 'A alteração é desfeita e o lançamento volta ao que estava salvo.',
  });
  assert.deepEqual(texto({ tipo: 'apagar', tabela: 'lancamentos', id: 'x', antes: linha }), {
    item: 'Exclusão de gasto “padaria”, R$ 10.5, 30/12', botao: 'Descartar esta exclusão',
    consequencia: 'A exclusão é desfeita e o lançamento volta ao que estava salvo.',
  });
  assert.equal(texto(salvar('ciclos', null), 0).consequencia, 'Este ciclo sai deste aparelho e não será salvo na sua conta.');
  assert.equal(texto(salvar('ciclos', null), 1).consequencia, 'Este ciclo e o lançamento dele saem deste aparelho e não serão salvos na sua conta.');
  assert.equal(texto(salvar('ciclos', null), 3).consequencia, 'Este ciclo e os 3 lançamentos dele saem deste aparelho e não serão salvos na sua conta.');
  assert.equal(texto(salvar('ciclos', {}), 0).consequencia, 'A alteração é desfeita e o ciclo volta ao que estava salvo.');
  assert.equal(texto({ tipo: 'apagar', tabela: 'ciclos', id: 'x', antes: {} }).item, 'A exclusão de um ciclo');
  assert.equal(texto(salvar('perfis', {})).item, 'O saldo do ciclo anterior');
  const inteira = tabela => textoDoBloqueio(salvar(tabela, null), formatos, { mudancaInteira: true });
  assert.deepEqual(inteira('ciclos'), {
    item: 'A cópia recuperada', botao: 'Descartar esta recuperação',
    consequencia: 'Esta recuperação não pôde ser salva. Ao descartar, este aparelho volta ao que está salvo na sua conta.',
  });
  assert.equal(inteira('perfis').consequencia, 'Esta alteração não pôde ser salva. Ao descartar, este aparelho volta ao que está salvo na sua conta.');
});

// ─── Voltar a um estado que já passou por aqui (o app devolve o MESMO objeto) ─
const encerrarDe = e => ({ ...VAZIO, saldoAnterior: 50, ciclosAnteriores: [{ ...arquivado, transacoes: e.transacoes }] });

test('cancelar o novo ciclo depois de um download reabre o ciclo no banco', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  await (await aparelho({ api: ap.api, estado: ciclo([A1]) })).mudar(ciclo([A2, A1]));
  await ap.sincronizar();
  const anterior = ap.estado; // o objeto que veio do download, como em prevStateRef
  assert.equal(anterior.transacoes.length, 2);
  await ap.mudar(encerrarDe(anterior));
  assert.ok(ap.api.tabelas.ciclos.get(id(900)).encerrado_em);
  await ap.mudar(anterior);
  assert.equal(ap.api.tabelas.ciclos.get(id(900)).encerrado_em, null);
  assert.equal((await ap.api.lerPerfil()).saldo_pendente_centavos, 0);
  await ap.sincronizar();
  assert.equal(ap.estado.configurado, true);
});

test('cancelar o novo ciclo que não coube na fila não o envia depois', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  const anterior = ap.estado;
  const setItem = ap.arm.setItem;
  ap.arm.setItem = (k, v) => { if (k.startsWith(chaveFila(uid))) throw new Error('cheio'); setItem(k, v); };
  await ap.mudar(encerrarDe(anterior));
  assert.equal(ap.sinc.situacao().pendentes, 1);
  await ap.mudar(anterior);
  assert.equal(ap.sinc.situacao().pendentes, 0);
  ap.arm.setItem = setItem;
  await ap.sincronizar();
  assert.equal(ap.api.tabelas.ciclos.get(id(900)).encerrado_em, null);
  assert.equal(ap.estado, anterior);
  assert.deepEqual(guardado(ap.arm, chaveEstado(uid)), anterior);
});

test('operação posta na fila por outra aba durante o download impede a troca', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  await (await aparelho({ api: ap.api, estado: ciclo([A1]) })).mudar(ciclo([A2, A1]));
  const listar = ap.api.listar;
  ap.api.listar = async t => {
    ap.arm.setItem(chaveFila(uid), JSON.stringify([{ tipo: 'salvar', tabela: 'lancamentos', linha: estadoParaLinhas(ciclo([tx(3)])).lancamentos[0], em: 1 }]));
    return listar(t);
  };
  assert.deepEqual(await ap.sincronizar(), { estado: null });
  ap.api.listar = listar;
  await ap.sincronizar();
  assert.equal(ap.estado.transacoes.length, 3);
});

// ─── Lançamentos que ficam só no aparelho ───────────────────────────────────
test('ciclo apagado em outro aparelho: o que só existia aqui continua aqui, num ciclo encerrado', async () => {
  const estranho = tx(5, 0.001), antigo = tx(6, 0.001);
  const ap = await aparelho({ estado: ciclo([estranho, A1], { ciclosAnteriores: [{ ...arquivado, id: id(800), transacoes: [antigo, A2] }] }) });
  await (await aparelho({ api: ap.api })).api.apagar('ciclos', [id(900), id(800)]);
  ap.api.chamadas.length = 0;
  await ap.sincronizar();
  assert.equal(ap.estado.configurado, false);
  assert.deepEqual(ap.estado.ciclosAnteriores.map(c => [c.id, c.transacoes.map(t => t.id), c.totalGastos]),
    [[id(800), [antigo.id], 0.001], [id(900), [estranho.id], 0.001]]);
  assert.ok(ap.estado.ciclosAnteriores[1].dataFim);
  assert.equal(ap.sinc.situacao().ignorados, 2);
  assert.equal((await ap.sincronizar()).estado, null); // não troca de novo a cada download
  assert.deepEqual(mutacoes(ap.api), []);
});

test('aviso dos ignorados: uma vez por mudança na conta, também depois de reabrir', async () => {
  const ap = await aparelho({ estado: ciclo([tx(5, 0.001)]) });
  assert.equal(ap.sinc.novosIgnorados(), 1);
  assert.equal(ap.sinc.novosIgnorados(), 0);
  const depois = await aparelho({ api: ap.api, arm: ap.arm, estado: guardado(ap.arm, chaveEstado(uid)) });
  assert.equal(depois.sinc.novosIgnorados(), 0);
  await depois.mudar(ciclo([tx(6, 0.001), tx(5, 0.001)]));
  assert.equal(depois.sinc.novosIgnorados(), 2);
  await depois.mudar(ciclo());
  assert.equal(depois.sinc.novosIgnorados(), 0);
  await depois.mudar(ciclo([tx(5, 0.001)]));
  assert.equal(depois.sinc.novosIgnorados(), 1);
});

test('aviso dos ignorados: só conta como visto quando quem mostra diz; fechado antes, volta, também depois de reabrir', async () => {
  const ap = await aparelho({ estado: ciclo([tx(5, 0.001)]) });
  assert.equal(ap.sinc.ignoradosPorDizer(), 1);
  assert.equal(ap.sinc.ignoradosPorDizer(), 1);
  const depois = await aparelho({ api: ap.api, arm: ap.arm, estado: guardado(ap.arm, chaveEstado(uid)) });
  assert.equal(depois.sinc.ignoradosPorDizer(), 1);
  // Mudou com o aviso na tela: o número novo ainda é dito
  await depois.mudar(ciclo([tx(6, 0.001), tx(5, 0.001)]));
  depois.sinc.ignoradosVistos(1);
  assert.equal(depois.sinc.ignoradosPorDizer(), 2);
  depois.sinc.ignoradosVistos(2);
  assert.equal(depois.sinc.ignoradosPorDizer(), 0);
  await depois.mudar(ciclo());
  assert.equal(depois.sinc.ignoradosPorDizer(), 0);
  await depois.mudar(ciclo([tx(5, 0.001), tx(6, 0.001)]));
  assert.equal(depois.sinc.ignoradosPorDizer(), 2);
});

// ─── Já baixou alguma vez neste aparelho ────────────────────────────────────
test('jaBaixou vale só para a sessão atual, a partir do primeiro download que dá certo', async () => {
  const ap = await aparelho({ estado: { ...VAZIO } });
  ap.api.falha = falharEm('listar', 'ciclos', new Error('500'));
  await ap.sincronizar();
  assert.equal(ap.sinc.jaBaixou(), false);
  ap.api.falha = null;
  await ap.sincronizar();
  assert.equal(ap.sinc.jaBaixou(), true);
  assert.equal(criarSincronizador({ api: ap.api, armazenamento: ap.arm, uid }).jaBaixou(), false);
});

test('abrir com uma cópia sem ciclo: envia o que ela tem de novo e recebe o ciclo da conta', async () => {
  const { api } = await aparelho({ estado: ciclo([A1]) });
  const antigo = { ...VAZIO, ciclosAnteriores: [{ ...arquivado, id: id(700), transacoes: [A2] }] };
  const ap = await aparelho({ api });
  ap.arm.setItem(chaveEstado(uid), JSON.stringify(antigo));
  api.falha = falharEm('listar', 'ciclos', new Error('500'));
  await assert.rejects(ap.sinc.abrir(antigo));
  api.falha = null;
  await ap.sinc.abrir(antigo);
  const estado = guardado(ap.arm, chaveEstado(uid));
  assert.equal(estado.cicloId, id(900));
  assert.deepEqual(estado.ciclosAnteriores.map(c => c.id), [id(700)]);
  assert.ok(api.tabelas.lancamentos.has(A2.id));

  const vazia = await aparelho(); // conta igual à cópia: nada a trocar, e abre
  await vazia.sinc.abrir({ ...VAZIO });
  assert.equal(vazia.sinc.jaBaixou(), true);
});

// ─── Mudança com gravações e exclusões juntas (restaurar backup) ────────────
const restaurado = transacoes => ciclo(transacoes, { cicloId: id(902), valorMensal: 5000, ciclosAnteriores: [{ ...arquivado, id: id(700), transacoes: [A2] }] });

test('restauração recusada: descartar volta ao que está na conta e não apaga o ciclo antigo', async () => {
  // A1 está nos dois: mudaria de ciclo.
  for (const recusado of [id(902), id(700), tx(7).id, A1.id]) {
    const ap = await aparelho({ estado: ciclo([tx(5), A1]) });
    const antes = ap.api.copia();
    ap.api.falha = recusarId(recusado);
    await ap.mudar(restaurado([tx(7), A1]));
    assert.equal(ap.sinc.situacao().mudancaInteira, true);
    await ap.mudar(restaurado([tx(8), tx(7), A1])); // no ciclo que não chegou à conta, ou chegou
    ap.api.falha = null;
    ap.api.chamadas.length = 0;
    await descartar(ap);
    await ap.sincronizar();
    assert.ok(!ap.api.chamadas.some(c => c.metodo === 'apagar'), recusado);
    const depois = ap.api.copia();
    for (const l of antes.ciclos) assert.deepEqual(depois.ciclos.find(d => d.id === l.id), l);
    for (const l of antes.lancamentos) assert.ok(depois.lancamentos.some(d => d.id === l.id), recusado);
    assert.deepEqual(filaDe(ap), []);
    assert.deepEqual(await linhasDe(ap.api), estadoParaLinhas(ap.estado));
    if (recusado === id(902)) {
      assert.deepEqual([ap.estado.cicloId, ap.estado.valorMensal], [id(900), 3000]);
      assert.deepEqual(depois.lancamentos.map(l => l.id), antes.lancamentos.map(l => l.id));
      assert.deepEqual(mutacoes(ap.api), []);
    }
  }
});

test('descartar a restauração não segura as mudanças seguintes que não dependem dela', async () => {
  const comAntigo = { ...arquivado, id: id(800), transacoes: [tx(6), A2] };
  const ap = await aparelho({ estado: ciclo([A1], { ciclosAnteriores: [comAntigo] }) });
  ap.api.falha = recusarId(id(902));
  const novo = arq => ciclo([tx(7)], { cicloId: id(902), ciclosAnteriores: [arq] });
  await ap.mudar(novo(comAntigo));
  await ap.mudar(novo({ ...comAntigo, transacoes: [{ ...tx(6), valor: 4 }, A2] }));
  await descartar(ap);
  assert.deepEqual(resumo(ap), [['salvar', 'lancamentos', tx(6).id]]);
  await ap.sincronizar();
  assert.equal(ap.api.tabelas.lancamentos.get(tx(6).id).valor_centavos, 400);
  assert.deepEqual([...ap.api.tabelas.ciclos.keys()].sort(), [id(800), id(900)]);
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [A1.id]);
});

test('operações anotadas antes de existir o número da mudança valem uma a uma', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  ap.api.falha = recusarId(id(902));
  await ap.mudar(ciclo([tx(7)], { cicloId: id(902) }));
  const semNumero = filaDe(ap).map(({ mudanca, ...op }) => op);
  assert.ok(filaDe(ap).every(op => op.mudanca && op.mudanca === filaDe(ap)[0].mudanca));
  apagarFila(ap.arm, chaveFila(uid));
  ap.arm.setItem(chaveFila(uid), JSON.stringify(semNumero));
  await ap.sincronizar();
  assert.equal(ap.sinc.situacao().mudancaInteira, false);
  await descartar(ap);
  assert.deepEqual(resumo(ap), [['apagar', 'lancamentos', A1.id], ['apagar', 'ciclos', id(900)]]);
});

test('abrir com a fila recusada falha, mas deixa a pessoa descartar', async () => {
  const antes = await aparelho({ estado: ciclo([A1]) });
  antes.api.falha = recusarId(id(900));
  await antes.mudar({ ...encerrado, ciclosAnteriores: [{ ...arquivado, transacoes: [A1] }] });
  const ap = await aparelho({ api: antes.api, arm: antes.arm });
  await assert.rejects(ap.sinc.abrir(antes.estado));
  const { bloqueada } = ap.sinc.situacao();
  assert.equal(bloqueada.linha.id, id(900));
  await ap.sinc.descartarBloqueada(bloqueada);
  const copia = guardado(ap.arm, chaveEstado(uid));
  assert.equal(copia.cicloId, id(900));
  await ap.sinc.abrir(copia);
  assert.equal(ap.sinc.jaBaixou(), true);
});

test('abrir durante uma sincronização do app espera por ela em vez de falhar', async () => {
  const ap = await aparelho({ estado: { ...VAZIO } });
  await (await aparelho({ api: ap.api, arm: memoria() })).mudar(ciclo([A1]));
  const { listar } = ap.api;
  let abertura;
  ap.api.listar = tabela => { // a conexão voltou, e o app e o portão reagem juntos
    abertura ??= ap.sinc.abrir(guardado(ap.arm, chaveEstado(uid))).then(() => null, erro => erro);
    return listar.call(ap.api, tabela);
  };
  const pedido = ap.sinc.sincronizarAgora();
  await pedido;
  assert.equal(await abertura, null);
  assert.equal(ap.sinc.jaBaixou(), true);
  assert.equal(guardado(ap.arm, chaveEstado(uid)).cicloId, id(900));
});

test('um download que ninguém aplicou não conta como feito', async () => {
  const ap = await aparelho({ estado: { ...VAZIO } });
  await (await aparelho({ api: ap.api, arm: memoria() })).mudar(ciclo([A1]));
  const { estado } = await ap.sinc.sincronizarAgora(); // o app fechou antes de receber
  assert.equal(estado.cicloId, id(900));
  assert.equal(ap.sinc.jaBaixou(), false);
  ap.sinc.registrarMudanca(estado);
  assert.equal(ap.sinc.jaBaixou(), true);
});

// O App baixa de novo quando a situação passa a pedir (`refazer`).
const comoOApp = ap => {
  let antes = false;
  ap.sinc.assinar(({ refazer }) => { if (refazer && !antes) ap.sincronizar(); antes = refazer; });
};

test('lançamento feito durante o primeiro download: ele é refeito sozinho', async () => {
  const outro = await aparelho({ estado: ciclo([A1]) });
  for (const falhaNoEnvio of [false, true]) {
    const ap = await aparelho({ api: outro.api, arm: memoria(), estado: ciclo([A1]) });
    comoOApp(ap);
    const novo = tx(falhaNoEnvio ? 31 : 30);
    const { listar } = ap.api;
    let mudou = false;
    ap.api.listar = async tabela => {
      const linhas = await listar.call(ap.api, tabela);
      if (!mudou) {
        mudou = true;
        if (falhaNoEnvio) ap.api.falha = c => c.metodo === 'salvar' ? new Error('500') : null;
        await ap.mudar(ciclo([novo, A1]));
      }
      return linhas;
    };
    await ap.sincronizar();
    if (falhaNoEnvio) {
      assert.equal(ap.sinc.jaBaixou(), false);
      ap.api.falha = null;
      await ap.mudar(ciclo([tx(32), novo, A1])); // a fila esvazia por outro caminho
    }
    await parar();
    assert.equal(ap.sinc.jaBaixou(), true);
    assert.equal(ap.sinc.situacao().refazer, false);
    assert.ok(ap.api.tabelas.lancamentos.has(novo.id));
    ap.api.listar = listar;
  }
});

test('download oferecido e atropelado por uma mudança também é refeito', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  await (await aparelho({ api: ap.api, arm: memoria(), estado: ciclo([A1]) })).mudar(ciclo([A2, A1]));
  comoOApp(ap);
  assert.ok((await ap.sinc.sincronizarAgora()).estado); // o App ainda não o aplicou
  await ap.mudar(ciclo([tx(33), A1]));
  await parar();
  assert.equal(ap.sinc.jaBaixou(), true);
  assert.equal(ap.estado.transacoes.length, 3);
});

test('primeiro download com o servidor fora: não insiste sozinho, e o próximo pedido resolve', async () => {
  const ap = await aparelho({ estado: ciclo([A1]) });
  comoOApp(ap);
  ap.api.falha = falharEm('listar', 'ciclos', new Error('500'));
  assert.ok((await ap.sincronizar()).erro);
  assert.deepEqual([ap.sinc.jaBaixou(), ap.sinc.situacao().pendentes, ap.sinc.situacao().refazer], [false, 0, false]);
  ap.api.falha = null;
  await ap.sincronizar(); // é o que "Novo ciclo" pede (contaNaoConferida)
  assert.equal(ap.sinc.jaBaixou(), true);
});

test('envio que falha com a fila vazia não faz o download ser repetido sem parar', async () => {
  let travado = false;
  const ap = await aparelho({ estado: ciclo([A1]), comTrava: fn => travado ? Promise.reject(new Error('trava')) : fn() });
  await (await aparelho({ api: ap.api, arm: memoria(), estado: ciclo([A1]) })).mudar(ciclo([A2, A1]));
  assert.ok((await ap.sinc.sincronizarAgora()).estado);
  await ap.mudar(ciclo([tx(34), A1])); // atropela o baixado: pede para refazer
  assert.equal(ap.sinc.situacao().refazer, true);
  travado = true;
  assert.ok((await ap.sinc.sincronizarAgora()).erro);
  assert.deepEqual([ap.sinc.situacao().pendentes, ap.sinc.situacao().refazer], [0, false]);
});

// ─── Encerrar o ciclo que a pessoa estava vendo, e nenhum outro ─────────────
const { SCRIPT, carregar } = createRequire(import.meta.url)('./extrair.js');
const doApp = carregar(['emCentavos', 'calcStats', 'arquivarCiclo', 'preferenciasDe', 'estadoNovoCiclo', 'estadoIniciado', 'estadoAoCancelar', 'comLancamentosDepoisDoFim', 'ultimoDiaDoCiclo', 'somarDias', 'mesmoCiclo', 'fmtDateKey', 'diaDoApp', 'hojeDoApp', 'inicioDoCiclo', 'janelaDoCiclo', 'lancamentosDoCiclo']);
const trecho = (de, ate) => { const i = SCRIPT.indexOf(de); assert.ok(i >= 0, de); return SCRIPT.slice(i, SCRIPT.indexOf(ate, i)); };
// "Iniciar próximo ciclo" na janela "Novo ciclo": as funções do App, com o resumo aberto em `visto` e o estado de agora em `state`
function confirmar(visto, state, sinc) {
  const feito = { gravou: [], telas: [], avisos: [], janela: true };
  const ctx = vm.createContext({
    ...doApp, state, sinc, TELAS: { painel: 'painel', config: 'config' }, cicloVistoRef: { current: visto }, prevStateRef: { current: null }, isNovoCicloRef: { current: false }, trocaAdiadaRef: { current: false },
    faltaTerminarDeTrazer: () => false, contaNaoConferida: () => false, haptic() {}, persistir: e => { feito.gravou.push(e); return true; }, setState() {}, setTela: t => feito.telas.push(t), setShowNovoMes: v => { feito.janela = v; }, showSnackbar: m => feito.avisos.push(m),
  });
  vm.runInContext(`${trecho('function saiuDoCicloVisto(', 'React.useEffect(')}${trecho('function handleNovoMes(', 'function handleCancelarNovoMes(')}confirmarNovoMes({ carregarSaldo: true });`, ctx);
  return feito;
}

test('resumo aberto, e outro aparelho encerrou o ciclo e começou outro: confirmar não arquiva nada e mostra o atual', async () => {
  const a = await aparelho({ estado: ciclo([A1]) }), b = await aparelho({ api: a.api });
  await b.sincronizar();
  const visto = a.estado; // A abre o resumo
  await b.mudar(encerrarDe(b.estado));
  await b.mudar(ciclo([tx(5)], { cicloId: id(901), dataInicio: '2026-12-21T03:00:00.000Z', ciclosAnteriores: b.estado.ciclosAnteriores }));
  await a.sincronizar(); // o download não espera a janela
  assert.equal(a.estado.cicloId, id(901));
  const r = confirmar(visto, a.estado, a.sinc);
  assert.deepEqual([r.gravou, r.telas, r.janela, r.avisos.length], [[], ['painel'], false, 1]);
  assert.match(r.avisos[0], /já foi encerrado em outro aparelho\. Este é o ciclo atual\./);
  // a fila segue livre, e o ciclo novo continua aberto na conta
  await a.mudar({ ...a.estado, transacoes: [tx(6), ...a.estado.transacoes] });
  assert.equal(a.sinc.situacao().pendentes, 0);
  assert.equal(a.api.tabelas.ciclos.get(id(901)).encerrado_em ?? null, null);
});

test('resumo aberto, e outro aparelho só encerrou o ciclo: confirmar não arquiva um ciclo vazio', async () => {
  const a = await aparelho({ estado: ciclo([A1]) }), b = await aparelho({ api: a.api });
  await b.sincronizar();
  const visto = a.estado;
  await b.mudar(encerrarDe(b.estado));
  await a.sincronizar();
  const r = confirmar(visto, a.estado, a.sinc);
  assert.deepEqual([a.estado.configurado, r.gravou, r.telas, r.janela, r.avisos.length], [false, [], [], false, 1]);
});

test('o mesmo ciclo encerra normalmente: com lançamento ou edição de outro aparelho, e sem login', async () => {
  const a = await aparelho({ estado: ciclo([A1]) }), b = await aparelho({ api: a.api });
  await b.sincronizar();
  const visto = a.estado;
  await b.mudar({ ...b.estado, valorMensal: 4000, dataInicio: '2026-12-02T03:00:00.000Z', transacoes: [A2, ...b.estado.transacoes] });
  await a.sincronizar();
  assert.equal(a.estado.valorMensal, 4000);
  const r = confirmar(visto, a.estado, a.sinc);
  assert.deepEqual([r.gravou.length, r.gravou[0].configurado, r.gravou[0].ciclosAnteriores[0].transacoes.length, r.telas, r.avisos], [1, false, 2, ['config'], []]);
  // sem login não há id: o ciclo é o mesmo enquanto o começo for o mesmo
  const { cicloId, ...local } = ciclo([A1]);
  const semLogin = confirmar(local, { ...local, transacoes: [A2, A1] }, null);
  assert.deepEqual([semLogin.gravou.length, semLogin.telas, semLogin.avisos], [1, ['config'], []]);
  assert.deepEqual(confirmar(local, { ...local, dataInicio: '2026-12-21T03:00:00.000Z' }, null).gravou, []);
  // o ciclo que acabou de ganhar o id continua sendo o mesmo
  assert.equal(doApp.mesmoCiclo(local, ciclo([A1])), true);
});

// ─── Duas abas do mesmo aparelho ────────────────────────────────────────────
// `ap.arm` é um só; cada aba tem o seu sincronizador e o estado que ela mostra.
async function duasAbas() {
  const a = await aparelho({ estado: ciclo([A1]) });
  const b = await aparelho({ api: a.api, arm: a.arm, estado: a.estado });
  return [a, b];
}
const idsDe = estado => estado.transacoes.map(t => t.id).sort();

test('duas abas sem internet: a segunda a lançar não apaga o que a primeira lançou, nem no aparelho nem na conta', async () => {
  const [a, b] = await duasAbas();
  a.api.falha = semRede;
  await a.mudar(ciclo([A2, A1]));
  await b.mudar(ciclo([tx(3), A1]));
  assert.deepEqual(idsDe(b.estado), [A1.id, A2.id, id(3)].sort(), 'b mostra o que a lançou');
  assert.deepEqual(idsDe(guardado(a.arm, chaveEstado(uid))), [A1.id, A2.id, id(3)].sort());
  await a.sincronizar();
  assert.deepEqual(idsDe(a.estado), [A1.id, A2.id, id(3)].sort(), 'a mostra o que b lançou, ainda sem internet');
  assert.equal(a.sinc.jaBaixou(), false, 'não veio da conta');
  a.api.falha = null;
  await a.sincronizar();
  await b.sincronizar();
  assert.deepEqual([...a.api.tabelas.lancamentos.keys()].sort(), [A1.id, A2.id, id(3)].sort());
  assert.deepEqual([idsDe(a.estado), idsDe(b.estado)], [[A1.id, A2.id, id(3)].sort(), [A1.id, A2.id, id(3)].sort()]);
});

test('aberto com o estado de uma aba e a base da outra: o que falta não vira exclusão', async () => {
  const [a, b] = await duasAbas();
  await a.mudar(ciclo([A2, A1]));
  await b.sincronizar();
  const daOutra = a.arm.getItem(chaveBase(uid)); // com A2
  await b.mudar(ciclo([A1, tx(3)].concat(A2)));
  a.arm.setItem(chaveEstado(uid), JSON.stringify({ ...ciclo([tx(3), A1]), vez: 'outra-aba' })); // gravado por uma aba atrasada, fechada em seguida
  a.arm.setItem(chaveBase(uid), daOutra);
  const depois = await aparelho({ api: a.api, arm: a.arm, estado: guardado(a.arm, chaveEstado(uid)) });
  await depois.sincronizar();
  assert.deepEqual([...a.api.tabelas.lancamentos.keys()].sort(), [A1.id, A2.id, id(3)].sort());
  assert.deepEqual(idsDe(depois.estado), [A1.id, A2.id, id(3)].sort());
});

test('o app registra um estado montado antes de receber o que outra aba anotou: nada é apagado', async () => {
  const [a, b] = await duasAbas();
  a.api.falha = semRede;
  await a.mudar(ciclo([A2, A1]));
  b.sinc.guardar(ciclo([tx(3), A1]));
  b.estado = b.sinc.registrarMudanca(ciclo([tx(3), A1])); // o mesmo conteúdo, em outro objeto
  assert.deepEqual(idsDe(b.estado), [A1.id, A2.id, id(3)].sort());
  assert.deepEqual(criarFila(a.arm, chaveFila(uid)).ler().map(op => op.tipo), ['salvar', 'salvar']);
});

test('guardar anota na hora, e o próximo desenho do app não anota de novo', async () => {
  const { arm, api, sinc } = await aparelho({ estado: ciclo([A1]) });
  api.falha = semRede;
  const novo = ciclo([{ ...A2, id: 1700000000000 }, A1]); // id antigo: o definitivo é sorteado
  assert.equal(sinc.guardar(novo), true);
  const [op] = criarFila(arm, chaveFila(uid)).ler();
  const estado = sinc.registrarMudanca(novo);
  assert.equal(sinc.situacao().pendentes, 1);
  assert.ok(estado.transacoes.some(t => t.id === op.linha.id));
  const { setItem } = arm;
  arm.setItem = () => { throw new Error('cheio'); };
  assert.equal(sinc.guardar(ciclo([A1])), false);
  arm.setItem = setItem;
  assert.equal(sinc.situacao().pendentes, 1);
});

test('duas abas: apagar, editar e trocar de ciclo numa delas chega à outra pela fila', async () => {
  const [a, b] = await duasAbas();
  a.api.falha = semRede;
  await a.mudar(ciclo([{ ...A1, valor: 5 }]));
  await b.mudar(ciclo([A2, A1]));
  assert.equal(b.estado.transacoes.find(t => t.id === A1.id).valor, 5);
  await a.sincronizar();
  await a.mudar({ ...a.estado, transacoes: a.estado.transacoes.filter(t => t.id !== A1.id) });
  await b.sincronizar();
  assert.deepEqual(idsDe(b.estado), [A2.id]);
  assert.equal(b.sinc.registrarMudanca(b.estado), b.estado, 'e não gera nada');
  assert.equal(b.sinc.situacao().pendentes, a.sinc.situacao().pendentes);
});

test('duas abas: com o formulário aberto, o que outra aba lançou continua sendo oferecido até entrar', async () => {
  const [a, b] = await duasAbas();
  a.api.falha = semRede;
  await a.mudar(ciclo([A2, A1]));
  const primeira = (await b.sinc.sincronizarAgora()).estado; // o formulário está aberto: o app não aplica
  assert.deepEqual(idsDe(primeira), [A1.id, A2.id].sort());
  const { estado } = await b.sinc.sincronizarAgora(); // o formulário fechou
  assert.deepEqual(idsDe(estado ?? b.estado), [A1.id, A2.id].sort());
});

test('comAFila: a ação parte do que outra aba já anotou, e nada disso vira exclusão nem entra de novo na fila', async () => {
  const [a, b] = await duasAbas();
  a.api.falha = semRede;
  assert.equal(b.sinc.comAFila(b.estado), b.estado, 'sem novidade, o mesmo estado');
  await a.mudar(ciclo([A2, A1]));
  const naFila = () => criarFila(a.arm, chaveFila(uid)).ler().map(op => op.tipo + ':' + (op.id ?? op.linha.id));
  const antes = naFila();
  const agora = b.sinc.comAFila(b.estado);
  assert.deepEqual(idsDe(agora), [A1.id, A2.id].sort());
  assert.equal(b.sinc.registrarMudanca(agora), agora);
  assert.deepEqual(naFila(), antes);
  await b.mudar(ciclo([A2]));
  assert.deepEqual(naFila(), [...antes, 'apagar:' + A1.id], 'só o que a pessoa apagou');
  const semRegistro = ciclo([tx(3), A2]);
  assert.equal(b.sinc.comAFila(semRegistro), semRegistro, 'um estado ainda não anotado fica como está');
});

test('duas abas: cancelar "Novo ciclo" com o próximo já iniciado na outra não deixa dois abertos nem apaga o ciclo', async () => {
  const [a, b] = await duasAbas();
  a.api.falha = semRede;
  const aberto = ciclo([A2, A1]);
  const mudar = async (ap, estado) => { await ap.mudar(estado); ap.sinc.registrarMudanca(ap.estado); }; // o App devolve o que recebeu
  await mudar(a, aberto);
  await mudar(a, doApp.estadoNovoCiclo(a.estado, { carregarSaldo: false }));
  await b.sincronizar(); // b recebe o ciclo encerrado
  await mudar(b, doApp.estadoIniciado(b.estado, null, { valorMensal: 900, diasDoMes: 30, dataInicio: null }));
  const novo = b.estado.cicloId;
  await mudar(a, doApp.estadoAoCancelar(a.estado, aberto)); // a está na configuração e ainda não viu
  assert.equal(a.estado.cicloId, novo);
  assert.deepEqual(a.estado.ciclosAnteriores.map(c => [c.id, c.transacoes.length]), [[aberto.cicloId, 2]]);
  await mudar(a, doApp.estadoNovoCiclo(a.estado, { carregarSaldo: true })); // e encerra o que b iniciou
  assert.equal(a.estado.configurado, false, 'o ciclo antigo não reabre');
  await mudar(a, doApp.estadoIniciado(a.estado, null, { valorMensal: 700, diasDoMes: 30, dataInicio: null }));
  a.api.falha = null;
  for (const x of [a, b, a]) await x.sincronizar();
  assert.deepEqual([...a.api.tabelas.lancamentos.keys()].sort(), [A1.id, A2.id].sort());
  assert.equal([...a.api.tabelas.ciclos.values()].filter(c => !c.encerrado_em).length, 1);
  assert.equal(a.api.tabelas.ciclos.size, 3);
});

// A outra aba encerra o ciclo, inicia o seguinte, lança e o encerra; esta parou na configuração e não soube.
async function abaQueNaoSoube(internet) {
  const [a, b] = await duasAbas();
  const mudar = async (ap, estado) => { await ap.mudar(estado); ap.sinc.registrarMudanca(ap.estado); };
  await mudar(a, doApp.estadoNovoCiclo(a.estado, { carregarSaldo: true }));
  await b.sincronizar(); // b está na configuração do seguinte
  assert.equal(b.estado.configurado, false);
  await mudar(a, doApp.estadoIniciado(a.estado, null, { valorMensal: 1000, diasDoMes: 30, dataInicio: null }));
  const segundo = a.estado.cicloId;
  if (!internet) a.api.falha = semRede;
  await mudar(a, { ...a.estado, transacoes: [tx(20)] });
  await mudar(a, doApp.estadoNovoCiclo(a.estado, { carregarSaldo: true }));
  return { a, b, mudar, segundo };
}
for (const internet of [false, true]) {
  test(`comAFila: a aba que não soube do ciclo iniciado e encerrado na outra o recebe, com o saldo e outro id para o seguinte (${internet ? 'com' : 'sem'} internet)`, async () => {
    const { a, b, mudar, segundo } = await abaQueNaoSoube(internet);
    const saldo = a.estado.saldoAnterior, antes = b.estado.saldoAnterior;
    assert.notEqual(saldo, antes);
    const naFila = () => criarFila(a.arm, chaveFila(uid)).ler().length;
    const quantas = naFila();
    const agora = b.sinc.comAFila(b.estado);
    assert.equal(agora.saldoAnterior, saldo);
    assert.deepEqual([...agora.ciclosAnteriores.map(c => c.id)].sort(), [...a.estado.ciclosAnteriores.map(c => c.id)].sort());
    assert.deepEqual(agora.ciclosAnteriores.find(c => c.id === segundo).transacoes.map(t => t.id), [id(20)]);
    assert.equal(b.sinc.comAFila(agora), agora, 'uma vez só');
    assert.equal(naFila(), quantas, 'nada disso é mudança desta aba');
    await mudar(b, doApp.estadoIniciado(agora, null, { valorMensal: 2000, diasDoMes: 30, dataInicio: null }));
    assert.notEqual(b.estado.cicloId, segundo);
    a.api.falha = null;
    for (const x of [a, b, a]) await x.sincronizar();
    const ciclos = [...a.api.tabelas.ciclos.values()];
    assert.deepEqual([ciclos.length, ciclos.filter(c => !c.encerrado_em).length], [3, 1]);
    assert.equal(ciclos.find(c => !c.encerrado_em).saldo_final_centavos, Math.round(saldo * 100), 'o saldo levado');
    assert.deepEqual([...a.api.tabelas.lancamentos.keys()].sort(), [A1.id, id(20)].sort());
  });
}

test('comAFila: um item estragado na cópia do aparelho é ignorado, e os bons entram', async () => {
  const { a, b, segundo } = await abaQueNaoSoube(true);
  const saldo = a.estado.saldoAnterior, chave = chaveEstado(uid), boa = guardado(a.arm, chave);
  const ruins = [null, 7, 'x', [], {}, { id: 'x' }];
  a.arm.setItem(chave, JSON.stringify({ ...boa, transacoes: ruins, ciclosAnteriores: [...ruins, ...boa.ciclosAnteriores.map(c => ({ ...c, transacoes: [...ruins, ...c.transacoes] })), { ...boa.ciclosAnteriores[0], id: id(950), transacoes: 'x' }] }));
  const agora = b.sinc.comAFila(b.estado);
  assert.equal(agora.saldoAnterior, saldo);
  assert.deepEqual(agora.ciclosAnteriores.find(c => c.id === segundo).transacoes.map(t => t.id), [id(20)]);
  assert.equal(agora.ciclosAnteriores.length, 3);
  for (const copia of ['null', '7', '{"transacoes":7}', '{"transacoes":[],"ciclosAnteriores":7}', '{"configurado":true,"transacoes":[null]}', '{']) {
    a.arm.setItem(chave, copia);
    assert.equal(b.sinc.comAFila(agora), agora, copia);
    a.arm.setItem(chave, JSON.stringify(agora));
  }
});

test('comAFila: o que esta aba apagou não volta pela cópia de uma aba atrasada', async () => {
  const [a, b] = await duasAbas();
  await b.mudar({ ...VAZIO }); // recomeçar do zero
  a.arm.setItem(chaveEstado(uid), JSON.stringify({ ...ciclo([A2, A1]), vez: 'atrasada' }));
  assert.equal(b.sinc.comAFila(b.estado), b.estado);
});

test('o id de um ciclo que a fila encerra nunca é de outro ciclo, mesmo sem ele no aparelho', async () => {
  const { b, mudar, segundo } = await abaQueNaoSoube(false);
  await mudar(b, doApp.estadoIniciado(b.estado, null, { valorMensal: 2000, diasDoMes: 30, dataInicio: null })); // sem comAFila
  assert.equal(b.estado.configurado, true, 'o encerramento do outro não cai sobre este');
  assert.notEqual(b.estado.cicloId, segundo);
});

test('comAFila: o ciclo em edição, encerrado na outra aba, aparece encerrado, com a fila cheia ou já enviada', async () => {
  for (const internet of [false, true]) {
    const [a, b] = await duasAbas();
    if (!internet) a.api.falha = semRede;
    await a.mudar(doApp.estadoNovoCiclo(a.estado, { carregarSaldo: true }));
    const agora = b.sinc.comAFila(b.estado);
    assert.equal(doApp.mesmoCiclo(b.estado, agora), false);
    assert.deepEqual([agora.configurado, agora.saldoAnterior, agora.ciclosAnteriores.length], [false, a.estado.saldoAnterior, 1]);
  }
});

test('o ciclo novo é o seguinte do que encerrou por último, mesmo que ele tenha começado antes de outro', async () => {
  const [, b] = await duasAbas();
  const fechado = (n, dataInicio, dataFim) => ({ id: id(n), dataInicio, dataFim, diasDoMes: 30, valorMensal: 100, transacoes: [], totalGastos: 0, totalEntradas: 0, saldoFinal: 100 });
  const ultimo = fechado(700, '2026-11-20T03:00:00.000Z', '2026-12-20T15:00:00.000Z'), outro = fechado(701, '2026-12-01T03:00:00.000Z', '2026-12-10T15:00:00.000Z');
  const { cicloId, ...novo } = ciclo([]);
  await b.mudar({ ...novo, ciclosAnteriores: [ultimo, outro] });
  assert.equal(b.estado.cicloId, idDoProximo(uid, id(700), false));
});

// ─── Um gasto que foi para a Casa, ou voltou dela ───────────────────────────
const semA1 = e => ({ ...e, transacoes: e.transacoes.filter(t => t.id !== A1.id) });

test('mudarSemEnviar: a conta já mudou, e nada vai para a fila', async () => {
  const ap = await aparelho({ estado: ciclo([A2, A1]) });
  await ap.api.apagar('lancamentos', [A1.id]); // o banco moveu
  ap.api.chamadas.length = 0;
  const novo = ap.sinc.mudarSemEnviar(ap.estado, semA1);
  assert.deepEqual(novo.transacoes.map(t => t.id), [A2.id]);
  ap.estado = ap.sinc.registrarMudanca(novo); // o App mostra e registra, como em toda mudança
  await parar();
  assert.equal(ap.sinc.situacao().pendentes, 0);
  assert.deepEqual(mutacoes(ap.api), []);
  await ap.sincronizar();
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [A2.id]);
  // um estado que ainda não foi anotado não serve: quem chama grava como mudança comum
  assert.equal(ap.sinc.mudarSemEnviar({ ...ap.estado }, semA1), null);
});

test('mudarSemEnviar durante um download já a caminho: o gasto que saiu não volta', async () => {
  const api = apiFalsa(), ap = await aparelho({ api, estado: ciclo([A2, A1]) });
  const listar = api.listar;
  let soltar, lido;
  const chegou = new Promise(r => { lido = r; });
  api.listar = async (...a) => { const r = await listar(...a); if (a[0] === 'lancamentos') { lido(); await new Promise(s => { soltar = s; }); } return r; };
  const baixando = ap.sincronizar(); // leu a conta antes da mudança
  await chegou;
  api.listar = listar;
  await api.apagar('lancamentos', [A1.id]);
  ap.estado = ap.sinc.registrarMudanca(ap.sinc.mudarSemEnviar(ap.estado, semA1));
  soltar();
  await baixando;
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [A2.id]);
  await ap.sincronizar();
  assert.deepEqual(ap.estado.transacoes.map(t => t.id), [A2.id]);
  assert.deepEqual((await baixarEstado(api)).transacoes.map(t => t.id), [A2.id]);
});
