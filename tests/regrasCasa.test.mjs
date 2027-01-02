// Contas e datas da Casa (src/dados/regrasCasa.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acertoDoMes, mesQueContem, proximoMes, nomeDoMes, prazoDoAcerto, hojeDaCasa, diaDeBrasilia,
  instanteDoDia, valorDaParcela, ocorrenciasNoPeriodo, contaDaCasa, possivelRepetido, textosDeHoje,
} from '../src/dados/regrasCasa.js';
import { CASOS_DO_ACERTO, CASOS_DO_MES, CASOS_DO_PROXIMO, CASOS_DA_PARCELA } from './casos-casa.mjs';

// Auxiliares do teste: contas de dia em UTC, sem passar pelas funções testadas.
const somarDias = (dia, n) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const maisUm = dia => somarDias(dia, 1);
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Sorteio com semente fixa: a falha se repete igual em qualquer máquina.
function sorteio(semente) {
  let s = semente;
  return (min, max) => {
    s = (s * 48271) % 2147483647;
    return min + (s % (max - min + 1));
  };
}

// ─── Acerto ─────────────────────────────────────────────────────────────────
for (const c of CASOS_DO_ACERTO) {
  const { pago1, pago2, transferencias } = c.entrada;
  test(`acerto de ${pago1} e ${pago2} com ${transferencias.length} transferência(s): falta ${c.falta}`, () => {
    const r = acertoDoMes(c.entrada);
    assert.equal(r.total, pago1 + pago2);
    assert.deepEqual([r.parte1, r.parte2, r.acerto, r.falta], [c.parte1, c.parte2, c.acerto, c.falta]);
    assert.equal(r.transferido, c.acerto - c.falta);
  });
}

test('as partes somam o total e zero nunca é −0', () => {
  for (const c of CASOS_DO_ACERTO) {
    const r = acertoDoMes(c.entrada);
    assert.equal(r.parte1 + r.parte2, r.total);
    assert.ok(!Object.is(r.falta, -0));
  }
  assert.equal(acertoDoMes({ pago1: 0, pago2: 9000, semAcerto: true }).falta, 0);
  for (const r of [acertoDoMes({ pago1: 0, pago2: 0 }), acertoDoMes({ pago1: 1, pago2: 0 }), acertoDoMes({ pago1: 0, pago2: 1 })]) {
    for (const v of Object.values(r)) assert.ok(!Object.is(v, -0));
  }
});

test('sem acerto, ninguém deve nada e a parte de cada uma é o que pagou', () => {
  assert.deepEqual(acertoDoMes({ pago1: 1000, pago2: 9001, semAcerto: true }),
    { total: 10001, parte1: 1000, parte2: 9001, acerto: 0, transferido: 0, falta: 0 });
});

test('qualquer valor: as partes somam o total, o centavo ímpar é de quem transfere e a transferência quita', () => {
  const n = sorteio(7);
  for (let i = 0; i < 3000; i++) {
    const teto = i % 2 ? 50 : 5_000_000;
    const pago1 = n(0, teto), pago2 = n(0, teto);
    const transferencias = Array.from({ length: n(0, 3) }, () => ({ de: n(1, 2), valor: n(1, teto + 1) }));
    const r = acertoDoMes({ pago1, pago2, transferencias });
    assert.equal(r.parte1 + r.parte2, pago1 + pago2);
    assert.ok(Math.abs(r.parte1 - r.parte2) <= 1);
    assert.ok(Math.abs(r.acerto) * 2 <= Math.abs(pago2 - pago1));
    // Quem recebe nunca fica com a parte menor.
    if (r.acerto > 0) assert.ok(r.parte1 <= r.parte2);
    if (r.acerto < 0) assert.ok(r.parte2 <= r.parte1);
    const quita = r.falta > 0 ? [{ de: 1, valor: r.falta }] : r.falta < 0 ? [{ de: 2, valor: -r.falta }] : [];
    const depois = acertoDoMes({ pago1, pago2, transferencias: [...transferencias, ...quita] });
    assert.equal(depois.falta, 0);
    assert.equal(depois.transferido, depois.acerto);
    // Trocar as pessoas de lugar troca o sinal.
    assert.equal(acertoDoMes({ pago1: pago2, pago2: pago1 }).acerto + r.acerto, 0);
  }
});

// ─── Meses e datas ──────────────────────────────────────────────────────────
for (const c of CASOS_DO_MES) {
  test(`o mês que contém ${c.dia}, começando no dia ${c.diaInicio}`, () => {
    assert.deepEqual(mesQueContem(c.dia, c.diaInicio), { inicio: c.inicio, fim: c.fim });
  });
}

