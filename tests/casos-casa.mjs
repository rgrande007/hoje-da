// Tabela de casos das contas da Casa, usada pelas regras em JavaScript e pelas funções do banco:
// as duas precisam dar o mesmo resultado. Dinheiro em centavos; valores inventados.

const de1 = valor => ({ de: 1, valor });
const de2 = valor => ({ de: 2, valor });
const acerto = (pago1, pago2, transferencias, parte1, parte2, valor, falta) =>
  ({ entrada: { pago1, pago2, transferencias }, parte1, parte2, acerto: valor, falta });

export const CASOS_DO_ACERTO = [
  //     pago1,   pago2,  transferências,            parte1, parte2,  acerto,   falta
  acerto( 40000,  660000, [],                        350000, 350000,  310000,  310000),
  acerto(100000,   20000, [],                         60000,  60000,  -40000,  -40000),
  acerto( 50000,   50000, [],                         50000,  50000,       0,       0),
  acerto(  1000,    1003, [],                          1001,   1002,       1,       1),
  acerto(  1003,    1000, [],                          1002,   1001,      -1,      -1),
  acerto(     0,       1, [],                             0,      1,       0,       0),
  acerto(201000,  385000, [],                        293000, 293000,   92000,   92000),
  acerto(201000,  395000, [de1(92000)],              298000, 298000,   97000,    5000),
  acerto(231000,  385000, [de1(92000)],              308000, 308000,   77000,  -15000),
  acerto(201000,  385000, [de1(92000)],              293000, 293000,   92000,       0),
  acerto(385000,  385000, [de1(92000)],              385000, 385000,       0,  -92000),
  acerto(231000,  385000, [de1(92000), de2(15000)],  308000, 308000,   77000,       0),
];

export const CASOS_DO_MES = [
  { dia: '2027-04-12', diaInicio: 1,  inicio: '2027-04-01', fim: '2027-04-30' },
  { dia: '2027-01-05', diaInicio: 10, inicio: '2026-12-10', fim: '2027-01-09' },
  { dia: '2027-02-27', diaInicio: 28, inicio: '2027-01-28', fim: '2027-02-27' },
  { dia: '2028-02-29', diaInicio: 28, inicio: '2028-02-28', fim: '2028-03-27' },
];

export const CASOS_DO_PROXIMO = [
  { fimAnterior: '2027-04-30', diaInicio: 1,  inicio: '2027-05-01', fim: '2027-05-31' },
  { fimAnterior: '2027-04-30', diaInicio: 10, inicio: '2027-05-01', fim: '2027-06-09' },
  { fimAnterior: '2027-04-30', diaInicio: 20, inicio: '2027-05-01', fim: '2027-05-19' },
  { fimAnterior: '2027-05-09', diaInicio: 1,  inicio: '2027-05-10', fim: '2027-05-31' },
  { fimAnterior: '2027-02-27', diaInicio: 28, inicio: '2027-02-28', fim: '2027-03-27' },
  { fimAnterior: '2027-04-30', diaInicio: 16, inicio: '2027-05-01', fim: '2027-05-15' },
  { fimAnterior: '2027-04-30', diaInicio: 15, inicio: '2027-05-01', fim: '2027-06-14' },
];

// `valores` é a lista das parcelas, da primeira à última.
export const CASOS_DA_PARCELA = [
  { total: 10000,  n: 3,  valores: [3334, 3333, 3333] },
  { total: 200000, n: 10, valores: Array(10).fill(20000) },
  { total: 100,    n: 3,  valores: [34, 33, 33] },
];
