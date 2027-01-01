// A cópia com a Casa ao lado de `dados`: o que vai no arquivo, e que recuperar não envia nada da Casa nem a põe no estado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { casaFalsa, memoria, pessoa } from './apoio-casa.mjs';
import { apiFalsa } from './apoio-sync.mjs';
import { casaGuardada, casaParaCopia, dadosDaCopia, lerCasaParaCopia, montarCopia, textoDaCasaNaCopia, textoDaCopiaGuardada } from '../src/dados/copiaCasa.js';
import { chaveConviteCriado, CHAVE_CONVITE } from '../src/dados/casaChaves.js';
import { criarCasaSync } from '../src/dados/casaSync.js';
import { criarSincronizador } from '../src/dados/sessaoSync.js';
import { prepararRestauracao } from '../src/dados/sincronizar.js';

const { carregar } = createRequire(import.meta.url)('./extrair.js');
const { sanitizeState, estadoRestaurado } = carregar(['sanitizeState', 'estadoRestaurado', 'preferenciasDe', 'novoId']);

const A = pessoa('a').uid, B = pessoa('b').uid, CODIGO = 'c0d1'.repeat(16);
const mes = (n, estado, resto = {}) => ({ id: `mes-${n}`, casa_id: 'casa', inicio: `2027-0${n}-01`, fim: `2027-0${n}-28`, meta_centavos: 500000, estado, versao: 4, ...resto });
const gasto = (id, n, resto = {}) => ({ id, casa_id: 'casa', mes_id: `mes-${n}`, valor_centavos: 1000, categoria: 'mercado', descricao: id, data: `2027-0${n}-10T15:00:00Z`, dia: `2027-0${n}-10`, pago_por: A, criado_por: A, versao: 2, ...resto });
const retrato = (resto = {}) => ({
  versao: 9, agora: '2027-05-12T15:00:00Z', hoje: '2027-05-12',
  casa: { id: 'casa', dia_inicio: 1, dia_acerto: 10, meta_centavos: 500000, planejado_categorias: { mercado: 80000 }, versao: 3, alterada_por: A },
  convite: { id: 'convite-1', criado_por: A, vence_em: '2027-05-19T15:00:00Z', codigo: CODIGO },
  membros: [A, B].map((id, i) => ({ casa_id: 'casa', pessoa: id, posicao: i + 1, nome: ['Ana', 'Bruno'][i], foto_url: 'https://fotos.exemplo.test/eu.png', saiu_em: null })),
  meses: [mes(1, 'pago'), mes(2, 'pago'), mes(3, 'fechado'), mes(4, 'pago'), mes(5, 'aberto')],
  contas: [{ id: 'conta-1', casa_id: 'casa', descricao: 'Aluguel', categoria: 'aluguel', dia: 5, quem_paga: A, valor_centavos: 120000, versao: 1 }],
  ocorrencias: [{ id: 'oc-1', casa_id: 'casa', mes_id: 'mes-5', conta_id: 'conta-1', descricao: 'Aluguel', previsto_centavos: 120000, versao: 1 }],
  lancamentos: [gasto('g3', 3), gasto('g5', 5)],
  transferencias: [{ id: 't1', casa_id: 'casa', mes_id: 'mes-1', de: A, para: B, valor_centavos: 500, marcado_por: A, em: '2027-02-02T15:00:00Z' }],
  resolver: [], ...resto,
});
const op = (id, resto = {}) => ({ id, casa: 'casa', valor: 700, categoria: 'luz', descricao: id, data: '2027-05-11T15:00:00Z', pagoPor: A, por: A, em: 1, ...resto });
const ids = lista => lista.map(x => x.id).sort();
const meuEstado = () => ({
  configurado: true, valorMensal: 2400, diasDoMes: 30, dataInicio: '2027-05-01T03:00:00.000Z', cicloId: '30000000-0000-4000-8000-000000000001', ciclosAnteriores: [],
  transacoes: [{ id: '40000000-0000-4000-8000-000000000001', tipo: 'gasto', valor: 24, categoria: 'mercado', descricao: 'só meu', data: '2027-05-10T15:00:00.000Z' }],
});
const igual = (a, b, msg) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), msg);

test('a Casa vai ao lado de `dados`, com lançamentos, meses, contas e transferências', () => {
  const casa = casaParaCopia({ retrato: retrato() });
  const copia = montarCopia({ dados: meuEstado(), casa, agora: new Date('2027-05-12T15:00:00Z') });
  assert.deepEqual(Object.keys(copia), ['exportadoEm', 'app', 'versao', 'dados', 'casa']);
  igual(copia.dados, meuEstado());
  assert.deepEqual([ids(casa.lancamentos), casa.meses.length, ids(casa.contas), ids(casa.ocorrencias), ids(casa.transferencias)], [['g3', 'g5'], 5, ['conta-1'], ['oc-1'], ['t1']]);
  assert.deepEqual(casa.membros.map(m => m.nome), ['Ana', 'Bruno']);
  assert.deepEqual([casa.ajustes.meta_centavos, casa.ajustes.planejado_categorias], [500000, { mercado: 80000 }]);
});

