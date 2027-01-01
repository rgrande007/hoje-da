// A tela da Casa: o estado do dia, o "Hoje ainda dá", a frase do acerto e o arco da meta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  acertoDoMes, contaDaCasa, estadoDoDiaDaCasa, textosDeHoje, fraseDoAcerto, arcoDaMeta, textosDaMeta, pessoasDoMes, acertoDaCasa,
  avisoDoMesTerminado, instanteDoDia,
} from '../src/dados/regrasCasa.js';
import { CASOS_DO_ACERTO } from './casos-casa.mjs';

const { carregar } = createRequire(import.meta.url)('./extrair.js');
const limpo = v => JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' '));
const A = 'pessoa-a', B = 'pessoa-b';
const abril = { id: 'abril', inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: 600000, estado: 'aberto', pessoa_1: A, pessoa_2: B };
const membro = (pessoa, posicao, resto) => ({ pessoa, posicao, nome: `Pessoa ${posicao}`, entrou_em: '2027-01-01T12:00:00Z', saiu_em: null, ...resto });
const DUAS = [membro(A, 1), membro(B, 2)];
const gasto = (valor, dia, resto) => ({ valor_centavos: valor, data: instanteDoDia(dia), pago_por: A, ...resto });
const sorteio = semente => { let s = semente; return (min, max) => { s = (s * 48271) % 2147483647; return min + (s % (max - min + 1)); }; };

test('estado do dia: os limites, dos dois lados', () => {
  const e = (hojeDa, cota) => estadoDoDiaDaCasa({ hojeDa, cota });
  assert.deepEqual([e(-1, 10000), e(0, 10000), e(2499, 10000)], ['Passou', 'Apertado', 'Apertado']);
  assert.deepEqual([e(2500, 10000), e(14999, 10000), e(15000, 10000)], ['No plano', 'No plano', 'Com folga']);
  // Sem cota não há etiqueta, com qualquer valor: quem explica é a frase.
  for (const cota of [0, -1]) for (const hojeDa of [500, 1, 0, -1]) assert.equal(e(hojeDa, cota), null);
  assert.equal(e(null, null), null);
});

test('estado do dia: o mesmo nome que o Hoje do app dá aos mesmos números', () => {
  const { getStatusDiario } = carregar(['getStatusDiario']);
  assert.equal(typeof getStatusDiario, 'function');
  const n = sorteio(11);
  for (let i = 0; i < 2000; i++) {
    const cota = n(1, 30000), hojeDa = n(-20000, 60000);
    const stats = { valorDiarioBase: cota / 100, disponivelHoje: hojeDa / 100, diaAtual: 12, diasRestantes: 18, cicloEncerrado: false };
    assert.equal(estadoDoDiaDaCasa({ hojeDa, cota }), getStatusDiario(stats, { gastosHoje: 0, ratioMargem: hojeDa / cota }).pill, `${hojeDa} de ${cota}`);
  }
});

const contaDe = (lancamentos, mes = abril, hoje = '2027-04-12', ocorrencias = []) => contaDaCasa({ mes, ocorrencias, lancamentos, hoje });
const hojeCom = (conta, resto) => limpo(textosDeHoje({ conta, mes: abril, hoje: '2027-04-12', ...resto }));

test('hoje ainda dá: para as duas, para uma, e com as contas separadas', () => {
  const conta = { ...contaDe([]), hojeDa: 9000, cota: 11000, margem: 7200, comprasHoje: 9200, reservado: 270000 };
  assert.deepEqual(hojeCom(conta), { rotulo: 'Hoje ainda dá, para vocês', valor: 9000, etiqueta: 'No plano', dia: 'Dia 12 de 30',
    frase: 'Para as compras da casa. As contas do mês já estão separadas.', margem: 7200 });
  assert.equal(hojeCom(conta, { sozinho: true }).rotulo, 'Hoje ainda dá');
  assert.equal(hojeCom({ ...conta, reservado: 0 }).frase, 'Só para as compras da casa.');
  // Acima da cota, ou sem nada dos dias anteriores, a faixa não aparece.
  assert.equal(hojeCom({ ...conta, comprasHoje: 11001 }).margem, null);
  assert.equal(hojeCom({ ...conta, margem: 0 }).margem, null);
});

