// O que a tela da Casa mostra de um mês, e o arranjo dos cartões no computador.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acharPessoa, arranjoDaCasa, avisosDaCasa, contaInteira, LINHA, LINHA_ALTA, linhasDeHoje, maioresCategorias, maisNovosAntes, mesNaTela, quandoFoi, queFicaNoLugar, vemNoRetrato, visaoDoMesDaCasa, vizinhos,
} from '../src/casa/mesDaCasa.js';
import { contaDaCasa, instanteDoDia, textosDeHoje } from '../src/dados/regrasCasa.js';

const A = 'pessoa-a', B = 'pessoa-b';
const membro = (pessoa, posicao, resto) => ({ pessoa, posicao, nome: `Nome${posicao}`, entrou_em: '2027-01-01T12:00:00Z', saiu_em: null, ...resto });
const DUAS = [membro(A, 1), membro(B, 2)];
const mes = (id, inicio, fim, resto) => ({ id, inicio, fim, meta_centavos: 600000, estado: 'aberto', pessoa_1: null, pessoa_2: null, versao: 1, ...resto });
const fechado = { estado: 'fechado', pessoa_1: A, pessoa_2: B, pago_1_centavos: 201000, pago_2_centavos: 385000, fechado_por: B, fechado_em: '2027-05-01T12:00:00Z', pagar_ate: '2027-05-10' };
const MARCO = mes('marco', '2027-03-01', '2027-03-31', { ...fechado, estado: 'pago' }), ABRIL = mes('abril', '2027-04-01', '2027-04-30'), MAIO = mes('maio', '2027-05-01', '2027-05-31');
const gasto = (id, valor, dia, resto) => ({ id, mes_id: 'abril', valor_centavos: valor, categoria: 'mercado', descricao: '', data: instanteDoDia(dia), dia, pago_por: A, criado_por: A, origem: 'tela', ocorrencia_id: null, ...resto });
const limpo = v => JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' '));
const ver = resto => visaoDoMesDaCasa({ mes: ABRIL, membros: DUAS, eu: A, hoje: '2027-04-12', listas: { lancamentos: [], ocorrencias: [] }, transferencias: [], ...resto });

test('meses: o da tela, os vizinhos e os que vêm no retrato', () => {
  const meses = [MAIO, MARCO, ABRIL];
  assert.equal(mesNaTela(meses, null, '2027-04-12').id, 'abril');
  assert.equal(mesNaTela(meses, 'sumiu', '2027-04-12').id, 'abril');
  assert.equal(mesNaTela(meses, 'marco', '2027-04-12').id, 'marco');
  assert.equal(mesNaTela(meses, null, '2027-07-01').id, 'maio'); // o de julho ainda não chegou
  assert.equal(mesNaTela([], null, '2027-07-01'), null);
  assert.deepEqual(Object.values(vizinhos(meses, 'abril')).map(m => m.id), ['marco', 'maio']);
  assert.deepEqual(vizinhos(meses, 'maio').proximo, null);
  assert.deepEqual(vizinhos(meses, 'nada'), { anterior: null, proximo: null });
  const velho = mes('fev', '2027-02-01', '2027-02-28', { estado: 'pago' });
  const provisorio = mes('aguardando-2027-06-01', '2027-06-01', '2027-06-30', { aguardando: true });
  assert.deepEqual([velho, MARCO].map(m => vemNoRetrato([velho, ...meses, provisorio], m)), [false, true]);
  assert.equal(vemNoRetrato([velho, ...meses], { ...velho, estado: 'aberto' }), true);
});

test('o mês visto pelos dois lados: a frase e a seta concordam', () => {
  const listas = { lancamentos: [gasto(1, 63000, '2027-04-02'), gasto(2, 260000, '2027-04-05', { pago_por: B })], ocorrencias: [] };
  const deA = limpo(ver({ listas })), deB = limpo(ver({ listas, eu: B }));
  assert.deepEqual([deA.frase, deA.quem], [{ antes: 'Se fechasse hoje, você passa', valor: 98500, depois: 'para Nome2' }, 1]);
  assert.deepEqual([deB.frase, deB.quem], [{ antes: 'Se fechasse hoje, Nome1 passa', valor: 98500, depois: 'para você' }, 1]);
  assert.equal(ver({ listas, hoje: '2027-05-02' }).frase.antes, 'Se fechar agora, você passa');
  assert.equal(ver().quem, null);
  assert.match(ver({ membros: [DUAS[0]] }).frase.antes, /O acerto aparece aqui/);
});

