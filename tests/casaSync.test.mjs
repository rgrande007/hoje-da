// Sincronização da Casa (src/dados/casaSync.js), com um banco falso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { abasDe, casaFalsa, erroDoBanco, memoria, pessoa, semRede } from './apoio-casa.mjs';
import { acompanhar, criarCasaSync, ouvirSinalDe, retratoComFila } from '../src/dados/casaSync.js';
import { apagarCopiaDaCasa, CHAVE_CONVITE, chaveAreas, chaveCasa, chaveConviteCriado, chaveFilaCasa, chaveRecusaCasa, chaveSaiu, limparCasaDeQuemSaiu, saiuDaCasa, soltarConviteCriado, tirarCopiasDeOutros } from '../src/dados/casaChaves.js';
import { apagarCopia, chaveBase, chaveConserto, chaveEstado, chaveFila, chaveIgnorados, chaveImportacao, chaveImportando, chaveModo, chaveOrdem } from '../src/dados/cache.js';
import { criarFila } from '../src/dados/fila.js';
import { contarFilaDaCasa, criarFilaDaCasa, sairDaCasa } from '../src/dados/casaFila.js';
import { CASA_LIGADA, casaRespondeu, casaVisivel } from '../src/dados/recursos.js';
import { contaDaCasa, hojeDaCasa } from '../src/dados/regrasCasa.js';

const [A, B] = ['a', 'b'].map(pessoa);
const CASA = '10000000-0000-4000-8000-000000000001', OUTRA = '10000000-0000-4000-8000-000000000002';
const AGORA = Date.parse('2027-04-12T15:00:00Z');
const gasto = (valor = 1000, mais = {}) => ({ valor, categoria: 'mercado', descricao: 'feira', data: '2027-04-12T14:00:00.000Z', pagoPor: A.uid, ...mais });
const assentar = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
const lerFila = (arm, { uid } = A) => criarFilaDaCasa(arm, uid).ler();
const chavesDe = arm => Array.from({ length: arm.length }, (_, i) => arm.key(i));
// O que a tela mostra: o retrato com o que espera envio.
const tela = sync => { const { retrato, pendentes } = sync.situacao(); return retratoComFila(retrato, pendentes); };
const naTela = sync => { const t = tela(sync); return [...t.lancamentos, ...t.resolver].map(l => l.id); };
const total = sync => {
  const t = tela(sync), [mes] = t.meses;
  return contaDaCasa({ mes: { ...mes, pessoa_1: A.uid, pessoa_2: B.uid }, hoje: '2027-04-12', ocorrencias: t.ocorrencias, lancamentos: t.lancamentos }).total;
};
const segurar = () => { let soltar; const promessa = new Promise(r => { soltar = r; }); return { promessa, soltar }; };

function aparelho(servidor, quem = A, opcoes = {}) {
  const arm = opcoes.armazenamento ?? memoria(), api = opcoes.api ?? servidor.de(quem), recusas = [];
  const abrir = (mais = {}) => criarCasaSync({ api, armazenamento: arm, uid: quem.uid, relogio: () => AGORA, aoRecusar: () => recusas.push(1), ...opcoes, ...mais });
  return { arm, api, recusas, abrir, sync: abrir() };
}
// Uma casa com as duas pessoas, e um aparelho de A já em dia.
async function pronto(opcoes) {
  const servidor = casaFalsa();
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA, p_meta: 300000 });
  servidor.funcoes.casa_aceitar(B.uid, { p_codigo: CASA });
  const a = aparelho(servidor, A, opcoes);
  await a.sync.sincronizar();
  a.api.chamadas.length = 0;
  return { servidor, casa: servidor.casaDe(A.uid), ...a };
}

// ─── Fila ───────────────────────────────────────────────────────────────────
test('sem rede: lançar guarda na fila antes de tudo e entra nas somas; executar não entra na fila', async () => {
  const { sync, api, arm, casa } = await pronto();
  let noPedido = null;
  api.falha = () => { noPedido ??= lerFila(arm); return 'pedido'; };
  const id = sync.lancar(gasto(1234));
  await assentar();
  assert.deepEqual(noPedido.map(o => [o.id, o.casa, o.valor]), [[id, CASA, 1234]], 'gravado antes do primeiro pedido');
  assert.equal(total(sync), 1234);
  assert.deepEqual(tela(sync).lancamentos.map(l => [l.id, l.aguardando]), [[id, true]]);
  assert.deepEqual(await sync.executar('casa_mover_para_casa', { p_id: id, p_pedido: OUTRA }), { situacao: 'sem_rede' });
  assert.deepEqual([lerFila(arm).length, casa.lancamentos.length], [1, 0]);

  api.falha = null;
  await sync.sincronizar();
  assert.deepEqual([lerFila(arm), casa.lancamentos.map(l => l.id), total(sync)], [[], [id], 1234]);
  assert.equal(tela(sync).lancamentos[0].aguardando, undefined);
});

test('executar sem rede e com a fila vazia: sem_rede, e nada fica para depois', async () => {
  const { sync, api, arm } = await pronto();
  api.foraDoAr = true;
  assert.deepEqual(await sync.executar('casa_ajustar', {}), { situacao: 'sem_rede' });
  assert.deepEqual(chavesDe(arm).filter(k => k.startsWith(chaveFilaCasa(A.uid))), []);
});

test('a resposta se perde depois de gravar: o mesmo id vai de novo, conta uma vez só e a fila esvazia', async () => {
  const { sync, api, arm, casa } = await pronto();
  api.falha = nome => (nome === 'casa_lancar' ? 'resposta' : null);
  const id = sync.lancar(gasto(500));
  await assentar();
  assert.deepEqual([casa.lancamentos.length, lerFila(arm).length], [1, 1]);
  // Outro caminho traz o retrato com o gasto, e ele ainda está na fila.
  assert.equal(retratoComFila({ ...sync.situacao().retrato, lancamentos: casa.lancamentos }, lerFila(arm)).lancamentos.length, 1);
  api.falha = null;
  await sync.sincronizar();
  const ids = api.chamadas.filter(c => c.nome === 'casa_lancar').map(c => c.args.p_id);
  assert.deepEqual([new Set(ids).size, ids.at(-1), ids.length >= 2], [1, id, true]);
  assert.deepEqual([casa.lancamentos.length, lerFila(arm).length, total(sync)], [1, 0, 500]);
});

test('o app fecha no meio e reabre sem rede: a fila e o retrato estão no aparelho', async () => {
  const { sync, api, abrir } = await pronto();
  api.foraDoAr = true;
  const id = sync.lancar(gasto(700));
  await assentar();
  sync.parar();
  const outro = abrir();
  assert.deepEqual([outro.situacao().carregado, naTela(outro), total(outro)], [true, [id], 700]);
});

for (const situacao of ['lancado', 'ja_lancado', 'para_resolver', 'apagado']) {
  test(`${situacao} retira da fila`, async () => {
    const { sync, arm, servidor } = await pronto();
    servidor.funcoes.casa_lancar = () => ({ situacao });
    sync.lancar(gasto());
    await assentar();
    assert.deepEqual([lerFila(arm), sync.situacao().pendentes, sync.situacao().recusados], [[], [], []]);
  });
}

for (const [nome, resposta] of [['falha de rede', () => { throw semRede(); }], ['servidor fora do ar', () => { throw erroDoBanco('XX000'); }], ['gateway sem código', () => { throw new Error('502'); }],
  ['resposta vazia', () => null], ['resposta que este app não conhece', () => ({ situacao: 'novidade' })]]) {
  test(`${nome} não retira da fila nem recusa`, async () => {
    const { sync, arm, servidor, recusas } = await pronto();
    servidor.funcoes.casa_lancar = resposta;
    const id = sync.lancar(gasto());
    await assentar();
    assert.deepEqual([lerFila(arm).map(o => o.id), sync.situacao().pendentes.length, sync.situacao().recusados, recusas], [[id], 1, [], []]);
  });
}

