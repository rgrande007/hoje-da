// A Casa no Histórico e na Análise: comparar com o mês anterior, o filtro por quem pagou e a linha de cada mês.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compararMeses, textoDaComparacao, diferencaCurta, gastosDe, textoDosLancamentos, linhaDoMes, contaDaCasa, instanteDoDia,
  comparacaoDoMes, comprasPorDia, diaNoMes, horaDoLancamento, lancamentosPorDia, maioresCompras, maioresEOutras, mesDasAbas, mesesDaCasa, mudancasDoPlanejado, nomeDoLancamento,
  planejadoChegou, planejadoDoMes, planoDoMes, resumoDoDiaDaCasa, resumoDoPlanejado, rotulosDoTotal, textoDosDoisMeses, textoSemInternet, tituloDoDia, visaoDoMes,
} from '../src/dados/regrasCasa.js';

const limpo = v => (v == null ? v : JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' ')));
const A = 'pessoa-a', B = 'pessoa-b';
const gasto = (valor, dia, categoria, pago_por = A) => ({ valor_centavos: valor, data: instanteDoDia(dia), dia, categoria, pago_por });
const mes = (inicio, fim, lancamentos) => ({ mes: { inicio, fim }, lancamentos });
const ABRIL = mes('2027-04-01', '2027-04-30', [
  gasto(180000, '2027-04-05', 'aluguel', B), gasto(62600, '2027-04-08', 'mercado'), gasto(28900, '2027-04-10', 'comer_fora', B), gasto(51500, '2027-04-12', 'manutencao'),
]);
const MARCO = mes('2027-03-01', '2027-03-31', [
  gasto(180000, '2027-03-05', 'aluguel', B), gasto(54000, '2027-03-08', 'mercado'), gasto(31000, '2027-03-12', 'comer_fora', B), gasto(43000, '2027-03-02', 'saude'),
  gasto(99900, '2027-03-13', 'mercado'),
]);

test('os mesmos dias do mês anterior: a diferença do total é a soma das categorias', () => {
  const r = compararMeses(ABRIL, MARCO, 12);
  assert.deepEqual([r.total, r.antes, r.diferenca], [323000, 308000, 15000]);
  assert.deepEqual(r.categorias, [
    { id: 'aluguel', valor: 180000, antes: 180000, diferenca: 0 }, { id: 'mercado', valor: 62600, antes: 54000, diferenca: 8600 },
    { id: 'manutencao', valor: 51500, antes: 0, diferenca: 51500 }, { id: 'comer_fora', valor: 28900, antes: 31000, diferenca: -2100 },
    { id: 'saude', valor: 0, antes: 43000, diferenca: -43000 },
  ]);
  assert.equal(r.categorias.reduce((s, c) => s + c.diferenca, 0), r.diferenca);
});

test('sem mês anterior não há comparação', () => {
  for (const nada of [null, undefined]) assert.equal(compararMeses(ABRIL, nada, 12), null);
  assert.equal(textoDaComparacao(null, {}), null);
});

test('mês inteiro contra mês inteiro, mesmo com outra quantidade de dias', () => {
  const marco = mes('2027-03-01', '2027-03-31', [gasto(100, '2027-03-30', 'luz'), gasto(5, '2027-03-31', 'luz')]);
  const abril = mes('2027-04-01', '2027-04-30', [gasto(7, '2027-04-30', 'luz')]);
  assert.equal(compararMeses(abril, marco, 29).antes, 0);
  // No dia 30 de 30, abril está inteiro: o dia 31 de março também conta.
  assert.deepEqual([compararMeses(abril, marco, 30).antes, compararMeses(abril, marco, 30).inteiro], [105, true]);
  // Fevereiro só tem 28: no dia 30 de março, ele entra inteiro.
  const fevereiro = mes('2027-02-01', '2027-02-28', [gasto(3, '2027-02-28', 'luz')]);
  assert.equal(compararMeses(marco, fevereiro, 30).antes, 3);
  assert.equal(compararMeses(marco, fevereiro, 27).antes, 0);
});