test('mês fechado: as somas guardadas bastam, mesmo sem as listas; pago, a seta fica', () => {
  const abril = { ...ABRIL, ...fechado };
  const semListas = ver({ mes: abril, listas: null, hoje: '2027-05-03' });
  assert.deepEqual([semListas.conta.total, semListas.frase.valor, semListas.quem], [586000, 92000, 1]);
  const pago = ver({ mes: { ...abril, estado: 'pago' }, listas: null, transferencias: [{ mes_id: 'abril', de: A, valor_centavos: 92000 }] });
  assert.deepEqual([pago.frase.valor, pago.quem, pago.falta], [92000, 1, 0]);
  const sem = ver({ mes: { ...abril, estado: 'pago', escolha: 'sem_acerto' }, listas: null });
  assert.deepEqual([sem.frase.antes, sem.quem], ['Encerrado sem acerto', null]);
});

test('sem saber quem é quem, só o total: nunca um acerto errado', () => {
  const estranho = ver({ listas: { lancamentos: [gasto(1, 5000, '2027-04-02', { pago_por: 'saiu' })], ocorrencias: [] } });
  assert.deepEqual([estranho.conta.total, estranho.frase, estranho.quem], [5000, null, null]);
  assert.equal(ver({ mes: { ...ABRIL, ...fechado }, eu: 'terceira', listas: null }).frase, null);
});

test('como chegamos aqui: as linhas somam sempre o "Hoje ainda dá"', () => {
  let s = 7;
  const sorteio = (min, max) => { s = (s * 48271) % 2147483647; return min + (s % (max - min + 1)); };
  for (let i = 0; i < 400; i++) {
    const hoje = `2027-04-${String(sorteio(1, 30)).padStart(2, '0')}`;
    const conta = contaDaCasa({ mes: { ...ABRIL, meta_centavos: sorteio(1, 900000), pessoa_1: A, pessoa_2: B }, hoje,
      ocorrencias: sorteio(0, 1) ? [{ id: 'o', previsto_centavos: sorteio(1, 500000) }] : [], lancamentos: [gasto(1, sorteio(1, 90000), hoje), gasto(2, sorteio(1, 90000), '2027-04-01')] });
    const textos = textosDeHoje({ conta, mes: ABRIL, hoje });
    const linhas = linhasDeHoje(conta, textos.margem !== null);
    assert.equal(linhas.reduce((t, l) => t + l.valor, 0) + (textos.margem ?? 0), conta.hojeDa);
    assert.ok(linhas.every(l => !Object.is(l.valor, -0)));
  }
  assert.deepEqual(linhasDeHoje({ hojeDa: null }), []);
});

test('lista: o mais novo em cima, e quando foi', () => {
  const as = (dia, hora) => `${dia}T${hora}:00-03:00`;
  const lista = [gasto('cedo', 1, '2027-04-12', { data: as('2027-04-12', '09:10') }), gasto('velho', 1, '2027-04-10'), gasto('tarde', 1, '2027-04-12', { data: as('2027-04-12', '19:40') })];
  assert.deepEqual(maisNovosAntes(lista).map(l => l.id), ['tarde', 'cedo', 'velho']);
  const q = (dia, hora, resto) => quandoFoi({ data: as(dia, hora), dia, ...resto }, '2027-04-12');
  assert.deepEqual([q('2027-04-12', '10:15'), q('2027-04-12', '12:00'), q('2027-04-11', '13:20'), q('2027-04-10', '10:15'), q('2027-03-28', '10:15')],
    ['hoje, 10:15', 'hoje', 'ontem, 13:20', 'dia 10', '28 de março']);
  assert.equal(q('2027-04-12', '03:00', { origem: 'conta_fixa' }), 'hoje');
  assert.equal(quandoFoi({ data: '2027-04-13T01:30:00Z' }, '2027-04-12'), 'hoje, 22:30'); // à espera de envio, sem o dia do banco
});

test('para onde foi: as maiores, e o resto numa linha só, com o mesmo total', () => {
  const l = (categoria, valor_centavos) => ({ categoria, valor_centavos });
  assert.deepEqual(maioresCategorias([l('a', 5), l('b', 9), l('a', 6)]), [{ id: 'a', valor: 11 }, { id: 'b', valor: 9 }]);
  assert.deepEqual(maioresCategorias(['a', 'b', 'c', 'd', 'e'].map((c, i) => l(c, 10 - i))), [{ id: 'a', valor: 10 }, { id: 'b', valor: 9 }, { id: 'c', valor: 8 }, { id: null, valor: 13 }]);
});

