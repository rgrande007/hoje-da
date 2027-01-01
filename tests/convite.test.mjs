// O convite da Casa, as abas e os textos de criar a Casa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lerConvite, linkDoConvite, conviteVencido, abasDe } from '../src/dados/recursos.js';
import {
  reais, diaPorExtenso, diaComSemana, periodoDoMes, nomesDaCasa, iniciaisDaCasa, validadeDoConvite, previaDaMeta, previaDoProximoMes,
} from '../src/dados/regrasCasa.js';

const { carregar } = createRequire(import.meta.url)('./extrair.js');
const CODIGO = 'a1'.repeat(32);
const limpo = t => t.replaceAll('\u00a0', ' ');

test('lê o código do link, do texto em volta dele e do código sozinho', () => {
  for (const t of [`https://exemplo.test/#convite=${CODIGO}`, `#convite=${CODIGO}`, CODIGO, `  ${CODIGO}\n`,
    `Entra na Casa: https://exemplo.test/#convite=${CODIGO} (vale 7 dias)`, `https://exemplo.test/#convite=${CODIGO.toUpperCase()}`]) {
    assert.equal(lerConvite(t), CODIGO, t);
  }
});

test('recusa o que não é um código inteiro, e o código em "?"', () => {
  for (const t of [null, undefined, '', 5, '#convite=', `#convite=${CODIGO.slice(1)}`, `#convite=${CODIGO}a`, `#convite=${CODIGO}g`, `${CODIGO}0`,
    `https://exemplo.test/?convite=${CODIGO}`, `https://exemplo.test/#outro=${CODIGO}`, `#convite=${'g'.repeat(64)}`]) {
    assert.equal(lerConvite(t), null, String(t));
  }
});

test('o link volta ao mesmo código, com ou sem barra no fim do endereço', () => {
  for (const origem of ['https://exemplo.test', 'https://exemplo.test/']) {
    assert.equal(linkDoConvite(origem, CODIGO), `https://exemplo.test/#convite=${CODIGO}`);
    assert.equal(lerConvite(linkDoConvite(origem, CODIGO)), CODIGO);
  }
  assert.equal(linkDoConvite('https://exemplo.test', 'curto'), null);
});

test('o convite guardado no aparelho vence em 7 dias', () => {
  const DIA = 864e5, guardado = Date.UTC(2027, 3, 1);
  assert.equal(conviteVencido(guardado, guardado), false);
  assert.equal(conviteVencido(guardado, guardado + 7 * DIA - 1), false);
  assert.equal(conviteVencido(guardado, guardado + 7 * DIA), true);
  assert.equal(conviteVencido(guardado, guardado - DIA), false); // o relógio do aparelho voltou
  for (const ruim of [undefined, null, NaN, 'ontem']) assert.equal(conviteVencido(ruim, guardado), true);
});

test('sem a Casa, as abas são as de hoje; com ela, Casa fica depois de Hoje', () => {
  // De outro contexto do Node: só a cópia em texto compara igual.
  assert.deepEqual(abasDe(false).map(a => [a.id, a.rotulo, a.icone]), [['painel', 'Hoje', 'agenda'], ['historico', 'Histórico', 'relogio'], ['analise', 'Análise', 'grafico']]);
  assert.deepEqual(abasDe(true).map(a => a.rotulo), ['Hoje', 'Casa', 'Histórico', 'Análise']);
  assert.deepEqual(abasDe(true).filter(a => a.id !== 'casa'), abasDe(false));
});

test('dinheiro em centavos vira texto, com o sinal de menos do app', () => {
  assert.deepEqual([0, 1, 98500, 123456789, -1850].map(v => limpo(reais(v))),
    ['R$ 0,00', 'R$ 0,01', 'R$ 985,00', 'R$ 1.234.567,89', '−R$ 18,50']);
  assert.equal(limpo(reais(-0)), 'R$ 0,00');
});

test('datas por extenso', () => {
  assert.equal(diaPorExtenso('2027-05-01'), '1º de maio');
  assert.equal(diaPorExtenso('2028-02-29'), '29 de fevereiro');
  assert.equal(diaComSemana('2027-05-10'), 'segunda, 10 de maio');
  assert.equal(diaComSemana('2027-04-04'), 'domingo, 4 de abril');
  assert.equal(periodoDoMes({ inicio: '2027-04-01', fim: '2027-04-30' }), '1 a 30 de abril');
  assert.equal(periodoDoMes({ inicio: '2027-02-01', fim: '2027-02-28' }), '1 a 28 de fevereiro');
  assert.equal(periodoDoMes({ inicio: '2027-05-01', fim: '2027-06-09' }), '1º de maio a 9 de junho');
  assert.equal(periodoDoMes({ inicio: '2026-12-10', fim: '2027-01-09' }), '10 de dezembro a 9 de janeiro');
});

test('o link vale até o dia, em Brasília', () => {
  assert.equal(validadeDoConvite('2027-04-09T01:30:00Z'), 'O link vale até quinta, 8 de abril.');
});

test('nomes: o primeiro, e o que separa quando são iguais', () => {
  assert.deepEqual(nomesDaCasa(['Pessoa A da Silva', 'Outra de Tal']), ['Pessoa', 'Outra']);
  assert.deepEqual(nomesDaCasa(['Pessoa A', 'Pessoa B']), ['Pessoa A', 'Pessoa B']);
  assert.deepEqual(nomesDaCasa(['pessoa a', 'Pessoa B']), ['pessoa a', 'Pessoa B']);
  assert.deepEqual(nomesDaCasa(['Pessoa']), ['Pessoa']);
  assert.deepEqual(nomesDaCasa(['Pessoa', null]), ['Pessoa', 'a outra pessoa']);
  assert.deepEqual(nomesDaCasa(['Pessoa', '   ']), ['Pessoa', 'a outra pessoa']);
  const longo = nomesDaCasa(['Pneumoultramicroscopico Silva', 'Outra'])[0];
  assert.equal(longo, 'Pneumoultramicrosco…');
  assert.equal([...longo].length, 20);
  // Iguais por inteiro: não há o que separe, e nada é inventado.
  assert.deepEqual(nomesDaCasa(['Pessoa A', 'Pessoa A']), ['Pessoa A', 'Pessoa A']);
});

