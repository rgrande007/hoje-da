// Lançar com a Casa ligada: a área sugerida, os textos e "Os dois".
import test from 'node:test';
import assert from 'node:assert/strict';
import { aprenderArea, categoriasAVista, jaSaoDaCasa, lerAprendidas, NO_COMPUTADOR, paraUsarOMeu, porQueNaoMeu, semOItem, semOsDaCasa } from '../src/casa/lancar.js';
import { areaDoFormulario, areaSugerida, textoDaSugestao, textoDaArea, metades, textoDasMetades } from '../src/dados/regrasCasa.js';

const limpo = t => t.replaceAll('\u00a0', ' ');
const area = resto => areaDoFormulario({ categoria: 'mercado', aprendidas: {}, tocada: false, area: 'meu', comCasa: true, ...resto });

test('a categoria sugere a área até a pessoa tocar', () => {
  assert.equal(area(), 'casa');
  assert.equal(area({ categoria: 'transporte', area: 'casa' }), 'meu');
  // Tocou em Meu e trocou para Luz: continua Meu. E o contrário.
  assert.equal(area({ categoria: 'luz', tocada: true, area: 'meu' }), 'meu');
  assert.equal(area({ categoria: 'transporte', tocada: true, area: 'casa' }), 'casa');
});

test('entrada é sempre Meu, e sem a Casa tudo é Meu', () => {
  assert.equal(area({ entrada: true, tocada: true, area: 'casa' }), 'meu');
  assert.equal(area({ comCasa: false, tocada: true, area: 'casa' }), 'meu');
});

test('o que a pessoa ensinou vale mais que a lista; o desconhecido é Meu', () => {
  assert.equal(areaSugerida('mercado', { mercado: 'meu' }), 'meu');
  assert.equal(areaSugerida('lazer', { lazer: 'casa' }), 'casa');
  for (const c of ['mercado', 'aluguel', 'luz', 'agua', 'internet', 'faxina', 'manutencao', 'moradia', 'pets']) assert.equal(areaSugerida(c), 'casa', c);
  for (const c of ['outros', 'saude', 'inventada', undefined, null, 'constructor']) assert.equal(areaSugerida(c), 'meu', String(c));
  // Um valor estragado no aparelho não vira área.
  assert.equal(areaSugerida('mercado', { mercado: 'x' }), 'casa');
  assert.equal(areaSugerida('mercado', null), 'casa');
});

test('a frase da sugestão concorda com o nome da categoria', () => {
  const s = (categoria, rotulo, a) => textoDaSugestao({ categoria, rotulo, area: a });
  assert.equal(s('mercado', 'Mercado', 'casa'), 'Mercado costuma ser da Casa');
  assert.equal(s('pets', 'Pets', 'casa'), 'Pets costumam ser da Casa');
  assert.equal(s('assinaturas', 'Assinaturas', 'meu'), 'Assinaturas costumam ser suas');
  assert.equal(s('transporte', 'Transporte', 'meu'), 'Transporte costuma ser seu');
  assert.equal(s('saude', 'Saúde', 'meu'), 'Saúde costuma ser sua');
  // "Outros costumam ser seus" não ajuda a decidir.
  assert.equal(s('outros', 'Outros', 'meu'), null);
});

test('quem vê e de onde sai', () => {
  assert.equal(textoDaArea({ area: 'casa', outro: 'Pessoa B' }), 'Pessoa B também vê. Não sai da sua cota.');
  assert.equal(textoDaArea({ area: 'casa', outro: null }), 'Por enquanto, só você vê. Não sai da sua cota.');
  assert.equal(textoDaArea({ area: 'casa', outro: 'a outra pessoa' }), 'A outra pessoa também vê. Não sai da sua cota.');
  assert.equal(textoDaArea({ area: 'meu', outro: 'Pessoa B' }), 'Só você vê. Sai da sua cota de hoje.');
  assert.equal(textoDaArea({ area: 'meu', outro: 'Pessoa B', outroDia: true }), 'Só você vê.');
});

test('"Os dois": as metades somam o valor, e o centavo é de quem lança', () => {
  assert.deepEqual(metades(4800), { meu: 2400, outro: 2400 });
  assert.deepEqual(metades(4801), { meu: 2401, outro: 2400 });
  assert.deepEqual(metades(2), { meu: 1, outro: 1 });
  // Um centavo não se divide: um lado ficaria sem valor.
  assert.equal(metades(1), null);
  assert.equal(metades(0), null);
  for (let v = 2; v < 400; v++) { const m = metades(v); assert.equal(m.meu + m.outro, v); assert.ok(m.meu - m.outro >= 0 && m.meu - m.outro <= 1); }
  assert.equal(limpo(textoDasMetades(4800)), 'R$ 24,00 cada um');
  assert.equal(limpo(textoDasMetades(4801)), 'R$ 24,01 e R$ 24,00');
  assert.equal(textoDasMetades(1), null);
});

// ─── O formulário e as cópias (src/casa/lancar.js) ──────────────────────────
const EU = '00000000-0000-4000-8000-00000000000a', OUTRA = '00000000-0000-4000-8000-00000000000b';
const id = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('a categoria escolhida fica sempre à vista, antes e depois de "Ver todas"', () => {
  const ids = ['a', 'b', 'c', 'd'], primeiras = ['a', 'b'];
  assert.deepEqual(categoriasAVista({ todas: false, ids, primeiras, escolhida: 'b' }), ['a', 'b']);
  assert.deepEqual(categoriasAVista({ todas: false, ids, primeiras, escolhida: 'd' }), ['a', 'd']);
  assert.deepEqual(categoriasAVista({ todas: true, ids, primeiras, escolhida: 'd' }), ids);
  assert.equal(NO_COMPUTADOR.length, 11);
});