for (const motivo of ['22003', '23514', '23505']) {
  test(`erro ${motivo} num item: vai para os recusados, com os dados, e o seguinte é enviado`, async () => {
    const { sync, arm, casa, api, abrir } = await pronto();
    api.falha = (nome, args) => (args.p_valor === 111 ? erroDoBanco(motivo) : null);
    const ruim = sync.lancar(gasto(111, { descricao: 'ruim' })), bom = sync.lancar(gasto(222));
    await assentar();
    const { pendentes, recusados } = sync.situacao();
    assert.deepEqual([pendentes, casa.lancamentos.map(l => l.id)], [[], [bom]]);
    assert.deepEqual(recusados.map(r => [r.id, r.valor, r.descricao, r.recusado]), [[ruim, 111, 'ruim', motivo]]);
    assert.equal(total(sync), 222, 'recusado não entra nas somas');
    assert.deepEqual(abrir().situacao().recusados.map(r => r.id), [ruim], 'fica no aparelho');
    assert.equal(lerFila(arm).length, 1);
    api.chamadas.length = 0;
    await sync.sincronizar();
    assert.ok(!api.nomes().includes('casa_lancar'), 'não é reenviado sozinho');
  });
}

for (const situacao of ['outra_casa', 'data_futura', 'antes_do_inicio', 'id_em_uso']) {
  test(`${situacao} vai para os recusados`, async () => {
    const { sync, servidor } = await pronto();
    servidor.funcoes.casa_lancar = () => ({ situacao });
    const id = sync.lancar(gasto());
    await assentar();
    assert.deepEqual([sync.situacao().pendentes, sync.situacao().recusados.map(r => [r.id, r.recusado])], [[], [[id, situacao]]]);
  });
}

test('42501: pede para conferir o acesso, e nada sai da fila', async () => {
  const { sync, arm, api, recusas } = await pronto();
  api.falha = () => erroDoBanco('42501');
  sync.lancar(gasto());
  await assentar();
  assert.deepEqual([lerFila(arm).length, lerFila(arm)[0].recusado, recusas.length], [1, undefined, 1]);
  assert.ok(sync.situacao().retrato.casa, 'a cópia continua');
});

test('função que ainda não existe no lançamento (42883) não é recusa do item', async () => {
  const { sync, arm, api } = await pronto();
  api.falha = nome => (nome === 'casa_lancar' ? erroDoBanco('42883') : null);
  sync.lancar(gasto());
  await assentar();
  assert.deepEqual([lerFila(arm).length, sync.situacao().recusados], [1, []]);
});

test('sem_casa: nada sai da fila, sem conferir o acesso, e dá para criar outra casa', async () => {
  const { sync, arm, api, servidor, recusas } = await pronto();
  api.foraDoAr = true;
  const id = sync.lancar(gasto());
  await assentar();
  servidor.casaDe(A.uid).membros.shift();
  api.foraDoAr = false;
  await sync.sincronizar();
  assert.deepEqual([lerFila(arm).length, recusas.length, sync.situacao().retrato.casa], [1, 0, null]);
  assert.deepEqual(sync.situacao().semDestino.map(o => [o.id, o.valor]), [[id, 1000]], 'à vista');
  api.chamadas.length = 0;
  assert.deepEqual(await sync.executar('casa_apagar', { p_id: id, p_versao: 1 }), { situacao: 'sem_casa' });
  assert.ok(!api.nomes().includes('casa_apagar'));
  assert.equal((await sync.executar('casa_criar', { p_id: OUTRA })).situacao, 'criada');
  assert.equal(sync.situacao().retrato.casa.id, OUTRA);
  assert.deepEqual(sync.situacao().recusados.map(r => [r.id, r.recusado]), [[id, 'outra_casa']], 'nasceu na casa antiga');
});

test('lançar lança se o aparelho não gravar, sem casa carregada, com dado inválido ou depois de parar', async () => {
  const { sync, arm, api } = await pronto();
  for (const ruim of [{ valor: 0 }, { valor: 10.5 }, { valor: '10' }, { valor: 100000000 }, { categoria: ' ' }, { data: 'ontem' }, { pagoPor: OUTRA }]) {
    assert.throws(() => sync.lancar(gasto(100, ruim)), JSON.stringify(ruim));
  }
  const gravar = arm.setItem;
  arm.setItem = () => { throw new Error('cheio'); };
  assert.throws(() => sync.lancar(gasto()), /cheio/);
  arm.setItem = gravar;
  assert.deepEqual([sync.situacao().pendentes, api.chamadas], [[], []]);
  assert.throws(() => aparelho(casaFalsa()).sync.lancar(gasto()));
  sync.parar();
  assert.throws(() => sync.lancar(gasto()));
  assert.deepEqual(chavesDe(arm).filter(k => k.startsWith(chaveFilaCasa(A.uid))), []);
});

test('data só com o dia é o dia de Brasília; sem data, agora pelo relógio do servidor', async () => {
  const { sync, api } = await pronto({ relogio: () => AGORA + 2 * 864e5 });
  api.foraDoAr = true;
  sync.lancar(gasto(1, { data: '2027-04-10' }));
  sync.lancar(gasto(2, { data: undefined }));
  assert.deepEqual(tela(sync).lancamentos.map(l => l.dia), ['2027-04-10', '2027-04-12']);
});

test('porEnviar: o que espera na fila e o pedido sem resposta seguram a versão nova; um recusado não', async () => {
  const { sync, api } = await pronto();
  assert.equal(sync.porEnviar(), false);
  const pedido = sync.executar('casa_quais', { p_ids: [] });
  assert.equal(sync.porEnviar(), true);
  await pedido;
  assert.equal(sync.porEnviar(), false);
  api.foraDoAr = true;
  sync.lancar(gasto(10));
  await assentar();
  assert.equal(sync.porEnviar(), true);
  api.foraDoAr = false;
  await sync.sincronizar();
  assert.equal(sync.porEnviar(), false);
  sync.lancar(gasto(10, { data: '2027-04-20T12:00:00-03:00' })); // o banco recusa: só a pessoa decide
  await assentar();
  assert.deepEqual([sync.situacao().recusados.length, sync.porEnviar()], [1, false]);
});

test('descartar um recusado, ou lançar de novo no lugar dele', async () => {
  const { sync, arm, api, casa, abrir } = await pronto();
  sync.lancar(gasto(10, { data: '2027-04-20T12:00:00-03:00' }));
  sync.lancar(gasto(20, { data: '2027-04-20T12:00:00-03:00' }));
  await assentar();
  const [um, dois] = sync.situacao().recusados, outraAba = abrir();
  assert.equal(outraAba.situacao().recusados.length, 2);
  assert.deepEqual([sync.descartar(um.id), sync.descartar(um.id)], [true, false]);
  api.foraDoAr = true;
  const novo = sync.lancar(gasto(20), { noLugarDe: dois.id });
  assert.ok(novo && novo !== dois.id);
  // O segundo toque, a outra aba e um id que nunca foi recusado: nada é guardado, e a resposta diz isso.
  assert.deepEqual([sync.lancar(gasto(20), { noLugarDe: dois.id }), outraAba.lancar(gasto(20), { noLugarDe: dois.id }), sync.lancar(gasto(20), { noLugarDe: novo }), sync.lancar(gasto(20), { noLugarDe: OUTRA })], [null, null, null, null]);
  assert.equal(sync.descartar(novo), false, 'o que ainda vai ser enviado não é descartado');
  assert.deepEqual([sync.situacao().recusados, sync.situacao().pendentes.map(o => o.id)], [[], [novo]]);
  await assentar();
  api.foraDoAr = false;
  await sync.sincronizar();
  assert.deepEqual([casa.lancamentos.map(l => l.id), chavesDe(arm)], [[novo], [chaveCasa(A.uid)]]);
});

test('duas abas trocam o mesmo recusado antes de uma ver a outra, ou o app fecha no meio: um gasto só', async () => {
  const { sync, arm, casa, abrir } = await pronto();
  sync.lancar(gasto(20, { data: '2027-04-20T12:00:00-03:00' }));
  await assentar();
  const antes = chavesDe(arm).map(k => [k, arm.getItem(k)]), { id } = sync.situacao().recusados[0];
  const novo = sync.lancar(gasto(20), { noLugarDe: id });
  await assentar();
  for (const [k, v] of antes) arm.setItem(k, v); // como a outra aba ainda via, ou como ficou
  const outra = abrir();
  assert.equal(outra.lancar(gasto(20), { noLugarDe: id }), novo);
  await assentar();
  assert.deepEqual([casa.lancamentos.map(l => l.id), lerFila(arm)], [[novo], []]);
});

test('duas abas no mesmo aparelho, uma por vez: nada some nem se repete', async () => {
  let vez = Promise.resolve();
  const comTrava = fn => (vez = vez.then(fn, fn));
  const { sync, abrir, casa, arm, api } = await pronto({ comTrava });
  const outra = abrir();
  const ids = [sync.lancar(gasto(1)), outra.lancar(gasto(2)), sync.lancar(gasto(3)), outra.lancar(gasto(4))];
  await assentar();
  assert.deepEqual(casa.lancamentos.map(l => l.id).sort(), [...ids].sort());
  assert.deepEqual([lerFila(arm), api.nomes().filter(n => n === 'casa_lancar').length], [[], 4]);
});