for (const c of CASOS_DO_PROXIMO) {
  test(`depois de ${c.fimAnterior}, com início no dia ${c.diaInicio}: até ${c.fim}`, () => {
    assert.deepEqual(proximoMes(c.fimAnterior, c.diaInicio), { inicio: c.inicio, fim: c.fim });
  });
}

test('os meses se encostam, sem buraco nem sobra, para todo dia de início', () => {
  for (let d = 1; d <= 28; d++) {
    let m = mesQueContem('2027-01-15', d);
    for (let i = 0; i < 30; i++) {
      const p = proximoMes(m.fim, d);
      assert.deepEqual(p, mesQueContem(p.inicio, d));
      assert.equal(maisUm(m.fim), p.inicio);
      m = p;
    }
  }
});

test('mudando o dia de início, o mês de transição tem de 15 a 45 dias e o seguinte volta ao normal', () => {
  const n = sorteio(11);
  for (let i = 0; i < 3000; i++) {
    const fimAnterior = somarDias('2027-01-01', n(0, 1500)), dia = n(1, 28);
    const m = proximoMes(fimAnterior, dia);
    assert.equal(m.inicio, maisUm(fimAnterior));
    const dias = diasEntre(m.inicio, m.fim) + 1;
    assert.ok(dias >= 15 && dias <= 45, `${fimAnterior} dia ${dia}: ${dias} dias`);
    assert.deepEqual(proximoMes(m.fim, dia), mesQueContem(maisUm(m.fim), dia));
  }
});

test('nome do mês', () => {
  assert.equal(nomeDoMes({ inicio: '2027-04-10', fim: '2027-05-09' }), 'Abril');
  assert.equal(nomeDoMes({ inicio: '2027-01-28', fim: '2027-02-27' }), 'Fevereiro');
  assert.equal(nomeDoMes({ inicio: '2027-02-28', fim: '2027-03-27' }), 'Março');
  assert.equal(nomeDoMes({ inicio: '2027-04-15', fim: '2027-05-14' }), 'Abril');
  assert.equal(nomeDoMes({ inicio: '2027-04-16', fim: '2027-05-15' }), 'Maio');
  assert.equal(nomeDoMes({ inicio: '2026-12-28', fim: '2027-01-27' }), 'Janeiro');
});

test('às 23h30 de Brasília ainda é o mesmo dia', () => {
  assert.equal(diaDeBrasilia('2027-05-01T02:30:00Z'), '2027-04-30');
  assert.equal(diaDeBrasilia(instanteDoDia('2027-04-30')), '2027-04-30');
});

test('o dia vira à meia-noite de Brasília, também na virada do ano', () => {
  assert.equal(diaDeBrasilia('2027-01-01T02:59:59Z'), '2026-12-31');
  assert.equal(diaDeBrasilia('2027-01-01T03:00:00Z'), '2027-01-01');
  assert.equal(diaDeBrasilia(new Date('2028-03-01T02:00:00Z')), '2028-02-29');
  assert.equal(diaDeBrasilia(Date.parse('2027-05-01T03:00:00Z')), '2027-05-01');
  assert.equal(instanteDoDia('2027-04-30'), '2027-04-30T15:00:00.000Z');
});

test('aparelho adiantado ou atrasado dois dias dá o mesmo hoje', () => {
  const servidor = Date.parse('2027-04-30T15:00:00Z'), dois = 2 * 864e5;
  for (const erro of [-dois, 0, dois]) assert.equal(hojeDaCasa(servidor + erro, -erro), '2027-04-30');
  assert.equal(hojeDaCasa(new Date(servidor), 0), '2027-04-30');
});

test('prazo do acerto: o primeiro dia combinado depois do fim', () => {
  assert.equal(prazoDoAcerto('2027-04-30', 10), '2027-05-10');
  assert.equal(prazoDoAcerto('2027-01-27', 28), '2027-01-28');
  assert.equal(prazoDoAcerto('2027-05-10', 10), '2027-06-10'); // o próprio dia do fim não serve
  assert.equal(prazoDoAcerto('2026-12-31', 10), '2027-01-10');
  assert.equal(prazoDoAcerto('2027-02-28', 28), '2027-03-28');
});

