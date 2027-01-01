// Contas que se repetem: as três listas do mês, a compra parcelada, preencher e mudar o valor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  contasDoMes, reais, contaDaCasa, resumoDaParcela, textosDaParcela, linhaDaConta, textosDoPreencher, textosDaMudanca, avisoDeRepetido, instanteDoDia, previaComAsContas,
} from '../src/dados/regrasCasa.js';
import { CASOS_DA_PARCELA } from './casos-casa.mjs';

const limpo = v => (v == null ? v : JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' ')));
const HOJE = '2027-04-12';
const conta = (id, dia, previsto, resto) =>
  ({ id, descricao: id, dia: `2027-04-${dia}`, previsto_centavos: previsto, variavel: false, dispensada: false, no_dia_a_dia: false, parcela: null, ...resto });
const CONTAS = [
  conta('Faxina', '20', 30000), conta('Luz', '12', 20000, { variavel: true }), conta('Água', '10', 10000, { variavel: true }),
  conta('Internet', '15', 10000), conta('Aluguel', '05', 180000), conta('Geladeira', '08', 20000, { parcela: 3 }),
];
const gasto = (valor, dia, ocorrencia_id) => ({ valor_centavos: valor, data: instanteDoDia(dia), pago_por: 'a', ocorrencia_id });
const LANCADAS = [gasto(180000, '2027-04-05', 'Aluguel'), gasto(20000, '2027-04-08', 'Geladeira'), gasto(5000, '2027-04-09', null)];
const nomes = lista => lista.map(o => o.descricao);

test('os ajustes da Casa mostram a prévia com as contas de agora, e não só com as previstas', () => {
  const mes = { id: 'abril', inicio: '2027-04-01', fim: '2027-04-30', estado: 'aberto' }, daqui = x => ({ ...x, mes_id: 'abril' });
  const ocorrencias = [conta('Aluguel', '05', 200000), conta('Luz', '12', 20000, { variavel: true }), conta('Sofá', '28', 60000, { no_dia_a_dia: true, parcela: 1 })].map(daqui);
  const retrato = { ocorrencias: [...ocorrencias, { ...conta('Outra', '05', 999), mes_id: 'maio' }], lancamentos: [{ ...daqui(gasto(190000, '2027-04-05', 'Aluguel')), pago_por: 'quem já saiu' }] };
  const previa = meta => { const { rotulo, valor } = previaComAsContas({ meta, mes, hoje: HOJE, retrato }); return [rotulo, valor]; };
  assert.deepEqual(previa(400000), ['Dá por dia, para as compras', 4333]); // a parcela que ainda não entrou também está separada, e o aluguel conta pelo que veio
  assert.deepEqual(previa(260000), ['As contas passam da meta em', 10000]); // o aluguel veio R$ 100,00 abaixo do previsto
  assert.equal(previaComAsContas({ meta: null, mes, hoje: HOJE, retrato }), null);
});

test('o mês do desenho, no dia 12', () => {
  const r = contasDoMes({ ocorrencias: CONTAS, lancamentos: LANCADAS, hoje: HOJE });
  assert.deepEqual(nomes(r.faltaPreencher), ['Água', 'Luz']);
  assert.deepEqual(nomes(r.proximas), ['Internet', 'Faxina']);
  assert.deepEqual(nomes(r.entraram), ['Aluguel', 'Geladeira']);
  assert.equal(r.entraram[0].lancamento.valor_centavos, 180000);
  assert.equal(r.aEntrar, 70000);
});

test('variável do dia 15 é próxima até o dia dela; dispensada não aparece', () => {
  const luz = conta('Luz', '15', 20000, { variavel: true });
  const em = (hoje, o = luz) => contasDoMes({ ocorrencias: [o], lancamentos: [], hoje });
  assert.deepEqual([nomes(em('2027-04-14').proximas), nomes(em('2027-04-14').faltaPreencher)], [['Luz'], []]);
  assert.deepEqual([nomes(em('2027-04-15').proximas), nomes(em('2027-04-15').faltaPreencher)], [[], ['Luz']]);
  assert.deepEqual(em('2027-04-20', { ...luz, dispensada: true }), { faltaPreencher: [], proximas: [], entraram: [], aEntrar: 0 });
  // A de valor fixo cujo dia já chegou entra sozinha: enquanto o banco não a lança, continua entre as próximas.
  assert.deepEqual(nomes(em('2027-04-20', { ...luz, variavel: false }).proximas), ['Luz']);
  assert.deepEqual(contasDoMes({ ocorrencias: [], lancamentos: LANCADAS, hoje: HOJE }), { faltaPreencher: [], proximas: [], entraram: [], aEntrar: 0 });
});

