// Frases das telas da Casa (src/casa/textos.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as textos from '../src/casa/textos.js';

const comum = f => (...args) => f(...args).replaceAll('\u00a0', ' ');
const oQueTemNaCasa = comum(textos.oQueTemNaCasa), textoDosAjustesMudados = comum(textos.textoDosAjustesMudados);

test('oQueTemNaCasa: diz só o que existe, no singular e no plural', () => {
  assert.equal(oQueTemNaCasa({ itens: 0, meta_centavos: 450000 }), 'a meta de R$ 4.500,00');
  assert.equal(oQueTemNaCasa({ itens: 3, contas: 1, meta_centavos: null }), '2 lançamentos e 1 conta que se repete');
  assert.equal(oQueTemNaCasa({ itens: 3, contas: 2, meta_centavos: 100, dias: true, na_fila: 1 }),
    '1 lançamento, 1 lançamento que ainda não foi enviado, 2 contas que se repetem, a meta de R$ 1,00 e os dias do mês e do acerto que você escolheu');
  assert.equal(oQueTemNaCasa({ na_fila: 2 }), '2 lançamentos que ainda não foram enviados');
  assert.equal(oQueTemNaCasa({ planejado: true }), 'o que você planejou para as categorias');
  assert.equal(oQueTemNaCasa({}), '');
});

test('textoDosAjustesMudados: quem mudou e para quanto', () => {
  const base = { meta_centavos: 100000, dia_inicio: 1, dia_acerto: 10 }, membros = [{ pessoa: 'a', nome: 'Caio Teste' }, { pessoa: 'b', nome: 'Bia Teste' }];
  const t = (mudou, quem = 'b') => textoDosAjustesMudados({ base, atual: { ...base, ...mudou, alterada_por: quem }, membros, eu: 'a' });
  const fim = ' O que você mudou continua aqui: confira e salve de novo.';
  assert.equal(t({ meta_centavos: 200000 }), 'Bia mudou a meta para R$ 2.000,00.' + fim);
  assert.equal(t({ dia_inicio: 5, dia_acerto: 12 }), 'Bia mudou o começo do mês para o dia 5 e o acerto para o dia 12.' + fim);
  assert.equal(t({ meta_centavos: 200000 }, 'a'), 'Você, em outro aparelho, mudou a meta para R$ 2.000,00.' + fim);
  assert.equal(t({ meta_centavos: 200000 }, null), 'A outra pessoa mudou a meta para R$ 2.000,00.' + fim);
  assert.equal(t({ meta_centavos: null }), 'Bia tirou a meta.' + fim);
  assert.equal(t({}), 'Os ajustes mudaram agora há pouco. Confira e salve de novo.');
});
