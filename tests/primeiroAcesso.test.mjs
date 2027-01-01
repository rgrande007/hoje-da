// Trazer os dados do aparelho e guardar o modo de uso (src/dados/primeiroAcesso.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chaveBase, chaveEstado, chaveFila, chaveImportacao, chaveImportando, chaveModo } from '../src/dados/cache.js';
import { avisoAntesDeImportarBackup, avisoAntesDeTrocarCiclo, cicloAtualSeraEncerrado, desistirDeTrazer, lembrarModo, lerOferta, modoLembrado, podeDesistir, pularImportacao, salvarModo, textoDoErro, textoDoPeriodo, textoDoResumo, trazerDados } from '../src/dados/primeiroAcesso.js';
import { semOsDaCasa } from '../src/casa/lancar.js';
import { criarSincronizador } from '../src/dados/sessaoSync.js';
import { prepararRestauracao } from '../src/dados/sincronizar.js';
import { apiFalsa, falharEm, memoria, semRede, guardado } from './apoio-sync.mjs';

const uid = '00000000-0000-4000-8000-00000000000a';
const ANTIGA = 'orcamento_diario_v6';
const VAZIO = { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [] };
// Como o app antigo gravava: ciclo sem id e lançamentos com ids que não são uuid.
const tx = (n, valor = 10) => ({ id: 'tx-' + n, tipo: 'gasto', valor, descricao: 't' + n, data: `2026-12-0${n}T15:00:00.000Z` });
const copia = (extra = {}) => ({
  configurado: true, valorMensal: 3000, diasDoMes: 30, dataInicio: '2026-12-01T03:00:00.000Z', transacoes: [tx(2), tx(1)],
  ciclosAnteriores: [{ dataInicio: '2026-11-01T03:00:00.000Z', dataFim: '2026-11-30T03:00:00.000Z', diasDoMes: 30, valorMensal: 2000, transacoes: [tx(3)] }],
  ...extra,
});

// Um aparelho com a cópia antiga e a conta já baixada, como fica logo depois do login.
async function aparelho({ antiga = copia(), api = apiFalsa(), arm = memoria() } = {}) {
  if (!(await api.lerPerfil())) await api.salvarPerfil({ nome: 'x' });
  if (antiga) arm.setItem(ANTIGA, JSON.stringify(antiga));
  const sinc = criarSincronizador({ api, armazenamento: arm, uid });
  const lerEstado = () => guardado(arm, chaveEstado(uid));
  const lerCopia = () => JSON.parse(arm.getItem(ANTIGA));
  await sinc.abrir(lerEstado());
  api.chamadas.length = 0;
  const oferta = () => lerOferta(arm, uid, lerCopia);
  return {
    api, arm, sinc, lerEstado, oferta,
    trazer: (resto = {}) => trazerDados({ api, sinc, armazenamento: arm, uid, estado: oferta()?.estado, lerEstado, ...resto }),
  };
}
const gravacoes = api => api.chamadas.filter(c => /salvar|apagar/.test(c.metodo)).map(c => [c.metodo, c.tabela, c.ids.length]);

test('oferece os dados enquanto a pessoa não respondeu; depois só se ela pulou', async () => {
  const ap = await aparelho();
  const { resumo, interrompida, automatica } = ap.oferta();
  assert.deepEqual({ resumo, interrompida, automatica }, {
    resumo: { lancamentos: 3, ciclosAnteriores: 1, periodo: ['2026-12-01T15:00:00.000Z', '2026-12-03T15:00:00.000Z'] }, interrompida: false, automatica: true,
  });
  pularImportacao(ap.arm, uid);
  assert.equal(ap.oferta().automatica, false);
  ap.arm.setItem(chaveImportacao(uid), 'feita');
  assert.equal(ap.oferta(), null);
});