test('o que ainda entra é o mesmo de contaDaCasa', () => {
  const mes = { inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: 600000, pessoa_1: 'a', pessoa_2: 'b' };
  for (let mascara = 0; mascara < 64; mascara++) {
    const ocorrencias = CONTAS.map((o, i) => ({ ...o, dispensada: Boolean(mascara >> i & 1) }));
    assert.equal(contasDoMes({ ocorrencias, lancamentos: LANCADAS, hoje: HOJE }).aEntrar,
      contaDaCasa({ mes, ocorrencias, lancamentos: LANCADAS, hoje: HOJE }).aEntrar);
  }
});

const geladeira = { total: 200000, parcelas: 10, inicial: 3, primeiraCompetencia: '2027-04', dia: 8 };

test('a parcelada do desenho', () => {
  const r = resumoDaParcela(geladeira);
  assert.deepEqual([r.valor, r.primeira, r.de, r.ate, r.soma, r.quantas], [20000, 20000, 'abril', 'novembro', 160000, 8]);
  assert.deepEqual(r.lista.map(p => [p.parcela, p.competencia, p.antes]).slice(0, 4),
    [[1, '2027-02', true], [2, '2027-03', true], [3, '2027-04', false], [4, '2027-05', false]]);
  assert.equal(r.lista.length, 10);
  assert.equal(r.lista[2].dia, '2027-04-08');
  assert.deepEqual(limpo(textosDaParcela(geladeira)), { titulo: '10 parcelas de R$ 200,00',
    entram: 'Entram 8 na Casa, de abril a novembro: R$ 1.600,00.', antes: 'A 1ª e a 2ª são de antes da Casa e ficam com quem pagou.' });
});

test('os centavos que sobram vão na primeira, e a soma é sempre a das parcelas', () => {
  const r = resumoDaParcela({ total: 10000, parcelas: 3, primeiraCompetencia: '2027-04', dia: 8 });
  assert.deepEqual([r.primeira, r.valor, r.soma], [3334, 3333, 10000]);
  for (const c of CASOS_DA_PARCELA) {
    const s = resumoDaParcela({ total: c.total, parcelas: c.n, primeiraCompetencia: '2027-04', dia: 31 });
    assert.deepEqual(s.lista.map(p => p.valor), c.valores);
    for (let inicial = 1; inicial <= c.n; inicial++) {
      const t = resumoDaParcela({ total: c.total, parcelas: c.n, inicial, primeiraCompetencia: '2027-04', dia: 31 });
      assert.equal(t.soma, c.valores.slice(inicial - 1).reduce((a, b) => a + b, 0));
    }
  }
});

test('dia 31, fevereiro e a virada do ano', () => {
  const r = resumoDaParcela({ total: 40000, parcelas: 4, primeiraCompetencia: '2027-12', dia: 31 });
  assert.deepEqual(r.lista.map(p => p.dia), ['2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31']);
  assert.deepEqual([r.de, r.ate], ['dezembro', 'março de 2028']);
  assert.equal(resumoDaParcela({ ...geladeira, primeiraCompetencia: '2027-01' }).lista[0].competencia, '2026-11');
});

test('o que não dá para dividir não tem resumo', () => {
  for (const ruim of [{ total: 9 }, { total: 0 }, { total: null }, { parcelas: 1 }, { parcelas: 121 }, { inicial: 11 }, { inicial: 0 }, { total: 100000000 * 10 }]) {
    assert.equal(resumoDaParcela({ ...geladeira, ...ruim }), null, JSON.stringify(ruim));
    assert.equal(textosDaParcela({ ...geladeira, ...ruim }), null);
  }
  assert.equal(resumoDaParcela({ ...geladeira, total: 10 }).valor, 1);
});