test('sem uma casa, o arquivo é o de sempre', () => {
  for (const r of [null, undefined, retrato({ casa: null })]) assert.equal(casaParaCopia({ retrato: r }), null);
  assert.deepEqual(Object.keys(montarCopia({ dados: {}, casa: null })), ['exportadoEm', 'app', 'versao', 'dados']);
});

test('nada do convite, da foto nem coluna que o arquivo não conhece', () => {
  const r = retrato();
  r.casa.codigo = CODIGO;
  for (const lista of ['membros', 'meses', 'contas', 'ocorrencias', 'lancamentos', 'transferencias']) r[lista][0].coluna_nova = CODIGO;
  const arm = memoria();
  arm.setItem(`hd_casa_${A}`, JSON.stringify({ retrato: r }));
  arm.setItem(chaveConviteCriado(A), JSON.stringify({ id: 'convite-1', codigo: CODIGO }));
  arm.setItem(CHAVE_CONVITE, JSON.stringify({ codigo: CODIGO }));
  for (const casa of [casaParaCopia({ retrato: r }), casaGuardada(arm, A)]) {
    assert.equal(casa.lancamentos.length, 2);
    assert.doesNotMatch(JSON.stringify(montarCopia({ dados: meuEstado(), casa })), new RegExp(`${CODIGO}|convite|foto|coluna_nova`));
  }
});

test('o que espera envio vai marcado, e o recusado também: só existem neste aparelho', () => {
  const casa = casaParaCopia({ retrato: retrato(), pendentes: [op('novo')], recusados: [op('ruim', { recusado: 'data_futura' })] });
  assert.deepEqual(casa.lancamentos.filter(l => l.aguardando).map(l => [l.id, l.mes_id, l.valor_centavos]), [['novo', 'mes-5', 700]]);
  assert.deepEqual(casa.recusados.map(l => [l.id, l.valor_centavos, l.motivo]), [['ruim', 700, 'data_futura']]);
});

test('os meses antigos são pedidos à conta; sem resposta, a cópia sai assim mesmo e diz quais ficaram sem os lançamentos', async () => {
  const pedidos = [];
  const comLer = lerMes => ({ situacao: () => ({ retrato: retrato(), pendentes: [], recusados: [] }), lerMes: id => { pedidos.push(id); return lerMes(id); } });
  // O retrato traz março, abril e maio
  const inteira = await lerCasaParaCopia(comLer(async id => ({ lancamentos: [gasto(`g-${id}`, Number(id.at(-1)))], ocorrencias: [], transferencias: retrato().transferencias })));
  assert.deepEqual(pedidos, ['mes-1', 'mes-2']);
  assert.deepEqual([ids(inteira.lancamentos), inteira.meses_sem_lancamentos, inteira.transferencias.length], [['g-mes-1', 'g-mes-2', 'g3', 'g5'], [], 1]);
  assert.equal(textoDaCopiaGuardada(inteira), 'Cópia guardada nos seus downloads');

  const falhas = [async () => ({ situacao: 'sem_rede' }), async () => { throw new Error('caiu'); }, () => new Promise(() => {})];
  for (const falha of falhas) {
    const metade = await lerCasaParaCopia(comLer(id => (id === 'mes-1' ? falha() : Promise.resolve({ lancamentos: [gasto('g2', 2)], ocorrencias: [], transferencias: [] }))), { espera: 20 });
    assert.deepEqual([ids(metade.lancamentos), metade.meses_sem_lancamentos], [['g2', 'g3', 'g5'], ['2027-01-01']]);
    assert.equal(textoDaCopiaGuardada(metade), 'Cópia guardada nos seus downloads. Sem resposta agora, 1 mês antigo da Casa foi só com o total.');
  }
  for (const nada of [null, undefined, { situacao: () => ({ retrato: null }) }]) assert.equal(await lerCasaParaCopia(nada), null);
  assert.equal(textoDaCopiaGuardada(null), 'Cópia guardada nos seus downloads');
  assert.match(textoDaCopiaGuardada({ meses_sem_lancamentos: ['2027-01-01', '2027-02-01'] }), /2 meses antigos da Casa foram só com os totais\.$/);
});

