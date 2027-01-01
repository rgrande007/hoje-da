// O que a tela "Contas" mostra e envia, além das regras de contasCasa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  altoDasContas, comecoDaConta, contasNosDias, contasPorPessoa, saemDepois, textoDoDiaNovo, contasAtivas, dadosDaConta, faltaNaConta, fraseDaConta, mudancasDaConta, textosDeEncerrar, textosDeNaoTeve, textosDaParcela, textosDeQuandoVale, valoresDaConta, aVistaDe, contasDoMes, parceladasDoMes, todoMes,
} from '../src/dados/regrasCasa.js';

const limpo = v => JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' '));
const ABRIL = { inicio: '2027-04-01', fim: '2027-04-30', estado: 'aberto' }, MAIO = { inicio: '2027-05-01', fim: '2027-05-31', estado: 'aberto' };
const conta = r => ({ id: r.descricao, categoria: 'outros', dia: 5, variavel: false, valor_centavos: 1000, parcelas: null, parcela_inicial: 1, primeira_competencia: '2027-04', ultima_competencia: null, ...r });

test('o alto: o que ainda entra, o que já entrou, ou nenhuma', () => {
  const entraram = [{ lancamento: { valor_centavos: 9401 } }, { lancamento: { valor_centavos: 100 } }];
  assert.deepEqual(altoDasContas({ mes: ABRIL, aEntrar: 70000, entraram }), { rotulo: 'Ainda entram em abril (previsto)', valor: 70000 });
  assert.deepEqual(altoDasContas({ mes: ABRIL, aEntrar: 0, entraram }), { rotulo: 'Já entraram em abril', valor: 9501 });
  assert.deepEqual(altoDasContas({ mes: { ...ABRIL, estado: 'pago' }, aEntrar: 0, entraram }), { rotulo: 'Contas que entraram em abril', valor: 9501 });
  assert.deepEqual(altoDasContas({ mes: ABRIL, aEntrar: 0, entraram: [] }), { rotulo: 'Nenhuma conta em abril', valor: null });
});

test('contas ativas: pelo dia, sem a encerrada nem a parcelada que acabou', () => {
  const contas = [conta({ descricao: 'Luz', dia: 12, variavel: true }), conta({ descricao: 'Aluguel' }), conta({ descricao: 'Velha', ultima_competencia: '2027-04' }),
    conta({ descricao: 'Geladeira', dia: 8, parcelas: 10, parcela_inicial: 3 }), conta({ descricao: 'Acabou', parcelas: 2, parcela_inicial: 2 }), conta({ descricao: 'Depois', dia: 20, primeira_competencia: '2027-06' })];
  assert.deepEqual(contasAtivas({ contas, mes: MAIO }).map(c => `${c.conta.descricao}: ${c.linha}`),
    ['Aluguel: Dia 5', 'Geladeira: Dia 8, parcela 4 de 10', 'Luz: Dia 12, muda todo mês', 'Depois: Dia 20']);
});

test('"Todo mês": falta preencher, depois as próximas, depois as que entraram, da mais nova para a mais antiga; parcela fica de fora', () => {
  const o = (id, dia, valor, r) => ({ id, dia: `2027-04-${dia}`, previsto_centavos: valor, variavel: false, parcela: null, dispensada: false, ...r });
  const ocorrencias = [o('aluguel', '05', 180000), o('internet', '10', 11990), o('luz', '12', 16000, { variavel: true }), o('geladeira', '20', 32000, { parcela: 4 }), o('agua', '25', 9000, { variavel: true }), o('faxina', '28', 20000), o('fora', '29', 1, { dispensada: true })];
  const lancamentos = [{ id: 1, ocorrencia_id: 'aluguel', valor_centavos: 180000 }, { id: 2, ocorrencia_id: 'internet', valor_centavos: 12500 }];
  const r = todoMes(contasDoMes({ ocorrencias, lancamentos, hoje: '2027-04-13' }));
  assert.deepEqual(r.linhas.map(l => [l.id, l.falta, Boolean(l.lancamento)]), [['luz', true, false], ['agua', false, false], ['faxina', false, false], ['internet', false, true], ['aluguel', false, true]]);
  assert.equal(r.total, 180000 + 12500 + 16000 + 9000 + 20000); // o que entrou vale pelo que veio, não pelo previsto
  assert.deepEqual(todoMes(contasDoMes({ ocorrencias: [], lancamentos: [], hoje: '2027-04-13' })), { linhas: [], total: 0 });
});