// ─── Parcelas e contas ──────────────────────────────────────────────────────
for (const c of CASOS_DA_PARCELA) {
  test(`${c.total} em ${c.n} vezes`, () => {
    assert.deepEqual(c.valores.map((_, i) => valorDaParcela(c.total, c.n, i + 1)), c.valores);
  });
}

test('as parcelas somam o total e só a primeira é diferente', () => {
  const n = sorteio(13);
  for (let k = 0; k < 2000; k++) {
    const vezes = n(2, 120), total = n(vezes, vezes + (k % 2 ? 200 : 3_000_000));
    const valores = Array.from({ length: vezes }, (_, i) => valorDaParcela(total, vezes, i + 1));
    assert.equal(valores.reduce((s, v) => s + v, 0), total);
    assert.ok(valores.every(v => Number.isInteger(v) && v > 0));
    assert.equal(new Set(valores.slice(1)).size, 1);
    assert.ok(valores[0] >= valores[1] && valores[0] - valores[1] < vezes);
  }
});

const conta = resto => ({
  primeira_competencia: '2027-04', ultima_competencia: null, dia: 5, valor_centavos: 30000,
  parcelas: null, parcela_inicial: 1, total_centavos: null, ...resto,
});
// As ocorrências de `quantos` meses da casa, a partir do que contém `dia`.
function aoLongoDe(c, dia, diaInicio, quantos) {
  const meses = [mesQueContem(dia, diaInicio)];
  while (meses.length < quantos) meses.push(proximoMes(meses.at(-1).fim, diaInicio));
  return meses.map(m => ocorrenciasNoPeriodo(c, m));
}

test('conta de todo mês: uma ocorrência, sem parcela', () => {
  assert.deepEqual(ocorrenciasNoPeriodo(conta(), { inicio: '2027-04-01', fim: '2027-04-30' }),
    [{ competencia: '2027-04', dia: '2027-04-05', parcela: null, valor: 30000 }]);
});

