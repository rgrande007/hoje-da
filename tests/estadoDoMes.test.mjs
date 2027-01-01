// O estado do mês da Casa: rótulo, ícone e cor sempre juntos, e uma fonte só para todas as telas.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { estadoDoMes } from '../src/casa/estadoDoMes.js';
import { T } from '../src/tokens.js';

const ESTADOS = ['aberto', 'terminado', 'fechado', 'pago'];
const mes = (estado, mais) => ({ estado, inicio: '2027-04-01', fim: '2027-04-30', escolha: null, ...mais });
const e = (estado, hoje = '2027-04-12') => (estado === 'terminado' ? estadoDoMes(mes('aberto'), '2027-05-01') : estadoDoMes(mes(estado), hoje));
const ler = arquivo => fs.readFileSync(new URL(`../src/${arquivo}`, import.meta.url), 'utf8');

const luminancia = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((soma, v, i) => soma + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x); return (claro + 0.05) / (escuro + 0.05); };

test('cada estado do mês tem rótulo, ícone e cor próprios', () => {
  assert.deepEqual(ESTADOS.map(x => e(x).id), ['andamento', 'falta_fechar', 'a_pagar', 'pago']);
  assert.deepEqual(ESTADOS.map(x => e(x).rotulo), ['Em andamento', 'Falta fechar', 'A pagar', 'Pago']);
  assert.deepEqual(ESTADOS.map(x => e(x).icone), ['relogio', 'agenda', 'seta', 'ok']);
  for (const parte of ['fundo', 'borda', 'texto']) assert.equal(new Set(ESTADOS.map(x => e(x).cores[parte])).size, 4, parte);
  const icones = ler('base.jsx').split('export const ICONES = {')[1].split('\n};')[0];
  for (const x of ESTADOS) assert.match(icones, new RegExp(`\\n  ${e(x).icone}: <`), 'o ícone existe');
});

test('aberto é "Em andamento" até o último dia; depois dele, e reaberto, "Falta fechar"', () => {
  assert.deepEqual(['2027-04-30', '2027-05-01'].map(hoje => e('aberto', hoje).rotulo), ['Em andamento', 'Falta fechar']);
  for (const x of ['fechado', 'pago']) assert.deepEqual(e(x, '2027-06-01'), e(x));
  // com uma pessoa só na Casa, não há como fechar
  assert.deepEqual(['2027-04-30', '2027-05-01'].map(hoje => estadoDoMes(mes('aberto'), hoje, true).rotulo), ['Em andamento', 'Terminou']);
  assert.deepEqual(estadoDoMes(mes('pago'), '2027-05-01', true), e('pago'));
  assert.deepEqual(estadoDoMes(mes('aberto', { reaberto_em: '2027-05-04T12:00:00Z', antes_1_centavos: 100, antes_2_centavos: 0 }), '2027-05-05'), e('terminado'));
  // sem `hoje`, um mês que terminou voltaria a parecer em andamento
  for (const n of fs.readdirSync(new URL('../src/casa/', import.meta.url)).filter(n => n.endsWith('.jsx'))) {
    const codigo = ler(`casa/${n}`);
    assert.doesNotMatch(codigo, /<EtiquetaDoMes mes=\{mes\} \/>/, n);
    if (n !== 'TelaLancar.jsx') assert.doesNotMatch(codigo, /estadoDoMes\(mes\)/, n); // ali o mês já está fechado
  }
});

test('encerrado sem acerto: rótulo "Sem acerto", com o ícone e a cor de pago', () => {
  assert.deepEqual(estadoDoMes(mes('pago', { escolha: 'sem_acerto' }), '2027-05-05'), { ...e('pago'), rotulo: 'Sem acerto' });
  assert.deepEqual(estadoDoMes(mes('pago', { escolha: 'dividir' }), '2027-05-05'), e('pago'));
});

test('o texto de cada estado e o cinza do texto comum têm 4,5:1 sobre o fundo do estado', () => {
  for (const x of ESTADOS) for (const cor of [e(x).cores.texto, T.text, T.textSec]) {
    assert.ok(contraste(cor, e(x).cores.fundo) >= 4.5, `${x}, ${cor}: ${contraste(cor, e(x).cores.fundo).toFixed(2)}`);
  }
});

test('as duas pessoas: a letra tem 4,5:1 sobre a cor, e a cor, 3:1 sobre a folha e a outra', () => {
  assert.ok(contraste(T.pessoaATexto, T.pessoaA) >= 4.5 && contraste(T.pessoaBTexto, T.pessoaB) >= 4.5);
  assert.ok(contraste(T.pessoaA, T.card) >= 3 && contraste(T.pessoaB, T.card) >= 3);
  assert.ok(contraste(T.pessoaA, T.pessoaB) >= 2.95, contraste(T.pessoaA, T.pessoaB).toFixed(2)); // 3,0 com uma casa, e há 3 px de branco entre elas
});

// O que, neste código, escolhe cor pelo estado do mês: os tokens do mês, uma comparação com o estado na mesma expressão
// que uma cor, ou uma tabela de cores por estado. A expressão acaba onde começa outro elemento: mostrar um cartão só no
// mês pago é permitido, e as cores dele não dizem o estado.
const COR = /\bT\.|#[0-9a-f]{3,8}\b|\b(?:rgba?|oklch)\(/i;
function coresPeloEstado(codigo) {
  const limpo = codigo.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const achados = limpo.match(/\bT\.mes(?:Andamento|APagar|Pago)\b/g) || [];
  for (const m of limpo.matchAll(/\bestado\s*[!=]==?\s*['"](?:aberto|fechado|pago)['"]|['"](?:aberto|fechado|pago)['"]\s*[!=]==?\s*[\w.?]*\bestado\b/g)) {
    let i = m.index + m[0].length;
    for (let fundo = 0; i < limpo.length; i++) {
      const c = limpo[i];
      if ('([{'.includes(c)) fundo++;
      else if (')]}'.includes(c)) { if (--fundo < 0) break; }
      else if ((fundo === 0 && (c === ';' || c === ',')) || /^<[A-Za-z>]/.test(limpo.slice(i, i + 2))) break;
    }
    const expressao = limpo.slice(m.index, i);
    if (COR.test(expressao)) achados.push(expressao);
  }
  return achados.concat(limpo.match(/\b(?:aberto|fechado|pago)['"]?\s*:\s*(?:T\.|['"](?:#|oklch|rgb))[^,}]*/g) || []);
}

test('nenhuma tela escolhe cor pelo estado do mês', () => {
  for (const ruim of ["cor={mes.estado === 'pago' ? T.greenText : T.text}", "const c = 'fechado' === mes.estado\n  ? '#FFE4D0'\n  : fundo;", 'background: T.mesPago.fundo', '({ aberto: T.marca, pago: T.green })[mes.estado]']) {
    assert.equal(coresPeloEstado(ruim).length > 0, true, ruim);
  }
  for (const bom of ["{mes.estado === 'pago' && <Card style={{ background: T.card }}>x</Card>}", "const pago = mes.estado === 'pago';\nconst cor = T.text;", "// mes.estado === 'pago' usa T.mesPago"]) assert.deepEqual(coresPeloEstado(bom), [], bom);
  const daCasa = fs.readdirSync(new URL('../src/casa/', import.meta.url)).filter(n => /\.jsx?$/.test(n) && n !== 'estadoDoMes.js').map(n => `casa/${n}`);
  for (const arquivo of ['main.jsx', 'base.jsx', 'tokens.js', ...daCasa]) assert.deepEqual(coresPeloEstado(ler(arquivo)), [], arquivo);
});