test('parceladas do mês: a parcela de agora, quando termina e quanto falta', () => {
  const geladeira = conta({ id: 'g', descricao: 'Geladeira', dia: 8, quem_paga: 'a', parcelas: 10, parcela_inicial: 3, valor_centavos: 32000 }); // a 3ª em abril, a 10ª em novembro
  const vez = (id, mes, parcela, r) => ({ id, conta_id: 'g', mes_id: mes, competencia: mes === 'abril' ? '2027-04' : '2027-05', dia: mes === 'abril' ? '2027-04-08' : '2027-05-08', descricao: 'Geladeira', categoria: 'casa', quem_paga: 'a', previsto_centavos: 32000, parcela, dispensada: false, ...r });
  const maio = { id: 'maio', ...MAIO }, abril = { id: 'abril', ...ABRIL };
  const em = (mes, lancamentos, contas = [geladeira], ocorrencias = [vez('o3', 'abril', 3), vez('o4', 'maio', 4)]) => parceladasDoMes({ contas, ocorrencias, lancamentos, mes });
  const l = (id, valor = 32000) => ({ ocorrencia_id: id, valor_centavos: valor, pago_por: 'b' });
  const [g] = em(maio, [l('o3')]).lista;
  assert.deepEqual([g.id, g.parcela, g.parcelas, g.valor, g.entrou, g.falta, g.quando, g.texto, g.quem], ['o4', 4, 10, 32000, false, 7 * 32000, 'Termina em novembro', 'Parcela 4 de 10', 'a']);
  const [depois] = em(maio, [l('o3'), l('o4', 32100)]).lista;
  assert.deepEqual([depois.valor, depois.entrou, depois.falta, depois.quem], [32100, true, 6 * 32000, 'b']); // a que entrou não falta mais
  assert.equal(em(maio, [l('o4', 32100)]).total, 32100);
  assert.equal(em(abril, [l('o3'), l('o4')]).lista[0].falta, 6 * 32000); // olhando abril, a de maio já entrou também
  // um ano adiante, o ano é dito
  assert.equal(em(maio, [], [{ ...geladeira, parcelas: 12, parcela_inicial: 1 }], [vez('o', 'maio', 2)]).lista[0].quando, 'Termina em março de 2028');
});

test('parceladas do mês: a última, a que ainda vai começar, a encerrada e a que não teve', () => {
  const maio = { id: 'maio', ...MAIO };
  const c = r => conta({ id: 'c', descricao: 'Sofá', dia: 10, quem_paga: 'a', parcelas: 3, valor_centavos: 5000, primeira_competencia: '2027-03', ...r });
  const o = (parcela, r) => ({ id: 'o', conta_id: 'c', mes_id: 'maio', competencia: '2027-05', dia: '2027-05-10', descricao: 'Sofá', categoria: 'casa', quem_paga: 'a', previsto_centavos: 5000, parcela, dispensada: false, ...r });
  const um = (contas, ocorrencias = [], lancamentos = []) => parceladasDoMes({ contas, ocorrencias, lancamentos, mes: maio }).lista.map(x => [x.feitas, x.parcela, x.quando, x.texto, x.falta]);
  assert.deepEqual(um([c()], [o(3)]), [[2, 3, 'Última parcela', 'Parcela 3 de 3', 5000]]);
  assert.deepEqual(um([c()], [o(3)], [{ ocorrencia_id: 'o', valor_centavos: 5000, pago_por: 'a' }]), [[2, 3, 'Última parcela', 'Parcela 3 de 3', 0]]);
  assert.deepEqual(um([c({ primeira_competencia: '2027-06' })]), [[0, null, 'Começa em junho', '3 parcelas', 15000]]);
  assert.deepEqual(um([c({ primeira_competencia: '2027-06', parcela_inicial: 2 })]), [[1, null, 'Começa em junho', 'Faltam 2 de 3', 10000]]);
  assert.deepEqual(um([c({ primeira_competencia: '2027-01' })]), []); // acabou em março
  assert.deepEqual(um([c({ parcelas: 6, ultima_competencia: '2027-04' })]), []); // encerrada
  assert.deepEqual(um([c({ parcelas: 6 })], [o(3, { dispensada: true })]), [[3, null, 'Continua em junho', 'Faltam 3 de 6', 15000]]); // neste mês não teve
  assert.deepEqual(um([c({ parcelas: null })]), []);
  const dois = parceladasDoMes({ contas: [c({ primeira_competencia: '2027-06' }), c({ id: 'd', descricao: 'Fogão' })], ocorrencias: [{ ...o(3), id: 'x', conta_id: 'd' }], lancamentos: [], mes: maio });
  assert.deepEqual([dois.lista.map(x => x.conta), dois.total], [['d', 'c'], 5000]); // as deste mês primeiro, e só elas somam
});