test('quem pagou: também quem já saiu, ou não veio', () => {
  const pessoas = [{ ...DUAS[0], curto: 'Nome1', inicial: 'N', eu: true }], membros = [DUAS[0], membro('foi', 2, { nome: 'Beto Lima', saiu_em: '2027-02-01T00:00:00Z' })];
  const achar = id => acharPessoa(id, { pessoas, membros, eu: A });
  assert.equal(achar(A).eu, true);
  assert.deepEqual([achar('foi').curto, achar('foi').inicial], ['Beto', 'B']);
  assert.equal(achar('x').curto, 'Outra pessoa');
});

test('avisos: na ordem, sem repetir o mês que está na tela', () => {
  const abril = { ...ABRIL, ...fechado };
  const retrato = { membros: DUAS, meses: [MARCO, abril, MAIO], transferencias: [], resolver: [{ id: 'r', valor_centavos: 3800, categoria: 'saude', descricao: 'Farmácia', data: instanteDoDia('2027-03-30'), criado_por: A, pago_por: A }] };
  const pedir = resto => avisosDaCasa({ retrato, hoje: '2027-05-03', eu: A, rotuloDe: () => 'Saúde', ...resto });
  const recusado = { id: 'q', valor: 100, categoria: 'saude', data: instanteDoDia('2027-05-20'), recusado: 'data_futura' };
  assert.deepEqual(pedir({ recusados: [recusado], conectado: false, pendentes: 1 }).map(a => a.tipo), ['recusado', 'resolver', 'envio', 'fechou']);
  assert.deepEqual(pedir().map(a => a.titulo), ['Um gasto de março ficou de fora', 'Nome2 fechou abril']);
  assert.deepEqual(pedir({ mesId: 'abril' }).map(a => a.tipo), ['resolver']);
  assert.deepEqual(pedir({ adiados: ['abril:1'] }).map(a => a.tipo), ['resolver']);
  assert.deepEqual(pedir({ eu: B }).map(a => a.tipo), ['resolver']); // quem fechou não é avisado
  assert.ok(!pedir({ pendentes: 2 }).some(a => a.tipo === 'envio')); // enviando agora
  assert.ok(pedir({ pendentes: 2, falhou: true }).some(a => a.tipo === 'envio'));
  const aberto = { ...retrato, resolver: [], meses: [mes('fev', '2027-02-01', '2027-02-28'), ABRIL, MAIO] };
  assert.deepEqual(avisosDaCasa({ retrato: aberto, hoje: '2027-05-03', eu: A, rotuloDe: () => '' }).map(a => a.id), ['fev']); // um por vez, o mais antigo
  assert.deepEqual(avisosDaCasa({ retrato: { ...aberto, membros: [DUAS[0]] }, hoje: '2027-05-03', eu: A, rotuloDe: () => '' }), []);
});

test('computador: cada cartão aparece uma vez, no lugar dele, e nenhuma linha passa do limite', () => {
  for (const lista of [0, 1, 2, 3, 4, 6, 8, 12, 40]) for (const contas of [0, 2, 6]) for (const temContas of [false, true]) for (const chao of [480, 668, 748, 828, 968]) for (const colunasMax of [2, 3]) {
    const onde = Math.min(4, lista);
    const r = arranjoDaCasa({ alturas: { folha: 400, meta: 336, contas: temContas ? 140 : 0, listaVazia: 128 }, linhas: { folha: 2, lista, contas: temContas ? contas : 0, onde }, chao, colunasMax });
    const ids = r.colunas.flat();
    assert.deepEqual([...ids].sort(), ['folha', 'meta', 'lista', ...(temContas ? ['contas'] : []), ...(onde ? ['onde'] : [])].sort());
    assert.ok(r.colunas.length <= colunasMax && r.colunas[0][0] === 'folha' && r.colunas[1][0] === 'meta' && (r.colunas.at(-1).at(-1) === 'lista' || r.colunas[2]?.[0] === 'contas' && r.colunas[1].at(-1) === 'lista'));
    const limite = colunasMax === 3 && chao >= 748 ? LINHA_ALTA : LINHA;
    assert.ok(r.ultimos >= Math.min(lista, 4) && r.ultimos <= lista);
    for (const [id, altura] of Object.entries(r.alturaDaLinha)) assert.ok(altura >= limite[id][0] && altura <= limite[id][1]);
  }
});

