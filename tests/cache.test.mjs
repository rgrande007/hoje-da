// Chaves do armazenamento local por pessoa (src/dados/cache.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { apagarCopia, CHAVE_SESSAO, chaveBaixou, chaveBase, chaveEstado, chaveFila, chaveIgnorados, usuarioSalvo } from '../src/dados/cache.js';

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
  const sobra = [chaveEstado(B), chaveFila(B), chaveBase(B), chaveBaixou(B), chaveIgnorados(B), CHAVE_SESSAO, 'orcamento_diario_v6'];
  const dados = new Map([chaveEstado(A), chaveFila(A), chaveFila(A) + '_corrompida', chaveBase(A), chaveBaixou(A), chaveIgnorados(A), ...sobra].map(k => [k, 'x']));
  apagarCopia({ removeItem: k => dados.delete(k) }, A);
  assert.deepEqual([...dados.keys()], sobra);
});