test('os textos da parcelada, no singular e no plural', () => {
  const t = resto => limpo(textosDaParcela({ ...geladeira, ...resto }));
  assert.equal(t({ total: 10000, parcelas: 3, inicial: 1 }).titulo, '1ª de R$ 33,34 e 2 de R$ 33,33');
  assert.equal(t({ total: 101, parcelas: 2, inicial: 1 }).titulo, '1ª de R$ 0,51 e 1 de R$ 0,50');
  assert.equal(t({ inicial: 1 }).antes, null);
  assert.equal(t({ inicial: 2 }).antes, 'A 1ª é de antes da Casa e fica com quem pagou.');
  assert.equal(t({ inicial: 6 }).antes, 'As 5 primeiras são de antes da Casa e ficam com quem pagou.');
  assert.equal(t({ inicial: 10 }).entram, 'Entra 1 na Casa, em abril: R$ 200,00.');
});

test('a linha da conta', () => {
  const l = (o, resto) => linhaDaConta(o, { hoje: HOJE, ...resto }).replaceAll('\u00a0', ' ');
  assert.equal(l(CONTAS[2]), 'Dia 10, previsto R$ 100,00');
  assert.equal(l(CONTAS[1]), 'Hoje, previsto R$ 200,00');
  assert.equal(l(CONTAS[3]), 'Quinta, dia 15');
  assert.equal(l(CONTAS[5], { parcelas: 10 }), 'Dia 8, parcela 3 de 10');
  assert.equal(l(CONTAS[5]), 'Dia 8, parcela 3');
  // Já entrou: o previsto não interessa mais.
  assert.equal(l({ ...CONTAS[2], lancamento: gasto(9400, '2027-04-10', 'Água') }), 'Dia 10');
  assert.equal(l({ ...CONTAS[1], dia: '2027-04-13' }), 'Amanhã, previsto R$ 200,00');
  assert.equal(l({ ...CONTAS[3], dia: '2027-05-03' }), 'Segunda, 3 de maio');
});

test('preencher: a diferença do previsto e o hoje depois de confirmar', () => {
  const p = (valor, novo = 9000, resto) => limpo(textosDoPreencher({ valor, previsto: 20000, hojeDa: 9000, novo, descricao: 'Luz', mes: 'Abril', ...resto }));
  assert.equal(p(18600).pergunta, 'Quanto veio de luz em abril?');
  assert.deepEqual([p(18600, 9560).diferenca, p(18600, 9560).depois], ['R$ 14,00 a menos que o previsto', 'Ao confirmar, hoje passa a dar R$ 95,60.']);
  assert.equal(p(20001).diferenca, 'R$ 0,01 a mais que o previsto');
  assert.deepEqual([p(20000).diferenca, p(20000).depois], ['igual ao previsto', 'Ao confirmar, hoje continua dando R$ 90,00.']);
  assert.equal(p(29000, 0).depois, 'Ao confirmar, hoje passa a dar R$ 0,00.');
  assert.equal(p(29001, -1).depois, 'Ao confirmar, a casa passa em R$ 0,01.');
  assert.equal(p(18600, null).depois, null);
  assert.deepEqual([p(0).diferenca, p(0).depois], [null, null]);
  // Nomes próprios e siglas ficam como a pessoa escreveu.
  assert.equal(p(1, 1, { descricao: 'Água' }).pergunta, 'Quanto veio de água em abril?');
  assert.equal(p(1, 1, { descricao: 'Academia Tal' }).pergunta, 'Quanto veio de Academia Tal em abril?');
  assert.equal(p(1, 1, { descricao: 'IPTU' }).pergunta, 'Quanto veio de IPTU em abril?');
});