// O aparelho pode ser do casal: os dados de uma pessoa não aparecem sozinhos para a outra.
test('outra conta já respondeu neste aparelho, com qualquer resposta: só pelo menu, e com a pergunta antes', async () => {
  const semLugar = memoria(); // a resposta não coube no aparelho, e vale até o app fechar
  semLugar.setItem = () => { throw new Error('cheio'); };
  const respostas = {
    'Começar sem eles': async ap => pularImportacao(ap.arm, uid),
    'sem lugar para gravar': async () => pularImportacao(semLugar, uid),
    trouxe: ap => ap.trazer(),
    'parou no meio': async ap => { ap.api.falha = falharEm('salvar', 'lancamentos'); await assert.rejects(ap.trazer()); },
    desistiu: async ap => desistirDeTrazer(ap.arm, uid),
  };
  for (const [caso, responder] of Object.entries(respostas)) {
    const ap = await aparelho();
    await responder(ap);
    const { automatica, confirmar } = lerOferta(caso.startsWith('sem lugar') ? semLugar : ap.arm, 'outra', () => copia());
    assert.deepEqual([automatica, confirmar], [false, true], caso);
  }
  const ap = await aparelho();
  assert.deepEqual([ap.oferta().automatica, ap.oferta().confirmar], [true, false]); // ninguém respondeu ainda
  pularImportacao(ap.arm, uid);
  assert.equal(ap.oferta().confirmar, false); // a própria resposta não pede a pergunta
});

test('quem já tem uma parte dos dados na conta precisa terminar, seja de quem for a cópia', async () => {
  const ap = await aparelho();
  const paraOutra = () => lerOferta(ap.arm, 'outra', () => copia());
  await ap.trazer();
  ap.arm.setItem(chaveImportando('outra'), JSON.stringify(copia()));
  assert.deepEqual([paraOutra().automatica, paraOutra().confirmar], [true, false]);
  pularImportacao(ap.arm, 'outra');
  assert.deepEqual([paraOutra().automatica, paraOutra().interrompida, paraOutra().confirmar], [false, true, false]);
});

test('trocar ou apagar o ciclo espera a importação terminar', async () => {
  const ap = await aparelho();
  assert.equal(avisoAntesDeTrocarCiclo(ap.oferta()), null);
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  assert.equal(avisoAntesDeTrocarCiclo(ap.oferta()), 'Termine de trazer seus dados antes de começar um novo ciclo.');
  ap.api.falha = null;
  await ap.trazer();
  assert.equal(avisoAntesDeTrocarCiclo(ap.oferta()), null);
});

// Lançamentos já com uuid: são estes que outra conta pode ter trazido antes.
const uuid = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const copiaComUuid = (idDe = uuid) => {
  const c = copia();
  for (const t of [...c.transacoes, ...c.ciclosAnteriores[0].transacoes]) t.id = idDe(Number(t.id.slice(3)));
  return c;
};

const recusa = () => Object.assign(new Error('recusado'), { code: '42501' });

test('importar um backup também espera a importação terminar', async () => {
  const ap = await aparelho();
  assert.equal(avisoAntesDeImportarBackup(ap.oferta()), null);
  assert.equal(avisoAntesDeImportarBackup(null), null);
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  assert.equal(avisoAntesDeImportarBackup(ap.oferta()), 'Termine de trazer seus dados antes de recuperar uma cópia.');
  assert.equal(avisoAntesDeImportarBackup(ap.oferta(), true), 'Termine de trazer seus dados, ou desista de trazer, antes de recuperar uma cópia.');
});

test('recusada pelo banco: troca os ids, guarda antes de repetir e tenta uma vez só', async () => {
  const ap = await aparelho({ antiga: copiaComUuid() });
  const guardados = [];
  ap.api.falha = c => { if (c.metodo !== 'salvar' || c.tabela !== 'lancamentos') return null; guardados.push([ap.arm.getItem(chaveImportando(uid)), c.ids]); return recusa(); };
  await assert.rejects(ap.trazer(), e => e.code === '42501');
  assert.equal(guardados.length, 2);
  assert.notDeepEqual(guardados[0][1], guardados[1][1]);
  for (const [preparo, ids] of guardados) assert.ok(ids.every(id => preparo.includes(id)));
  // Outra recusa não troca de novo.
  await assert.rejects(ap.trazer());
  assert.equal(guardados.length, 3);
  assert.deepEqual(guardados[2], guardados[1]);
  ap.api.falha = null;
  await ap.trazer();
  assert.deepEqual([ap.api.tabelas.ciclos.size, ap.api.tabelas.lancamentos.size], [2, 3]);
});

test('falta de rede não troca os ids', async () => {
  const ap = await aparelho();
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  const preparo = ap.arm.getItem(chaveImportando(uid));
  await assert.rejects(ap.trazer());
  assert.equal(ap.arm.getItem(chaveImportando(uid)), preparo);
});