test('quantas linhas à vista: nunca esconde uma só', () => {
  assert.deepEqual([0, 3, 4, 5, 6, 12].map(n => aVistaDe(n, 4)), [0, 3, 4, 5, 4, 4]);
});

test('conta nova: começa neste mês, e só pergunta quando o dia já passou', () => {
  const vez = (dia, hoje, jaEntra, mes = ABRIL) => { const r = comecoDaConta({ dia, mes, hoje, jaEntra }); return [r.passou, r.competencia]; };
  assert.deepEqual(vez(12, '2027-04-12'), [false, '2027-04']);
  assert.deepEqual(vez(5, '2027-04-12'), [true, '2027-04']);
  assert.deepEqual(vez(5, '2027-04-12', false), [true, '2027-05']);
  assert.deepEqual(vez(12, '2027-04-12', false), [false, '2027-04']);
  assert.deepEqual(vez(31, '2027-04-12'), [false, '2027-04']);
  const de20 = { inicio: '2027-04-20', fim: '2027-05-19' };
  assert.deepEqual(vez(5, '2027-04-25', true, de20), [false, '2027-05']);
  assert.deepEqual(vez(21, '2027-04-25', false, de20), [true, '2027-05']);
  const { pergunta, sim, nao } = comecoDaConta({ dia: 5, mes: ABRIL, hoje: '2027-04-12' });
  assert.deepEqual([pergunta, sim, nao], ['Já entra em abril?', 'Sim, dia 5', 'Só em maio']);
});

test('o pé do formulário', () => {
  assert.equal(fraseDaConta({ descricao: 'Luz', dia: 12, variavel: true }), 'Todo dia 12, o app pede o valor da luz.');
  assert.equal(fraseDaConta({ descricao: 'Gás', dia: 12, variavel: true }), 'Todo dia 12, o app pede o valor de Gás.');
  assert.equal(fraseDaConta({ descricao: ' ', dia: 12, variavel: true }), 'Todo dia 12, o app pede o valor.');
  assert.equal(fraseDaConta({ descricao: 'Aluguel', dia: 31, variavel: false }), 'Todo dia 31, ela entra sozinha na conta do mês. Em mês mais curto, no último dia.');
  assert.equal(fraseDaConta({ descricao: 'Geladeira', dia: 8, variavel: true, parcelada: true }), 'Todo dia 8, a parcela entra sozinha na conta do mês.');
});

test('o que falta e o que é enviado ao criar', () => {
  const f = { categoria: 'luz', descricao: ' Luz ', dia: 12, quemPaga: 'a', parcelada: false, variavel: true, valor: 20000, total: 0, parcelas: 10, inicial: 3, competencia: '2027-04' };
  assert.equal(faltaNaConta(f), null);
  assert.equal(faltaNaConta({ ...f, categoria: null }).campo, 'categoria');
  assert.equal(faltaNaConta({ ...f, descricao: '  ' }).campo, 'descricao');
  assert.equal(faltaNaConta({ ...f, valor: 0 }).campo, 'valor');
  assert.equal(faltaNaConta({ ...f, parcelada: true }).campo, 'total');
  assert.match(faltaNaConta({ ...f, parcelada: true, total: 9 }).texto, /em 10 parcelas/);
  assert.equal(faltaNaConta({ ...f, parcelada: true, total: 200000 }), null);
  assert.deepEqual(dadosDaConta(f), { descricao: 'Luz', categoria: 'luz', dia: 12, quem_paga: 'a', primeira_competencia: '2027-04', valor_centavos: 20000, variavel: true });
  assert.deepEqual(dadosDaConta({ ...f, parcelada: true, total: 200000 }), { descricao: 'Luz', categoria: 'luz', dia: 12, quem_paga: 'a', primeira_competencia: '2027-04', total_centavos: 200000, parcelas: 10, parcela_inicial: 3 });
});

