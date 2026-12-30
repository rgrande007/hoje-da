// Que tela o portão de sessão mostra (src/dados/portao.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { conferirAcesso, decidirTela, faltaBaixar, proximaSituacao } from '../src/dados/portao.js';

const uid = '00000000-0000-4000-8000-00000000000a';

// situacao undefined: acesso ainda sendo conferido.
const COM_PESSOA = [
  // situacao,   sem cache,     com cache, com cache mas sem ciclo e sem nenhum download
  [undefined,   'espera',      'app',     'espera'],
  ['liberado',  'app',         'app',     'app'],
  ['negado',    'negado',      'negado',  'negado'],
  ['semRede',   'semServidor', 'app',     'app'],
  ['erro',      'semServidor', 'app',     'semServidor'],
];

for (const [situacao, semCache, comCache, semBaixar] of COM_PESSOA) {
  test(`com pessoa e situação ${situacao}: ${semCache} sem cache, ${comCache} com cache, ${semBaixar} se falta baixar`, () => {
    for (const sessaoLida of [false, true]) {
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: false }), semCache);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: true }), comCache);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: true, faltaBaixar: true }), semBaixar);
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

test('faltaBaixar: só para cópia sem ciclo de quem nunca baixou neste aparelho', () => {
  assert.equal(faltaBaixar({ configurado: false }, false), true);
  assert.equal(faltaBaixar({ configurado: false }, true), false);
  assert.equal(faltaBaixar({ configurado: true }, false), false);
  assert.equal(faltaBaixar(null, false), false); // sem cópia, temCache já resolve
});