test('o saldo gravado antes da recusa conta como gravado', async () => {
  const antiga = { ...VAZIO, saldoAnterior: 50, ciclosAnteriores: copia().ciclosAnteriores };
  const ap = await aparelho({ antiga });
  let vezes = 0;
  ap.api.falha = c => c.metodo === 'salvar' && c.tabela === 'lancamentos' && !vezes++ ? recusa() : null;
  assert.equal((await ap.trazer()).saldoPendente, 'gravado');
});

test('desistir só é oferecido quando a conta recusa mesmo com os ids trocados', async () => {
  const ap = await aparelho();
  const tentar = async falha => { ap.api.falha = falha; return ap.trazer().then(assert.fail, e => e); };
  const rede = await tentar(falharEm('salvar', 'lancamentos'));
  assert.equal(podeDesistir(rede, ap.oferta()), false);
  assert.equal(podeDesistir(recusa(), ap.oferta()), false); // os ids ainda não foram trocados
  const recusada = await tentar(falharEm('salvar', 'lancamentos', recusa()));
  assert.equal(podeDesistir(recusada, ap.oferta()), true);
  assert.equal(podeDesistir(recusada, ap.oferta(), true), false); // é um item da fila, que se resolve no painel
  assert.equal(podeDesistir(semRede(), ap.oferta()), false);
  assert.equal(podeDesistir(null, ap.oferta()), false);
  assert.equal(podeDesistir(recusada, null), false);
});

test('desistir libera o app e deixa a oferta no menu; tentar depois não duplica o que já entrou', async () => {
  const ap = await aparelho();
  ap.api.falha = falharEm('salvar', 'lancamentos', recusa());
  await assert.rejects(ap.trazer());
  assert.equal(ap.api.tabelas.ciclos.size, 2);
  desistirDeTrazer(ap.arm, uid);
  const depois = ap.oferta();
  assert.deepEqual([depois.interrompida, depois.automatica], [false, false]);
  assert.equal(avisoAntesDeTrocarCiclo(depois), null);
  assert.equal(avisoAntesDeImportarBackup(depois), null);
  // Os dados continuam sendo de quem desistiu, e abrir a tela e voltar não traz os bloqueios de novo.
  assert.equal(lerOferta(ap.arm, 'outra', () => copia()).confirmar, true);
  assert.equal(pularImportacao(ap.arm, uid), false);
  assert.equal(ap.oferta().interrompida, false);

  // Sem chegar a gravar, continua como estava; gravando uma parte, volta a faltar terminar.
  ap.api.falha = semRede;
  await assert.rejects(ap.trazer());
  assert.equal(ap.oferta().interrompida, false);
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  assert.deepEqual([ap.oferta().interrompida, ap.oferta().automatica], [true, false]);
  ap.api.falha = null;
  assert.equal((await ap.trazer()).lancamentos, 3);
  assert.deepEqual([ap.api.tabelas.ciclos.size, ap.api.tabelas.lancamentos.size], [2, 3]);
  assert.equal(ap.oferta(), null);
});

test('desistir numa aba depois de trazer na outra não desfaz a resposta', async () => {
  const ap = await aparelho();
  await ap.trazer();
  desistirDeTrazer(ap.arm, uid);
  assert.equal(ap.oferta(), null);
});

test('depois de parar no meio, o aparelho recebe o que já está na conta', async () => {
  const ap = await aparelho();
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  assert.equal(ap.lerEstado().configurado, true); // dá para "Terminar depois"
  // Sem conseguir baixar, o aparelho não sabe que há um ciclo; o erro é o da importação.
  const outro = await aparelho();
  const erro = semRede();
  outro.api.falha = c => c.metodo === 'salvar' && c.tabela === 'lancamentos' ? erro : c.metodo === 'listar' && outro.api.tabelas.ciclos.size ? semRede() : null;
  await assert.rejects(outro.trazer(), e => e === erro);
  assert.equal(outro.lerEstado().configurado, false);
});

test('sem lançamentos nem ciclos na cópia não há o que oferecer', () => {
  for (const c of [null, VAZIO, { ...VAZIO, ciclosAnteriores: [] }]) assert.equal(lerOferta(memoria(), uid, () => c), null);
  assert.deepEqual(lerOferta(memoria(), uid, () => ({ ...VAZIO, configurado: true })).resumo, { lancamentos: 0, ciclosAnteriores: 0, periodo: null });
});