test('computador: com pouco, duas colunas; com um mês cheio, três que terminam juntas', () => {
  const com = (lista, contas = 0) => arranjoDaCasa({ alturas: { folha: 400, meta: 336, contas: contas && 140, listaVazia: 128 }, linhas: { folha: 2, lista, contas, onde: Math.min(4, lista) }, chao: 668 });
  assert.deepEqual([0, 1, 3].map(n => com(n).colunas.length), [2, 2, 2]);
  assert.equal(com(12, 4).colunas.length, 3);
  assert.ok(com(12, 4).cheias.every(Boolean));
  assert.deepEqual(com(1, 3).colunas.map(c => c.filter(id => id !== 'onde')), [['folha'], ['meta', 'lista'], ['contas']]); // começo do mês: tudo à vista
});

test('monitor alto: com lugar, a lista inteira aparece e as colunas continuam terminando juntas', () => {
  const alto = (lista, resto) => arranjoDaCasa({ alturas: { folha: 413, meta: 317, contas: 128, listaVazia: 136 }, linhas: { folha: 2, lista, contas: 2, onde: 4 }, chao: 828, arco: 72, ...resto });
  const r = alto(7);
  assert.equal(r.ultimos, 7);
  assert.ok(r.cheias.every(Boolean) && r.alvo >= 780 && r.alvo <= 828);
  assert.ok(alto(43).ultimos >= 8); // nunca quatro com lugar sobrando embaixo
  assert.equal(alto(7, { chao: 668 }).ultimos, 4); // em 1440×780 continua como era
  assert.equal(alto(7, { chao: 668 }).arco, 0);
  assert.equal(alto(7, { arco: 0 }).arco, 0); // sem meta não há desenho para crescer
});

test('monitor alto: com muitos lançamentos, sete ou mais à vista e as colunas até perto do pé', () => {
  for (const [folha, meta, arco] of [[435, 317, 72], [485, 399, 0]]) for (const contas of [0, 1, 2, 3, 5]) for (const lista of [8, 12, 43]) {
    const r = arranjoDaCasa({ alturas: { folha, meta, contas: contas && 148, listaVazia: 136 }, linhas: { folha: 2, lista, contas, contasMin: contas && contas - 1, onde: 4 }, chao: 828, arco });
    const caso = JSON.stringify({ folha, contas, lista, r });
    assert.ok(r.ultimos >= 7 && r.colunas.length === 3 && r.alvo <= 828, caso);
    assert.ok(r.alvo >= 740 || r.ultimos === lista, caso); // só termina antes quando a lista inteira já está à vista
    assert.ok(r.onde >= 3 && r.contas >= contas - 1, caso);
    assert.deepEqual(r.cheias.map((c, i) => c || (i === 0 && r.colunas[0].length === 1) || r.contas <= 2), [true, true, true], caso); // só a folha, sozinha, termina antes
  }
  const baixa = arranjoDaCasa({ alturas: { folha: 485, meta: 399, contas: 148, listaVazia: 136 }, linhas: { folha: 2, lista: 43, contas: 5, contasMin: 4, onde: 4 }, chao: 668 });
  assert.deepEqual([baixa.contas, baixa.onde], [5, 4]);
});

test('com parceladas, as contas ficam à vista: "Para onde foi" sai quando empurraria a tela para baixo', () => {
  const com = (chao, avisos, parceladas, resto) => arranjoDaCasa({ alturas: { folha: 565, meta: 317, contas: 224 + parceladas * 116, listaVazia: 136 }, linhas: { folha: 2, lista: 16, contas: 4, contasMin: 3, onde: 4 }, chao, avisos, arco: 72, ondeOpcional: true, ...resto });
  for (const [chao, avisos] of [[788, 0], [676, 112], [656, 0], [544, 112]]) for (const parceladas of [1, 2]) {
    const r = com(chao, avisos, parceladas), caso = JSON.stringify({ chao, parceladas, r });
    assert.ok(r.alvo <= Math.max(chao, 740), caso); // a folha sozinha já pede uns 650
    assert.ok(r.colunas.length === 3 && r.ultimos >= 4, caso);
    assert.equal(r.colunas.flat().includes('onde'), r.onde > 0, caso);
  }
  assert.ok(com(968, 0, 2).onde >= 3); // com lugar, continua
  assert.ok(com(676, 112, 2, { ondeOpcional: false }).onde >= 3); // sem parceladas, como era
});