test('dia 31 cai no último dia do mês curto', () => {
  const dia31 = conta({ dia: 31, primeira_competencia: '2027-01' });
  const dias = aoLongoDe(dia31, '2027-01-01', 1, 4).map(o => o[0].dia);
  assert.deepEqual(dias, ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.equal(ocorrenciasNoPeriodo(dia31, { inicio: '2028-02-01', fim: '2028-02-29' })[0].dia, '2028-02-29');
});

test('a conta não gera antes da primeira competência nem depois da última', () => {
  assert.deepEqual(ocorrenciasNoPeriodo(conta({ primeira_competencia: '2027-05' }), { inicio: '2027-04-01', fim: '2027-04-30' }), []);
  const ateMaio = aoLongoDe(conta({ ultima_competencia: '2027-05' }), '2027-04-01', 1, 3).map(o => o.length);
  assert.deepEqual(ateMaio, [1, 1, 0]);
});

test('começar na parcela 3 de 10: de abril a novembro, e nada em dezembro', () => {
  const compra = conta({ valor_centavos: null, total_centavos: 200000, parcelas: 10, parcela_inicial: 3 });
  const meses = aoLongoDe(compra, '2027-04-01', 1, 9);
  assert.deepEqual(meses.map(o => o.map(p => p.parcela)), [[3], [4], [5], [6], [7], [8], [9], [10], []]);
  assert.equal(meses[7][0].competencia, '2027-11');
  assert.equal(meses.flat().reduce((s, p) => s + p.valor, 0), 160000);
});

test('parcelas com diferença de centavos, atravessando o ano', () => {
  const compra = conta({ valor_centavos: null, total_centavos: 10000, parcelas: 3, primeira_competencia: '2026-11' });
  const meses = aoLongoDe(compra, '2026-11-01', 1, 4).flat();
  assert.deepEqual(meses.map(p => [p.competencia, p.parcela, p.valor]),
    [['2026-11', 1, 3334], ['2026-12', 2, 3333], ['2027-01', 3, 3333]]);
});

test('mês começando em 28 e conta no dia 30: uma por mês, e a de fevereiro no dia 28', () => {
  const meses = aoLongoDe(conta({ dia: 30, primeira_competencia: '2027-01' }), '2027-01-28', 28, 12);
  assert.deepEqual(meses.map(o => o.length), Array(12).fill(1));
  assert.equal(meses[1][0].dia, '2027-02-28');
  assert.equal(new Set(meses.map(o => o[0].competencia)).size, 12);
});

test('mês de transição com duas competências gera as duas', () => {
  assert.deepEqual(ocorrenciasNoPeriodo(conta(), { inicio: '2027-05-01', fim: '2027-06-09' }).map(o => o.dia),
    ['2027-05-05', '2027-06-05']);
});

test('trocar o dia não muda o número da parcela', () => {
  const compra = dia => conta({ dia, valor_centavos: null, total_centavos: 10000, parcelas: 3 });
  const numeros = dia => aoLongoDe(compra(dia), '2027-04-01', 1, 4).flat().map(p => [p.competencia, p.parcela]);
  assert.deepEqual(numeros(5), numeros(25));
});

// ─── A conta do mês ─────────────────────────────────────────────────────────
const A = 'pessoa-a', B = 'pessoa-b';
const abril = (meta, resto) => ({ inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: meta, pessoa_1: A, pessoa_2: B, ...resto });
const ocorrencia = (id, previsto, resto) =>
  ({ id, previsto_centavos: previsto, variavel: false, no_dia_a_dia: false, dispensada: false, ...resto });
const gasto = (valor, dia, resto) => ({ valor_centavos: valor, data: instanteDoDia(dia), pago_por: A, ...resto });

// O mês dos desenhos, no dia 12: aluguel já lançado, água e o restante por entrar.
const CONTAS_DO_DESENHO = [
  ocorrencia('aluguel', 200000), ocorrencia('agua', 10000, { variavel: true }), ocorrencia('outras', 60000),
];
const GASTOS_DO_DESENHO = [
  gasto(200000, '2027-04-05', { ocorrencia_id: 'aluguel', pago_por: B }),
  gasto(113800, '2027-04-03', { pago_por: B }),
  gasto(9200, '2027-04-12'),
];
const desenho = (mais = {}) => contaDaCasa({
  mes: abril(600000), ocorrencias: CONTAS_DO_DESENHO, lancamentos: GASTOS_DO_DESENHO, hoje: '2027-04-12', ...mais,
});
const fecha = c => assert.equal(c.margem + c.cota - c.comprasHoje, c.hojeDa);

test('o mês dos desenhos', () => {
  const c = desenho();
  assert.deepEqual(c, {
    total: 323000, pago1: 9200, pago2: 313800, dia: 12, dias: 30, contados: 12, contas: 270000, livre: 330000,
    cota: 11000, hojeDa: 9000, margem: 7200, comprasHoje: 9200, aEntrar: 70000,
  });
  fecha(c);
});

test('no primeiro dia nada vem de "dias anteriores": uma conta tirada do mês ou corrigida nunca vira dinheiro de hoje', () => {
  const mes = abril(900000), hoje = '2027-04-01', internet = ocorrencia('internet', 30000), errada = ocorrencia('reforma', 500000);
  const ver = (ocorrencias, lancamentos = [], dia = hoje) => { const conta = contaDaCasa({ mes, hoje: dia, ocorrencias, lancamentos }); return { ...conta, faixa: textosDeHoje({ conta, mes, hoje: dia }).margem }; };
  const semEla = ver([internet]);
  assert.deepEqual([semEla.cota, semEla.hojeDa, semEla.margem, semEla.faixa], [29000, 29000, 0, null]);
  // Tirada do mês: é como se nunca tivesse existido.
  assert.deepEqual(ver([internet, { ...errada, dispensada: true }]), semEla);
  // Entrou com o valor errado, e foi corrigida: vale o valor de agora.
  const corrigida = ver([{ ...internet, previsto_centavos: 530000 }], [gasto(30000, hoje, { ocorrencia_id: 'internet' })]);
  assert.deepEqual([corrigida.cota, corrigida.hojeDa, corrigida.faixa], [29000, 29000, null]);
  // No meio do mês também: o que a conta soltou é do mês inteiro, e não de um dia.
  assert.equal(ver([internet, { ...errada, dispensada: true }], [], '2027-04-12').hojeDa, 29000 * 12);
});

test('água preenchida abaixo do previsto: a diferença se reparte pelos dias do mês', () => {
  const c = desenho({ lancamentos: [...GASTOS_DO_DESENHO, gasto(9400, '2027-04-10', { ocorrencia_id: 'agua' })] });
  assert.deepEqual([c.contas, c.livre, c.cota], [269400, 330600, 11020]);
  assert.equal(c.hojeDa, 9000 + 600 * 12 / 30);
  assert.equal(c.aEntrar, 60000);
  assert.equal(c.total, 332400);
  fecha(c);
});

test('água dispensada deixa de ser separada, e a cota sobe', () => {
  const c = desenho({ ocorrencias: CONTAS_DO_DESENHO.map(o => o.id === 'agua' ? { ...o, dispensada: true } : o) });
  assert.deepEqual([c.contas, c.cota, c.hojeDa], [260000, 11333, 9000 + 10000 * 12 / 30]);
  assert.equal(c.aEntrar, 60000);
  fecha(c);
});

test('sem contas: cota e margem quando a divisão não é exata', () => {
  const c = contaDaCasa({
    mes: { inicio: '2027-05-01', fim: '2027-05-31', meta_centavos: 100000, pessoa_1: A, pessoa_2: B },
    ocorrencias: [], lancamentos: [gasto(4000, '2027-05-02'), gasto(1500, '2027-05-03', { pago_por: B })], hoje: '2027-05-03',
  });
  assert.deepEqual([c.cota, c.hojeDa, c.margem, c.comprasHoje, c.dia, c.dias, c.pago1, c.pago2], [3226, 4177, 2451, 1500, 3, 31, 4000, 1500]);
  fecha(c);
});

test('a primeira parcela marcada como compra do dia: separada se ainda não entrou, e compra do dia quando entra', () => {
  const geladeira = ocorrencia('geladeira', 5000, { no_dia_a_dia: true, parcela: 1 });
  const antes = desenho({ ocorrencias: [...CONTAS_DO_DESENHO, geladeira] });
  assert.deepEqual([antes.cota, antes.hojeDa, antes.contas, antes.aEntrar], [10833, 7000, 275000, 75000]);
  // Dispensada, ela não vem: é como se não existisse.
  const sem = desenho({ ocorrencias: [...CONTAS_DO_DESENHO, { ...geladeira, dispensada: true }] });
  assert.deepEqual(sem, desenho());
  const c = desenho({
    ocorrencias: [...CONTAS_DO_DESENHO, geladeira],
    lancamentos: [...GASTOS_DO_DESENHO, gasto(5000, '2027-04-12', { ocorrencia_id: 'geladeira' })],
  });
  assert.deepEqual([c.cota, c.hojeDa, c.comprasHoje, c.margem, c.contas], [11000, 4000, 14200, 7200, 270000]);
  fecha(c);
});

test('o sofá em 3 vezes que começa no dia 28: separado antes e depois de entrar, e a véspera diz o número do dia seguinte', () => {
  const sofa = ocorrencia('sofa', 60000, { parcela: 1, dia: '2027-04-28' }), mes = abril(100000);
  const em = (hoje, lancamentos = []) => { const conta = contaDaCasa({ mes, hoje, ocorrencias: [sofa], lancamentos }); return { ...conta, ...textosDeHoje({ conta, mes, hoje }) }; };
  const veio = gasto(60000, '2027-04-28', { ocorrencia_id: 'sofa' }), jaGasto = gasto(50000, '2027-04-20');
  assert.equal(em('2027-04-27').hojeDa, 36000);
  const entrou = em('2027-04-28', [veio]);
  assert.deepEqual([entrou.hojeDa, entrou.cota, entrou.comprasHoje, entrou.contas], [37333, 1333, 0, 60000]);
  const vespera = em('2027-04-27', [jaGasto]), dia = em('2027-04-28', [jaGasto, veio]);
  assert.deepEqual([vespera.hojeDa, dia.hojeDa], [-14000, -12667]);
  assert.equal(vespera.frase.replace(/\u00a0/g, ' '), 'Amanhã entra a cota de R$ 13,33, e a diferença cai para R$ 126,67.');
});

test('meta de 1.000 e a 1ª parcela de 600 no dia 3: criada antes, é conta do mês inteiro; comprada no dia, é compra dele', () => {
  const mes = { inicio: '2027-05-01', fim: '2027-05-31', estado: 'aberto', meta_centavos: 100000, pessoa_1: A, pessoa_2: B };
  const em = (d, marcada, existe = true) => {
    const hoje = `2027-05-0${d}`, entrou = d >= 3;
    const conta = contaDaCasa({ mes, hoje, ocorrencias: existe ? [ocorrencia('sofa', 60000, { no_dia_a_dia: marcada, parcela: 1, dia: '2027-05-03' })] : [], lancamentos: entrou ? [gasto(60000, '2027-05-03', { ocorrencia_id: 'sofa' })] : [] });
    fecha(conta);
    return [conta.hojeDa, conta.cota, conta.comprasHoje, conta.contas];
  };
  assert.deepEqual([2, 3, 4].map(d => em(d, false)), [[2581, 1290, 0, 60000], [3871, 1290, 0, 60000], [5161, 1290, 0, 60000]]);
  // Comprada no dia 3: na véspera ela não existe
  assert.deepEqual([em(2, true, false), em(3, true), em(4, true)], [[6452, 3226, 0, 0], [-50323, 3226, 60000, 0], [-47097, 3226, 0, 0]]);
});

test('contas acima da meta: sem cota por dia, e hoje é o que resta no mês', () => {
  const c = desenho({ mes: abril(150000) });
  assert.equal(c.livre, -120000);
  assert.equal(c.cota, 0);
  assert.equal(c.hojeDa, 150000 - c.total - c.aEntrar);
  fecha(c);
});

test('"hoje ainda dá" nunca passa do que resta no mês, em casas sorteadas e em todos os dias', () => {
  const sorte = sorteio(77), r = () => sorte(0, 999999) / 1e6, ate = n => Math.floor(r() * n);
  let semCota = 0, iguais = 0;
  for (let casa = 0; casa < 400; casa++) {
    const meta = 1 + ate(600000);
    const ocorrencias = Array.from({ length: ate(6) }, (_, i) => ocorrencia(`o${i}`, ate(250000), { dispensada: r() < 0.2, no_dia_a_dia: r() < 0.3 }));
    const chegam = ocorrencias.filter(o => !o.dispensada && r() < 0.7).map(o => ({ o, dia: 1 + ate(30), valor: r() < 0.5 ? o.previsto_centavos : ate(300000) }));
    const compras = Array.from({ length: ate(12) }, () => ({ dia: 1 + ate(30), valor: ate(40000) }));
    for (let d = 1; d <= 30; d++) {
      const hoje = `2027-04-${String(d).padStart(2, '0')}`, noDia = n => `2027-04-${String(n).padStart(2, '0')}`;
      const lancamentos = [...chegam.filter(c => c.dia <= d).map(c => gasto(c.valor, noDia(c.dia), { ocorrencia_id: c.o.id })), ...compras.filter(c => c.dia <= d).map(c => gasto(c.valor, noDia(c.dia)))];
      const mes = abril(meta), c = contaDaCasa({ mes, hoje, ocorrencias, lancamentos }), resta = meta - c.total - c.aEntrar;
      assert.ok(c.hojeDa <= resta, `casa ${casa}, dia ${d}: ${c.hojeDa} passa de ${resta}`);
      fecha(c);
      const { frase, margem } = textosDeHoje({ conta: c, mes, hoje });
      // A 1ª parcela conta como conta só até entrar.
      const veio = o => lancamentos.some(l => l.ocorrencia_id === o.id), doDia = id => ocorrencias.find(o => o.id === id)?.no_dia_a_dia;
      const contas = ocorrencias.filter(o => !o.dispensada && !(o.no_dia_a_dia && veio(o))).reduce((s, o) => s + (lancamentos.find(l => l.ocorrencia_id === o.id)?.valor_centavos ?? o.previsto_centavos), 0);
      assert.equal(c.contas, contas);
      assert.equal(/já passam da meta/.test(frase), contas > meta, frase);
      assert.equal(c.livre, meta - contas);
      if (d === 1) assert.ok(c.margem === 0 || c.livre < 0, 'no primeiro dia não há dias anteriores');
      if (c.livre < 0) { semCota++; assert.deepEqual([c.cota, c.hojeDa, margem], [0, resta, null]); }
      else { iguais++; assert.equal(c.hojeDa, Math.round(c.livre * d / 30) - (c.total - lancamentos.filter(l => l.ocorrencia_id && !doDia(l.ocorrencia_id)).reduce((s, l) => s + l.valor_centavos, 0))); }
      // Uma conta separada que entra pelo previsto não muda o "hoje": nem na véspera, nem no dia, nem depois.
      const semElas = lancamentos.filter(l => { const o = ocorrencias.find(x => x.id === l.ocorrencia_id); return !o || o.no_dia_a_dia || l.valor_centavos !== o.previsto_centavos; });
      assert.equal(contaDaCasa({ mes, hoje, ocorrencias, lancamentos: semElas }).hojeDa, c.hojeDa);
      if (c.cota === 0) assert.doesNotMatch(frase, /Amanhã entra|volta a dar|já estão separadas|diferença/);
    }
  }
  assert.ok(semCota > 1000 && iguais > 1000);
});

test('sem meta não há cota, mas o total continua', () => {
  const c = desenho({ mes: abril(null) });
  assert.deepEqual([c.livre, c.cota, c.hojeDa, c.margem], [null, null, null, null]);
  assert.deepEqual([c.total, c.contas, c.comprasHoje, c.aEntrar], [323000, 270000, 9200, 70000]);
});

test('depois do fim o dia é o último, e antes do início é zero', () => {
  const depois = desenho({ hoje: '2027-05-03' });
  assert.equal(depois.dia, depois.dias);
  assert.equal(depois.hojeDa, 330000 - 123000);
  assert.equal(depois.comprasHoje, 0);
  assert.equal(desenho({ hoje: '2027-03-30' }).dia, 0);
});

test('mês vazio: tudo zero, sem −0', () => {
  const c = contaDaCasa({ mes: abril(1), ocorrencias: [], lancamentos: [], hoje: '2027-04-01' });
  assert.deepEqual([c.total, c.pago1, c.pago2, c.cota, c.hojeDa, c.margem, c.aEntrar], [0, 0, 0, 0, 0, 0, 0]);
  assert.ok(!Object.values(c).some(v => Object.is(v, -0)));
});

test('o dia do lançamento é o de Brasília, pela coluna `dia` ou pela data', () => {
  const tarde = { valor_centavos: 100, data: '2027-04-13T01:30:00Z', pago_por: A };
  assert.equal(desenho({ lancamentos: [tarde] }).comprasHoje, 100);
  assert.equal(desenho({ lancamentos: [{ ...tarde, dia: '2027-04-11' }] }).comprasHoje, 0);
});

test('quem pagou e não é nenhuma das duas pessoas do mês não some da conta em silêncio', () => {
  assert.throws(() => desenho({ lancamentos: [gasto(100, '2027-04-12', { pago_por: 'outra' })] }), /quem pagou/);
  assert.throws(() => desenho({ mes: abril(600000, { pessoa_1: undefined, pessoa_2: undefined }) }), /quem pagou/);
  // Sem a segunda pessoa, o que a primeira pagou conta normalmente.
  assert.equal(desenho({ mes: abril(600000, { pessoa_2: null }), lancamentos: [gasto(100, '2027-04-12')] }).pago1, 100);
});

test('qualquer mês: os pagos somam o total e a margem fecha a soma', () => {
  const n = sorteio(17);
  for (let i = 0; i < 500; i++) {
    const ocorrencias = Array.from({ length: n(0, 5) }, (_, j) => ocorrencia(`o${j}`, n(1, 90000),
      { dispensada: n(0, 4) === 0, no_dia_a_dia: n(0, 4) === 0 }));
    const lancamentos = [
      ...ocorrencias.filter(o => !o.dispensada && n(0, 1)).map(o => gasto(n(1, 90000), '2027-04-05', { ocorrencia_id: o.id })),
      ...Array.from({ length: n(0, 8) }, () => gasto(n(1, 40000), somarDias('2027-04-01', n(0, 11)), { pago_por: n(0, 1) ? A : B })),
    ];
    const c = contaDaCasa({ mes: abril(n(1, 900000)), ocorrencias, lancamentos, hoje: '2027-04-12' });
    assert.equal(c.pago1 + c.pago2, c.total);
    assert.equal(c.total, lancamentos.reduce((s, l) => s + l.valor_centavos, 0));
    fecha(c);
  }
});

// ─── Possível repetido ──────────────────────────────────────────────────────
const novo = (categoria, descricao, valor = 12000, dia = '2027-04-12') =>
  ({ categoria, descricao, valor, data: instanteDoDia(dia) });
const procurar = (n, ocorrencias = [], lancamentos = []) => possivelRepetido(n, { ocorrencias, lancamentos });

test('conta que ainda não entrou: preencher', () => {
  const luz = ocorrencia('luz', 11000, { categoria: 'luz', descricao: 'Energia', variavel: true });
  assert.deepEqual(procurar(novo('luz', ''), [luz]), { tipo: 'preencher', item: luz });
  // A fixa que ainda não chegou no dia dela também: lançada à parte, ela entraria duas vezes.
  const aluguel = ocorrencia('a', 200000, { categoria: 'aluguel', descricao: 'Aluguel' });
  assert.deepEqual(procurar(novo('aluguel', ''), [aluguel]), { tipo: 'preencher', item: aluguel });
});

test('conta já lançada: já entrou, e o item é o lançamento', () => {
  const aluguel = ocorrencia('a', 200000, { categoria: 'aluguel', descricao: 'Aluguel' });
  const lancado = gasto(200000, '2027-04-05', { ocorrencia_id: 'a', categoria: 'aluguel', descricao: 'Aluguel' });
  assert.deepEqual(procurar(novo('aluguel', ''), [aluguel], [lancado]), { tipo: 'ja_entrou', item: lancado });
  // Com outra conta da mesma categoria por entrar, é ela que se preenche.
  const vaga = ocorrencia('v', 30000, { categoria: 'aluguel', descricao: 'Garagem' });
  assert.equal(procurar(novo('aluguel', ''), [aluguel, vaga], [lancado]).tipo, 'preencher');
});

test('mesma categoria, valor e dia: igual', () => {
  const mercado = gasto(12000, '2027-04-12', { categoria: 'mercado', descricao: 'Feira' });
  assert.deepEqual(procurar(novo('mercado', ''), [], [mercado]), { tipo: 'igual', item: mercado });
  assert.equal(procurar(novo('mercado', '', 12001), [], [mercado]), null);
  assert.equal(procurar(novo('mercado', '', 12000, '2027-04-11'), [], [mercado]), null);
  assert.equal(procurar(novo('pets', ''), [], [mercado]), null);
});

test('fora das contas de todo mês, só a descrição igual liga o gasto à conta', () => {
  const geladeira = ocorrencia('g', 5000, { categoria: 'outros', descricao: 'Geladeira' });
  assert.equal(procurar(novo('outros', 'Presente'), [geladeira]), null);
  assert.deepEqual(procurar(novo('outros', ' geládeira '), [geladeira]), { tipo: 'preencher', item: geladeira });
  const semNome = ocorrencia('s', 5000, { categoria: 'manutencao', descricao: '' });
  assert.equal(procurar(novo('manutencao', ''), [semNome]), null);
});

test('conta dispensada não avisa', () => {
  const luz = ocorrencia('luz', 11000, { categoria: 'luz', descricao: 'Luz', dispensada: true });
  assert.equal(procurar(novo('luz', ''), [luz]), null);
});

// Duas contas na mesma categoria: a descrição igual diz qual é.
const ALUGUEL = ocorrencia('a', 200000, { categoria: 'aluguel', descricao: 'Aluguel' });
const GARAGEM = ocorrencia('v', 30000, { categoria: 'aluguel', descricao: 'Garagem' });
const lancada = o => gasto(o.previsto_centavos, '2027-04-05', { ocorrencia_id: o.id, categoria: o.categoria, descricao: o.descricao });

test('as duas por entrar: preencher a de mesma descrição', () => {
  assert.deepEqual(procurar(novo('aluguel', 'Garagem', 30000), [ALUGUEL, GARAGEM]), { tipo: 'preencher', item: GARAGEM });
});

test('a de mesma descrição já entrou: não oferece preencher a outra', () => {
  const entrou = lancada(ALUGUEL);
  assert.deepEqual(procurar(novo('aluguel', 'Aluguel', 200000), [ALUGUEL, GARAGEM], [entrou]), { tipo: 'ja_entrou', item: entrou });
});

test('as duas já entraram: aponta a de mesma descrição', () => {
  const garagem = lancada(GARAGEM);
  assert.deepEqual(procurar(novo('aluguel', 'garagem', 30000), [ALUGUEL, GARAGEM], [lancada(ALUGUEL), garagem]),
    { tipo: 'ja_entrou', item: garagem });
});

test('a data do novo pode ser só o dia, que é o de Brasília', () => {
  const mercado = gasto(12000, '2027-04-12', { categoria: 'mercado', descricao: 'Feira' });
  assert.deepEqual(procurar({ ...novo('mercado', ''), data: '2027-04-12' }, [], [mercado]), { tipo: 'igual', item: mercado });
  assert.equal(procurar({ ...novo('mercado', ''), data: '2027-04-13' }, [], [mercado]), null);
});

test('itens de outro mês, pelo id do mês, ficam fora da conta', () => {
  const doMes = id => item => ({ ...item, mes_id: id });
  const c = desenho({
    mes: abril(600000, { id: 'abril' }),
    ocorrencias: [...CONTAS_DO_DESENHO.map(doMes('abril')), doMes('marco')(ocorrencia('velha', 50000))],
    lancamentos: [...GASTOS_DO_DESENHO.map(doMes('abril')), doMes('marco')(gasto(700, '2027-04-12', { pago_por: 'quem-saiu' }))],
  });
  assert.deepEqual(c, desenho());
});