test('com outro dia de início, conta pela posição no mês, e não pelo número do dia', () => {
  const atual = mes('2027-05-10', '2027-06-09', [gasto(10, '2027-05-12', 'luz'), gasto(100, '2027-05-13', 'luz')]);
  const anterior = mes('2027-04-01', '2027-05-09', [gasto(1, '2027-04-03', 'luz'), gasto(1000, '2027-04-12', 'luz')]);
  const r = compararMeses(atual, anterior, 3);
  assert.deepEqual([r.total, r.antes, r.diferenca], [10, 1, 9]);
});

test('o dia de um lançamento sem `dia` é o de Brasília', () => {
  const tarde = { valor_centavos: 9, data: '2027-04-13T01:00:00Z', categoria: 'luz', pago_por: A }; // 22h do dia 12
  assert.equal(compararMeses(mes('2027-04-01', '2027-04-30', [tarde]), MARCO, 12).total, 9);
});

test('o texto da comparação', () => {
  const t = (r, resto) => limpo(textoDaComparacao(r, { anterior: MARCO.mes, ...resto }));
  assert.deepEqual(t(compararMeses(ABRIL, MARCO, 12)), { destaque: 'R$ 150,00 a mais', resto: 'que em março até o mesmo dia (R$ 3.080,00).' });
  assert.deepEqual(t({ diferenca: -1, antes: 2, inteiro: true }), { destaque: 'R$ 0,01 a menos', resto: 'que em março (R$ 0,02).' });
  assert.deepEqual(t({ diferenca: 0, antes: 200, inteiro: false }), { destaque: 'O mesmo valor', resto: 'que em março até o mesmo dia.' });
  assert.deepEqual([8600, -2100, 0].map(v => limpo(diferencaCurta(v))), ['R$ 86,00 a mais', 'R$ 21,00 a menos', 'igual']);
});

test('o filtro por quem pagou muda a lista, e não os totais do mês', () => {
  const deB = gastosDe(ABRIL.lancamentos, B);
  assert.deepEqual([deB.lancamentos.length, deB.soma], [2, 208900]);
  assert.deepEqual([gastosDe(ABRIL.lancamentos, null).lancamentos.length, gastosDe(ABRIL.lancamentos, null).soma], [4, 323000]);
  const conta = contaDaCasa({ mes: { ...ABRIL.mes, meta_centavos: null, pessoa_1: A, pessoa_2: B }, ocorrencias: [], lancamentos: ABRIL.lancamentos, hoje: '2027-04-12' });
  assert.deepEqual([gastosDe(ABRIL.lancamentos, A).soma, deB.soma, conta.total], [conta.pago1, conta.pago2, 323000]);
});

test('quantos aparecem e quanto somam', () => {
  const t = (quantos, soma, de) => limpo(textoDosLancamentos({ quantos, soma, de }));
  assert.deepEqual(t(7, 260000, 'Pessoa B'), { quantos: '7 lançamentos de Pessoa B', soma: 'somam R$ 2.600,00' });
  assert.deepEqual(t(1, 1, 'Pessoa B'), { quantos: '1 lançamento de Pessoa B', soma: 'soma R$ 0,01' });
  assert.deepEqual(t(2, 500, 'você'), { quantos: '2 lançamentos seus', soma: 'somam R$ 5,00' });
  assert.equal(t(1, 500, 'você').quantos, '1 lançamento seu');
  assert.equal(t(3, 500, 'a outra pessoa').quantos, '3 lançamentos da outra pessoa');
  assert.deepEqual(t(0, 0, 'Pessoa B'), { quantos: 'Nenhum lançamento de Pessoa B', soma: '' });
  assert.equal(t(0, 0, 'você').quantos, 'Nenhum lançamento seu');
  assert.equal(t(4, 500, null).quantos, '4 lançamentos');
});

