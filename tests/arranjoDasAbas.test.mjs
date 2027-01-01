// Medidas do Histórico e da Análise da Casa no computador: nada esticado em branco, e o texto todo à vista.
import test from 'node:test';
import assert from 'node:assert/strict';
import { arranjoDaAnalise, colunasDaTabela, mesesEmbaixoDaLista } from '../src/casa/arranjoDasAbas.js';

const ALTURAS = [650, 780, 900, 940, 1080];

test('Análise: o cartão das categorias nunca fica esticado além das linhas dele', () => {
  for (const altura of ALTURAS) for (const comparacao of [true, false]) for (let categorias = 1; categorias <= 12; categorias++) for (const maiores of [0, 3, 4]) for (const meses of [1, 3, 9]) for (const comGrupos of [true, false]) {
    const livre = altura - 108, a = arranjoDaAnalise({ altura, livre, comparacao, categorias, meses, maiores, comGrupos }), caso = JSON.stringify({ comGrupos, altura, comparacao, categorias, maiores, meses, a });
    assert.ok(a.quantosMeses >= 1 && a.quantosMeses <= meses, caso);
    if (a.poucas) { assert.equal(a.onde, null, caso); continue; }
    const branco = a.alvo - ((comparacao ? 196 : 156) - (comGrupos ? 0 : 75) + categorias * 104) - (a.onde === 2 ? 64 + maiores * 60 + 24 : 0);
    assert.ok(branco <= 24, caso);
  }
  for (const altura of ALTURAS) assert.equal(arranjoDaAnalise({ altura, livre: altura - 108, comparacao: true, categorias: 1, meses: 3, maiores: 0 }).poucas, true);
  assert.equal(arranjoDaAnalise({ altura: 940, livre: 832, comparacao: true, categorias: 7, meses: 3, maiores: 3 }).poucas, false);
});

test('Análise em 1920×940 com dois gastos num grupo só e seis categorias do mês passado: sem branco embaixo delas', () => {
  const a = arranjoDaAnalise({ altura: 940, livre: 832, comparacao: true, categorias: 6, meses: 2, maiores: 0, comGrupos: false });
  assert.deepEqual([a.poucas, a.alvo <= 121 + 6 * 104 + 24], [false, true], JSON.stringify(a));
});

test('Histórico de um mês vazio: só os meses que cabem embaixo da lista', () => {
  const m = (altura, lancamentos, meses = 6) => mesesEmbaixoDaLista({ livre: altura - 108, lancamentos, meses });
  assert.equal(m(650, 0), 1);
  assert.equal(m(780, 0), 2);
  assert.equal(m(940, 0), 3);
  assert.equal(m(940, 0, 1), 1);
  assert.equal(m(650, 5), 1);
});

test('tabela do Histórico: a largura que sobra é da descrição, e o nome não é cortado', () => {
  const c = (largura, extra = {}) => colunasDaTabela({ largura, fixas: 404, nomes: ['Você', 'Bia'], categorias: ['Mercado', 'Assinaturas'], ...extra });
  assert.equal(c(802).categoria, null); // 1366 px: a categoria vai para a linha de baixo
  assert.ok(c(876).categoria >= 100); // 1440 px
  assert.ok(c(802, { fixas: 300 }).categoria >= 100); // mês fechado, sem ações
  assert.equal(c(876).quem, 104);
  assert.ok(c(876, { nomes: ['Maria Eduarda', 'Você'] }).quem >= 44 + 13 * 8);
  for (const largura of [780, 802, 876, 960, 1100]) { const { quem, categoria } = c(largura); assert.ok(largura - (categoria ? 404 : 344) - quem - (categoria ?? 0) - 48 >= 200, String(largura)); }
});
