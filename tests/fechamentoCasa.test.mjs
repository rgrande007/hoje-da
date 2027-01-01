// Conferir, fechar, pagar e reabrir o mês da Casa.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acertoDoMes, linhasDoAcerto, podeFechar, oQueMudou, cabecalhoDoMes, peDoFechamento, textosDoPagamento, valorParaCopiar, textosDeReabrir,
  escolhasDoFechamento, linhaDaTransferencia, linhasParaDesfazer, instanteDoDia,
} from '../src/dados/regrasCasa.js';
import { CASOS_DO_ACERTO } from './casos-casa.mjs';

const limpo = v => (v == null ? v : JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' ')));
const A = 'pessoa-a', B = 'pessoa-b';
const membro = (pessoa, posicao, nome, entrou = '2027-01-01T12:00:00Z') => ({ pessoa, posicao, nome, entrou_em: entrou, saiu_em: null });
const DUAS = [membro(A, 1, 'Ana Teste'), membro(B, 2, 'Beto Teste')];
const abril = { id: 'abril', inicio: '2027-04-01', fim: '2027-04-30', estado: 'aberto', escolha: null, pessoa_1: A, pessoa_2: B };
const gasto = (valor, dia, resto) => ({ mes_id: 'abril', valor_centavos: valor, data: instanteDoDia(dia), dia, pago_por: A, criado_em: instanteDoDia(dia), alterado_em: instanteDoDia(dia), ...resto });
const linhas = (entrada, eu) => limpo(linhasDoAcerto({ acerto: acertoDoMes(entrada), eu, outro: eu === 1 ? 'Beto' : 'Ana' })).map(l => [l.rotulo, l.valor]);
const sorteio = semente => { let s = semente; return (min, max) => { s = (s * 48271) % 2147483647; return min + (s % (max - min + 1)); }; };

test('as linhas do acerto, pelos dois lados', () => {
  const e = { pago1: 201000, pago2: 385000 };
  assert.deepEqual(linhas(e, 1), [['Metade de cada um', 293000], ['Você já pagou', -201000], ['Falta você passar', 92000]]);
  assert.deepEqual(linhas(e, 2), [['Você já pagou', 385000], ['Metade de cada um', -293000], ['Falta você receber', 92000]]);
});

test('com transferência, quites, e com a conta que virou', () => {
  const t = (de, valor) => ({ de, valor });
  const pago = { pago1: 201000, pago2: 385000, transferencias: [t(1, 92000)] };
  assert.deepEqual(linhas(pago, 1).slice(2), [['Você já passou', -92000], ['Falta passar', 0]]);
  assert.deepEqual(linhas(pago, 2).slice(2), [['Ana já passou', -92000], ['Falta receber', 0]]);
  const virou = { pago1: 231000, pago2: 385000, transferencias: [t(1, 92000)] };
  assert.deepEqual(linhas(virou, 1), [['Você já pagou', 231000], ['Metade de cada um', -308000], ['Você já passou', 92000], ['Falta você receber', 15000]]);
  assert.deepEqual(linhas(virou, 2), [['Metade de cada um', 308000], ['Você já pagou', -385000], ['Ana já passou', 92000], ['Falta você passar', 15000]]);
  assert.deepEqual(linhas({ pago1: 500, pago2: 500 }, 1), [['Metade de cada um', 500], ['Você já pagou', -500], ['Falta passar', 0]]);
});

test('total ímpar: "Sua parte", porque as metades não são iguais', () => {
  assert.deepEqual(linhas({ pago1: 1000, pago2: 1003 }, 1), [['Sua parte', 1001], ['Você já pagou', -1000], ['Falta você passar', 1]]);
  assert.deepEqual(linhas({ pago1: 1000, pago2: 1003 }, 2), [['Você já pagou', 1003], ['Sua parte', -1002], ['Falta você receber', 1]]);
});

test('sem acerto não há linhas', () => {
  const acerto = acertoDoMes({ pago1: 148000, pago2: 0, semAcerto: true });
  assert.deepEqual(linhasDoAcerto({ acerto, eu: 1, outro: 'Beto', semAcerto: true }), []);
});