test('editar envia só o que mudou, sobre o que entrou no mês', () => {
  const c = conta({ descricao: 'Luz', quem_paga: 'a', variavel: true, valor_centavos: 20000 });
  const antes = valoresDaConta({ conta: c, ocorrencia: { categoria: 'luz', descricao: 'Luz', quem_paga: 'a', previsto_centavos: 20000 }, lancamento: { valor_centavos: 18600, pago_por: 'b' } });
  assert.deepEqual(antes, { categoria: 'luz', descricao: 'Luz', dia: 5, quemPaga: 'b', valor: 18600 });
  assert.equal(mudancasDaConta(antes, { ...antes, descricao: 'Luz ' }).mudou, false);
  assert.deepEqual(mudancasDaConta(antes, { ...antes, valor: 18700 }), { dados: { valor_centavos: 18700 }, mudou: true, soODia: false, comDia: false });
  assert.deepEqual(mudancasDaConta(antes, { ...antes, dia: 9 }), { dados: { dia: 9 }, mudou: true, soODia: true, comDia: true });
});

test('quando vale a mudança', () => {
  const t = r => limpo(textosDeQuandoVale({ mes: MAIO, antes: { valor: 30000 }, ...r }));
  assert.deepEqual(t({ dados: { valor_centavos: 32000 }, fechado: ABRIL }), { titulo: 'De R$ 300,00 para R$ 320,00', soEste: 'Em junho volta para R$ 300,00.', soEstePode: true, proximos: 'Passa a ser R$ 320,00 todo mês.', fechado: 'Abril já está fechado e não muda.' });
  assert.deepEqual(t({ dados: { descricao: 'x', quem_paga: 'b' } }), { titulo: 'Muda o nome e quem paga', soEste: 'Em junho volta a ser como antes.', soEstePode: true, proximos: 'Vale também de junho em diante.', fechado: null });
  assert.equal(t({ dados: { valor_centavos: 32000, categoria: 'x' } }).titulo, 'De R$ 300,00 para R$ 320,00. Muda também a categoria');
  const comDia = t({ dados: { dia: 9, quem_paga: 'b' } });
  assert.equal(comDia.soEstePode, false);
  assert.match(comDia.proximos, /O dia 9 vale a partir de junho\.$/);
  assert.equal(t({ dados: { valor_centavos: 32000 }, variavel: true, preenchida: true }).proximos, 'O previsto passa a ser R$ 320,00 a partir de junho. Em maio continua R$ 300,00.');
  assert.equal(t({ dados: { quem_paga: 'b' }, parcelada: true }).soEste, 'As outras parcelas continuam como estão.');
});

test('encerrar: primeiro a partir do mês seguinte, com este como está; depois, o que sai também deste', () => {
  const t = r => limpo(textosDeEncerrar({ descricao: 'Faxina', mes: MAIO, ...r }));
  assert.deepEqual(t({ entrou: 30000, fechado: ABRIL }), {
    titulo: 'Encerrar faxina?', fechado: 'Abril já está fechado e não muda.',
    opcoes: [
      { alcance: 'depois', nome: 'A partir de junho', texto: 'Maio continua como está.' },
      { alcance: 'proximos', nome: 'Este e os próximos', texto: 'Sai de maio também, com os R$ 300,00 que já entraram.' },
      { alcance: 'este', nome: 'Só este mês', texto: 'Os R$ 300,00 saem da conta de maio. Em junho volta.' },
    ],
  });
  const parcela = t({ parcelada: true }).opcoes.map(o => o.texto);
  assert.deepEqual(parcela, ['Maio continua como está. As próximas parcelas não entram.', 'Sai de maio também. As próximas parcelas não entram.', 'Não entra em maio. As outras parcelas continuam.']);
  // Na última vez não há "a partir de"; sem vez em mês aberto, uma escolha só.
  assert.deepEqual(t({ ultima: true }).opcoes.map(o => o.alcance), ['proximos', 'este']);
  assert.deepEqual(t({ semVez: true }).opcoes, [{ alcance: 'proximos', nome: 'Daqui em diante', texto: 'Não entra em nenhum dos próximos meses.' }]);
  // Aberta por um mês antigo: o que já entrou nos seguintes sai, e é dito antes.
  assert.equal(t({ mes: ABRIL, depois: [{ mes: MAIO, valor: 30000 }] }).opcoes[0].texto, 'Abril continua como está. Saem os R$ 300,00 que já entraram em maio.');
});

