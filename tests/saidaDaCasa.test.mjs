import test from 'node:test';
import assert from 'node:assert/strict';
import { textoDaSaida } from '../src/casa/saida.js';

test('o que a pessoa perde ao sair ou passar para "Só eu", com o número certo', () => {
  assert.equal(textoDaSaida({ esperando: 0, recusados: 0 }), null);
  assert.equal(textoDaSaida({ esperando: 1, recusados: 0 }), '1 lançamento da Casa ainda não foi enviado. Se você sair agora, ele é apagado deste aparelho.');
  assert.equal(textoDaSaida({ esperando: 3, recusados: 0, soEu: true }), '3 lançamentos da Casa ainda não foram enviados. Se você passar para "Só eu" agora, eles são apagados deste aparelho.');
  assert.equal(textoDaSaida({ esperando: 0, recusados: 1 }), '1 lançamento não entrou na Casa e espera uma decisão sua. Se você sair agora, ele é apagado deste aparelho.');
  assert.equal(textoDaSaida({ esperando: 2, recusados: 1 }), '2 lançamentos da Casa ainda não foram enviados, e 1 não entrou. Se você sair agora, eles são apagados deste aparelho.');
});