test('a casa passou: o valor sem sinal e o que muda amanhã', () => {
  const passou = hojeDa => hojeCom({ ...contaDe([]), livre: 330000, cota: 11000, hojeDa, margem: -5000, reservado: 270000 });
  const p = passou(-4000);
  assert.deepEqual([p.rotulo, p.valor, p.etiqueta, p.margem], ['Até hoje, a casa passou', 4000, 'Passou', null]);
  assert.equal(p.frase, 'Amanhã entra a cota de R$ 110,00, e volta a dar R$ 70,00.');
  assert.equal(passou(-10999).frase, 'Amanhã entra a cota de R$ 110,00, e volta a dar R$ 0,01.');
  assert.equal(passou(-11000).frase, 'Amanhã entra a cota de R$ 110,00, e a diferença zera.');
  assert.equal(passou(-11001).frase, 'Amanhã entra a cota de R$ 110,00, e a diferença cai para R$ 0,01.');
});

test('o "volta a dar" é o número que a tela mostra no dia seguinte, centavo por centavo', () => {
  const n = sorteio(5);
  let vistos = 0;
  for (let i = 0; i < 500; i++) {
    const mes = { ...abril, meta_centavos: n(1000, 900000) };
    const lancamentos = [gasto(n(1, 400000), '2027-04-02')];
    const conta = contaDe(lancamentos, mes), amanha = contaDe(lancamentos, mes, '2027-04-13').hojeDa;
    if (conta.hojeDa >= 0 || amanha <= 0) continue;
    vistos++;
    const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(amanha / 100);
    assert.ok(textosDeHoje({ conta, mes, hoje: '2027-04-12' }).frase.endsWith(`volta a dar ${reais}.`));
  }
  assert.ok(vistos > 5);
});

test('contas acima da meta, último dia, sem meta e fora do mês', () => {
  const contas = [{ id: 'aluguel', previsto_centavos: 610000 }];
  assert.equal(hojeCom(contaDe([], abril, '2027-04-12', contas)).frase, 'As contas do mês já passam da meta em R$ 100,00.');
  assert.equal(hojeCom(contaDe([], abril, '2027-04-12', [{ id: 'aluguel', previsto_centavos: 600000 }])).frase, 'As contas do mês já usam a meta inteira.');
  const fim = { hoje: '2027-04-30' };
  assert.equal(hojeCom(contaDe([], abril, fim.hoje), fim).frase, 'Último dia de abril.');
  assert.equal(hojeCom(contaDe([gasto(612000, '2027-04-30')], abril, fim.hoje), fim).frase, 'Amanhã começa maio, com a cota nova.');
  const semMeta = { ...abril, meta_centavos: null };
  assert.deepEqual(hojeCom(contaDe([gasto(500, '2027-04-02')], semMeta), { mes: semMeta }), { rotulo: 'Total até hoje', valor: 500, etiqueta: null,
    dia: 'Dia 12 de 30', frase: 'Com uma meta, aparece aqui quanto ainda dá hoje.', margem: null, acao: 'Definir meta' });
  assert.equal(textosDeHoje({ conta: contaDe([]), mes: abril, hoje: '2027-05-01' }), null);
  assert.equal(textosDeHoje({ conta: contaDe([]), mes: abril, hoje: '2027-03-31' }), null);
});