test('ao preencher, a diferença do previsto se reparte pelos dias do mês, e o texto diz o número que a tela passa a mostrar', () => {
  const mes = { inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: 600000, pessoa_1: 'a', pessoa_2: 'b' };
  const de = lancamentos => contaDaCasa({ mes, ocorrencias: CONTAS, lancamentos, hoje: HOJE }).hojeDa;
  for (const valor of [1, 18600, 20000, 25001]) {
    const depois = de([...LANCADAS, gasto(valor, HOJE, 'Luz')]);
    assert.ok(Math.abs(depois - de(LANCADAS) - (20000 - valor) * 12 / 30) <= 1, `${valor}: ${depois}`);
    const t = textosDoPreencher({ valor, previsto: 20000, hojeDa: de(LANCADAS), novo: depois, descricao: 'Luz', mes: 'Abril' }).depois;
    const texto = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Math.abs(depois) / 100);
    assert.ok(t.includes(texto), `${valor}: ${t}`);
  }
});

test('mudar o valor: só este mês, ou este e os próximos', () => {
  const maio = { inicio: '2027-05-01', fim: '2027-05-31' };
  assert.deepEqual(limpo(textosDaMudanca({ de: 30000, para: 32000, mes: maio, fechado: { inicio: '2027-04-01', fim: '2027-04-30' } })), {
    titulo: 'De R$ 300,00 para R$ 320,00', soEste: 'Em junho volta para R$ 300,00.', proximos: 'Passa a ser R$ 320,00 todo mês.',
    fechado: 'Abril já está fechado e não muda.',
  });
  const p = limpo(textosDaMudanca({ de: 20000, para: 21000, mes: maio, parcelada: true }));
  assert.deepEqual([p.soEste, p.proximos, p.fechado], ['As outras parcelas continuam em R$ 200,00.', 'As próximas parcelas passam a ser de R$ 210,00.', null]);
});

test('o aviso de possível repetido', () => {
  const mes = { inicio: '2027-04-01', fim: '2027-04-30' };
  const a = (tipo, item) => avisoDeRepetido({ tipo, item }, mes);
  assert.equal(avisoDeRepetido(null, mes), null);
  assert.deepEqual(a('preencher', { descricao: 'Luz' }), { titulo: 'Luz de abril já está na lista', texto: 'Preencher essa conta evita contar duas vezes.',
    principal: 'Preencher essa conta', outra: 'Lançar à parte' });
  assert.deepEqual(a('igual', {}), { titulo: 'Este gasto já está na Casa?', texto: 'Mesmo valor, mesma categoria e mesmo dia. Se forem duas compras, pode lançar.',
    principal: 'Não lançar de novo', outra: 'Lançar mesmo assim' });
  assert.equal(a('ja_entrou', { descricao: 'Luz' }).texto, 'Luz de abril já entrou. Se for outra conta, pode lançar.');
  assert.equal(a('ja_entrou', { descricao: '' }).texto, 'Essa conta de abril já entrou. Se for outra conta, pode lançar.');
});

test('preencher com as contas acima da meta: o texto diz o que resta no mês, ou a cota de volta, como a tela da Casa', () => {
  const mes = { id: 'm', inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: 300000, pessoa_1: 'a', pessoa_2: 'b' };
  const ocorrencias = [{ id: 'aluguel', previsto_centavos: 290000 }, { id: 'luz', previsto_centavos: 20000 }];
  const conta = lancamentos => contaDaCasa({ mes, hoje: '2027-04-12', ocorrencias, lancamentos });
  const antes = conta([]);
  assert.deepEqual([antes.livre, antes.cota, antes.hojeDa], [-10000, 0, -10000]);
  for (const [valor, esperado] of [[5000, 'Ao confirmar, hoje passa a dar R$ 20,00.'], [20000, 'Ao confirmar, a casa passa em R$ 100,00.'], [10000, 'Ao confirmar, o resto de abril fica com R$ 0,00.']]) {
    const agora = conta([{ valor_centavos: valor, pago_por: 'a', dia: '2027-04-12', data: '2027-04-12T15:00:00Z', ocorrencia_id: 'luz' }]), novo = agora.hojeDa;
    const { depois } = textosDoPreencher({ valor, previsto: 20000, hojeDa: antes.hojeDa, novo, resta: agora.livre <= 0, descricao: 'Luz', mes: 'Abril' });
    assert.equal(depois.replaceAll('\u00a0', ' '), esperado);
    assert.ok(depois.includes(reais(Math.abs(novo))), `${valor}: ${novo}`);
  }
});