test('a linha de cada mês', () => {
  const l = (estado, falta, resto) => limpo(linhaDoMes({ mes: { ...ABRIL.mes, estado }, hoje: '2027-04-12', falta, eu: 1, outro: 'Pessoa B', ...resto }));
  assert.equal(l('aberto', 98500), 'Se fechasse hoje, você passa R$ 985,00');
  assert.equal(l('aberto', 98500, { hoje: '2027-05-01' }), 'Se fechar agora, você passa R$ 985,00');
  assert.equal(l('fechado', 45000), 'Você passa R$ 450,00');
  assert.equal(l('fechado', 42000, { transferido: 50000 }), 'Ainda falta você passar R$ 420,00');
  assert.equal(l('pago', 0, { transferido: -15000 }), 'Pessoa B passou R$ 150,00');
  assert.equal(l('pago', 0, { transferido: 16500 }), 'Você passou R$ 165,00');
  assert.equal(l('pago', 0), 'Vocês ficaram quites');
  assert.equal(l('aberto', 0), 'Se fechasse hoje, vocês estão quites');
  assert.equal(l('pago', 0, { semAcerto: true }), 'Encerrado sem acerto');
  assert.equal(l('aberto', 0, { outro: null }), null);
});

// ── As duas abas ────────────────────────────────────────────────────────────
const aberto = { id: 'abril', ...ABRIL.mes, estado: 'aberto', meta_centavos: 600000, pessoa_1: A, pessoa_2: B };
const marco = { id: 'marco', ...MARCO.mes, estado: 'pago', pessoa_1: A, pessoa_2: B, pago_1_centavos: 197000, pago_2_centavos: 211000, meta_centavos: 600000 };

test('o mês ao abrir, e os vizinhos dele', () => {
  const ids = (id, hoje) => { const r = mesDasAbas([aberto, marco], id, hoje); return [r.mes?.id, r.anterior?.id, r.seguinte?.id]; };
  assert.deepEqual(ids(null, '2027-04-12'), ['abril', 'marco', undefined]);
  assert.deepEqual(ids('marco', '2027-04-12'), ['marco', undefined, 'abril']);
  assert.deepEqual(ids('sumiu', '2027-06-12'), ['abril', 'marco', undefined]); // sem internet na virada
  assert.equal(mesDasAbas([], null, '2027-04-12').mes, null);
});

test('comparar: até hoje no mês em andamento, inteiro no que terminou, e nada sem o que comparar', () => {
  const c = (mesAtual, hoje, antes = MARCO) => comparacaoDoMes({ atual: { ...ABRIL, mes: mesAtual }, anterior: antes, hoje });
  assert.deepEqual([c(aberto, '2027-04-12').diferenca, c(aberto, '2027-04-12').inteiro], [15000, false]);
  assert.deepEqual([c(aberto, '2027-05-02').antes, c({ ...aberto, estado: 'fechado' }, '2027-04-12').antes], [407900, 407900]);
  assert.equal(c(aberto, '2027-04-12', null), null);
  assert.equal(c(aberto, '2027-04-12', { mes: MARCO.mes, lancamentos: [gasto(5, '2027-03-20', 'luz')] }), null);
  assert.deepEqual([diaNoMes(aberto, '2027-04-12'), diaNoMes(aberto, '2027-05-02'), diaNoMes(aberto, '2027-03-31')], [12, 30, 1]);
});

test('os rótulos do total e da comparação', () => {
  assert.deepEqual(rotulosDoTotal({ mes: aberto, hoje: '2027-04-12' }), { historico: 'Total até hoje', analise: 'Até o dia 12' });
  assert.equal(rotulosDoTotal({ mes: marco, hoje: '2027-04-12' }).analise, 'Total de março');
  assert.equal(textoDosDoisMeses({ mes: aberto, hoje: '2027-04-12' }), 'os dois até o dia 12');
  assert.equal(textoDosDoisMeses({ mes: { ...aberto, inicio: '2027-04-10', fim: '2027-05-09' }, hoje: '2027-04-12' }), 'os dois até o 3º dia');
  assert.equal(textoDosDoisMeses({ mes: marco, hoje: '2027-04-12' }), 'os dois meses inteiros');
});

