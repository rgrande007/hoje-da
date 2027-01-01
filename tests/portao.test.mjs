// Que tela o portão de sessão mostra (src/dados/portao.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { conferirAcesso, decidirTela, faltaBaixar, proximaSituacao } from '../src/dados/portao.js';

const uid = '00000000-0000-4000-8000-00000000000a';

// situacao undefined: acesso ainda sendo conferido.
const COM_PESSOA = [
  // situacao,   sem cache,     com cache, com cache mas sem ciclo e sem download nesta sessão: com internet, sem internet
  [undefined,   'espera',      'app',     'espera',      'app'],
  ['liberado',  'app',         'app',     'espera',      'app'],
  ['negado',    'negado',      'negado',  'negado',      'negado'],
  ['semRede',   'semServidor', 'app',     'semServidor', 'app'],
  ['erro',      'semServidor', 'app',     'semServidor', 'app'],
];

for (const [situacao, semCache, comCache, semBaixar, semBaixarOffline] of COM_PESSOA) {
  test(`com pessoa e situação ${situacao}: ${semCache} sem cache, ${comCache} com cache, ${semBaixar} se falta baixar, ${semBaixarOffline} se falta baixar e não há internet`, () => {
    for (const sessaoLida of [false, true]) {
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: false }), semCache);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: true }), comCache);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: true, faltaBaixar: true, online: true }), semBaixar);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: true, faltaBaixar: true, online: false }), semBaixarOffline);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: false, online: false }), semCache);
    }
  });
}

test('sem pessoa: espera a sessão ser lida e depois pede o login, nunca o app', () => {
  for (const situacao of [undefined, 'liberado', 'negado', 'semRede', 'erro']) {
    for (const temCache of [false, true]) {
      assert.equal(decidirTela({ uid: undefined, sessaoLida: false, situacao, temCache }), 'espera');
      assert.equal(decidirTela({ uid: undefined, sessaoLida: true, situacao, temCache }), 'login');
    }
  }
});

// Depois do acesso: trazer os dados do aparelho, escolher o modo e só então o app.
const SOZINHA = { automatica: true }, NO_MENU = { automatica: false }, PARADA = { automatica: false, interrompida: true };
const PRIMEIRO_ACESSO = [
  // oferta, reaberta, modo,         noApp, situacao,   online, tela
  [SOZINHA, null, 'nenhum',       false, 'liberado', true,  'trazer'],
  [SOZINHA, null, 'so_eu',        false, undefined,  true,  'trazer'], // recarregou no meio: o app não aparece antes
  [SOZINHA, null, 'desconhecido', false, 'semRede',  false, 'trazer'],
  [NO_MENU, null, 'nenhum',       false, 'liberado', true,  'modo'],   // pulou, ou outra pessoa já trouxe
  [NO_MENU, null, 'so_eu',        false, 'liberado', true,  'app'],
  [NO_MENU, 'trazer', 'so_eu',    true,  'liberado', true,  'trazer'], // reaberta pelo menu
  [NO_MENU, 'modo', 'so_eu',      true,  'liberado', true,  'modo'],
  [null, 'trazer', 'so_eu',       true,  'liberado', true,  'app'],    // outra aba já trouxe: não há o que mostrar
  [null, null,   'nenhum',       false, 'liberado', true,  'modo'],
  [null, 'modo', 'so_eu',        true,  'liberado', true,  'modo'],   // reaberta pelo menu
  [null, null,   'nenhum',       true,  'liberado', true,  'app'],    // descobriu com o app já em uso: fica para a próxima abertura
  [null, null, 'desconhecido', false, undefined,  true,  'espera'],
  [null, null, 'desconhecido', false, undefined,  false, 'app'],
  [null, null, 'desconhecido', false, 'semRede',  true,  'app'],
  [null, null, 'desconhecido', false, 'erro',     true,  'app'],
  [null, null, 'desconhecido', true,  undefined,  true,  'app'],
  [null, null, 'so_eu',        false, undefined,  true,  'app'],
  [null, null, 'com_outra_pessoa', false, 'liberado', true, 'app'],
];
for (const [oferta, reaberta, modo, noApp, situacao, online, tela] of PRIMEIRO_ACESSO) {
  test(`primeiro acesso: oferta ${JSON.stringify(oferta)}, reaberta ${reaberta}, modo ${modo}, no app ${noApp}, situação ${situacao}, internet ${online}: ${tela}`, () => {
    assert.equal(decidirTela({ uid, sessaoLida: true, temCache: true, oferta, reaberta, modo, noApp, situacao, online }), tela);
  });
}