test('as linhas sempre somam o resultado, que é a falta do acerto', () => {
  const confere = (entrada, falta) => {
    for (const eu of [1, 2]) {
      const l = linhas(entrada, eu), fim = l.pop();
      assert.equal(l.reduce((s, x) => s + x[1], 0), fim[1]);
      assert.equal(fim[1], Math.abs(falta));
      if (falta) assert.equal(fim[0], (falta > 0) === (eu === 1) ? 'Falta você passar' : 'Falta você receber');
      for (const [, v] of [...l, fim]) assert.ok(!Object.is(v, -0));
    }
  };
  for (const c of CASOS_DO_ACERTO) confere(c.entrada, c.falta);
  const n = sorteio(31);
  for (let i = 0; i < 2000; i++) {
    const teto = i % 2 ? 9 : 900000;
    const entrada = { pago1: n(0, teto), pago2: n(0, teto), transferencias: Array.from({ length: n(0, 3) }, () => ({ de: n(1, 2), valor: n(1, teto) })) };
    confere(entrada, acertoDoMes(entrada).falta);
  }
});

const LUZ = { id: 'luz', mes_id: 'abril', descricao: 'Luz', dia: '2027-04-12', dispensada: false };
const pode = resto => podeFechar({ mes: abril, hoje: '2027-05-01', membros: DUAS, ocorrencias: [], lancamentos: [], ...resto });

test('dá para fechar a partir do dia seguinte ao fim', () => {
  assert.deepEqual(pode({ hoje: '2027-04-30' }), { pode: false, motivo: 'Dá para fechar a partir de 1º de maio.', pede: null });
  assert.deepEqual(pode(), { pode: true, motivo: null, pede: null });
  assert.equal(pode({ mes: { ...abril, inicio: '2028-02-10', fim: '2028-03-09' }, hoje: '2028-03-09' }).motivo, 'Dá para fechar a partir de 10 de março.');
});

test('conta sem valor impede, com o nome dela', () => {
  assert.equal(pode({ ocorrencias: [LUZ] }).motivo, 'Falta preencher: Luz.');
  assert.equal(pode({ ocorrencias: [LUZ, { ...LUZ, id: 'agua', descricao: 'Água', dia: '2027-04-10' }] }).motivo, 'Falta preencher: Água e Luz.');
  assert.equal(pode({ ocorrencias: ['a', 'b', 'c'].map(id => ({ ...LUZ, id, descricao: id })) }).motivo, 'Falta preencher: a, b e c.');
  assert.equal(pode({ ocorrencias: [LUZ], lancamentos: [gasto(1, '2027-04-12', { ocorrencia_id: 'luz' })] }).pode, true);
  assert.equal(pode({ ocorrencias: [{ ...LUZ, dispensada: true }] }).pode, true);
  assert.equal(pode({ ocorrencias: [{ ...LUZ, mes_id: 'maio' }] }).pode, true);
});

test('uma pessoa só, mês já fechado e lançamento à espera de envio', () => {
  assert.equal(pode({ membros: [DUAS[0]] }).motivo, 'Dá para fechar quando a outra pessoa entrar na Casa.');
  assert.equal(pode({ membros: [DUAS[0], { ...DUAS[1], saiu_em: '2027-04-20T12:00:00Z' }] }).pode, false);
  assert.equal(pode({ mes: { ...abril, estado: 'fechado' } }).motivo, 'Abril já foi fechado.');
  assert.equal(pode({ lancamentos: [gasto(1, '2027-04-12', { aguardando: true })] }).motivo, '1 lançamento ainda espera envio.');
  assert.equal(pode({ lancamentos: [1, 2].map(v => gasto(v, '2027-04-12', { aguardando: true })) }).motivo, '2 lançamentos ainda esperam envio.');
  assert.equal(pode({ lancamentos: [gasto(1, '2027-05-01', { aguardando: true, mes_id: 'maio' })] }).pode, true);
});

test('mês que terminou antes da entrada da segunda pessoa pede a escolha', () => {
  const entrou = instante => [DUAS[0], membro(B, 2, 'Beto', instante)];
  assert.deepEqual(pode({ membros: entrou('2027-05-01T04:00:00Z') }), { pode: true, motivo: null, pede: 'escolha' });
  assert.equal(pode({ membros: entrou('2027-05-01T01:00:00Z') }).pede, null); // ainda 30 de abril em Brasília
  // Quem criou a casa também pode ter entrado depois: vale a última entrada, seja de quem for.
  assert.equal(pode({ membros: [membro(A, 1, 'Ana', '2027-05-03T12:00:00Z'), DUAS[1]] }).pede, 'escolha');
});