test('a lista por dia, com a hora de Brasília e sem hora nas contas', () => {
  const cedo = { id: 'x', valor_centavos: 100, data: '2027-04-12T13:15:00Z', categoria: 'mercado', pago_por: A }, tarde = { ...cedo, id: 'y', valor_centavos: 250, data: '2027-04-13T01:40:00Z' };
  const lista = lancamentosPorDia([...ABRIL.lancamentos, cedo, tarde]);
  assert.deepEqual(lista.map(d => [d.dia, d.soma]), [['2027-04-12', 51850], ['2027-04-10', 28900], ['2027-04-08', 62600], ['2027-04-05', 180000]]);
  assert.deepEqual(lista[0].itens.slice(0, 1).map(l => l.id), ['y']);
  assert.deepEqual([cedo, tarde, ABRIL.lancamentos[0], { ...cedo, ocorrencia_id: 'o' }].map(horaDoLancamento), ['10:15', '22:40', null, null]);
  const t = (dia, hoje) => Object.values(tituloDoDia(dia, hoje));
  assert.deepEqual([t('2027-04-12', '2027-04-12'), t('2027-04-11', '2027-04-12'), t('2027-04-10', '2027-04-12'), t('2027-04-30', '2027-05-01'), t('2027-03-31', '2027-04-12')],
    [[12, 'Hoje'], [11, 'Ontem'], [10, 'Sábado'], [30, 'Ontem'], [31, 'Quarta, mar']]);
});

test('o nome na lista: o escrito, o da conta com a parcela, ou a categoria', () => {
  const ocorrencias = [{ id: 'o', conta_id: 'c', descricao: 'Geladeira', parcela: 3 }], contas = [{ id: 'c', parcelas: 10 }];
  const n = l => nomeDoLancamento({ descricao: '', ...l }, { ocorrencias, contas, rotulo: 'Mercado' });
  assert.deepEqual([n({ ocorrencia_id: 'o' }), n({}), n({ descricao: 'Feira' }), nomeDoLancamento({ ocorrencia_id: 'o' }, { ocorrencias })], ['Geladeira, 3 de 10', 'Mercado', 'Feira', 'Geladeira, 3ª parcela']);
});

test('compras por dia: sem contas nem parcelas, com a cota da casa', () => {
  const aluguel = { ...ABRIL.lancamentos[0], ocorrencia_id: 'o' }, ocorrencias = [{ id: 'o', previsto_centavos: 180000 }];
  const lancamentos = [aluguel, ...ABRIL.lancamentos.slice(1)];
  const membros = [[A, 1], [B, 2]].map(([pessoa, posicao]) => ({ pessoa, posicao, nome: 'Pessoa', entrou_em: '2027-01-01T12:00:00Z', saiu_em: null }));
  const conta = (meta = 600000, mais = []) => {
    const dados = { mes: { ...aberto, meta_centavos: meta, pessoa_1: null, pessoa_2: null }, hoje: '2027-04-12', ocorrencias, lancamentos: [...lancamentos, ...mais] }; // no banco, o mês aberto não tem as pessoas
    return limpo(comprasPorDia({ ...dados, visao: visaoDoMes({ ...dados, membros, eu: A, transferencias: [] }) }));
  };
  const c = conta();
  assert.deepEqual([c.dias, c.ate, c.total, c.cota, c.andamento], [30, 12, 143000, 14000, true]);
  assert.deepEqual([c.gastos.length, c.gastos[4], c.gastos[7], c.gastos[9], c.gastos[11]], [12, 0, 62600, 28900, 51500]);
  assert.equal(c.texto, 'R$ 1.430,00 em 12 dias, sem contas nem parcelas');
  assert.deepEqual([conta(null).cota, conta(180000).cota, conta(600000, [gasto(1, '2027-04-02', 'luz', 'saiu')]).cota], [null, null, null]);
  // contas acima da meta: nenhuma cota, nenhum dia "acima da cota", e uma frase no lugar
  assert.deepEqual([conta().semCota, conta(null).semCota], [null, null]);
  assert.deepEqual([conta(170000).cota, conta(170000).semCota], [null, 'Sem cota por dia: as contas passam da meta.']);
  assert.equal(conta(180000).semCota, 'Sem cota por dia: as contas usam a meta inteira.');
  assert.equal(limpo(resumoDoDiaDaCasa({ mes: aberto, hoje: '2027-04-12', lancamentos, dia: 8, cota: conta(170000).cota })).comparacao, '');
  const r = (dia, hoje = '2027-04-12') => limpo(resumoDoDiaDaCasa({ mes: aberto, hoje, lancamentos, dia, cota: 14000 }));
  assert.deepEqual([r(8).titulo, r(8).valor, r(8).comparacao, r(8).itens.length], ['Quinta, 8 de abril', 'R$ 626,00', 'R$ 486,00 acima da cota', 1]);
  assert.deepEqual([r(5).valor, r(5).comparacao, r(12).comparacao], ['', 'Nenhuma compra', 'R$ 375,00 acima da cota até agora']);
  assert.equal(r(5, '2027-04-05').comparacao, 'Nenhuma compra até agora');
  assert.deepEqual(maioresCompras(lancamentos, '2027-04-11').map(l => [l.valor_centavos, l.quando]), [[62600, 'dia 8'], [51500, 'dia 12'], [28900, 'ontem']]);
});

