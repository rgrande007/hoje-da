// Chaves do armazenamento local por pessoa (src/dados/cache.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoria } from './apoio-sync.mjs';
import { chaveAreas, chaveCasa, chaveConviteCriado, chaveFilaCasa, chaveRecusaCasa, chaveSaiu } from '../src/dados/casaChaves.js';
import { apagarCopia, CHAVE_SESSAO, chaveBase, chaveEstado, chaveFila, chaveIgnorados, chaveOrdem, guardarOrdem, lerOrdens, usuarioSalvo } from '../src/dados/cache.js';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const comSessao = texto => ({ getItem: chave => (chave === CHAVE_SESSAO ? texto : null) });

test('as chaves seguem o formato combinado', () => {
  assert.equal(chaveEstado(A), 'hd_estado_' + A);
  assert.equal(chaveFila(A), 'hd_fila_' + A);
});

test('pessoas diferentes têm chaves diferentes', () => {
  const chaves = [chaveEstado(A), chaveEstado(B), chaveFila(A), chaveFila(B), CHAVE_SESSAO];
  assert.equal(new Set(chaves).size, chaves.length);
});

test('nenhuma chave por pessoa coincide com orcamento_diario_v6', () => {
  for (const uid of [A, B, '']) {
    assert.notEqual(chaveEstado(uid), 'orcamento_diario_v6');
    assert.notEqual(chaveFila(uid), 'orcamento_diario_v6');
  }
});

test('usuarioSalvo devolve a pessoa da sessão guardada no aparelho', () => {
  const sessao = { access_token: 'x', user: { id: A } };
  assert.deepEqual(usuarioSalvo(comSessao(JSON.stringify(sessao))), { id: A });
});

test('usuarioSalvo devolve null sem sessão, com texto ilegível ou sem armazenamento', () => {
  for (const texto of [null, '{', 'null', '{}', '{"user":{}}']) {
    assert.equal(usuarioSalvo(comSessao(texto)), null, String(texto));
  }
  assert.equal(usuarioSalvo({ getItem() { throw new Error('bloqueado'); } }), null);
});

test('apagarCopia leva estado, fila e base da pessoa, e só dela', () => {
  const sobra = [chaveEstado(B), chaveFila(B), chaveFila(B) + ':0001:x', chaveBase(B), chaveIgnorados(B), CHAVE_SESSAO, 'orcamento_diario_v6'];
  const dados = new Map([chaveEstado(A), chaveFila(A), chaveFila(A) + '_corrompida', chaveFila(A) + ':0001:x', chaveBase(A), chaveIgnorados(A), ...sobra].map(k => [k, 'x']));
  apagarCopia({ getItem: k => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: k => dados.delete(k), key: i => [...dados.keys()][i], get length() { return dados.size; } }, A);
  assert.deepEqual([...dados.keys()].filter(k => k !== chaveSaiu(A)), sobra);
});

test('apagarCopia leva também o que é da Casa desta pessoa, inclusive lançamentos por enviar', () => {
  const daCasa = uid => [chaveCasa(uid), chaveFilaCasa(uid) + '_1', chaveRecusaCasa(uid) + '_1', chaveAreas(uid), chaveConviteCriado(uid)];
  const arm = memoria();
  for (const chave of [...daCasa(A), ...daCasa(B)]) arm.setItem(chave, 'x');
  apagarCopia(arm, A);
  for (const chave of daCasa(A)) assert.equal(arm.getItem(chave), null, chave);
  for (const chave of daCasa(B)) assert.equal(arm.getItem(chave), 'x', chave);
});

test('ordem dos cartões: uma por pessoa e uma sem login, por formato, e só neste aparelho', () => {
  const dados = new Map();
  const aparelho = { getItem: k => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v), removeItem: k => dados.delete(k), key: i => [...dados.keys()][i], get length() { return dados.size; } };
  assert.equal(new Set([chaveOrdem(A), chaveOrdem(B), chaveOrdem(null)]).size, 3);
  assert.ok([chaveOrdem(A), chaveOrdem(null)].every(k => k.startsWith('hd_ordem')));
  assert.equal(guardarOrdem(aparelho, A, 'largo', ['a']), true);
  guardarOrdem(aparelho, A, 'trilho', ['b']);
  guardarOrdem(aparelho, null, 'largo', ['c']);
  assert.deepEqual([lerOrdens(aparelho, A), lerOrdens(aparelho, B), lerOrdens(aparelho, null)], [{ largo: ['a'], trilho: ['b'] }, {}, { largo: ['c'] }]);
  apagarCopia(aparelho, A); // é preferência, não dado da conta
  assert.deepEqual(lerOrdens(aparelho, A), { largo: ['a'], trilho: ['b'] });
});

test('ordem dos cartões: texto ilegível, outro formato ou aparelho que recusa não quebram o painel', () => {
  for (const texto of [null, '', '{', 'null', '[]', '"x"', '3']) assert.deepEqual(lerOrdens({ getItem: () => texto }, A), {}, String(texto));
  const recusa = () => { throw new Error('bloqueado'); };
  assert.deepEqual(lerOrdens({ getItem: recusa }, A), {});
  assert.equal(guardarOrdem({ getItem: recusa, setItem: recusa }, A, 'largo', []), false);
});