test('o gasto enviado não some da tela enquanto o retrato novo não chega', async () => {
  const { sync, api, arm, abrir } = await pronto();
  api.falha = nome => (nome === 'casa_abrir' ? 'pedido' : null);
  const visto = [];
  sync.assinar(() => visto.push(naTela(sync).length));
  const id = sync.lancar(gasto(900));
  await assentar();
  assert.deepEqual([lerFila(arm), naTela(sync), total(sync)], [[], [id], 900]);
  assert.ok(visto.length && visto.every(n => n === 1), visto.join());
  assert.deepEqual(naTela(abrir()), [id], 'nem ao reabrir');
});

test('uma leitura pedida antes do envio não tira da tela o que acabou de entrar', async () => {
  const { sync, api, servidor } = await pronto();
  const { promessa, soltar } = segurar();
  let leituras = 0;
  api.falha = nome => (nome === 'casa_ler' ? (leituras++ ? 'pedido' : promessa) : null);
  const antiga = sync.sincronizar();
  await assentar();
  const id = sync.lancar(gasto(50));
  servidor.funcoes.casa_nada = () => ({ situacao: 'nada' });
  const feito = sync.executar('casa_nada', {}); // envia a fila com a leitura ainda no caminho
  await assentar();
  soltar();
  await Promise.all([antiga, feito]);
  assert.deepEqual([naTela(sync), sync.situacao().pendentes], [[id], []]);
});

test('um ouvinte que falha não trava as próximas sincronizações', async () => {
  const { sync, api } = await pronto();
  const soltar = sync.assinar(() => { throw new Error('tela'); });
  await sync.sincronizar();
  soltar();
  api.chamadas.length = 0;
  await sync.sincronizar();
  assert.deepEqual(api.nomes(), ['casa_abrir']);
});

// ─── executar ───────────────────────────────────────────────────────────────
test('executar envia a fila antes e devolve com o retrato já novo', async () => {
  const { sync, api, casa } = await pronto();
  api.foraDoAr = true;
  const id = sync.lancar(gasto());
  await assentar();
  api.foraDoAr = false;
  api.chamadas.length = 0;
  assert.deepEqual(await sync.executar('casa_apagar', { p_id: id, p_versao: 1 }), { situacao: 'apagado' });
  assert.deepEqual(api.nomes().slice(0, 2), ['casa_lancar', 'casa_apagar']);
  assert.deepEqual([casa.lancamentos, naTela(sync)], [[], []]);
});

test('se a fila não esvazia, executar responde sem_rede ou o erro, e nada é chamado', async () => {
  const { sync, api } = await pronto();
  const erro = erroDoBanco('XX000');
  for (const [falha, esperado] of [['pedido', { situacao: 'sem_rede' }], [erro, { situacao: 'erro', erro, definitivo: false }]]) {
    api.falha = nome => (nome === 'casa_lancar' ? falha : null);
    sync.lancar(gasto());
    await assentar();
    api.chamadas.length = 0;
    assert.deepEqual(await sync.executar('casa_ajustar', {}), esperado);
    assert.ok(!api.nomes().includes('casa_ajustar'));
  }
});

test('erro na própria chamada: diz se a recusa é definitiva; 42501 pede para conferir o acesso', async () => {
  const { sync, api, recusas } = await pronto();
  for (const [codigo, definitivo, vezes] of [['23514', true, 0], ['XX000', false, 0], ['42501', true, 1]]) {
    const erro = erroDoBanco(codigo);
    api.falha = nome => (nome === 'casa_ajustar' ? erro : null);
    assert.deepEqual(await sync.executar('casa_ajustar', {}), { situacao: 'erro', erro, definitivo });
    assert.equal(recusas.length, vezes);
  }
});

test('mudou volta como veio, sem reenvio', async () => {
  const { sync, api, servidor } = await pronto();
  servidor.funcoes.casa_editar = () => ({ situacao: 'mudou', atual: { versao: 3 } });
  assert.deepEqual(await sync.executar('casa_editar', {}), { situacao: 'mudou', atual: { versao: 3 } });
  assert.equal(api.nomes().filter(n => n === 'casa_editar').length, 1);
});

test('lerMes traz um mês antigo, ou diz que não deu', async () => {
  const { sync, api, casa } = await pronto();
  sync.lancar(gasto());
  await assentar();
  assert.equal((await sync.lerMes(casa.meses[0].id)).lancamentos.length, 1);
  api.foraDoAr = true;
  assert.deepEqual(await sync.lerMes(casa.meses[0].id), { situacao: 'sem_rede' });
});

// ─── Retrato ────────────────────────────────────────────────────────────────
test('versão menor vinda do banco vale (banco restaurado), nas duas abas e ao reabrir', async () => {
  const { servidor, uma, outra } = await duasAbas();
  const casa = servidor.casaDe(A.uid);
  uma.sync.lancar(gasto());
  await assentar();
  assert.deepEqual([naTela(uma.sync).length, naTela(outra.sync).length], [1, 1]);
  Object.assign(casa, { versao: 0, lancamentos: [] });
  await uma.sync.sincronizar();
  await assentar();
  for (const s of [uma.sync, outra.sync, uma.abrir()]) assert.deepEqual([s.situacao().retrato.versao, naTela(s)], [0, []]);
  casa.casa.meta_centavos = 7;
  casa.versao = 1;
  await outra.sync.sincronizar();
  await assentar();
  for (const { sync } of [uma, outra]) assert.equal(sync.situacao().retrato.casa.meta_centavos, 7);
});

test('uma resposta atrasada, mais velha que a cópia que outra aba guardou no meio, não vale: a casa é lida de novo', async () => {
  const { servidor, uma, outra } = await duasAbas();
  const casa = servidor.casaDe(A.uid);
  servidor.sinalizar(casa);
  const { promessa, soltar } = segurar();
  let leituras = 0;
  uma.api.falha = nome => (nome === 'casa_ler' && !leituras++ ? promessa : nome === 'casa_ler' ? 'pedido' : null);
  const antiga = uma.sync.sincronizar();
  await assentar();
  servidor.sinalizar(casa);
  await outra.sync.sincronizar();
  await assentar();
  const nova = casa.versao;
  soltar();
  await antiga;
  assert.deepEqual([uma.sync.situacao().retrato.versao, leituras], [nova, 2]);
  assert.equal(outra.sync.situacao().retrato.versao, nova);
});

test('duas casas com a mesma versão: a troca feita noutro aparelho aparece na conferência seguinte', async () => {
  const servidor = casaFalsa();
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
  servidor.funcoes.casa_criar(B.uid, { p_id: OUTRA });
  const { sync, api } = aparelho(servidor);
  await sync.sincronizar();
  servidor.funcoes.casa_aceitar(A.uid, { p_codigo: OUTRA });
  servidor.casaDe(A.uid).versao = sync.situacao().retrato.versao;
  api.chamadas.length = 0;
  await sync.sincronizar();
  assert.deepEqual([api.nomes(), sync.situacao().retrato.casa.id], [['casa_abrir', 'casa_ler'], OUTRA]);
});

for (const [nome, args] of [['casa_criar', { p_id: OUTRA }], ['casa_aceitar', { p_codigo: OUTRA }]]) {
  test(`depois de ${nome}, o retrato guardado sai e a resposta pedida antes é ignorada`, async () => {
    const servidor = casaFalsa();
    if (nome === 'casa_aceitar') {
      servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
      servidor.funcoes.casa_criar(B.uid, { p_id: OUTRA });
    }
    const { sync: antes, abrir, api, arm } = aparelho(servidor);
    await antes.sincronizar();
    const sync = abrir();
    const { promessa, soltar } = segurar();
    let leituras = 0;
    api.falha = f => (f === 'casa_ler' && leituras++ === 0 ? promessa : f === 'casa_abrir' && leituras ? 'pedido' : null);
    const antiga = sync.sincronizar();
    await assentar();
    const feito = sync.executar(nome, args);
    await assentar();
    assert.deepEqual([sync.situacao().retrato, sync.situacao().carregado, JSON.parse(arm.getItem(chaveCasa(A.uid))).retrato], [null, false, null]);
    soltar();
    await Promise.all([antiga, feito]);
    assert.equal(sync.situacao().retrato, null, 'a resposta antiga não volta');
    api.falha = null;
    await sync.sincronizar();
    assert.equal(sync.situacao().retrato.casa.id, OUTRA);
  });
}