test('as duas escolhas, cada uma com o que resulta', () => {
  const e = eu => limpo(escolhasDoFechamento({ mes: abril, pago1: 148000, pago2: 0, membros: [DUAS[0], membro(B, 2, 'Beto', '2027-05-02T12:00:00Z')], eu }));
  assert.deepEqual(e(A), {
    texto: 'Abril terminou antes de Beto entrar. Você pagou R$ 1.480,00.',
    opcoes: [{ id: 'dividir', titulo: 'Dividir ao meio', texto: 'Beto passa R$ 740,00 para você.' },
      { id: 'sem_acerto', titulo: 'Encerrar sem acerto', texto: 'Cada um fica com o que pagou. Ninguém passa nada.' }],
  });
  assert.equal(e(B).texto, 'Abril terminou antes de você entrar. Ana pagou R$ 1.480,00.');
  assert.equal(e(B).opcoes[0].texto, 'Você passa R$ 740,00 para Ana.');
  const zero = escolhasDoFechamento({ mes: abril, pago1: 0, pago2: 0, membros: DUAS, eu: A });
  assert.equal(zero.opcoes[0].texto, 'Ninguém passa nada.');
  assert.equal(zero.texto, 'Nenhum gasto registrado.');
  // Quem entrou depois também pode ter pago: os dois aparecem.
  const dois = eu => limpo(escolhasDoFechamento({ mes: abril, pago1: 60000, pago2: 1, membros: [DUAS[0], membro(B, 2, 'Beto', '2027-05-02T12:00:00Z')], eu })).texto;
  assert.equal(dois(A), 'Abril terminou antes de Beto entrar. Você pagou R$ 600,00, e Beto pagou R$ 0,01.');
  assert.equal(dois(B), 'Abril terminou antes de você entrar. Você pagou R$ 0,01, e Ana pagou R$ 600,00.');
  assert.equal(limpo(escolhasDoFechamento({ mes: abril, pago1: 0, pago2: 500, membros: DUAS, eu: A })).texto, 'Beto pagou R$ 5,00.');
  // Com algo já passado, o banco não aceita encerrar sem acerto.
  const comTransferencia = escolhasDoFechamento({ mes: abril, pago1: 148000, pago2: 0, membros: DUAS, eu: A, transferencias: [{ mes_id: 'abril', de: B, valor_centavos: 74000 }] });
  assert.deepEqual(comTransferencia.opcoes.map(o => [o.id, o.texto]), [['dividir', 'Vocês já estão quites.']]);
});

const reaberto = { ...abril, antes_1_centavos: 201000, antes_2_centavos: 385000, mudou_desde: '2027-05-01T15:00:00Z', reaberto_em: '2027-05-12T12:00:00Z', reaberto_por: B };
const BASE = [gasto(201000, '2027-04-05', { criado_por: A }), gasto(385000, '2027-04-06', { pago_por: B, criado_por: B })];

test('o que mudou desde o fechamento', () => {
  assert.equal(oQueMudou({ mes: abril, lancamentos: BASE }), null);
  assert.deepEqual(oQueMudou({ mes: reaberto, lancamentos: BASE }),
    { entraram: [], alterados: [], saiu: false, antes: { pago1: 201000, pago2: 385000 }, agora: { pago1: 201000, pago2: 385000 } });
  const novo = gasto(10000, '2027-04-28', { pago_por: B, criado_em: '2027-05-12T13:00:00Z', alterado_em: '2027-05-12T13:00:00Z' });
  const r = oQueMudou({ mes: reaberto, lancamentos: [...BASE, novo, { ...novo, mes_id: 'maio' }] });
  assert.deepEqual([r.entraram, r.alterados, r.saiu, r.agora], [[novo], [], false, { pago1: 201000, pago2: 395000 }]);
});

