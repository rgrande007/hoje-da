// Que tela o portão de sessão mostra (src/dados/portao.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { decidirTela } from '../src/dados/portao.js';

const uid = '00000000-0000-4000-8000-00000000000a';

// situacao undefined: acesso ainda sendo conferido.
const COM_PESSOA = [
  // situacao,   sem cache,     com cache
  [undefined,   'espera',      'app'],
  ['liberado',  'app',         'app'],
  ['negado',    'negado',      'negado'],
  ['semRede',   'semServidor', 'app'],
  ['erro',      'semServidor', 'app'],
];

for (const [situacao, semCache, comCache] of COM_PESSOA) {
  test(`com pessoa e situação ${situacao}: ${semCache} sem cache, ${comCache} com cache`, () => {
    for (const sessaoLida of [false, true]) {
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: false }), semCache);
      assert.equal(decidirTela({ uid, sessaoLida, situacao, temCache: true }), comCache);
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