test('"Outras categorias" junta também os valores do mês anterior', () => {
  const { categorias } = compararMeses(ABRIL, MARCO, 12);
  assert.deepEqual(maioresEOutras(categorias, 3).at(-1), { id: null, valor: 80400, antes: 74000, diferenca: 6400 });
  assert.deepEqual(maioresEOutras([{ id: 'a', valor: 1 }, { id: 'b', valor: 2 }], 1), [{ id: null, valor: 3 }]);
});

test('meses da Casa: o mais novo primeiro, com o que cada um pagou e o acerto, dos dois lados', () => {
  const membros = [[A, 1, 'Pessoa A'], [B, 2, 'Bia']].map(([pessoa, posicao, nome]) => ({ pessoa, posicao, nome, entrou_em: '2027-01-01T12:00:00Z', saiu_em: null }));
  const retrato = { membros, meses: [marco, aberto, { ...marco, id: 'velho', inicio: '2026-12-01', fim: '2026-12-31', escolha: 'sem_acerto' }], ocorrencias: [], transferencias: [{ mes_id: 'marco', de: A, para: B, valor_centavos: 7000 }],
    lancamentos: ABRIL.lancamentos.map(l => ({ ...l, mes_id: 'abril' })) };
  const r = eu => mesesDaCasa({ retrato, hoje: '2027-04-12', eu }).map(m => limpo([m.nome, m.visao.total, m.linha]));
  assert.deepEqual(r(A), [['Abril', 323000, 'Se fechasse hoje, você passa R$ 474,00'], ['Março', 408000, 'Você passou R$ 70,00'], ['Dezembro de 2026', 408000, 'Encerrado sem acerto']]);
  assert.equal(r(B)[1][2], 'Pessoa passou R$ 70,00');
  retrato.lancamentos.push({ ...gasto(5, '2027-04-02', 'luz', 'saiu'), mes_id: 'abril' });
  const quebrado = mesesDaCasa({ retrato, hoje: '2027-04-12', eu: A })[0];
  assert.deepEqual([quebrado.visao, quebrado.linha], [null, 'Há um gasto de quem não está mais na Casa.']);
});

// ── Planejado da Casa ───────────────────────────────────────────────────────
test('o mês fechado usa os grupos e o planejado da época dele', () => {
  const casa = { planejado_categorias: { mercado: 50000 }, grupos_categorias: {} };
  const fechado = { ...marco, planejado_categorias: { mercado: 90000 }, grupos_categorias: { lazer: 'essencial' } };
  assert.deepEqual(planoDoMes({ mes: aberto, casa }), { planejado: { mercado: 50000 }, grupos: {} });
  assert.deepEqual(planoDoMes({ mes: fechado, casa }), { planejado: { mercado: 90000 }, grupos: { lazer: 'essencial' } });
  assert.deepEqual(planoDoMes({ mes: marco, casa }), { planejado: {}, grupos: {} });
});