test('na tela de erro, o que está guardado no aparelho; ilegível, só o Pessoal', () => {
  for (const guardado of [null, 'x', '{}', 'null', '{"retrato":{"casa":{}}}']) {
    const arm = memoria();
    if (guardado !== null) arm.setItem(`hd_casa_${A}`, guardado);
    assert.equal(casaGuardada(arm, A), null, guardado);
  }
  assert.equal(casaGuardada({ getItem() { throw new Error('bloqueado'); } }, A), null);
});

test('recuperar: o estado é o mesmo com ou sem a Casa no arquivo, também se ela estiver dentro de `dados`', () => {
  const casa = casaParaCopia({ retrato: retrato() });
  const ler = copia => dadosDaCopia(JSON.parse(JSON.stringify(copia)), sanitizeState);
  const sem = ler(montarCopia({ dados: meuEstado() }));
  igual(ler(montarCopia({ dados: meuEstado(), casa })), sem);
  igual(ler({ ...montarCopia({ dados: meuEstado() }), dados: { ...meuEstado(), casa } }), sem);
  assert.equal(JSON.stringify(sem).includes('Aluguel'), false);
});

test('cópias antigas continuam lidas, e arquivo de outro app não', () => {
  const antiga = { exportadoEm: '2026-05-01T12:00:00.000Z', app: 'Hoje Dá', versao: 'v6', dados: { ...meuEstado(), cicloId: undefined } };
  igual(dadosDaCopia(JSON.parse(JSON.stringify(antiga)), sanitizeState), sanitizeState(JSON.parse(JSON.stringify(antiga.dados))));
  const semVersao = { app: 'Hoje Dá', dados: { valorMensal: 100, transacoes: [] } };
  assert.equal(dadosDaCopia(semVersao, sanitizeState).valorMensal, 100);
  for (const ruim of [null, 1, 'x', [], {}, { app: 'Outro', dados: meuEstado() }, { app: 'Hoje Dá' }, { app: 'Hoje Dá', dados: [] }, { app: 'Hoje Dá', dados: null }]) {
    assert.equal(dadosDaCopia(ruim, sanitizeState), null, JSON.stringify(ruim));
  }
});

test('recuperar não pede nada à Casa, e a conta do Pessoal recebe só o que é dela', async () => {
  const pessoaA = pessoa('a'), falsa = casaFalsa(), rede = falsa.de(pessoaA), arm = memoria();
  const casa = criarCasaSync({ api: rede, armazenamento: arm, uid: A, relogio: () => Date.parse('2027-04-12T15:00:00Z'), ouvirAbas: () => () => {} });
  await casa.executar('casa_criar', { p_id: '10000000-0000-4000-8000-00000000000a', p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null });
  casa.lancar({ valor: 4800, categoria: 'mercado', descricao: 'feira da casa', pagoPor: A });
  await casa.sincronizar();
  const copia = JSON.parse(JSON.stringify(montarCopia({ dados: meuEstado(), casa: await lerCasaParaCopia(casa) })));
  assert.deepEqual(copia.casa.lancamentos.map(l => l.descricao), ['feira da casa']);

  const conta = apiFalsa(), sinc = criarSincronizador({ api: conta, armazenamento: arm, uid: A });
  await conta.salvarPerfil({ nome: 'Ana' });
  await sinc.abrir();
  const atual = JSON.parse(arm.getItem(`hd_estado_${A}`));
  const chamadas = rede.chamadas.length, guardada = arm.getItem(`hd_casa_${A}`);
  const novo = estadoRestaurado(dadosDaCopia(copia, sanitizeState), c => prepararRestauracao(c, atual, A), atual);
  assert.equal('casa' in novo, false);
  sinc.registrarMudanca(novo);
  await sinc.sincronizarAgora();
  assert.equal(rede.chamadas.length, chamadas);
  assert.equal(arm.getItem(`hd_casa_${A}`), guardada);
  assert.deepEqual(casa.situacao().pendentes, []);
  assert.doesNotMatch(JSON.stringify(await Promise.all(['ciclos', 'lancamentos'].map(t => conta.listar(t)))), /feira da casa/);
  assert.match(JSON.stringify(await conta.listar('lancamentos')), /só meu/);
});

test('antes de recuperar, a janela diz o que acontece com a Casa', () => {
  const com = montarCopia({ dados: {}, casa: casaParaCopia({ retrato: retrato() }) }), sem = montarCopia({ dados: {} });
  assert.equal(textoDaCasaNaCopia(com, true), 'A cópia também guarda a Casa, só para consulta. Recuperar traz de volta só o que é seu, e a Casa continua como está.');
  assert.equal(textoDaCasaNaCopia(com, false), 'A cópia também guarda a Casa, só para consulta. Recuperar traz de volta só o que é seu.');
  assert.equal(textoDaCasaNaCopia(sem, true), 'A Casa continua como está.');
  assert.equal(textoDaCasaNaCopia(sem, false), null);
});