test('o retrato de uma pessoa nunca é lido por outra no mesmo aparelho, nem se vier na resposta ou na chave dela', async () => {
  const { arm, servidor } = await pronto();
  const C = pessoa('c');
  const deC = aparelho(servidor, C, { armazenamento: arm });
  assert.deepEqual([deC.sync.situacao().retrato, deC.sync.situacao().carregado], [null, false]);
  arm.setItem(chaveCasa(C.uid), arm.getItem(chaveCasa(A.uid)));
  assert.equal(deC.abrir().situacao().retrato, null);
  // A sessão trocou no meio do pedido: a resposta é da casa de A.
  const trocada = aparelho(servidor, C, { api: servidor.de(A) });
  await trocada.sync.sincronizar();
  assert.equal(trocada.sync.situacao().retrato, null);
  assert.equal(trocada.arm.getItem(chaveCasa(C.uid)), null);
});

test('quem perdeu a autorização no meio lê tudo vazio: a cópia não vira "sem casa"', async () => {
  const { sync, servidor } = await pronto();
  servidor.funcoes.casa_ler = () => ({ versao: null, agora: new Date(AGORA).toISOString(), casa: null, membros: [], meses: [], contas: [], ocorrencias: [], lancamentos: [], transferencias: [], resolver: [] });
  await sync.sincronizar();
  assert.equal(sync.situacao().retrato.casa.id, CASA);
});

test('sem casa: retrato.casa nulo, e carregado', async () => {
  const { sync } = aparelho(casaFalsa());
  assert.deepEqual([sync.situacao().retrato, sync.situacao().carregado], [null, false]);
  await sync.sincronizar();
  assert.deepEqual([sync.situacao().retrato.casa, sync.situacao().carregado], [null, true]);
});

test('dois aparelhos com armazenamentos separados acabam com o mesmo retrato', async () => {
  const { servidor, sync, api } = await pronto();
  const outro = aparelho(servidor, B);
  await outro.sync.sincronizar();
  api.foraDoAr = true;
  sync.lancar(gasto(100));
  outro.sync.lancar(gasto(200, { pagoPor: B.uid }));
  await assentar();
  api.foraDoAr = false;
  for (const s of [sync, outro.sync, sync]) await s.sincronizar();
  assert.deepEqual(tela(sync), tela(outro.sync));
  assert.equal(total(sync), 300);
});

test('conteúdo estragado no aparelho não impede de abrir', async () => {
  const { arm, abrir } = await pronto();
  for (const lixo of ['{', 'null', '[]', '{"retrato":{"casa":{}}}']) {
    arm.setItem(chaveCasa(A.uid), lixo);
    assert.equal(abrir().situacao().retrato, null, lixo);
  }
});

// ─── Sinais e momentos de sincronizar ───────────────────────────────────────
test('sinais durante um download provocam mais um, e só um', async () => {
  const servidor = casaFalsa();
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
  const { sync, api } = aparelho(servidor, A, { ouvirSinal: servidor.ouvirSinal });
  await sync.sincronizar();
  api.chamadas.length = 0;
  const { promessa, soltar } = segurar();
  api.falha = nome => (nome === 'casa_ler' && api.nomes().filter(n => n === 'casa_ler').length === 1 ? promessa : null);
  servidor.sinalizar(servidor.casaDe(A.uid));
  await assentar();
  for (let i = 0; i < 3; i++) { servidor.sinalizar(servidor.casaDe(A.uid)); await assentar(); }
  soltar();
  await assentar();
  assert.equal(api.nomes().filter(n => n === 'casa_ler').length, 2);
  assert.equal(sync.situacao().retrato.versao, servidor.casaDe(A.uid).versao);
});

test('sinal com a casa em dia: nenhuma leitura e nenhum sinal novo; parar solta o canal', async () => {
  const servidor = casaFalsa();
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
  const { sync, api } = aparelho(servidor, A, { ouvirSinal: servidor.ouvirSinal });
  servidor.sinalizar(servidor.casaDe(A.uid));
  await assentar();
  await sync.sincronizar();
  assert.equal(servidor.ouvintes.size, 1, 'um canal só');
  api.chamadas.length = 0;
  const { versao } = servidor.casaDe(A.uid);
  for (const o of servidor.ouvintes) o.fn(versao);
  await assentar();
  assert.deepEqual(api.nomes(), []);
  for (const o of servidor.ouvintes) o.fn(); // ao reconectar, sem a versão
  await assentar();
  assert.deepEqual([api.nomes(), servidor.casaDe(A.uid).versao], [['casa_abrir'], versao]);
  sync.parar();
  assert.equal(servidor.ouvintes.size, 0);
});

test('ao trocar de casa, o canal passa a ser o da nova', async () => {
  const servidor = casaFalsa();
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
  servidor.funcoes.casa_criar(B.uid, { p_id: OUTRA });
  const { sync } = aparelho(servidor, A, { ouvirSinal: servidor.ouvirSinal });
  await sync.sincronizar();
  await sync.executar('casa_aceitar', { p_codigo: OUTRA });
  assert.deepEqual([...servidor.ouvintes].map(o => o.casa), [OUTRA]);
});

test('canal que falha ao abrir não impede a leitura', async () => {
  const { sync } = await pronto({ ouvirSinal: () => { throw new Error('sem tempo real'); } });
  assert.equal(sync.situacao().retrato.casa.id, CASA);
});

test('depois de parar, uma resposta atrasada não grava nada no aparelho', async () => {
  for (const segura of ['casa_ler', 'casa_lancar', 'casa_ajustar']) {
    const { sync, api, arm, casa } = await pronto();
    casa.versao++;
    const { promessa, soltar } = segurar();
    api.falha = nome => (nome === segura ? promessa : null);
    if (segura === 'casa_lancar') sync.lancar(gasto());
    const feito = segura === 'casa_ajustar' ? sync.executar('casa_ajustar', {}) : sync.sincronizar();
    await assentar();
    assert.ok(api.nomes().includes(segura));
    sync.parar();
    apagarCopiaDaCasa(arm, A.uid); // sair da conta
    soltar();
    await feito;
    await assentar();
    assert.deepEqual(chavesDe(arm), [chaveSaiu(A.uid)], segura);
    api.chamadas.length = 0;
    await sync.sincronizar();
    assert.equal(api.chamadas.length, 0);
  }
});

test('ouvirSinalDe: canal filtrado pela casa; avisa a cada mudança e a cada reconexão', () => {
  const canais = [];
  const supabase = {
    channel(nome) {
      const canal = { nome, on(tipo, filtro, fn) { Object.assign(canal, { tipo, filtro, fn }); return canal; }, subscribe(fn) { canal.estado = fn; return canal; } };
      canais.push(canal);
      return canal;
    },
    removidos: [],
    removeChannel(c) { supabase.removidos.push(c); return Promise.resolve('ok'); },
  };
  let avisos = 0;
  const versoes = [];
  const soltar = ouvirSinalDe(supabase)(CASA, versao => { avisos++; versoes.push(versao); });
  const [canal] = canais;
  assert.deepEqual([canal.tipo, canal.filtro], ['postgres_changes', { event: 'UPDATE', schema: 'public', table: 'casa_sinais', filter: `casa_id=eq.${CASA}` }]);
  canal.estado('SUBSCRIBED');
  canal.estado('CHANNEL_ERROR');
  canal.fn({ new: { casa_id: CASA, versao: 7 } });
  canal.estado('SUBSCRIBED');
  assert.deepEqual([avisos, versoes], [3, [undefined, 7, undefined]]);
  soltar();
  assert.deepEqual(supabase.removidos, [canal]);
  ouvirSinalDe(supabase)(CASA, () => {});
  assert.notEqual(canais[1].nome, canal.nome, 'o canal que está fechando não é reaproveitado');
});

