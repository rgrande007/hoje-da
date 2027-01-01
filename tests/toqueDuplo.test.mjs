import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toqueDe, toqueDeSobra } from '../src/casa/toqueDuplo.js';

const dedo = (x, y) => ({ tecla: false, x, y }), tecla = { tecla: true };
const sobra = (ms, toque, por) => toqueDeSobra({ toque, agora: 5000 + ms, abriu: { em: 5000, por } });

test('toque duplo: meio segundo em qualquer lugar; perto de onde abriu, um segundo', () => {
  for (const ms of [0, 150, 300, 499]) for (const t of [dedo(100, 700), dedo(300, 100), tecla]) assert.ok(sobra(ms, t, dedo(100, 700)), `${ms}`);
  for (const ms of [500, 900, 999]) {
    assert.ok(sobra(ms, dedo(120, 690), dedo(100, 700)));
    assert.ok(!sobra(ms, dedo(200, 700), dedo(100, 700)));
    assert.ok(sobra(ms, tecla, tecla)); // Enter duas vezes
    assert.ok(!sobra(ms, tecla, dedo(100, 700)) && !sobra(ms, dedo(0, 0), tecla) && !sobra(ms, dedo(0, 0), null));
  }
  for (const t of [dedo(100, 700), tecla]) assert.ok(!sobra(1000, t, t));
});

test('toque duplo: numa tela, só o que é perto de onde a pessoa tocou', () => {
  const s = (ms, toque) => toqueDeSobra({ toque, agora: ms, abriu: { em: 0, por: dedo(100, 700) }, naPagina: true });
  assert.ok(s(200, dedo(110, 700)) && s(900, dedo(110, 700)) && !s(200, dedo(100, 300)) && !s(1000, dedo(100, 700)));
});

test('toque duplo: o clique do teclado não tem lugar', () => {
  assert.deepEqual(toqueDe({ type: 'click', detail: 0, clientX: 0, clientY: 0 }), tecla);
  assert.deepEqual(toqueDe({ type: 'keydown', detail: 0 }), tecla);
  assert.deepEqual(toqueDe({ type: 'click', detail: 2, clientX: 8, clientY: 9 }), dedo(8, 9));
});

test('toque duplo: toda janela e pergunta da Casa passa pela mesma proteção', () => {
  const pasta = new URL('../src/casa/', import.meta.url);
  for (const nome of fs.readdirSync(pasta).filter(n => n.endsWith('.jsx') && n !== 'guarda.jsx')) {
    const codigo = fs.readFileSync(new URL(nome, pasta), 'utf8');
    const doApp = codigo.match(/import \{([^}]*)\} from '\.\.\/base\.jsx'/)?.[1] ?? '';
    assert.doesNotMatch(doApp, /\b(Janela|PerguntaDeSaida)\b/, nome);
  }
  // no teclado de algarismos só se segura o toque perto do que abriu a janela
  const ler = nome => fs.readFileSync(new URL(nome, pasta), 'utf8');
  assert.ok(ler('pecas.jsx').includes('<div data-digitos ') && ler('guarda.jsx').includes("closest('[data-digitos]')"));
});