test('monitor alto com o aviso "Maio terminou": mais do que quatro lançamentos, e as colunas até perto do pé', () => {
  const com = (contas, lista, resto) => arranjoDaCasa({ alturas: { folha: 565, meta: 317, contas: contas && 128, listaVazia: 136 }, linhas: { folha: 2, lista, contas, contasMin: contas, onde: 4 }, chao: 716, avisos: 112, arco: 72, ...resto });
  for (const contas of [0, 1, 2, 4]) {
    const r = com(contas, 15);
    assert.ok(r.ultimos >= 6 && r.alvo >= 700 && r.alvo <= 716 + 20, JSON.stringify(r));
  }
  assert.ok(com(1, 3).ultimos === 3);
  assert.equal(com(1, 15, { avisos: 0 }).ultimos, 4); // uma janela baixa de verdade continua como era
  assert.equal(com(1, 15, { chao: 560, avisos: 268 }).ultimos, 4); // três avisos: não sobra lugar
});

test('chegou um lançamento: lendo a lista, a linha fica; no alto da tela, o cartão', () => {
  const caixa = (id, topo, fim) => ({ id, topo, fim });
  const linhas = [1, 2, 3].map(n => caixa(`linha:${n}`, -130 + n * 60, -70 + n * 60)); // a 1ª já passou, a 2ª aparece pela metade
  const lendo = { cartoes: [caixa('folha', -500, -100), caixa('lista', -200, 400), caixa('contas', -40, 300)], linhas };
  assert.equal(queFicaNoLugar(lendo, ['linha:1', 'linha:2', 'linha:3', 'lista', 'contas']).id, 'linha:2');
  assert.equal(queFicaNoLugar(lendo, ['linha:1', 'linha:3', 'lista', 'contas']).id, 'linha:3'); // a 2ª foi apagada
  const noAlto = { cartoes: [caixa('folha', -20, 500), caixa('lista', 520, 900)], linhas: [caixa('linha:1', 580, 640)] };
  assert.equal(queFicaNoLugar(noAlto, ['folha', 'lista', 'linha:1']).id, 'folha');
  assert.equal(queFicaNoLugar({ cartoes: [], linhas: [] }, []), null);
});

test('sem cota por dia, as linhas de "Como chegamos aqui" somam o que resta no mês', () => {
  const conta = { hojeDa: 17000, livre: -10000, cota: 0, margem: 20000, comprasHoje: 3000 };
  assert.deepEqual(linhasDeHoje(conta).map(l => [l.id, l.valor]), [['resto', 20000], ['compras', -3000]]);
  assert.equal(linhasDeHoje({ ...conta, hojeDa: -8000, margem: -5000 })[0].rotulo, 'O que já tinha passado da meta');
});

test('a conta inteira: da meta ao "Hoje ainda dá", e cada linha diz o que dá para mudar', () => {
  const mes = { ...ABRIL, meta_centavos: 900000, pessoa_1: A, pessoa_2: B }, contas = [{ id: 'o', previsto_centavos: 300000 }];
  const em = (hoje, lancamentos = [], ocorrencias = contas) => { const conta = contaDaCasa({ mes, hoje, ocorrencias, lancamentos }); return { conta, ...contaInteira({ conta, mes }) }; };
  const linhas = l => l.map(x => [x.id, x.rotulo, x.valor, x.acao ?? null]);
  const primeiro = em('2027-04-01');
  assert.deepEqual(linhas(primeiro.porDia), [['meta', 'Meta de abril', 900000, 'Mudar a meta'], ['contas', 'Contas e parcelas do mês', -300000, 'Ver e mudar as contas'],
    ['livre', 'Fica para as compras', 600000, null], ['cota', 'Por dia, em 30 dias', 20000, null]]);
  // No primeiro dia não há "dias anteriores", e sem compra não há o que abrir.
  assert.deepEqual(linhas(primeiro.hoje), [['cota', 'Cota de hoje da casa', 20000, null], ['compras', 'Compras de hoje', 0, null]]);
  const segundo = em('2027-04-02', [gasto(1, 5000, '2027-04-02')]);
  assert.deepEqual(linhas(segundo.hoje), [['margem', 'Margem dos dias anteriores', 20000, null], ['cota', 'Cota de hoje da casa', 20000, null], ['compras', 'Compras de hoje', -5000, 'Ver os lançamentos']]);
  assert.deepEqual([segundo.hoje[0].apoio, em('2027-04-12').hoje[0].apoio], ['A cota de ontem, menos as compras até ontem', 'As cotas de 11 dias, menos as compras até ontem']);
  const acima = em('2027-04-12', [], [{ id: 'o', previsto_centavos: 950000 }]);
  assert.deepEqual(linhas(acima.porDia).slice(2), [['acima', 'As contas passam da meta', -50000, null]]);
  for (const r of [primeiro, segundo, em('2027-04-12'), acima]) {
    assert.equal(r.hoje.reduce((s, l) => s + l.valor, 0), r.conta.hojeDa);
    assert.equal(r.porDia[0].valor + r.porDia[1].valor, r.conta.livre);
  }
  assert.deepEqual(linhas(em('2027-04-01', [], []).porDia)[1], ['contas', 'Contas e parcelas do mês', 0, 'Ver as contas']);
  assert.equal(contaInteira({ conta: { hojeDa: null }, mes }), null);
});