// Importação pela metade: sem um ciclo aberto na conta, o app pediria para configurar outro.
for (const [oferta, temCiclo, reaberta, trazendo, noApp, tela] of [
  [PARADA,  false, null,     false, false, 'trazer'], // já tinha escolhido "Terminar depois" ou o ciclo foi encerrado em outro aparelho
  [PARADA,  false, null,     false, true,  'trazer'],
  [PARADA,  false, 'modo',   false, true,  'trazer'],
  [PARADA,  true,  null,     false, false, 'app'],    // há o que mostrar: o painel lembra de terminar
  [PARADA,  true,  'trazer', false, true,  'trazer'],
  [NO_MENU, false, null,     false, false, 'app'],    // nada foi enviado: pode começar um ciclo
  [null,    false, null,     false, false, 'app'],
  [PARADA,  true,  null,     true,  false, 'trazer'], // o ciclo chegou durante a importação: a tela fica até o resultado
  [null,    true,  null,     true,  false, 'app'],
]) {
  test(`importação pela metade: oferta ${JSON.stringify(oferta)}, tem ciclo ${temCiclo}, reaberta ${reaberta}, trazendo ${trazendo}, no app ${noApp}: ${tela}`, () => {
    assert.equal(decidirTela({ uid, sessaoLida: true, temCache: true, situacao: 'liberado', oferta, temCiclo, reaberta, trazendo, noApp }), tela);
  });
}

test('trazer dados e modo de uso nunca passam na frente do login, da recusa ou do download', () => {
  for (const pedido of [{ oferta: SOZINHA }, { oferta: NO_MENU, reaberta: 'trazer' }, { oferta: PARADA, temCiclo: false }, { oferta: PARADA, trazendo: true }, { reaberta: 'modo' }, { modo: 'nenhum' }]) {
    const tela = resto => decidirTela({ uid, sessaoLida: true, temCache: false, ...pedido, ...resto });
    assert.equal(tela({ uid: undefined }), 'login');
    assert.equal(tela({ situacao: 'negado', temCache: true }), 'negado');
    assert.equal(tela({ situacao: undefined }), 'espera');
    assert.equal(tela({ situacao: 'erro' }), 'semServidor');
    assert.equal(tela({ temCache: true, faltaBaixar: true }), 'espera');
  }
});

test('convite guardado: aparece depois do login e antes do modo de uso, e nunca passa na frente da recusa', () => {
  const tela = resto => decidirTela({ uid, sessaoLida: true, situacao: 'liberado', temCache: true, convite: true, ...resto });
  assert.equal(tela({ uid: undefined }), 'login');
  assert.equal(tela({ situacao: 'negado' }), 'negado');
  assert.equal(tela({ temCache: false, situacao: undefined }), 'espera');
  assert.equal(tela({ temCache: false, situacao: 'erro' }), 'semServidor');
  for (const modo of ['nenhum', 'desconhecido', 'so_eu', 'com_outra_pessoa']) assert.equal(tela({ modo }), 'convite', modo);
  assert.equal(tela({ noApp: true }), 'convite');                    // colado em "Tenho um convite"
  assert.equal(tela({ oferta: SOZINHA, modo: 'nenhum' }), 'trazer'); // primeiro os dados que já estavam no aparelho
  assert.equal(tela({ oferta: NO_MENU }), 'convite');
  assert.equal(tela({ convite: false, modo: 'nenhum' }), 'modo');
});

test('situação desconhecida não abre o app sem cache', () => {
  assert.equal(decidirTela({ uid, sessaoLida: true, situacao: 'outra', temCache: false }), 'semServidor');
});

test('conferirAcesso: baixa antes de liberar só quando não há dados no aparelho', async () => {
  const rodar = async (acesso, temDados) => {
    const passos = [];
    const r = await conferirAcesso({
      verificar: async () => { passos.push('verificar'); return acesso; },
      temDados: () => temDados,
      baixar: async () => { passos.push('baixar'); },
    });
    return [r, ...passos];
  };
  assert.deepEqual(await rodar('liberado', false), ['liberado', 'verificar', 'baixar']);
  assert.deepEqual(await rodar('liberado', true), ['liberado', 'verificar']);
  assert.deepEqual(await rodar('negado', false), ['negado', 'verificar']);
});

test('conferirAcesso: sem os dados baixados não libera', async () => {
  const falhar = erro => conferirAcesso({ verificar: async () => 'liberado', temDados: () => false, baixar: async () => { throw erro; } });
  assert.equal(await falhar(Object.assign(new Error(), { semRede: true })), 'semRede');
  assert.equal(await falhar(new Error()), 'erro');
  assert.equal(await conferirAcesso({ verificar: async () => { throw new Error(); }, temDados: () => true }), 'erro');
});

test('proximaSituacao: uma falha ao conferir de novo não desfaz a resposta do servidor', () => {
  for (const [anterior, nova, fica] of [
    [undefined, 'semRede', 'semRede'], [undefined, 'liberado', 'liberado'],
    ['semRede', 'erro', 'erro'], ['semRede', 'liberado', 'liberado'],
    ['liberado', 'semRede', 'liberado'], ['liberado', 'erro', 'liberado'], ['liberado', 'negado', 'negado'],
    ['negado', 'semRede', 'negado'], ['negado', 'erro', 'negado'], ['negado', 'liberado', 'liberado'],
  ]) assert.equal(proximaSituacao(anterior, nova), fica, `${anterior} e depois ${nova}`);
});

test('faltaBaixar: só para cópia sem ciclo enquanto nenhum download deu certo nesta sessão', () => {
  assert.equal(faltaBaixar({ configurado: false }, false), true);
  assert.equal(faltaBaixar({ configurado: false }, true), false);
  assert.equal(faltaBaixar({ configurado: true }, false), false);
  assert.equal(faltaBaixar(null, false), false); // sem cópia, temCache já resolve
});