test('iniciais: uma letra, e duas quando a primeira é a mesma', () => {
  assert.deepEqual(iniciaisDaCasa(['Caio', 'Bia']), ['C', 'B']);
  assert.deepEqual(iniciaisDaCasa(['Beto', 'Bia']), ['Be', 'Bi']);
  assert.deepEqual(iniciaisDaCasa(['Érica', 'Edu']), ['Ér', 'Ed']);
  assert.deepEqual(iniciaisDaCasa(['Pessoa A', 'Pessoa B']), ['PA', 'PB']);
  assert.deepEqual(iniciaisDaCasa(['caio']), ['C']);
  assert.deepEqual(iniciaisDaCasa(['Caio', '']), ['C', '?']);
  assert.deepEqual(iniciaisDaCasa(['B', 'Bia']), ['B', 'Bi']);
  // Quando nem as duas primeiras nem o último nome separam, a primeira letra diferente.
  assert.deepEqual(iniciaisDaCasa(['Ana Silva', 'Ana Souza']), ['Ai', 'Ao']);
  assert.deepEqual(iniciaisDaCasa(['João', 'Joana']), ['Jo', 'Jn']);
  assert.deepEqual(iniciaisDaCasa(['Bob', 'Bobo']), ['B', 'Bo']);
  assert.deepEqual(iniciaisDaCasa(['Ana', 'Ana Lima']), ['An', 'AL']);
  // Nomes iguais, também a menos de acento e maiúscula: 1 e 2, pela ordem.
  assert.deepEqual(iniciaisDaCasa(['Ana', 'Ana']), ['A1', 'A2']);
  assert.deepEqual(iniciaisDaCasa(['José Lima', 'jose  lima']), ['J1', 'J2']);
  assert.deepEqual(iniciaisDaCasa(['', null]), ['?1', '?2']);
});

test('iniciais: nunca iguais, em qualquer par de nomes', () => {
  const nomes = ['Ana', 'ana', 'Aná', 'Ana Silva', 'Ana Souza', 'Ana Maria Silva', 'Anabela', 'João', 'Joana', 'Joãozinho', 'Bob', 'Bobo', 'B', 'Bia', 'É', 'E', 'Ana 1', '', null];
  for (const a of nomes) for (const b of nomes) {
    const [x, y] = iniciaisDaCasa([a, b]);
    assert.notEqual(x.toLowerCase(), y.toLowerCase(), `${a} e ${b}: ${x}`);
    assert.ok(x.length <= 2 && y.length <= 2, `${x} ${y}`);
  }
});

test('a prévia da meta, antes e depois das contas', () => {
  const mes = { inicio: '2027-04-01', fim: '2027-04-30' };
  const p = previaDaMeta({ meta: 600000, mes });
  assert.deepEqual([p.rotulo, p.valor, limpo(p.conta)], ['Dá por dia, antes das contas', 20000, 'R$ 6.000,00 em 30 dias']);
  const q = previaDaMeta({ meta: 600000, reservado: 270000, mes });
  assert.deepEqual([q.rotulo, q.valor, limpo(q.conta)],
    ['Dá por dia, para as compras', 11000, 'R$ 6.000,00 menos R$ 2.700,00 de contas, em 30 dias']);
  const r = previaDaMeta({ meta: 100000, reservado: 100001, mes });
  assert.deepEqual([r.rotulo, r.valor], ['As contas passam da meta em', 1]);
  assert.equal(previaDaMeta({ meta: 100000, reservado: 100000, mes }).valor, 0);
  // as contas de agora dizem quanto passou, como na tela da Casa: uma veio menor que o previsto
  const s = previaDaMeta({ meta: 300000, reservado: 320000, contas: 310000, mes });
  assert.deepEqual([s.rotulo, s.valor], ['As contas passam da meta em', 10000]);
  const u = previaDaMeta({ meta: 300000, reservado: 320000, contas: 290000, mes });
  assert.deepEqual([u.rotulo, u.valor], ['Sobra da meta, depois das contas', 10000]);
  assert.match(u.conta, /Sem cota por dia: as contas previstas passavam da meta\.$/);
  assert.match(previaDaMeta({ meta: 100000, reservado: 100000, mes }).conta, /as contas previstas usam a meta inteira\.$/);
  // vieram maiores e passaram da meta, mesmo com cota prevista
  assert.deepEqual([previaDaMeta({ meta: 300000, reservado: 270000, contas: 301000, mes }).valor, previaDaMeta({ meta: 300000, reservado: 270000, contas: 280000, mes }).valor], [1000, 1000]);
  assert.equal(previaDaMeta({ meta: null, mes }), null);
  assert.equal(previaDaMeta({ meta: 0, mes }), null);
});

test('ao trocar o dia de início, as datas do próximo mês antes de salvar', () => {
  assert.equal(previaDoProximoMes('2027-04-30', 10), 'O próximo mês vai de 1º de maio a 9 de junho.');
  assert.equal(previaDoProximoMes('2027-04-30', 1), 'O próximo mês vai de 1º a 31 de maio.');
  assert.equal(previaDoProximoMes('2027-02-27', 28), 'O próximo mês vai de 28 de fevereiro a 27 de março.');
});
