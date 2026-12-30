// Ids calculados, e não sorteados (src/dados/idFixo.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ehUuid } from '../src/dados/converter.js';
import { ehIdFixo, idFixo } from '../src/dados/idFixo.js';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

test('idFixo: uuid em minúsculas, igual para os mesmos dados e a mesma pessoa', () => {
  const id = idFixo(A, ['lancamento', '1715000000000']);
  assert.ok(ehUuid(id));
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(idFixo(A, ['lancamento', '1715000000000']), id);
  assert.equal(idFixo(A.toUpperCase(), ['lancamento', '1715000000000']), id);
  for (const outro of [idFixo(B, ['lancamento', '1715000000000']), idFixo(A, ['ciclo', '1715000000000']), idFixo(A, ['lancamento', '1715000000001'])]) {
    assert.notEqual(outro, id);
  }
});

test('idFixo usa o SHA-1 de verdade, com qualquer tamanho de texto e acentos', () => {
  const sha1 = texto => createHash('sha1').update(texto).digest('hex');
  for (const n of [0, 1, 40, 55, 56, 63, 64, 65, 500]) {
    const partes = ['x', 'ç'.repeat(n % 7) + 'a'.repeat(n)];
    const h = sha1(JSON.stringify([A, ...partes]));
    assert.equal(idFixo(A, partes), `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(12, 15)}-8${h.slice(15, 18)}-${h.slice(18, 22)}${sha1(A).slice(0, 8)}`);
  }
});

test('ehIdFixo reconhece só os da própria pessoa', () => {
  const id = idFixo(A, ['x']);
  assert.equal(ehIdFixo(id, A), true);
  assert.equal(ehIdFixo(id.toUpperCase(), A), true);
  assert.equal(ehIdFixo(id, B), false);
  assert.equal(ehIdFixo(crypto.randomUUID(), A), false);
  assert.equal(ehIdFixo(1715000000000, A), false);
});