test('o alterado aparece uma vez só, e o apagado, sem nome', () => {
  const mudado = { ...BASE[0], valor_centavos: 200000, alterado_em: '2027-05-12T13:00:00Z' };
  const r = oQueMudou({ mes: reaberto, lancamentos: [mudado, BASE[1]] });
  assert.deepEqual([r.entraram, r.alterados, r.agora.pago1], [[], [mudado], 200000]);
  const s = oQueMudou({ mes: reaberto, lancamentos: [BASE[1]] });
  assert.deepEqual([s.entraram, s.alterados, s.saiu, s.agora], [[], [], true, { pago1: 0, pago2: 385000 }]);
  // No mesmo instante do fechamento, já estava na conta.
  assert.deepEqual(oQueMudou({ mes: reaberto, lancamentos: [{ ...BASE[0], criado_em: reaberto.mudou_desde, alterado_em: reaberto.mudou_desde }, BASE[1]] }).entraram, []);
  // O que ainda espera envio entrou depois, mesmo sem data do banco.
  const esperando = { ...gasto(5, '2027-04-28'), criado_em: undefined, alterado_em: undefined, aguardando: true };
  assert.deepEqual(oQueMudou({ mes: reaberto, lancamentos: [...BASE, esperando] }).entraram, [esperando]);
});

test('o cabeçalho do mês em cada estado', () => {
  const c = (mes, hoje = '2027-05-12', eu = A, membros = DUAS) => cabecalhoDoMes({ mes: { ...abril, ...mes }, hoje, membros, eu });
  assert.deepEqual(c({}, '2027-04-12'), { periodo: '1 a 30 de abril', linha: 'Dia 12 de 30' });
  assert.equal(c({}, '2027-05-01').linha, 'Terminou ontem');
  assert.equal(c({}, '2027-05-02').linha, 'Terminou em 30 de abril');
  const fechado = { estado: 'fechado', fechado_por: B, fechado_em: '2027-05-02T01:00:00Z' };
  assert.equal(c(fechado).linha, 'Fechado por Beto em 1º de maio');
  assert.equal(c(fechado, '2027-05-12', B).linha, 'Fechado por você em 1º de maio');
  assert.equal(c({ ...fechado, estado: 'pago', pago_por: A, pago_em: '2027-05-10T12:00:00Z' }).linha, 'Marcado por você em 10 de maio');
  // Fechou já quites: ninguém marcou nada.
  assert.equal(c({ ...fechado, estado: 'pago' }).linha, 'Fechado por Beto em 1º de maio');
  assert.equal(c({ ...fechado, estado: 'pago', escolha: 'sem_acerto' }).linha, 'Encerrado sem acerto por Beto em 1º de maio');
  assert.equal(c({ ...fechado, escolha: 'dividir' }).linha, 'Dividido ao meio por Beto em 1º de maio');
  assert.equal(c({ reaberto_por: B, reaberto_em: '2027-05-12T12:00:00Z' }).linha, 'Reaberto por Beto em 12 de maio');
  assert.equal(c({}, '2027-05-12', A, [DUAS[0], membro(B, 2, 'Beto', '2027-05-04T12:00:00Z')]).linha, 'Terminou antes de Beto entrar');
  assert.equal(c({ ...fechado, fechado_por: 'quem-saiu' }).linha, 'Fechado pela outra pessoa em 1º de maio');
});

test('o pé do fechamento', () => {
  const p = (mes, hoje, resto) => peDoFechamento({ mes: { ...abril, ...mes }, hoje, membros: DUAS, eu: A, lancamentos: BASE, ...resto });
  assert.equal(p({}, '2027-05-01'), 'O último lançamento de Beto foi em 6 de abril. Depois de fechar, abril só muda se for reaberto.');
  assert.equal(p({}, '2027-05-01', { eu: B }), 'O último lançamento de Ana foi em 5 de abril. Depois de fechar, abril só muda se for reaberto.');
  assert.equal(p({}, '2027-05-01', { lancamentos: [] }), 'Nenhuma compra lançada por Beto em abril. Depois de fechar, abril só muda se for reaberto.');
  // A conta que entra sozinha não é lançamento de ninguém.
  assert.match(p({}, '2027-05-01', { lancamentos: [gasto(5, '2027-04-30', { pago_por: B, criado_por: B, origem: 'conta_fixa', ocorrencia_id: 'x' })] }), /^Nenhuma compra lançada por Beto/);
  // Conta quem lançou, e não quem pagou.
  assert.match(p({}, '2027-05-01', { lancamentos: [gasto(5, '2027-04-30', { pago_por: A, criado_por: B })] }), /Beto foi em 30 de abril/);
  const fechado = { estado: 'fechado', pagar_ate: '2027-05-10' };
  assert.equal(p(fechado, '2027-05-10'), 'Combinado para segunda, 10 de maio.');
  assert.equal(p(fechado, '2027-05-11'), 'O dia 10 já passou: combinem quando.');
  assert.equal(p({ estado: 'pago' }, '2027-05-11'), 'Nada mais a passar em abril.');
  assert.equal(p({ reaberto_em: '2027-05-05T12:00:00Z', pagar_ate: '2027-05-10' }, '2027-05-06', { transferido: 92000 }), 'O que já foi passado continua valendo.');
  assert.equal(p({ reaberto_em: '2027-05-05T12:00:00Z', pagar_ate: '2027-05-10' }, '2027-05-12', { transferido: 92000 }),
    'O que já foi passado continua valendo. O dia 10 já passou: combinem quando.');
});