test('acompanhar: sincroniza ao abrir, ao voltar à tela, ao reconectar e a cada 60 s com a tela visível', () => {
  const ouvidos = new Map(), relogios = new Map();
  const alvo = { addEventListener: (n, f) => ouvidos.set(n, f), removeEventListener: (n, f) => { if (ouvidos.get(n) === f) ouvidos.delete(n); } };
  const janela = { ...alvo, document: { ...alvo, visibilityState: 'visible' }, setInterval: (f, ms) => { relogios.set(1, { f, ms }); return 1; }, clearInterval: n => relogios.delete(n) };
  let vezes = 0;
  const soltar = acompanhar({ sincronizar: () => { vezes++; } }, janela);
  assert.equal(vezes, 1);
  ouvidos.get('online')();
  ouvidos.get('visibilitychange')();
  relogios.get(1).f();
  assert.deepEqual([vezes, relogios.get(1).ms], [4, 60000]);
  janela.document.visibilityState = 'hidden';
  ouvidos.get('visibilitychange')();
  relogios.get(1).f();
  assert.equal(vezes, 4);
  soltar();
  assert.deepEqual([ouvidos.size, relogios.size], [0, 0]);
});

// ─── Abas ───────────────────────────────────────────────────────────────────
async function duasAbas(mais = {}) {
  let vez = Promise.resolve();
  const comTrava = fn => (vez = vez.then(fn, fn));
  const servidor = casaFalsa(), arm = memoria(), aba = abasDe(arm);
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA, p_meta: 300000 });
  const uma = aparelho(servidor, A, { ...aba(), comTrava, ...mais }), outra = aparelho(servidor, A, { ...aba(), comTrava, ...mais });
  await uma.sync.sincronizar();
  await outra.sync.sincronizar();
  return { servidor, arm, uma, outra };
}

test('cada lançamento é gravado uma vez, na chave dele, e nenhuma gravação junta dois', async () => {
  const { sync, arm, api } = await pronto();
  api.foraDoAr = true;
  const gravadas = [], gravar = arm.setItem;
  arm.setItem = (k, v) => { gravadas.push([k, v]); gravar(k, v); };
  const ids = [sync.lancar(gasto(1)), sync.lancar(gasto(2)), sync.lancar(gasto(3))];
  assert.deepEqual(gravadas.map(([k, v]) => [k, JSON.parse(v).id]), ids.map(id => [`${chaveFilaCasa(A.uid)}_${id}`, id]));
  assert.deepEqual(sync.situacao().pendentes.map(o => o.id), ids, 'na ordem, mesmo no mesmo instante');
});

test('a aba que lançou não deixa de ver o gasto que a outra enviou, mesmo com uma leitura antiga no caminho', async () => {
  const { uma, outra } = await duasAbas();
  const { promessa, soltar } = segurar();
  let leituras = 0;
  uma.api.falha = nome => (nome === 'casa_ler' && !leituras++ ? promessa : nome === 'casa_ler' ? 'pedido' : nome === 'casa_lancar' ? 'pedido' : null);
  outra.api.falha = nome => (nome === 'casa_ler' ? 'pedido' : null);
  const antiga = uma.sync.executar('casa_quais', { p_ids: [] }).catch(() => {}); // provoca uma leitura inteira
  uma.api.falha = nome => (nome === 'casa_ler' ? promessa : null);
  await assentar();
  const visto = [];
  const id = uma.sync.lancar(gasto(77));
  for (const { sync } of [uma, outra]) sync.assinar(() => visto.push(naTela(sync).filter(i => i === id).length));
  await outra.sync.sincronizar();
  await assentar();
  assert.deepEqual([naTela(uma.sync), naTela(outra.sync), uma.sync.situacao().pendentes], [[id], [id], []]);
  uma.api.falha = nome => (nome === 'casa_abrir' ? 'pedido' : null);
  soltar();
  await antiga;
  await assentar();
  assert.deepEqual([naTela(uma.sync), naTela(outra.sync)], [[id], [id]], 'a leitura antiga não o tira de nenhuma');
  assert.ok(visto.length && visto.every(n => n === 1), visto.join());
});

test('uma aba vê na hora o que a outra lançou, descartou ou recebeu', async () => {
  const { servidor, uma, outra } = await duasAbas();
  uma.api.foraDoAr = outra.api.foraDoAr = true;
  const id = uma.sync.lancar(gasto(5));
  await assentar();
  assert.deepEqual(naTela(outra.sync), [id]);
  uma.api.foraDoAr = false;
  servidor.funcoes.casa_lancar(A.uid, { p_casa: CASA, p_id: OUTRA, p_valor: 1, p_categoria: 'x', p_data: '2027-04-12T14:00:00.000Z', p_pago_por: A.uid });
  await uma.sync.sincronizar();
  await assentar();
  assert.deepEqual([naTela(outra.sync).sort(), outra.sync.situacao().pendentes], [[id, OUTRA].sort(), []]);
});

test('uma aba troca de casa: a outra troca junto, e a leitura que ela tinha no caminho não vale', async () => {
  const { servidor, uma, outra } = await duasAbas();
  servidor.funcoes.casa_criar(B.uid, { p_id: OUTRA });
  const { promessa, soltar } = segurar();
  let leituras = 0;
  outra.api.falha = nome => (nome === 'casa_ler' && !leituras++ ? promessa : null);
  servidor.sinalizar(servidor.casaDe(A.uid));
  const antiga = outra.sync.sincronizar();
  await assentar();
  assert.equal((await uma.sync.executar('casa_aceitar', { p_codigo: OUTRA })).situacao, 'aceito');
  soltar();
  await antiga;
  await assentar();
  for (const { sync } of [uma, outra]) assert.equal(sync.situacao().retrato.casa.id, OUTRA);
});

test('sair numa aba com a outra lendo, enviando ou agindo: nenhuma grava mais nada, com ou sem o aviso do navegador', async () => {
  for (const comAviso of [true, false]) for (const segura of ['casa_ler', 'casa_lancar', 'casa_ajustar']) {
    const { arm, uma, outra } = await duasAbas(comAviso ? {} : { ouvirAbas: () => () => {} });
    const { promessa, soltar } = segurar();
    outra.api.falha = nome => (nome === segura ? promessa : null);
    if (segura === 'casa_lancar') outra.sync.lancar(gasto());
    const feito = outra.sync.executar('casa_ajustar', {});
    await assentar();
    assert.ok(outra.api.nomes().includes(segura));
    uma.sync.parar();
    apagarCopiaDaCasa(arm, A.uid);
    if (comAviso) await assentar();
    soltar();
    await feito;
    await assentar();
    assert.throws(() => outra.sync.lancar(gasto()));
    assert.deepEqual(chavesDe(arm), [chaveSaiu(A.uid)], `${segura}, aviso ${comAviso}`);
  }
});

test('entrar de novo tira a marca e as sobras, e volta a gravar', async () => {
  const { arm, abrir, sync } = await pronto();
  sync.parar();
  apagarCopiaDaCasa(arm, A.uid);
  criarFilaDaCasa(arm, A.uid).acrescentar({ id: OUTRA, em: 1 }); // de uma aba que ainda não tinha visto a saída
  const nova = abrir();
  assert.deepEqual([saiuDaCasa(arm, A.uid), lerFila(arm), nova.situacao().carregado], [false, [], false]);
  await nova.sincronizar();
  assert.ok(arm.getItem(chaveCasa(A.uid)));
});

test('o gasto apagado não volta na aba que o lançou, quando a outra já leu a casa sem ele', async () => {
  for (const comAviso of [true, false]) { // sem o aviso, a aba só vê a última cópia, depois de duas leituras da outra
    const { servidor, uma, outra } = await duasAbas(comAviso ? {} : { ouvirAbas: () => () => {} });
    uma.api.falha = nome => (nome === 'casa_abrir' ? 'pedido' : null);
    const id = uma.sync.lancar(gasto());
    await assentar();
    assert.deepEqual(naTela(uma.sync), [id]);
    servidor.funcoes.casa_apagar(A.uid, { p_id: id });
    await outra.sync.sincronizar();
    servidor.sinalizar(servidor.casaDe(A.uid));
    await outra.sync.sincronizar();
    await assentar();
    if (comAviso) assert.deepEqual([naTela(uma.sync), naTela(outra.sync)], [[], []]);
    uma.api.falha = null;
    await uma.sync.sincronizar();
    assert.deepEqual(naTela(uma.sync), [], `aviso ${comAviso}`);
  }
});