test('trazer: a conta recebe tudo, o aparelho fica igual a ela e nenhuma operação vai para a fila', async () => {
  const ap = await aparelho();
  const antiga = ap.arm.getItem(ANTIGA);
  let maior = 0;
  const { setItem } = ap.arm;
  ap.arm.setItem = (k, v) => { setItem(k, v); if (k.startsWith(chaveFila(uid))) maior = Math.max(maior, JSON.parse(v).length); };
  assert.deepEqual(await ap.trazer(), { lancamentos: 3, ciclosAnteriores: 1, ignorados: 0, saldoPendente: 'nenhum' });

  assert.equal(maior, 0, 'a importação passou pela fila');
  assert.deepEqual(gravacoes(ap.api), [['salvar', 'ciclos', 2], ['salvar', 'lancamentos', 3]]);
  const estado = ap.lerEstado();
  assert.deepEqual([estado.configurado, estado.transacoes.map(t => t.descricao), estado.ciclosAnteriores.length], [true, ['t2', 't1'], 1]);
  assert.deepEqual(guardado(ap.arm, chaveBase(uid)), estado);
  // O app abre com esse estado: registrá-lo e sincronizar também não gera nada.
  ap.sinc.registrarMudanca(estado);
  await ap.sinc.sincronizarAgora();
  assert.equal(gravacoes(ap.api).length, 2);
  assert.equal(ap.sinc.situacao().pendentes, 0);

  assert.equal(ap.arm.getItem(chaveImportacao(uid)), 'feita');
  assert.equal(ap.arm.getItem(chaveImportando(uid)), null);
  assert.equal(ap.oferta(), null);
  assert.equal(ap.arm.getItem(ANTIGA), antiga);
});

test('o preparo fica guardado antes da primeira chamada à conta', async () => {
  const ap = await aparelho();
  let guardado;
  ap.api.falha = () => { guardado ??= ap.arm.getItem(chaveImportando(uid)); };
  await ap.trazer();
  assert.equal(JSON.parse(guardado).transacoes.length, 2);
});

for (const [quando, falhar] of [
  ['ao gravar os lançamentos', () => falharEm('salvar', 'lancamentos')],
  ['no download, com tudo já na conta', api => c => c.metodo === 'listar' && api.tabelas.lancamentos.size ? semRede() : null],
]) {
  test(`importação interrompida ${quando}: repetir usa o preparo guardado, mesmo com a cópia mudada, e nada duplica`, async () => {
    const ap = await aparelho();
    ap.api.falha = falhar(ap.api);
    await assert.rejects(ap.trazer());
    assert.equal(ap.arm.getItem(chaveImportacao(uid)), null);
    const preparo = ap.arm.getItem(chaveImportando(uid));

    // O app fecha; ao reabrir, a cópia do aparelho está diferente.
    ap.api.falha = null;
    const depois = await aparelho({ api: ap.api, arm: ap.arm, antiga: copia({ transacoes: [tx(4)] }) });
    assert.equal(depois.oferta().interrompida, true);
    assert.equal(JSON.stringify(depois.oferta().estado), preparo);
    assert.equal((await depois.trazer()).lancamentos, 3);
    assert.equal(ap.api.tabelas.ciclos.size, 2);
    assert.deepEqual([...ap.api.tabelas.lancamentos.values()].map(l => l.descricao).sort(), ['t1', 't2', 't3']);
    assert.equal(depois.sinc.situacao().pendentes, 0);
  });
}

test('"Tentar de novo" na mesma tela, com a oferta lida antes da falha, usa o preparo guardado', async () => {
  const ap = await aparelho();
  const { estado } = ap.oferta();
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer({ estado }));
  ap.api.falha = null;
  await ap.trazer({ estado });
  assert.equal(ap.api.tabelas.ciclos.size, 2);
  assert.equal(ap.api.tabelas.lancamentos.size, 3);
});