test('o Meu bloqueado oferece começar o ciclo só quando é isso que falta', () => {
  const botao = resto => paraUsarOMeu({ item: null, uid: EU, ciclo: null, ...resto });
  assert.equal(botao(), 'Começar meu ciclo');
  assert.equal(botao({ ciclo: 'terminou' }), 'Começar o próximo ciclo');
  assert.equal(botao({ ciclo: 'aberto' }), null);
  assert.equal(botao({ item: { lado: 'meu' } }), null);
  assert.equal(botao({ item: { lado: 'casa', pago_por: EU } }), 'Começar meu ciclo');
  assert.equal(botao({ item: { lado: 'casa', pago_por: OUTRA } }), null); // com ciclo ou sem, este gasto não vai para o Meu
  assert.equal(botao({ item: { lado: 'casa', pago_por: EU, ocorrencia_id: id(1) } }), null);
  assert.equal(botao({ item: { lado: 'casa', pago_por: EU }, ciclo: 'terminou' }), null); // editar não depende do ciclo terminado
});

test('o Meu desativado sempre diz por quê', () => {
  const porque = resto => porQueNaoMeu({ item: null, uid: EU, ciclo: 'aberto', ...resto });
  assert.equal(porque(), null);
  assert.match(porque({ ciclo: null }), /comece um ciclo antes/);
  assert.match(porque({ ciclo: 'terminou' }), /ciclo terminou/);
  const daCasa = { lado: 'casa', pago_por: EU };
  assert.equal(porque({ item: daCasa }), null);
  assert.match(porque({ item: { ...daCasa, pago_por: OUTRA } }), /Só quem pagou/);
  assert.match(porque({ item: { ...daCasa, ocorrencia_id: id(1) } }), /conta que se repete/);
  assert.equal(porque({ item: { lado: 'meu' }, ciclo: null }), null); // o que já é do Meu continua editável
});

test('a área aprendida sobrevive a um armazenamento quebrado', () => {
  const mapa = new Map(), arm = { getItem: k => mapa.get(k) ?? null, setItem: (k, v) => { mapa.set(k, v); } };
  aprenderArea(arm, 'k', 'mercado', 'meu');
  aprenderArea(arm, 'k', 'luz', 'casa');
  assert.deepEqual(lerAprendidas(arm, 'k'), { mercado: 'meu', luz: 'casa' });
  for (const ruim of ['{', '[1]', 'null', '3']) { mapa.set('k', ruim); assert.deepEqual(lerAprendidas(arm, 'k'), {}, ruim); }
  aprenderArea({ getItem: () => null, setItem() { throw new Error('cheio'); } }, 'k', 'luz', 'casa');
});

test('recuperar uma cópia: o que já foi para a Casa fica de fora, também o dos ciclos anteriores; sem resposta, nada entra', async () => {
  const t = n => ({ id: id(n), tipo: 'gasto', valor: n });
  const copia = { transacoes: [t(1), t(2)], ciclosAnteriores: [{ id: id(90), transacoes: [t(3), t(4)] }] };
  const perguntas = [];
  const r = await semOsDaCasa(copia, { perguntar: async ids => { perguntas.push(ids); return [id(1), id(3).toUpperCase(), id(4)]; } });
  assert.equal(r.ficaram, 3);
  assert.deepEqual([r.estado.transacoes.map(x => x.id), r.estado.ciclosAnteriores[0].transacoes], [[id(2)], []]);
  assert.deepEqual(perguntas, [[id(1), id(2), id(3), id(4)]]);
  assert.equal(copia.transacoes.length, 2); // a cópia da pessoa não muda

  for (const resposta of [null, { situacao: 'sem_rede' }, { situacao: 'erro' }]) assert.ok((await semOsDaCasa(copia, { perguntar: async () => resposta })).falhou);
  assert.deepEqual(await semOsDaCasa(copia, { perguntar: async () => ({ situacao: 'erro', erro: { code: 'PGRST202' }, definitivo: true }) }), { estado: copia, ficaram: 0 }); // o banco ainda sem a Casa
  // um id antigo só vira uuid depois de preparado: é por esse que a Casa o conhece
  const antiga = { transacoes: [{ id: 'tx-1' }, { id: 'tx-2' }] };
  const preparar = e => ({ ...e, transacoes: e.transacoes.map((x, i) => ({ ...x, id: id(50 + i) })) });
  const limpa = await semOsDaCasa(antiga, { preparar, perguntar: async () => [id(50)] });
  assert.deepEqual([limpa.ficaram, limpa.estado.transacoes], [1, [{ id: 'tx-2' }]]);
  let perguntou = false;
  assert.deepEqual(await semOsDaCasa({ transacoes: [] }, { perguntar: async () => { perguntou = true; } }), { estado: { transacoes: [] }, ficaram: 0 });
  assert.equal(perguntou, false);
});

test('o que já é da Casa sai do Pessoal', () => {
  const estado = { transacoes: [{ id: id(1) }, { id: id(2) }, { id: id(3) }] };
  const retrato = { lancamentos: [{ id: id(1) }, { id: id(3) }], resolver: [{ id: id(2) }] };
  assert.deepEqual(jaSaoDaCasa(estado, retrato), [id(1), id(2), id(3)]);
  assert.deepEqual(jaSaoDaCasa(estado, null), []);
  const sem = semOItem(id(1))(estado);
  assert.equal(sem.transacoes.length, 2);
  assert.equal(semOItem(id(1))(sem), sem);
});