test('as contas usam a meta inteira, ou mais: um valor positivo sem etiqueta, e a frase certa', () => {
  const luz = (previsto, resto) => ({ id: 'o1', mes_id: 'abril', previsto_centavos: previsto, no_dia_a_dia: false, dispensada: false, ...resto });
  const t = (previsto, valor) => hojeCom(contaDe([gasto(valor, '2027-04-02', { ocorrencia_id: 'o1' })], abril, '2027-04-12', [luz(previsto)]));
  // A conta veio R$ 50,00 abaixo do previsto: há valor hoje, mesmo sem cota.
  const zero = t(600000, 595000);
  assert.deepEqual([zero.rotulo, zero.valor, zero.etiqueta, zero.frase], ['Hoje ainda dá, para vocês', 5000, null, 'É o que resta em abril. Sem cota por dia: as contas previstas usavam a meta.']);
  assert.equal(t(600000, 600000).frase, 'As contas do mês já usam a meta inteira.');
  const acima = t(603000, 590000);
  assert.deepEqual([acima.rotulo, acima.etiqueta, acima.frase], ['Hoje ainda dá, para vocês', null, 'É o que resta em abril. Sem cota por dia: as contas previstas passavam da meta.']);
  assert.equal(acima.valor, 10000);
  assert.equal(t(590000, 603000).frase, 'As contas do mês já passam da meta em R$ 30,00.'); // veio maior que o previsto
  // Sobram 10 centavos no mês: a cota arredonda para zero, mas a meta não está inteira.
  assert.deepEqual([t(599990, 599990).etiqueta, t(599990, 599990).frase], [null, 'As contas do mês já usam quase toda a meta.']);
});

test('último dia num mês de outro começo e em fevereiro', () => {
  const texto = (mes, hoje, lancamentos = []) => limpo(textosDeHoje({ conta: contaDe(lancamentos, mes, hoje), mes, hoje }));
  const f = texto({ ...abril, inicio: '2028-02-01', fim: '2028-02-29' }, '2028-02-29');
  assert.deepEqual([f.dia, f.frase], ['Dia 29 de 29', 'Último dia de fevereiro.']);
  // De 1º de maio a 9 de junho, o próximo começa em 10 de junho: chama-se junho.
  const longo = { ...abril, inicio: '2027-05-01', fim: '2027-06-09' };
  const g = texto(longo, '2027-06-09', [gasto(700000, '2027-05-20')]);
  assert.deepEqual([g.dia, g.frase], ['Dia 40 de 40', 'Amanhã começa junho, com a cota nova.']);
});

const frase = (falta, eu, momento, resto) => fraseDoAcerto({ falta, eu, outro: eu === 1 ? 'Pessoa B' : 'Pessoa A', momento, ...resto });

test('a frase do acerto, pelos dois lados e em cada momento', () => {
  const casos = [
    [98500, 1, 'aberto', 'Se fechasse hoje, você passa', 98500, 'para Pessoa B'],
    [98500, 2, 'aberto', 'Se fechasse hoje, Pessoa A passa', 98500, 'para você'],
    [-1, 1, 'aberto', 'Se fechasse hoje, Pessoa B passa', 1, 'para você'],
    [0, 1, 'aberto', 'Se fechasse hoje, vocês estão quites', null, ''],
    [92000, 1, 'conferir', 'Se fechar agora, você passa', 92000, 'para Pessoa B'],
    [92000, 2, 'conferir', 'Se fechar agora, Pessoa A passa', 92000, 'para você'],
    [0, 2, 'conferir', 'Se fechar agora, vocês estão quites', null, ''],
    [92000, 1, 'fechado', 'Você passa', 92000, 'para Pessoa B'],
    [92000, 2, 'fechado', 'Pessoa A passa', 92000, 'para você'],
    [74000, 1, 'dividindo', 'Dividindo ao meio, você passa', 74000, 'para Pessoa B'],
  ];
  for (const [falta, eu, momento, antes, valor, depois] of casos) assert.deepEqual(frase(falta, eu, momento), { antes, valor, depois });
});