test('o app fecha entre guardar a correção e tirar o recusado: o recusado não volta, e corrigir de novo diz que não valeu', async () => {
  for (const enviadaPor of ['quem reabre', 'uma aba já aberta']) {
    const { servidor, arm, uma, outra } = await duasAbas();
    const id = uma.sync.lancar(gasto(20, { data: '2027-04-20T12:00:00-03:00' }));
    await assentar();
    const deUma = uma.arm, tirar = deUma.removeItem;
    if (enviadaPor === 'quem reabre') outra.sync.parar();
    deUma.removeItem = () => { throw new Error('fechou'); };
    assert.throws(() => uma.sync.lancar(gasto(500), { noLugarDe: id }), /fechou/);
    uma.sync.parar();
    deUma.removeItem = tirar;
    const s = enviadaPor === 'quem reabre' ? uma.abrir() : outra.sync;
    assert.deepEqual([s.lancar(gasto(900), { noLugarDe: id }), s.situacao().recusados], [null, []], enviadaPor);
    await s.sincronizar();
    await assentar();
    assert.equal(s.lancar(gasto(900), { noLugarDe: id }), null);
    assert.deepEqual(servidor.casaDe(A.uid).lancamentos.map(l => l.valor_centavos), [500]);
    assert.deepEqual([naTela(s).length, chavesDe(arm)], [1, [chaveCasa(A.uid)]], 'nada fica para trás');
  }
});

// ─── Sair ───────────────────────────────────────────────────────────────────
async function comUmNaFila() {
  const abas = await duasAbas();
  abas.uma.api.foraDoAr = abas.outra.api.foraDoAr = true;
  const id = abas.uma.sync.lancar(gasto());
  await assentar();
  return { ...abas, id, vistos: contarFilaDaCasa(abas.arm, A.uid).ids };
}

test('sair: um lançamento feito com a pergunta aberta volta como mudou, e nada é apagado', async () => {
  const { arm, uma, outra, id, vistos } = await comUmNaFila();
  const novo = outra.sync.lancar(gasto(2));
  const antes = chavesDe(arm);
  assert.deepEqual(await sairDaCasa(arm, A.uid, { vistos, espera: 5 }), { situacao: 'mudou', esperando: 2, recusados: 0, ids: [id, novo] });
  assert.deepEqual(chavesDe(arm), antes);
  // Trocar um por outro também conta: o número é o mesmo, o lançamento não.
  assert.equal((await sairDaCasa(arm, A.uid, { vistos: [id, OUTRA], espera: 5 })).situacao, 'mudou');
  assert.equal((await sairDaCasa(arm, A.uid, { espera: 5 })).situacao, 'mudou', 'sem dizer o que a pessoa viu, nada é perdido');
  assert.ok(uma.sync.lancar(gasto(3)) && outra.sync.lancar(gasto(4)), 'desistiu: as duas abas continuam');
  assert.deepEqual(await sairDaCasa(arm, A.uid, { vistos: contarFilaDaCasa(arm, A.uid).ids, espera: 5 }), { situacao: 'saiu' });
  assert.deepEqual(chavesDe(arm), [chaveSaiu(A.uid)]);
});

test('sair: na espera nenhuma aba lança; o que uma gravou sem ter visto a marca é achado, e as abas voltam a funcionar', async () => {
  const { arm, servidor, uma, outra, id, vistos } = await comUmNaFila();
  const saida = sairDaCasa(uma.arm, A.uid, { vistos, espera: 30 });
  assert.throws(() => outra.sync.lancar(gasto()));
  assert.throws(() => uma.sync.lancar(gasto()));
  assert.equal(outra.sync.descartar(id), false);
  await assentar();
  assert.throws(() => outra.sync.lancar(gasto()), 'também depois do evento');
  criarFilaDaCasa(arm, A.uid).acrescentar({ id: OUTRA, em: 9, casa: CASA, valor: 5, categoria: 'x', descricao: '', data: '2027-04-10T15:00:00.000Z', pagoPor: A.uid, por: A.uid });
  assert.deepEqual((await saida).ids.sort(), [id, OUTRA].sort());
  assert.equal(saiuDaCasa(arm, A.uid), false);
  uma.api.foraDoAr = outra.api.foraDoAr = false;
  await assentar(); // a outra volta sozinha, pelo evento
  assert.deepEqual([servidor.casaDe(A.uid).lancamentos.map(l => l.id).sort(), lerFila(arm)], [[id, OUTRA].sort(), []]);
  assert.ok(uma.sync.lancar(gasto()) && outra.sync.lancar(gasto()));
});

test('sair: se a marca aparece enquanto o lançamento é gravado, ele não é dado como guardado, e o recusado que ele corrigia fica', async () => {
  const { sync, arm } = await pronto();
  sync.lancar(gasto(20, { data: '2027-04-20T12:00:00-03:00' }));
  await assentar();
  const { id } = sync.situacao().recusados[0], gravar = arm.setItem;
  arm.setItem = (k, v) => { gravar(k, v); gravar(chaveSaiu(A.uid), `saindo ${Date.now()}`); };
  assert.throws(() => sync.lancar(gasto(), { noLugarDe: id }));
  assert.throws(() => sync.lancar(gasto()));
  assert.deepEqual(lerFila(arm).map(o => [o.id, o.recusado]), [[id, 'data_futura']]);
});

test('sair: uma resposta que chega na espera não é anotada, e o mesmo id vai de novo se a pessoa desiste', async () => {
  const { arm, servidor, uma, outra, id, vistos } = await comUmNaFila();
  const { promessa, soltar } = segurar();
  let envios = 0;
  outra.api.foraDoAr = false;
  outra.api.falha = nome => (nome === 'casa_lancar' && !envios++ ? promessa : null);
  const feito = outra.sync.sincronizar();
  await assentar();
  const saida = sairDaCasa(uma.arm, A.uid, { vistos: [], espera: 20 });
  assert.equal((await saida).situacao, 'mudou', 'nem marca');
  const outraSaida = sairDaCasa(uma.arm, A.uid, { vistos, espera: 20 });
  soltar();
  await feito;
  assert.deepEqual(lerFila(arm).map(o => o.id), [id]);
  criarFilaDaCasa(arm, A.uid).acrescentar({ id: OUTRA, em: 9, casa: CASA, valor: 5, categoria: 'x', descricao: '', data: '2027-04-10T15:00:00.000Z', pagoPor: A.uid, por: A.uid });
  assert.equal((await outraSaida).situacao, 'mudou');
  await assentar();
  assert.deepEqual([servidor.casaDe(A.uid).lancamentos.map(l => l.id).sort(), envios], [[id, OUTRA].sort(), 3]);
});

test('sair: se a aba fecha no meio da espera, nada foi apagado, e as outras voltam em segundos', async () => {
  const { arm, uma, outra, id } = await comUmNaFila();
  uma.arm.setItem(chaveSaiu(A.uid), `saindo ${Date.now()}`); // sairDaCasa parou aqui
  await assentar();
  assert.throws(() => outra.sync.lancar(gasto()));
  limparCasaDeQuemSaiu(arm);
  assert.deepEqual(lerFila(arm).map(o => o.id), [id], 'não saiu: abrir sem sessão não apaga');
  const nova = uma.abrir();
  assert.deepEqual([nova.situacao().pendentes.map(o => o.id), saiuDaCasa(arm, A.uid)], [[id], false]);
  arm.setItem(chaveSaiu(A.uid), `saindo ${Date.now() - 60000}`); // e uma marca velha não segura ninguém
  assert.ok(outra.sync.lancar(gasto()));
});

// ─── Sem casa, sem resposta, erros e pedidos a menos ────────────────────────
test('sem casa, o que espera está em semDestino e pode ser descartado; com casa, não', async () => {
  const { sync, api, servidor, arm, casa } = await pronto();
  api.foraDoAr = true;
  const [um, dois] = [sync.lancar(gasto(1)), sync.lancar(gasto(2))];
  await assentar();
  assert.deepEqual([sync.situacao().semDestino, sync.descartar(um)], [[], false]);
  casa.membros.shift();
  api.foraDoAr = false;
  await sync.sincronizar();
  assert.deepEqual(sync.situacao().semDestino.map(o => o.id), [um, dois]);
  assert.equal(sync.descartar(um), true);
  assert.deepEqual([sync.situacao().semDestino.map(o => o.id), lerFila(arm).length], [[dois], 1]);
  servidor.funcoes.casa_criar(A.uid, { p_id: OUTRA });
  await sync.sincronizar();
  assert.deepEqual([sync.situacao().semDestino, sync.situacao().recusados.map(o => o.recusado)], [[], ['outra_casa']]);
});