test('pular depois de uma tentativa guarda o preparo para quando a pessoa quiser trazer', async () => {
  const ap = await aparelho();
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  assert.equal(pularImportacao(ap.arm, uid), true); // a conta pode ter recebido uma parte
  // É o que mantém o lembrete no painel até terminar, também depois de reabrir o app.
  assert.deepEqual([ap.oferta().interrompida, ap.oferta().automatica], [true, false]);
  ap.api.falha = null;
  assert.equal((await ap.trazer()).ciclosAnteriores, 1); // o ciclo aberto na conta é o próprio do aparelho
  assert.equal(ap.oferta(), null);
  assert.equal(ap.api.tabelas.ciclos.size, 2);
  assert.equal(ap.api.tabelas.lancamentos.size, 3);
  assert.equal(pularImportacao(memoria(), uid), false);
});

test('falha antes de gravar qualquer coisa não deixa a importação pela metade', async () => {
  const ap = await aparelho();
  ap.api.falha = semRede;
  await assert.rejects(ap.trazer());
  assert.equal(ap.arm.getItem(chaveImportando(uid)), null);
  assert.equal(ap.oferta().interrompida, false);
  // Já com uma parte na conta, a mesma falha não apaga o preparo.
  ap.api.falha = falharEm('salvar', 'lancamentos');
  await assert.rejects(ap.trazer());
  ap.api.falha = semRede;
  await assert.rejects(ap.trazer());
  assert.equal(ap.oferta().interrompida, true);
});

test('duas abas ao mesmo tempo: a segunda não importa de novo', async () => {
  const ap = await aparelho();
  let vez = Promise.resolve();
  const comTrava = fn => (vez = vez.then(fn));
  const estado = ap.oferta().estado;
  const [um, dois] = await Promise.all([ap.trazer({ estado, comTrava }), ap.trazer({ estado, comTrava })]);
  assert.equal(um.lancamentos, 3);
  assert.equal(dois, null);
  assert.equal(ap.api.tabelas.lancamentos.size, 3);
});

test('pular numa aba depois de trazer na outra não faz a oferta voltar', async () => {
  const ap = await aparelho();
  await ap.trazer();
  assert.equal(pularImportacao(ap.arm, uid), false);
  assert.equal(ap.arm.getItem(chaveImportacao(uid)), 'feita');
  assert.equal(ap.oferta(), null);
});

test('o que está na fila vai antes: o ciclo aberto aqui conta, e o do aparelho entra encerrado', async () => {
  const ap = await aparelho();
  pularImportacao(ap.arm, uid);
  ap.api.falha = falharEm('salvar', 'ciclos');
  ap.sinc.registrarMudanca({ ...VAZIO, configurado: true, valorMensal: 100, dataInicio: '2026-12-10T03:00:00.000Z' });
  await new Promise(r => setTimeout(r));
  assert.equal(cicloAtualSeraEncerrado(copia(), { configurado: true, cicloId: 'da-conta' }, uid), true);
  await assert.rejects(ap.trazer()); // a fila não esvaziou: nada é importado
  assert.equal(ap.api.tabelas.ciclos.size, 0);
  ap.api.falha = null;
  assert.equal((await ap.trazer()).ciclosAnteriores, 2); // o atual do aparelho também virou anterior
  assert.equal([...ap.api.tabelas.ciclos.values()].filter(c => !c.encerrado_em).length, 1);
  assert.equal(ap.lerEstado().valorMensal, 100);
});

for (const [nome, idDe] of [['com uuid', uuid], ['com ids numéricos', n => 1715000000000 + n]]) {
  test(`a mesma cópia em dois aparelhos da pessoa, lançamentos ${nome}: tudo entra uma vez só`, async () => {
    const um = await aparelho({ antiga: copiaComUuid(idDe) });
    await um.trazer();
    const antes = um.api.copia();

    const dois = await aparelho({ antiga: copiaComUuid(idDe), api: um.api });
    assert.equal(cicloAtualSeraEncerrado(dois.oferta().estado, dois.lerEstado(), uid), false);
    assert.deepEqual(await dois.trazer(), { lancamentos: 3, ciclosAnteriores: 1, ignorados: 0, saldoPendente: 'nenhum' });
    assert.deepEqual(dois.api.copia(), antes);
    assert.deepEqual([antes.ciclos.length, antes.ciclos.filter(c => !c.encerrado_em).length, antes.lancamentos.length], [2, 1, 3]);
    assert.deepEqual(gravacoes(dois.api), []);
    assert.deepEqual(dois.lerEstado(), um.lerEstado());
  });

  test(`backup restaurado e depois a mesma cópia trazida, lançamentos ${nome}: nada duplica`, async () => {
    const um = await aparelho({ antiga: null });
    um.sinc.registrarMudanca(prepararRestauracao(copiaComUuid(idDe), um.lerEstado(), uid));
    await um.sinc.sincronizarAgora();
    const dois = await aparelho({ antiga: copiaComUuid(idDe), api: um.api });
    await dois.trazer();
    const { ciclos, lancamentos } = dois.api.copia();
    assert.deepEqual([ciclos.length, ciclos.filter(c => !c.encerrado_em).length, lancamentos.length], [2, 1, 3]);
  });
}