test('com algo já passado: o que falta, o que muda ao reabrir e o que foi pago', () => {
  assert.equal(frase(42000, 1, 'fechado', { transferido: 50000 }).antes, 'Ainda falta você passar');
  assert.equal(frase(42000, 2, 'fechado', { transferido: 50000 }).antes, 'Ainda falta Pessoa A passar');
  assert.equal(frase(5000, 1, 'conferir', { transferido: 92000 }).antes, 'Se fechar agora, você passa mais');
  assert.equal(frase(5000, 2, 'conferir', { transferido: 92000 }).antes, 'Se fechar agora, Pessoa A passa mais');
  // Reaberto, e a conta virou: quem recebeu devolve parte. Não é "mais" nem "ainda falta".
  assert.deepEqual(frase(-15000, 1, 'conferir', { transferido: 92000 }), { antes: 'Se fechar agora, Pessoa B passa', valor: 15000, depois: 'para você' });
  assert.deepEqual(frase(-15000, 2, 'conferir', { transferido: 92000 }), { antes: 'Se fechar agora, você passa', valor: 15000, depois: 'para Pessoa A' });
  assert.equal(frase(-15000, 2, 'fechado', { transferido: 92000 }).antes, 'Você passa');
  assert.deepEqual(frase(0, 1, 'pago', { transferido: 92000 }), { antes: 'Vocês estão quites. Você passou', valor: 92000, depois: 'para Pessoa B' });
  assert.deepEqual(frase(0, 2, 'pago', { transferido: 92000 }), { antes: 'Vocês estão quites. Pessoa A passou', valor: 92000, depois: 'para você' });
  assert.deepEqual(frase(0, 1, 'pago'), { antes: 'Vocês estão quites', valor: null, depois: '' });
});

test('sem a outra pessoa, e sem acerto', () => {
  assert.deepEqual(fraseDoAcerto({ falta: 0, eu: 1, outro: null, momento: 'aberto' }),
    { antes: 'O acerto aparece aqui', valor: null, depois: 'Quando a outra pessoa entrar na Casa.' });
  assert.deepEqual(frase(0, 1, 'pago', { semAcerto: true }), { antes: 'Encerrado sem acerto', valor: null, depois: 'Cada um ficou com o que pagou.' });
});

test('o arco: abaixo, igual e acima da meta', () => {
  const arco = (pago1, pago2, meta) => arcoDaMeta({ pago1, pago2, meta }).map(p => [p.pessoa, p.de, p.ate]);
  assert.deepEqual(arco(150, 300, 600), [[1, 0, 0.25], [2, 0.25, 0.75]]);
  assert.deepEqual(arco(300, 300, 600), [[1, 0, 0.5], [2, 0.5, 1]]);
  assert.deepEqual(arco(300, 900, 600), [[1, 0, 0.25], [2, 0.25, 1]]);
  assert.deepEqual(arco(0, 0, 600), [[1, 0, 0], [2, 0, 0]]);
  assert.deepEqual(arco(700, 0, 600), [[1, 0, 1], [2, 1, 1]]);
  for (const meta of [null, undefined, 0]) assert.deepEqual(arcoDaMeta({ pago1: 1, pago2: 2, meta }), []);
});

test('o texto da meta', () => {
  const t = (total, resto) => limpo(textosDaMeta({ total, meta: 600000, ...resto }));
  assert.deepEqual(t(323000), { linha: 'de R$ 6.000,00 de meta', resumo: 'R$ 2.770,00 abaixo da meta', aviso: null });
  assert.deepEqual(t(600000), { linha: 'de R$ 6.000,00 de meta', resumo: 'igual à meta', aviso: null });
  assert.deepEqual(t(600001), { linha: 'a meta é R$ 6.000,00', resumo: 'R$ 0,01 acima da meta',
    aviso: { titulo: 'R$ 0,01 acima da meta', texto: 'A meta é de vocês dois. O acerto não muda.' } });
  assert.equal(t(612000, { sozinho: true }).aviso.texto, '');
  assert.equal(textosDaMeta({ total: 5, meta: null }), null);
});

test('quem são as pessoas do mês: as de agora no aberto, as do fechamento no resto', () => {
  const nova = membro('pessoa-c', 2);
  const membros = [membro(A, 1), membro(B, 2, { saiu_em: '2027-05-02T12:00:00Z' }), nova];
  assert.deepEqual(pessoasDoMes({ estado: 'aberto' }, membros), { pessoa_1: A, pessoa_2: 'pessoa-c' });
  for (const estado of ['fechado', 'pago']) assert.deepEqual(pessoasDoMes({ ...abril, estado }, membros), { pessoa_1: A, pessoa_2: B });
  assert.deepEqual(pessoasDoMes({ estado: 'aberto' }, [membro(A, 1)]), { pessoa_1: A, pessoa_2: null });
});