const pagar = resto => limpo(textosDoPagamento({ falta: 92000, eu: 1, outro: 'Beto', valor: 92000, mes: abril, ...resto }));

test('registrar o pagamento: tudo, uma parte ou mais do que faltava', () => {
  assert.deepEqual(pagar(), { pergunta: 'Quanto você passou para Beto?', tudo: 'Passei tudo', botao: 'Registrar R$ 920,00', resto: 'Com isso, vocês ficam quites.', nota: null });
  assert.deepEqual([pagar({ eu: 2, outro: 'Ana' }).pergunta, pagar({ eu: 2, outro: 'Ana' }).tudo], ['Quanto Ana passou para você?', 'Recebi tudo']);
  const parte = pagar({ valor: 50000 });
  assert.deepEqual([parte.botao, parte.resto, parte.nota], ['Registrar R$ 500,00', 'Ainda faltam R$ 420,00', 'Abril continua a pagar até completar R$ 920,00.']);
  assert.equal(pagar({ valor: 91999 }).resto, 'Ainda falta R$ 0,01');
  assert.equal(pagar({ valor: 92001 }).resto, 'É R$ 0,01 a mais que o que faltava. Depois, Beto passa essa diferença para você.');
  assert.equal(pagar({ valor: 100000, eu: 2, outro: 'Ana' }).resto, 'São R$ 80,00 a mais que o que faltava. Depois, você passa essa diferença para Ana.');
  assert.deepEqual([pagar({ valor: 0 }).botao, pagar({ valor: 0 }).resto], [null, null]);
  // Falta negativa: agora é a pessoa 2 que passa.
  assert.equal(pagar({ falta: -500, valor: 500 }).pergunta, 'Quanto Beto passou para você?');
  // Com uma parte já registrada, o total combinado é maior do que o que falta.
  assert.equal(pagar({ falta: 42000, transferido: 50000, valor: 1000 }).nota, 'Abril continua a pagar até completar R$ 920,00.');
});

test('o valor copiado é só o número', () => {
  assert.deepEqual([92000, -92000, 105000, 5].map(valorParaCopiar), ['920,00', '920,00', '1050,00', '0,05']);
});

test('a linha de cada transferência', () => {
  const t = { de: A, para: B, valor_centavos: 50000, em: '2027-05-05T12:00:00Z', marcado_por: A };
  assert.deepEqual(limpo(linhaDaTransferencia(t, { membros: DUAS, eu: A })), { titulo: 'R$ 500,00 para Beto', texto: 'Dia 5 de maio, registrado por você' });
  assert.deepEqual(limpo(linhaDaTransferencia(t, { membros: DUAS, eu: B })), { titulo: 'R$ 500,00 para você', texto: 'Dia 5 de maio, registrado por Ana' });
});