test('um pedido que nunca responde não segura a trava: conta como resposta perdida, e o mesmo id vai de novo', async () => {
  let vez = Promise.resolve();
  const comTrava = fn => (vez = vez.then(fn, fn));
  const { sync, api, casa, arm, abrir } = await pronto({ limite: 15, comTrava });
  const nunca = new Promise(() => {});
  api.falha = nome => (nome === 'casa_lancar' ? nunca : null);
  const id = sync.lancar(gasto());
  assert.deepEqual(await sync.executar('casa_ajustar', {}), { situacao: 'sem_rede' });
  assert.deepEqual([lerFila(arm).map(o => o.id), sync.situacao().recusados], [[id], []]);
  api.falha = null;
  await abrir().sincronizar(); // a outra aba consegue a trava
  assert.deepEqual([casa.lancamentos.map(l => l.id), lerFila(arm)], [[id], []]);
  for (const nome of ['casa_ajustar', 'casa_ler_mes']) {
    api.falha = n => (n === nome ? nunca : null);
    assert.deepEqual(await (nome === 'casa_ajustar' ? sync.executar(nome, {}) : sync.lerMes('x')), { situacao: 'sem_rede' });
  }
});

for (const [codigo, permanente] of [['P0001', true], ['21000', true], ['44000', true], ['22P02', true], ['40001', false], ['57014', false], ['53300', false], ['08006', false], ['PGRST301', false], ['PGRST002', false], ['over_request_rate_limit', false], [undefined, false]]) {
  test(`erro ${codigo}: ${permanente ? 'recusa só este lançamento, e o seguinte vai' : 'espera, e vai de novo depois'}`, async () => {
    const { sync, api, casa } = await pronto();
    api.falha = (nome, args) => (args.p_valor === 1 ? erroDoBanco(codigo) : null);
    const [um, dois] = [sync.lancar(gasto(1)), sync.lancar(gasto(2))];
    await assentar();
    assert.deepEqual([sync.situacao().recusados.map(o => o.id), casa.lancamentos.map(l => l.id)], permanente ? [[um], [dois]] : [[], []]);
    api.falha = null;
    await sync.sincronizar();
    assert.deepEqual(casa.lancamentos.map(l => l.id), permanente ? [dois] : [um, dois]);
  });
}

test('casa_ler só vai quando a casa, a versão ou o dia mudam, ou depois de cinco minutos', async () => {
  let tempo = AGORA;
  const servidor = casaFalsa({ agora: () => tempo });
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
  const { sync, api, abrir } = aparelho(servidor, A, { relogio: () => tempo });
  const leu = async (s = sync) => { api.chamadas.length = 0; await s.sincronizar(); return api.nomes().includes('casa_ler'); };
  assert.equal(await leu(), true, 'ao abrir');
  assert.equal(await leu(), false);
  servidor.sinalizar(servidor.casaDe(A.uid));
  assert.equal(await leu(), true, 'versão');
  assert.equal(await leu(), false);
  tempo += 5 * 60000;
  assert.equal(await leu(), true, 'cinco minutos');
  tempo = Date.parse('2027-04-13T02:58:00Z');
  await leu();
  tempo += 3 * 60000; // meia-noite em Brasília
  assert.equal(await leu(), true, 'dia');
  assert.equal(sync.hoje(), '2027-04-13');
  assert.equal(await leu(abrir()), true, 'ao reabrir');
});

test('o sinal da própria mudança não provoca uma segunda leitura', async () => {
  const servidor = casaFalsa();
  servidor.funcoes.casa_criar(A.uid, { p_id: CASA });
  const { sync, api } = aparelho(servidor, A, { ouvirSinal: servidor.ouvirSinal });
  await sync.sincronizar();
  const leituras = () => api.nomes().filter(n => n === 'casa_ler').length;
  api.chamadas.length = 0;
  sync.lancar(gasto());
  await assentar();
  assert.equal(leituras(), 1);
  api.chamadas.length = 0;
  await sync.executar('casa_ajustar', {});
  await assentar();
  assert.equal(leituras(), 1);
  assert.equal(sync.situacao().retrato.versao, servidor.casaDe(A.uid).versao);
  // O sinal de uma ação cuja resposta se perdeu também não fica sem leitura.
  api.falha = nome => (nome === 'casa_ajustar' ? 'resposta' : null);
  await sync.executar('casa_ajustar', {});
  await assentar();
  assert.equal(sync.situacao().retrato.versao, servidor.casaDe(A.uid).versao);
});

test('sem tempo real, uma ação que gravou e perdeu a resposta aparece na leitura que vem logo depois', async () => {
  const { sync, api, casa } = await pronto();
  api.falha = nome => (nome === 'casa_ajustar' ? 'resposta' : null);
  assert.deepEqual(await sync.executar('casa_ajustar', {}), { situacao: 'sem_rede' });
  await assentar();
  assert.equal(sync.situacao().retrato.versao, casa.versao);
});

test('recusar o que outra aba já tirou não deixa nada no aparelho', () => {
  const arm = memoria(), fila = criarFilaDaCasa(arm, A.uid);
  fila.acrescentar({ id: OUTRA, em: 1 });
  fila.recusar(OUTRA, 'data_futura');
  assert.equal(fila.ler()[0].recusado, 'data_futura');
  fila.retirar(OUTRA);
  fila.recusar(OUTRA, 'data_futura');
  assert.deepEqual([fila.ler(), chavesDe(arm)], [[], []]);
});

// ─── Relógio ────────────────────────────────────────────────────────────────
for (const dias of [2, -2]) {
  test(`aparelho ${Math.abs(dias)} dias ${dias > 0 ? 'adiantado' : 'atrasado'}: o mesmo hoje e o mesmo "hoje dá"; sem internet, vale a última diferença`, async () => {
    const relogio = () => AGORA + dias * 864e5;
    const { sync, api, abrir } = await pronto({ relogio });
    const conferir = s => {
      const { retrato, diferenca } = s.situacao(), hoje = s.hoje();
      assert.deepEqual([hoje, s.agora()], [hojeDaCasa(relogio(), diferenca), AGORA]);
      const { hojeDa } = contaDaCasa({ mes: retrato.meses[0], hoje, ocorrencias: [], lancamentos: [] });
      assert.deepEqual([hoje, hojeDa], ['2027-04-12', 120000]); // 300000 em 30 dias, no dia 12
    };
    conferir(sync);
    api.foraDoAr = true;
    await sync.sincronizar();
    conferir(abrir());
  });
}

test('casaRespondeu: com a Casa lida, ou com um erro que não é falta de rede', () => {
  for (const [s, sim] of [[{ carregado: true }, true], [{ carregado: false, erro: null }, false], [{ erro: { semRede: true } }, false], [{ erro: { code: '42501' } }, true], [{ carregado: true, erro: { semRede: true } }, true]]) assert.equal(casaRespondeu(s), sim);
});

// ─── Antes da migração ──────────────────────────────────────────────────────
test('função inexistente (PGRST202): indisponível, sem erro visível, e volta sozinho', async () => {
  const servidor = casaFalsa();
  const { casa_abrir } = servidor.funcoes;
  delete servidor.funcoes.casa_abrir;
  const { sync, recusas } = aparelho(servidor);
  await sync.sincronizar();
  const s = sync.situacao();
  assert.deepEqual([s.indisponivel, s.erro, s.carregado, recusas], [true, null, false, []]);
  assert.equal(casaRespondeu(s), false); // sem aba
  servidor.funcoes.casa_abrir = () => ({ situacao: 'sem_casa' }); // parou na 0004: o mesmo
  await sync.sincronizar();
  assert.deepEqual([sync.situacao().indisponivel, sync.situacao().erro, casaRespondeu(sync.situacao())], [true, null, false]);
  servidor.funcoes.casa_abrir = casa_abrir;
  await sync.sincronizar();
  assert.deepEqual([sync.situacao().indisponivel, sync.situacao().carregado], [false, true]);
});

test('situacao tem a mesma referência até algo mudar, e diz o erro que não é da migração', async () => {
  const { sync, api } = await pronto();
  assert.equal(sync.situacao(), sync.situacao());
  assert.equal(sync.situacao().erro, null);
  api.foraDoAr = true;
  await sync.sincronizar();
  assert.equal(sync.situacao().erro.semRede, true);
});