test('o acerto do mês, com as transferências do banco', () => {
  const t = (de, valor, mes_id = 'abril') => ({ mes_id, de, para: de === A ? B : A, valor_centavos: valor });
  const r = acertoDaCasa({ mes: abril, pago1: 201000, pago2: 385000, transferencias: [t(A, 50000), t(B, 1000), t(A, 7, 'maio')] });
  assert.deepEqual([r.acerto, r.transferido, r.falta], [92000, 49000, 43000]);
  assert.equal(acertoDaCasa({ mes: { ...abril, escolha: 'sem_acerto' }, pago1: 148000, pago2: 0 }).falta, 0);
  assert.throws(() => acertoDaCasa({ mes: abril, pago1: 1, pago2: 2, transferencias: [t('outra', 5)] }));
});

test('sorteio: arco, totais por pessoa e frase concordam com o acerto', () => {
  const n = sorteio(23);
  for (let i = 0; i < 2000; i++) {
    const teto = i % 2 ? 9 : 500000, meta = n(1, teto * 6);
    const lancamentos = Array.from({ length: n(0, 6) }, () => gasto(n(1, teto), '2027-04-05', { pago_por: n(0, 1) ? A : B }));
    const conta = contaDe(lancamentos, { ...abril, meta_centavos: meta });
    const transferencias = Array.from({ length: n(0, 2) }, () => ({ mes_id: 'abril', de: n(0, 1) ? A : B, valor_centavos: n(1, teto) }));
    const acerto = acertoDaCasa({ mes: abril, ...conta, transferencias });
    assert.equal(acerto.total, conta.total);
    assert.equal(acerto.parte1 - conta.pago1, acerto.acerto);
    const [um, dois] = arcoDaMeta({ ...conta, meta });
    const base = Math.max(meta, acerto.total);
    assert.ok(Math.abs((um.ate - um.de) * base - conta.pago1) < 1e-6 && Math.abs((dois.ate - dois.de) * base - conta.pago2) < 1e-6);
    assert.ok(um.de === 0 && um.ate === dois.de && dois.ate <= 1);
    assert.equal(dois.ate === 1, acerto.total >= meta);
    for (const eu of [1, 2]) {
      const f = frase(acerto.falta, eu, 'aberto', { transferido: acerto.transferido });
      assert.equal(f.valor ?? 0, Math.abs(acerto.falta));
      if (acerto.falta) assert.equal(f.antes.includes('você passa'), (acerto.falta > 0) === (eu === 1));
    }
  }
  for (const c of CASOS_DO_ACERTO) assert.equal(frase(acertoDoMes(c.entrada).falta, 1, 'fechado').valor ?? 0, Math.abs(c.falta));
});

test('o aviso do mês que terminou sem fechar', () => {
  const a = (mes, hoje, membros = DUAS, eu = A) => avisoDoMesTerminado({ mes: { ...abril, ...mes }, hoje, membros, eu });
  assert.equal(a({}, '2027-04-30'), null);
  assert.deepEqual(a({}, '2027-05-01'), { titulo: 'Abril terminou', texto: 'Falta conferir e fechar', acao: 'Conferir abril' });
  assert.equal(a({ estado: 'fechado' }, '2027-05-01'), null);
  assert.equal(a({}, '2027-05-01', [DUAS[0]]), null);
  assert.equal(a({ reaberto_em: '2027-05-12T12:00:00Z' }, '2027-05-12').titulo, 'Abril foi reaberto');
  // 1º de maio à 1h em UTC ainda é 30 de abril em Brasília: a pessoa entrou no último dia do mês.
  const entrou = instante => [DUAS[0], membro(B, 2, { nome: 'Pessoa B', entrou_em: instante })];
  assert.equal(a({}, '2027-05-02', entrou('2027-05-01T01:00:00Z')).titulo, 'Abril terminou');
  assert.equal(a({}, '2027-05-02', entrou('2027-05-01T04:00:00Z')).titulo, 'Abril terminou antes de Pessoa B entrar');
  assert.equal(a({}, '2027-05-02', entrou('2027-05-01T04:00:00Z'), B).titulo, 'Abril terminou antes de você entrar');
});