test('por que reabrir', () => {
  const r = (estado, transferido, eu = 1) => limpo(textosDeReabrir({ mes: { ...abril, estado }, transferido, eu, outro: eu === 1 ? 'Beto' : 'Ana' }));
  assert.deepEqual(r('pago', 92000), {
    titulo: 'Por que reabrir abril?',
    opcoes: [{ id: 'mudar', titulo: 'Mudar lançamentos', texto: 'Os R$ 920,00 que você passou continuam valendo. Só a diferença aparece.' },
      { id: 'desfazer', titulo: 'O pagamento não aconteceu', texto: 'Abril volta para “A pagar”, com R$ 920,00. Os lançamentos ficam como estão.' }],
    aviso: 'Beto vai ver que você reabriu, e o dia.',
  });
  assert.equal(r('pago', 92000, 2).opcoes[0].texto, 'Os R$ 920,00 que Ana passou continuam valendo. Só a diferença aparece.');
  assert.equal(r('pago', 1).opcoes[0].texto, 'O valor de R$ 0,01 que você passou continua valendo. Só a diferença aparece.');
  // Sem nada passado não há pagamento a desfazer.
  assert.deepEqual(r('fechado', 0).opcoes, [{ id: 'mudar', titulo: 'Mudar lançamentos', texto: 'Abril volta para “Falta fechar” até vocês fecharem de novo.' }]);
  // O banco desfaz um pagamento por vez: com mais de um, o mês não volta com o valor inteiro.
  const d = (estado, resto) => limpo(textosDeReabrir({ mes: { ...abril, estado }, eu: 1, outro: 'Beto', ...resto })).opcoes[1];
  const dois = d('pago', { transferido: 92000, pagamentos: 2 });
  assert.deepEqual([dois.titulo, dois.texto], ['Um pagamento não aconteceu', 'Escolha qual na lista de pagamentos. Abril volta para “A pagar”, com o valor dele.']);
  // Pagamentos que se anulam também podem não ter acontecido.
  assert.equal(d('pago', { transferido: 0, pagamentos: 2 }).id, 'desfazer');
  assert.equal(d('fechado', { falta: 500, transferido: 0, pagamentos: 2 }).texto, 'Escolha qual na lista de pagamentos. O valor a passar é refeito sem ele.');
  assert.equal(d('aberto', { transferido: 500, pagamentos: 1 }), undefined);
  assert.equal(d('fechado', { falta: 500, transferido: 0, pagamentos: 0 }), undefined);
});

test('desfazer o único pagamento de um mês ainda a pagar: o que passa a faltar, e quem passa', () => {
  const d = (falta, transferido, eu = 1) => limpo(textosDeReabrir({ mes: { ...abril, estado: 'fechado' }, falta, transferido, pagamentos: 1, eu, outro: eu === 1 ? 'Beto' : 'Ana' })).opcoes[1].texto;
  assert.equal(d(42000, 50000), 'Abril continua “A pagar”. Sem ele, você passa R$ 920,00 para Beto. Os lançamentos ficam como estão.');
  assert.equal(d(42000, 50000, 2), 'Abril continua “A pagar”. Sem ele, Ana passa R$ 920,00 para você. Os lançamentos ficam como estão.');
  // Pagou a mais: sem o pagamento, quem passa troca.
  assert.equal(d(-18, 92000), 'Abril continua “A pagar”. Sem ele, você passa R$ 919,82 para Beto. Os lançamentos ficam como estão.');
  // Depois de reabrir e mudar, o pagamento pode ser a diferença inteira.
  assert.equal(d(-500, 500), 'Sem ele, vocês ficam quites. Os lançamentos ficam como estão.');
});

test('escolher qual pagamento não aconteceu: os do mês, do mais novo ao mais antigo', () => {
  const t = (id, valor, dia, resto) => ({ id, mes_id: 'abril', de: A, para: B, valor_centavos: valor, marcado_por: A, em: instanteDoDia(dia), ...resto });
  const lista = [t('t1', 50000, '2027-05-05'), t('t2', 42000, '2027-05-09', { marcado_por: B }), t('outro', 100, '2027-05-10', { mes_id: 'marco' }), t('t3', 1, '2027-05-07', { de: B, para: A })];
  const antes = JSON.stringify(lista);
  assert.deepEqual(limpo(linhasParaDesfazer({ mes: abril, transferencias: lista, membros: DUAS, eu: A })), [
    { id: 't2', titulo: 'R$ 420,00 para Beto', texto: 'Dia 9 de maio, registrado por Beto' },
    { id: 't3', titulo: 'R$ 0,01 para você', texto: 'Dia 7 de maio, registrado por você' },
    { id: 't1', titulo: 'R$ 500,00 para Beto', texto: 'Dia 5 de maio, registrado por você' },
  ]);
  assert.equal(JSON.stringify(lista), antes);
  assert.deepEqual(linhasParaDesfazer({ mes: abril, transferencias: [], membros: DUAS, eu: A }), []);
});