// Revisão de uso (jan/2027): a Casa criada no dia 20 abria com "Hoje ainda dá R$ 1.935,48" e "R$ 1.838,71 vieram dos dias anteriores",
// de dias em que ela não existia. O mês em que a Casa começa só conta os dias desde o começo.
test('Casa que começa no meio do mês: os dias de antes não viram dinheiro do primeiro dia', () => {
  const JANEIRO = mes('jan', '2027-01-01', '2027-01-31', { meta_centavos: 300000, pessoa_1: A, pessoa_2: B });
  const g = (valor, dia) => gasto(`g${dia}`, valor, dia, { mes_id: 'jan' });
  const conta = (hoje, lancamentos = [], desde = '2027-01-20') => contaDaCasa({ mes: JANEIRO, hoje, desde, ocorrencias: [], lancamentos });
  const de = c => [c.cota, c.hojeDa, c.margem, c.dia, c.contados];
  assert.deepEqual(de(conta('2027-01-20')), [9677, 9677, 0, 20, 1]); // o primeiro dia da Casa: só a cota dele
  assert.deepEqual(de(conta('2027-01-21')), [9677, 19355, 9678, 21, 2]); // ontem sobrou inteiro
  assert.deepEqual(de(conta('2027-01-20', [g(4500, '2027-01-20')])), [9677, 5177, 0, 20, 1]);
  assert.deepEqual(de(conta('2027-01-31')), [9677, 116129, 106452, 31, 12]); // até o fim do mês, 12 cotas
  // Compra anotada com data de antes do começo: a contagem passa a começar no dia dela, e ela desconta da cota daqueles dias
  assert.deepEqual(de(conta('2027-01-20', [g(4500, '2027-01-10')])), [9677, 101952, 92275, 20, 11]);
  // Sem a data, com a Casa mais antiga que o mês ou criada no primeiro dia dele: o mês inteiro, como sempre
  for (const desde of [null, '2026-11-03', '2027-01-01']) assert.deepEqual(de(conta('2027-01-20', [], desde)), [9677, 193548, 183871, 20, 20], String(desde));
  assert.deepEqual(de(conta('2027-01-20', [], '2027-02-04')), [9677, 193548, 183871, 20, 20]); // criada depois deste mês: não é o mês de estreia
  // Na tela: vem da data de criação da Casa, no horário de Brasília, e a conta inteira fala dos dias contados
  const listas = { lancamentos: [], ocorrencias: [] }, base = { mes: { ...JANEIRO, pessoa_1: null, pessoa_2: null }, membros: DUAS, eu: A, listas, transferencias: [] };
  const nova = visaoDoMesDaCasa({ ...base, hoje: '2027-01-20', casa: { criado_em: '2027-01-20T15:00:00Z' } });
  assert.deepEqual([nova.conta.hojeDa, nova.conta.margem, textosDeHoje({ conta: nova.conta, mes: JANEIRO, hoje: '2027-01-20' }).margem], [9677, 0, null]);
  assert.equal(visaoDoMesDaCasa({ ...base, hoje: '2027-01-20', casa: { criado_em: '2027-01-20T01:30:00Z' } }).conta.contados, 2); // 19/1 às 22h30 em Brasília
  assert.equal(visaoDoMesDaCasa({ ...base, hoje: '2027-01-20' }).conta.hojeDa, 193548); // sem a Casa (retrato antigo): como antes
  const depois = visaoDoMesDaCasa({ ...base, hoje: '2027-01-22', casa: { criado_em: '2027-01-20T15:00:00Z' } });
  assert.equal(contaInteira({ conta: depois.conta, mes: JANEIRO }).hoje.find(l => l.id === 'margem').apoio, 'As cotas de 2 dias, menos as compras até ontem');
});