// ─── retratoComFila ─────────────────────────────────────────────────────────
const op = (mais = {}) => ({ id: OUTRA, casa: CASA, valor: 500, categoria: 'mercado', descricao: '', data: '2027-04-12T14:00:00.000Z', pagoPor: A.uid, por: A.uid, ...mais });
test('retratoComFila: cada item no mês da data dele; mês fechado vai para resolver, fora das somas', async () => {
  const { sync } = await pronto();
  const { retrato } = sync.situacao();
  const abril = retrato.meses[0], marco = { ...abril, id: 'marco', inicio: '2027-03-01', fim: '2027-03-31', estado: 'pago' };
  const comMarco = { ...retrato, meses: [marco, abril] };
  const mesDe = o => retratoComFila(comMarco, [op(o)]).lancamentos[0]?.mes_id;
  assert.equal(mesDe({}), abril.id);
  const fechado = retratoComFila(comMarco, [op({ data: '2027-03-31T23:30:00-03:00' })]);
  assert.deepEqual([fechado.lancamentos, fechado.resolver.map(r => [r.id, r.aguardando])], [[], [[OUTRA, true]]]);
  assert.ok(![null, undefined, abril.id, 'marco'].includes(mesDe({ data: '2027-01-05T12:00:00-03:00' })), 'antes do início: em mês nenhum');
  assert.ok(![null, undefined, abril.id].includes(mesDe({ pagoPor: OUTRA })), 'quem saiu da casa quebraria a conta do mês');
  assert.equal(retratoComFila(comMarco, [op({ casa: OUTRA }), op({ recusado: 'data_futura' })]), comMarco, 'de outra casa ou recusado não entra');
  assert.deepEqual(comMarco.lancamentos, [], 'não altera o recebido');
});

test('retratoComFila: sem internet na virada, o mês novo aparece com a meta da casa', async () => {
  const { sync } = await pronto();
  const junto = retratoComFila(sync.situacao().retrato, [op({ data: '2027-06-02T12:00:00-03:00' })]);
  assert.deepEqual(junto.meses.slice(1).map(m => [m.inicio, m.fim, m.meta_centavos, m.estado, m.aguardando]),
    [['2027-05-01', '2027-05-31', 300000, 'aberto', true], ['2027-06-01', '2027-06-30', 300000, 'aberto', true]]);
  assert.equal(junto.lancamentos[0].mes_id, junto.meses[2].id);
  assert.equal(retratoComFila(null, [op()]), null);
});

// ─── Chaves e quem vê a Casa ────────────────────────────────────────────────
test('apagarCopiaDaCasa tira retrato, fila, recusas, áreas e convite criado, só desta pessoa, e deixa a marca de saída', () => {
  const arm = memoria();
  const chaves = uid => [chaveCasa(uid), `${chaveFilaCasa(uid)}_1`, `${chaveFilaCasa(uid)}_2`, `${chaveRecusaCasa(uid)}_1`, chaveAreas(uid), chaveConviteCriado(uid)];
  assert.deepEqual(chaves('x'), ['hd_casa_x', 'hd_casa_fila_x_1', 'hd_casa_fila_x_2', 'hd_casa_recusa_x_1', 'hd_areas_x', 'hd_convite_criado_x']);
  const encher = () => { for (const k of [...chaves(A.uid), ...chaves(B.uid), CHAVE_CONVITE]) arm.setItem(k, '1'); };
  const sobrou = () => chavesDe(arm).sort();
  const deB = [...chaves(B.uid), CHAVE_CONVITE];
  encher();
  apagarCopiaDaCasa(arm, A.uid);
  assert.deepEqual([sobrou(), saiuDaCasa(arm, A.uid), saiuDaCasa(arm, B.uid)], [[...deB, chaveSaiu(A.uid)].sort(), true, false]);
  encher(); // uma aba gravou no mesmo instante
  limparCasaDeQuemSaiu(arm);
  assert.deepEqual(sobrou(), [...deB, chaveSaiu(A.uid)].sort(), 'quem não saiu fica com tudo');
});

test('tirarCopiasDeOutros: a cópia de leitura de quem não está na conta sai, e o que não foi enviado fica', () => {
  const arm = memoria(), chaves = uid => [chaveCasa(uid), chaveAreas(uid), chaveConviteCriado(uid)], guardadas = uid => [`${chaveFilaCasa(uid)}_1`, `${chaveRecusaCasa(uid)}_1`, chaveSaiu(uid)];
  for (const k of [...chaves(A.uid), ...guardadas(A.uid), ...chaves(B.uid), ...guardadas(B.uid), CHAVE_CONVITE]) arm.setItem(k, '1');
  tirarCopiasDeOutros(arm, B.uid);
  assert.deepEqual(chavesDe(arm).sort(), [...guardadas(A.uid), ...chaves(B.uid), ...guardadas(B.uid), CHAVE_CONVITE].sort());
});

test('soltarConviteCriado: o link sai quando não é mais o aberto, e uma leitura de antes dele não o tira', () => {
  const arm = memoria(), chave = chaveConviteCriado(A.uid), vence_em = '2027-04-19T15:00:00Z';
  const depois = (retrato, criado = { id: 'c1', codigo: 'x', vence_em }) => { arm.setItem(chave, JSON.stringify(criado)); soltarConviteCriado(arm, A.uid, retrato); return arm.getItem(chave) !== null; };
  const agora = '2027-04-12T16:00:00Z';
  assert.equal(depois({ agora, casa: {}, convite: { id: 'c1' } }), true);
  assert.equal(depois({ agora, casa: {}, convite: null }), false);
  assert.equal(depois({ agora, casa: {}, convite: { id: 'c2' } }), false);
  assert.equal(depois({ agora, casa: null }), false);
  assert.equal(depois({ agora: '2027-04-12T14:00:00Z', casa: {}, convite: null }), true);
  assert.equal(depois(null), true);
  arm.setItem(chave, '{');
  soltarConviteCriado(arm, A.uid, { agora, casa: {}, convite: null });
  assert.equal(arm.getItem(chave), null);
  soltarConviteCriado(arm, A.uid, { agora, casa: {}, convite: null }); // sem nada guardado
});

test('contarFilaDaCasa conta os que esperam e os recusados, sem abrir a sincronização', async () => {
  const { sync, arm, api } = await pronto();
  sync.lancar(gasto(10, { data: '2027-04-20T12:00:00-03:00' }));
  await assentar();
  api.foraDoAr = true;
  sync.lancar(gasto());
  sync.lancar(gasto());
  arm.setItem(`${chaveFilaCasa(A.uid)}_${OUTRA}`, '{estragado');
  assert.deepEqual([contarFilaDaCasa(arm, A.uid), contarFilaDaCasa(arm, B.uid)], [{ esperando: 2, recusados: 1, ids: lerFila(arm).map(o => o.id) }, { esperando: 0, recusados: 0, ids: [] }]);
});

test('casaVisivel é falso para só eu, sem modo, sem sessão ou desligada; e a Casa está ligada', () => {
  const sim = { ligada: true, modo: 'com_outra_pessoa', temSessao: true };
  assert.equal(casaVisivel(sim), true);
  for (const nao of [{ ligada: false }, { modo: 'so_eu' }, { modo: null }, { modo: undefined }, { temSessao: false }]) assert.equal(casaVisivel({ ...sim, ...nao }), false, JSON.stringify(nao));
  assert.equal(CASA_LIGADA, true);
});

test('a fila da Casa e a da pessoa não se misturam: nenhuma chave começa pela da outra, e uma não lê nem apaga a outra', () => {
  const daCasa = [chaveCasa, chaveFilaCasa, chaveRecusaCasa, chaveAreas, chaveConviteCriado, chaveSaiu].map(f => f(A.uid));
  const daPessoa = [chaveEstado, chaveFila, chaveBase, chaveConserto, chaveIgnorados, chaveModo, chaveImportacao, chaveImportando, chaveOrdem].map(f => f(A.uid));
  for (const c of daCasa) for (const p of daPessoa) assert.ok(!c.startsWith(p) && !p.startsWith(c), `${c} e ${p}`); // também são os nomes das travas

  const arm = memoria();
  const minha = criarFila(arm, chaveFila(A.uid));
  minha.acrescentar([{ tipo: 'apagar', tabela: 'lancamentos', id: 'x' }]);
  arm.setItem(chaveFilaCasa(A.uid) + '_y', '{"id":"y"}');
  assert.deepEqual([minha.tamanho(), minha.mudouFora({ key: chaveFilaCasa(A.uid) + '_y', newValue: '{}' })], [1, false]);
  apagarCopiaDaCasa(arm, A.uid);
  assert.deepEqual([minha.tamanho(), arm.getItem(chaveFilaCasa(A.uid) + '_y')], [1, null]);
  arm.setItem(chaveFilaCasa(A.uid) + '_y', '{"id":"y"}');
  apagarCopia(arm, A.uid); // esta leva as duas
  assert.deepEqual([minha.tamanho(), arm.getItem(chaveFilaCasa(A.uid) + '_y')], [0, null]);
});