test('o ciclo da cópia que a conta já tem encerrado não é anunciado nem trazido de novo', async () => {
  const um = await aparelho();
  await um.trazer();
  const { transacoes, cicloId, dataInicio, diasDoMes, valorMensal, ciclosAnteriores } = um.lerEstado();
  um.sinc.registrarMudanca({
    ...VAZIO, configurado: true, valorMensal: 100, dataInicio: '2026-12-29T03:00:00.000Z',
    ciclosAnteriores: [...ciclosAnteriores, { id: cicloId, dataInicio, dataFim: '2026-12-29T03:00:00.000Z', diasDoMes, valorMensal, transacoes }],
  });
  await um.sinc.sincronizarAgora();
  const dois = await aparelho({ api: um.api });
  assert.equal(cicloAtualSeraEncerrado(dois.oferta().estado, dois.lerEstado(), uid), false);
  assert.equal((await dois.trazer()).ciclosAnteriores, 2);
  assert.equal(um.api.tabelas.ciclos.size, 3);
});

test('sem espaço para o preparo, nada é enviado', async () => {
  const ap = await aparelho();
  const { setItem } = ap.arm;
  ap.arm.setItem = (k, v) => { if (k === chaveImportando(uid)) throw new Error('quota'); setItem(k, v); };
  await assert.rejects(ap.trazer(), e => e.semEspaco === true);
  assert.deepEqual(gravacoes(ap.api), []);
});

test('sem espaço para a resposta, o preparo continua: a próxima tentativa não duplica', async () => {
  const ap = await aparelho();
  const { setItem } = ap.arm;
  ap.arm.setItem = (k, v) => { if (k === chaveImportacao(uid)) throw new Error('quota'); setItem(k, v); };
  assert.equal((await ap.trazer()).lancamentos, 3);
  assert.equal(ap.oferta(), null); // nesta sessão a pessoa segue adiante
  // O app reabre: a resposta se perdeu e a tela volta.
  const depois = await aparelho({ api: ap.api, arm: { ...ap.arm } });
  assert.equal(depois.oferta().interrompida, true);
  await depois.trazer();
  assert.equal(ap.api.tabelas.lancamentos.size, 3);
});

test('sem espaço para "pulada", a pessoa segue adiante nesta sessão', async () => {
  const ap = await aparelho();
  const { setItem } = ap.arm;
  ap.arm.setItem = (k, v) => { if (k === chaveImportacao(uid)) throw new Error('quota'); setItem(k, v); };
  pularImportacao(ap.arm, uid);
  assert.equal(ap.oferta().automatica, false);
  await ap.trazer(); // e ainda pode trazer pelo menu
  assert.equal(ap.oferta(), null);
});

test('o ciclo atual do aparelho entra encerrado só se a conta tem outro aberto', () => {
  const meu = { ...VAZIO, configurado: true, cicloId: uuid('A') };
  for (const [conta, sera] of [[null, false], [VAZIO, false], [{ configurado: true, cicloId: uuid('a') }, false], [{ configurado: true, cicloId: uuid('d') }, true]]) {
    assert.equal(cicloAtualSeraEncerrado(meu, conta, uid), sera);
    assert.equal(cicloAtualSeraEncerrado(VAZIO, conta, uid), false); // não há ciclo atual no aparelho
  }
});

test('o resultado conta os que ficaram de fora e o saldo mantido', async () => {
  const antiga = { ...VAZIO, saldoAnterior: 50, ciclosAnteriores: [{ ...copia().ciclosAnteriores[0], transacoes: [tx(1), tx(2, 0.001)] }] };
  const api = apiFalsa();
  await api.salvarPerfil({ nome: 'x', saldo_pendente_centavos: 700 });
  assert.deepEqual(await (await aparelho({ antiga, api })).trazer(), { lancamentos: 1, ciclosAnteriores: 1, ignorados: 1, saldoPendente: 'mantido_da_conta' });
});