test('encerrar: o que sai dos meses seguintes é o que já entrou em mês aberto e ninguém ajustou', () => {
  const oc = (id, competencia, resto) => ({ id, conta_id: 'c', competencia, mes_id: competencia, dispensada: false, ajustados: [], ...resto });
  const meses = [{ id: '2027-04', estado: 'aberto' }, { id: '2027-05', estado: 'fechado' }, { id: '2027-06', estado: 'aberto' }, { id: '2027-07', estado: 'aberto' }];
  const ocorrencias = [oc('a', '2027-04'), oc('b', '2027-05'), oc('d', '2027-06'), oc('e', '2027-07', { ajustados: ['descricao'] }), oc('f', '2027-06', { conta_id: 'outra' })];
  const lancamentos = ['a', 'b', 'd', 'e', 'f'].map(id => ({ ocorrencia_id: id, valor_centavos: 100 }));
  assert.deepEqual(saemDepois({ ocorrencia: ocorrencias[0], ocorrencias, lancamentos, meses }), [{ mes: meses[2], valor: 100 }]);
  assert.deepEqual(saemDepois({ ocorrencia: null, ocorrencias, lancamentos, meses }), []);
});

test('mudar só o dia diz quando vale: depois do último mês que já existe', () => {
  assert.equal(textoDoDiaNovo({ meses: [MAIO, ABRIL] }), 'Vale a partir de junho. Maio continua como está.');
  assert.match(textosDeQuandoVale({ mes: ABRIL, ultimo: MAIO, antes: { valor: 1 }, dados: { dia: 9, quem_paga: 'b' } }).proximos, /O dia 9 vale a partir de junho\.$/);
});

test('contas por pessoa: o que entrou por quem pagou, o que falta por quem costuma pagar, e a soma é a do mês', () => {
  const ocorrencias = [{ id: '1', quem_paga: 'a', previsto_centavos: 100 }, { id: '2', quem_paga: 'a', previsto_centavos: 200 }, { id: '3', quem_paga: 'b', previsto_centavos: 5 }, { id: '4', quem_paga: 'b', previsto_centavos: 7, dispensada: true }];
  const lancamentos = [{ ocorrencia_id: '1', pago_por: 'b', valor_centavos: 111 }];
  assert.deepEqual(contasPorPessoa({ ocorrencias, lancamentos, pessoas: ['a', 'b'] }), [{ pessoa: 'a', total: 200, falta: 200 }, { pessoa: 'b', total: 116, falta: 5 }]);
  // Uma conta de quem não está na lista: a soma não fecharia, e nada é mostrado.
  assert.equal(contasPorPessoa({ ocorrencias, lancamentos, pessoas: ['a'] }), null);
});

test('contas nos dias do mês: cada uma no dia dela, e por extenso para quem ouve', () => {
  const ocorrencias = [{ id: '1', categoria: 'aluguel', descricao: 'Aluguel', dia: '2027-04-05', previsto_centavos: 100 }, { id: '2', categoria: 'luz', descricao: 'Luz', dia: '2027-04-12', previsto_centavos: 200 }, { id: '3', dia: '2027-04-12', dispensada: true }];
  const r = contasNosDias({ mes: ABRIL, ocorrencias, lancamentos: [{ ocorrencia_id: '1', valor_centavos: 150 }], hoje: '2027-04-12' });
  assert.equal(r.dias.length, 30);
  assert.deepEqual(r.dias[4], { data: '2027-04-05', dia: 5, hoje: false, valor: 150, contas: [{ id: '1', categoria: 'aluguel', valor: 150, entrou: true }] });
  assert.deepEqual([r.dias[11].hoje, r.dias[11].contas.length], [true, 1]);
  assert.equal(limpo(r.falado), 'Dia 5: Aluguel, R$ 1,50, já entrou. Dia 12: Luz, R$ 2,00.');
});

test('não teve este mês', () => {
  assert.deepEqual(limpo(textosDeNaoTeve({ descricao: 'Luz', mes: ABRIL, previsto: 20000 })), { titulo: 'Não teve luz em abril?', texto: 'Os R$ 200,00 previstos saem da conta do mês. Em maio ela volta.' });
});

test('parcelas antes da primeira: "de antes da Casa" só quando são', () => {
  const compra = { total: 200000, parcelas: 10, inicial: 3, primeiraCompetencia: '2027-04', dia: 8 };
  assert.equal(textosDaParcela({ ...compra, casaDesde: '2027-04-01' }).antes, 'A 1ª e a 2ª são de antes da Casa e ficam com quem pagou.');
  assert.equal(textosDaParcela({ ...compra, casaDesde: '2027-02-01' }).antes, 'A 1ª e a 2ª são de meses anteriores e ficam com quem pagou.');
});

test('conta nova: todo reenvio leva o mesmo id', () => {
  const codigo = fs.readFileSync(new URL('../src/casa/Contas.jsx', import.meta.url), 'utf8');
  assert.match(codigo, /idRef\.current \?\?= novoId\(\)/);
  assert.equal(codigo.match(/novoId\(\)/g).length, 1);
});