test('planejar manda só o que mudou; sem resposta, o que já foi vai de novo com o valor de agora', () => {
  const padrao = () => 'essencial', item = (valor, grupo = 'essencial') => ({ valor, grupo });
  const salvo = { mercado: item(90000), luz: item(0), lazer: item(0, 'desejos') };
  const m = (plano, enviado) => mudancasDoPlanejado({ salvo, plano: { ...salvo, ...plano }, enviado, padrao });
  assert.equal(m({}), null);
  assert.deepEqual(m({ mercado: item(0), luz: item(200), lazer: item(0) }), { planejado: { mercado: null, luz: 200 }, grupos: { lazer: null } });
  assert.deepEqual(m({ luz: item(0, 'desejos') }), { planejado: {}, grupos: { luz: 'desejos' } });
  // Mandou 950, não se sabe se chegou, e voltou para 900: sem isto, o banco ficaria com 950.
  assert.deepEqual(m({}, { planejado: { mercado: 95000 }, grupos: {} }), { planejado: { mercado: 90000 }, grupos: {} });
  const casa = { planejado_categorias: { mercado: 95000 }, grupos_categorias: {} };
  assert.equal(planejadoChegou({ enviado: { planejado: { mercado: 95000, luz: null }, grupos: { lazer: null } }, casa }), true);
  assert.equal(planejadoChegou({ enviado: { planejado: { mercado: 90000 }, grupos: {} }, casa }), false);
  assert.match(textoSemInternet('casa_planejar'), /^Sem internet\. Salvar o planejado espera/);
});

test('o planejado contra a meta', () => {
  const r = (meta, ...valores) => limpo(resumoDoPlanejado({ plano: Object.fromEntries(valores.map((valor, i) => [i, { valor }])), meta }));
  assert.deepEqual(r(600000, 100000, 50000), { total: 150000, acima: 0, parte: 0.25, de: 'de R$ 6.000,00 de meta', aviso: null });
  assert.deepEqual([r(100000, 200000).parte, r(100000, 200000).aviso], [0.5, 'R$ 1.000,00 acima da meta. Dá para salvar assim.']);
  assert.deepEqual(r(null, 5), { total: 5, acima: 0, parte: null, de: '', aviso: null });
});

// Revisão de uso (jan/2027): o planejado à vista na aba Casa, com os mesmos números da Análise.
test('planejado do mês: cada categoria planejada contra o que já foi lançado nela, em centavos', () => {
  const casa = { planejado_categorias: { mercado: 90000, lazer: 6000, luz: 0, antiga: 500 } };
  const aberto = { estado: 'aberto' }, fechado = { estado: 'fechado', planejado_categorias: { mercado: 50000 } };
  const lancamentos = [gasto(8640, '2027-01-20', 'mercado'), gasto(1455, '2027-01-12', 'mercado', B), gasto(6288, '2027-01-09', 'lazer'), gasto(999, '2027-01-03', 'saude')];
  const conhece = id => id !== 'antiga';
  assert.deepEqual(planejadoDoMes({ lancamentos, mes: aberto, casa, conhece }), [{ id: 'mercado', gasto: 10095, planejado: 90000 }, { id: 'lazer', gasto: 6288, planejado: 6000 }]);
  assert.deepEqual(planejadoDoMes({ lancamentos: [], mes: aberto, casa, conhece }), [{ id: 'mercado', gasto: 0, planejado: 90000 }, { id: 'lazer', gasto: 0, planejado: 6000 }]); // primeiro dia
  assert.deepEqual(planejadoDoMes({ lancamentos, mes: fechado, casa, conhece }), [{ id: 'mercado', gasto: 10095, planejado: 50000 }]); // mês fechado: o planejado da época
  assert.deepEqual(planejadoDoMes({ lancamentos, mes: aberto, casa: {} }), []);
});