test('textos do resumo e do erro', () => {
  const r = (lancamentos, ciclosAnteriores) => textoDoResumo({ lancamentos, ciclosAnteriores });
  assert.equal(r(12, 3), '12 lançamentos · 3 ciclos anteriores');
  assert.equal(r(1, 1), '1 lançamento · 1 ciclo anterior');
  assert.equal(r(5, 0), '5 lançamentos');
  assert.equal(r(0, 0), 'Seu ciclo atual');
  assert.equal(textoDoPeriodo(['2026-10-21T15:00:00.000Z', '2026-12-29T15:00:00.000Z']), 'De 21/10/2026 a 29/12/2026');
  assert.equal(textoDoPeriodo(['2026-12-29T14:00:00.000Z', '2026-12-29T15:00:00.000Z']), 'Em 29/12/2026');
  assert.equal(textoDoPeriodo(null), null);
  assert.equal(textoDoErro(new Error()), 'Não deu para trazer agora. Tente de novo.');
  assert.equal(textoDoErro({ semRede: true }), 'Não deu para trazer agora. Tente de novo.');
  assert.match(textoDoErro({ semEspaco: true }), /espaço/);
  assert.match(textoDoErro(new Error(), true), /painel/);
  // Recusa que não passa (é quando "Desistir de trazer" aparece).
  assert.equal(textoDoErro(new Error(), false, true), 'A sua conta não aceitou parte destes dados. Tentar de novo não deve resolver.');
});

test('modo de uso: vai para a conta com nome e foto, e só então fica lembrado', async () => {
  const api = apiFalsa(), arm = memoria();
  const usuario = { id: uid, user_metadata: { full_name: 'Pessoa', avatar_url: 'https://exemplo.test/f.png' } };
  assert.equal(modoLembrado(arm, uid), 'desconhecido');
  api.falha = falharEm('salvarPerfil', 'perfis');
  await assert.rejects(salvarModo({ api, armazenamento: arm, usuario }, 'com_outra_pessoa'));
  assert.equal(modoLembrado(arm, uid), 'desconhecido');
  api.falha = null;
  await salvarModo({ api, armazenamento: arm, usuario }, 'com_outra_pessoa');
  assert.deepEqual(await api.lerPerfil(), { modo: 'com_outra_pessoa', nome: 'Pessoa', foto_url: 'https://exemplo.test/f.png', planejado_categorias: {}, grupos_categorias: {} });
  assert.equal(modoLembrado(arm, uid), 'com_outra_pessoa');
  assert.equal(arm.getItem(chaveModo(uid)), 'com_outra_pessoa');
});

test('modo de uso lido da conta: sem modo é "nenhum", e isso não fica lembrado como resposta', () => {
  const arm = memoria();
  assert.equal(lembrarModo(arm, uid, 'so_eu'), 'so_eu');
  assert.equal(modoLembrado(arm, uid), 'so_eu');
  assert.equal(lembrarModo(arm, uid, null), 'nenhum');
  assert.equal(modoLembrado(arm, uid), 'desconhecido');
});

// ─── Com a Casa à vista ─────────────────────────────────────────────────────
test('três gastos que já foram para a Casa ficam de fora; sem resposta dela, nada é trazido', async () => {
  const ap = await aparelho();
  const naCasa = [];
  const semOs = ({ cai = false } = {}) => dados => semOsDaCasa(dados, { perguntar: async ids => (cai ? { situacao: 'sem_rede' } : ids.filter(i => naCasa.includes(i) || naCasa.length < 3 && naCasa.push(i))) });
  await assert.rejects(ap.trazer({ semOsDaCasa: semOs({ cai: true }) }), erro => erro.semRede === true);
  assert.deepEqual(gravacoes(ap.api).filter(c => c[1] === 'lancamentos'), []);
  const r = await ap.trazer({ semOsDaCasa: semOs() });
  assert.equal(r.naCasa, 3);
  assert.equal(r.lancamentos, 0);
  assert.equal((await ap.api.listar('lancamentos')).length, 0);
});

test('sem a Casa, trazer os dados não pergunta nada a ela', async () => {
  const r = await (await aparelho()).trazer();
  assert.equal('naCasa' in r, false);
});
