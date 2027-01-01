// Contas do mês e parcelas da Casa. Valores inventados, em centavos.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';
import { contaDaCasa, ocorrenciasNoPeriodo } from '../../src/dados/regrasCasa.js';

const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
const [A, B, C] = ['a', 'b', 'c'].map(pessoa); // C em outra casa
const casaDe = quem => quem.uid.replace(/^0/, '1');
const CASA = casaDe(A);
const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const conta = n => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const INVALIDO = e => e.code === '23514' && e.message === 'valor invalido' && !e.detail;

let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const chamar = async (quem, sql, params) => (await como(quem, sql, params)).rows[0].r;
const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
const hoje = dia => banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`);
const abrir = quem => chamar(quem, 'select casa_abrir() r');
const passarPara = async dia => { await hoje(dia); return abrir(A); };
const versao = async () => Number((await admin('select versao from casa_sinais where casa_id = $1', [CASA]))[0].versao);
const mes = async inicio => (await admin('select *, inicio::text, fim::text from casa_meses where casa_id = $1 and inicio = $2', [CASA, inicio]))[0];
const TABELAS = ['casas', 'casa_membros', 'casa_sinais', 'casa_meses', 'casa_lancamentos', 'casa_transferencias', 'casa_resolver', 'casa_apagados', 'casa_pedidos', 'casa_contas', 'casa_ocorrencias', 'lancamentos'];
const tudo = async () => JSON.stringify(await Promise.all(TABELAS.map(t => admin(`select * from ${t} order by 1`))));
const nadaMuda = async f => { const antes = await tudo(); const r = await f(); assert.equal(await tudo(), antes); return r; };
const s = situacao => ({ situacao });
const salvo = (...ficaram) => ({ situacao: 'salvo', ficaram });
const ficou = (competencia, descricao, ...campos) => ({ competencia, descricao, campos });
const fechado = (competencia, descricao, ...campos) => ({ competencia, descricao, campos, fechado: true });
const criada = (em_mes_aberto = true, ...de_fora) => ({ situacao: 'criada', em_mes_aberto, de_fora });
const parcela = (competencia, numero, valor_centavos) => ({ competencia, parcela: numero, valor_centavos });
const jaExiste = (em_mes_aberto = true, ...de_fora) => ({ situacao: 'ja_existe', em_mes_aberto, de_fora });

const ALUGUEL = { descricao: 'Aluguel', categoria: 'aluguel', dia: 5, quem_paga: A.uid, primeira_competencia: '2027-04', valor_centavos: 30000 };
const LUZ = { descricao: 'Luz', categoria: 'luz', dia: 15, quem_paga: B.uid, primeira_competencia: '2027-04', valor_centavos: 20000, variavel: true };
const SOFA = { descricao: 'Sofá', categoria: 'moradia', dia: 10, quem_paga: A.uid, primeira_competencia: '2027-04', total_centavos: 10000, parcelas: 3 };
const criar = (quem, n, dados, casa = casaDe(A)) => chamar(quem, 'select casa_conta_criar($1, $2, $3) r', [casa, conta(n), JSON.stringify(dados)]);
// A ocorrência da conta numa competência, com o lançamento dela.
const oc = async (n, competencia) => (await admin(`select o.*, o.dia::text, l.id lancamento, l.valor_centavos valor, l.versao versao_l, l.dia::text entrou,
    l.descricao texto, l.pago_por, l.criado_por, l.origem, c.versao versao_conta
  from casa_ocorrencias o join casa_contas c on c.id = o.conta_id left join casa_lancamentos l on l.ocorrencia_id = o.id where o.conta_id = $1 and o.competencia = $2`, [conta(n), competencia]))[0];
// Sem `v`, as versões são as atuais, como numa tela em dia.
const mudar = async (quem, n, competencia, alcance, dados, v = {}) => {
  const o = await oc(n, competencia);
  return chamar(quem, 'select casa_conta_mudar($1, $2, $3, $4, $5) r', [o.id, 'o' in v ? v.o : o.versao, 'c' in v ? v.c : o.versao_conta, alcance, JSON.stringify(dados)]);
};
const encerrar = async (quem, n, competencia, alcance, v = {}) => {
  const o = await oc(n, competencia);
  return chamar(quem, 'select casa_conta_encerrar($1, $2, $3, $4) r', [o.id, 'o' in v ? v.o : o.versao, 'c' in v ? v.c : o.versao_conta, alcance]);
};
const preencher = async (quem, n, competencia, valor, { dia, v, pagoPor = quem } = {}) => {
  const o = await oc(n, competencia);
  return chamar(quem, 'select casa_preencher($1, $2, $3, $4, $5) r', [o.id, v === undefined ? o.versao : v, valor, pagoPor.uid, dia ? `${dia}T09:30:00-03:00` : null]);
};
const editar = async (quem, lancamento, v, valor, dia, pagoPor = A) =>
  chamar(quem, "select casa_editar($1, $2, $3, 'aluguel', 'Aluguel', $4, $5) r", [lancamento, v, valor, `${dia}T12:00:00-03:00`, pagoPor.uid]);
const apagar = (quem, lancamento, v) => chamar(quem, 'select casa_apagar($1, $2) r', [lancamento, v]);
const fechar = async (quem, inicio = '2027-04-01') => {
  const m = await mes(inicio);
  const soma = async q => Number((await admin('select coalesce(sum(valor_centavos), 0) s from casa_lancamentos where mes_id = $1 and pago_por = $2', [m.id, q.uid]))[0].s);
  return chamar(quem, 'select casa_fechar($1, $2, $3, $4) r', [m.id, m.versao, await soma(A), await soma(B)]);
};
// [competência, dia, previsto, valor lançado, dispensada] de cada ocorrência da conta.
const vida = async n => (await admin(`select o.competencia, o.dia::text, o.previsto_centavos p, l.valor_centavos v, o.dispensada d
  from casa_ocorrencias o left join casa_lancamentos l on l.ocorrencia_id = o.id where o.conta_id = $1 order by 1`, [conta(n)])).map(o => [o.competencia, o.dia.slice(5), o.p, o.v, ...(o.d ? ['dispensada'] : [])]);
const contaDo = async inicio => {
  const m = await mes(inicio);
  const r = await chamar(A, 'select casa_ler_mes($1) r', [m.id]);
  return contaDaCasa({ mes: { ...m, pessoa_1: A.uid, pessoa_2: B.uid }, hoje: (await admin('select privado.hoje()::text h'))[0].h, ...r });
};

async function preparar({ inicio = 1, dia = '2027-04-04' } = {}) {
  banco = await criarBanco();
  await hoje(dia);
  for (const quem of [A, B, C]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
    await banco.admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
  }
  for (const quem of [A, C]) await chamar(quem, "select casa_criar($1, 'Pessoa', null, $2, 10, 500000) r", [casaDe(quem), inicio]);
  const { codigo } = await chamar(A, 'select casa_convidar(gen_random_uuid(), null) r');
  await chamar(B, "select casa_aceitar($1, 'Pessoa', null) r", [codigo]);
  await banco.admin("update casa_membros set entrou_em = '2027-04-01T12:00:00-03:00'");
}
beforeEach(() => preparar());

test('gerar duas vezes: um lançamento por conta, e a versão só muda na primeira', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, { ...ALUGUEL, descricao: 'Internet', dia: 1 });
  await hoje('2027-04-05');
  const antes = await versao();
  const r = await abrir(A);
  assert.equal(r.versao, antes + 1);
  for (const quem of [A, B]) assert.deepEqual(await nadaMuda(() => abrir(quem)), r);
  assert.deepEqual([await vida(1), await vida(2)], [[['2027-04', '04-05', 30000, 30000]], [['2027-04', '04-01', 30000, 30000]]]);
  const o = await oc(1, '2027-04');
  await assert.rejects(banco.admin(`insert into casa_lancamentos (id, casa_id, mes_id, valor_centavos, categoria, data, pago_por, ocorrencia_id)
    values (gen_random_uuid(), $1, $2, 1, 'x', now(), $3, $4)`, [CASA, o.mes_id, A.uid, o.id]), { code: '23505' });
  await assert.rejects(banco.admin(`insert into casa_ocorrencias (casa_id, mes_id, conta_id, competencia, dia, descricao, categoria, quem_paga, variavel, previsto_centavos)
    values ($1, $2, $3, '2027-04', '2027-04-09', 'x', 'x', $4, false, 1)`, [CASA, o.mes_id, conta(1), A.uid]), { code: '23505' });
});

test('aluguel no dia 5: no dia 4 é só previsto; no dia 5 soma, sem autor e com origem conta_fixa', async () => {
  assert.deepEqual(await criar(A, 1, ALUGUEL), criada());
  await abrir(B);
  assert.deepEqual(await vida(1), [['2027-04', '04-05', 30000, null]]);
  await passarPara('2027-04-05');
  const o = await oc(1, '2027-04');
  assert.deepEqual([o.valor, o.origem, o.criado_por, o.pago_por, o.entrou, o.texto, o.ajustados], [30000, 'conta_fixa', null, A.uid, '2027-04-05', 'Aluguel', []]);
});

test('meses sem abrir: cada mês com as suas, uma vez, e nada mais na segunda abertura', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, LUZ);
  await criar(A, 3, { ...ALUGUEL, dia: 31 });
  await passarPara('2027-07-10');
  assert.deepEqual(await vida(1), [['2027-04', '04-05', 30000, 30000], ['2027-05', '05-05', 30000, 30000], ['2027-06', '06-05', 30000, 30000], ['2027-07', '07-05', 30000, 30000]]);
  assert.deepEqual((await vida(2)).map(o => o[3]), [null, null, null, null]);
  assert.deepEqual((await vida(3)).map(o => [o[1], o[3]]), [['04-30', 30000], ['05-31', 30000], ['06-30', 30000], ['07-31', null]]);
  await nadaMuda(() => abrir(B));
  assert.deepEqual(await admin('select 1 from casa_ocorrencias o join casa_meses m on m.id = o.mes_id where o.dia not between m.inicio and m.fim or o.casa_id <> m.casa_id'), []);
});

test('três anos sem abrir, com vinte contas: tudo criado uma vez, e a abertura seguinte não cria nada', async () => {
  for (let n = 1; n <= 20; n++) await criar(A, n, { ...ALUGUEL, dia: n });
  await passarPara('2030-04-30');
  assert.equal((await admin('select 1 from casa_lancamentos')).length, 20 * 37);
  await nadaMuda(() => abrir(B));
});

test('luz: não soma sem valor; o primeiro a preencher vale, o segundo recebe o valor dele; o próximo previsto é o real', async () => {
  await criar(A, 1, LUZ);
  await passarPara('2027-04-20');
  assert.deepEqual(await vida(1), [['2027-04', '04-15', 20000, null]]);
  const v = await versao();
  assert.deepEqual(await preencher(A, 1, '2027-04', 18740, { dia: '2027-04-18' }), s('preenchida'));
  assert.equal(await versao(), v + 1);
  const o = await oc(1, '2027-04');
  assert.deepEqual([o.valor, o.criado_por, o.pago_por, o.entrou, o.previsto_centavos, o.origem], [18740, A.uid, A.uid, '2027-04-18', 20000, 'tela']);
  for (const quem of [B, A]) { // B com a tela antiga; A reenviando
    const r = await nadaMuda(() => preencher(quem, 1, '2027-04', 99999, { v: 1 }));
    assert.deepEqual([r.situacao, r.lancamento.id, r.lancamento.valor_centavos], ['ja_preenchida', o.lancamento, 18740]);
  }
  await passarPara('2027-05-02');
  assert.deepEqual((await vida(1))[1], ['2027-05', '05-15', 18740, null]);
  await passarPara('2027-06-02'); // maio sem valor: junho ainda prevê o de abril
  assert.deepEqual((await vida(1))[2], ['2027-06', '06-15', 18740, null]);
});

test('água de abril preenchida em maio: soma em abril, no dia da conta; a data não sai de abril', async () => {
  await criar(A, 1, LUZ);
  await passarPara('2027-05-03');
  assert.deepEqual(await preencher(B, 1, '2027-04', 9000, { dia: '2027-05-03' }), s('preenchida'));
  const o = await oc(1, '2027-04');
  assert.deepEqual([o.entrou, o.mes_id], ['2027-04-15', (await mes('2027-04-01')).id]);
  assert.deepEqual(await nadaMuda(() => editar(A, o.lancamento, 1, 9000, '2027-05-03', B)), s('e_conta'));
  assert.deepEqual(await editar(A, o.lancamento, 1, 9500, '2027-04-20', B), s('salvo'));
  assert.deepEqual(await preencher(B, 1, '2027-05', 1000), s('preenchida')); // antes do dia dela, sem data: hoje
  assert.equal((await oc(1, '2027-05')).entrou, '2027-05-03');
});

test('preencher recusa: data futura, valor e pessoa inválidos, mês fechado, ocorrência de outra casa', async () => {
  await criar(A, 1, LUZ);
  assert.deepEqual(await nadaMuda(() => preencher(A, 1, '2027-04', 100, { dia: '2027-04-05' })), s('data_futura'));
  for (const valor of [0, -1, null, 100000000]) await nadaMuda(() => assert.rejects(preencher(A, 1, '2027-04', valor), INVALIDO));
  await nadaMuda(() => assert.rejects(preencher(A, 1, '2027-04', 1, { pagoPor: C }), INVALIDO));
  const { id: daCasa } = await oc(1, '2027-04');
  for (const o of [daCasa, id(99), null]) assert.deepEqual(await nadaMuda(() => chamar(C, 'select casa_preencher($1, 1, 1, $2, null) r', [o, C.uid])), s('sumiu'));
  await encerrar(A, 1, '2027-04', 'este');
  await passarPara('2027-05-01');
  await fechar(A);
  assert.deepEqual(await nadaMuda(() => preencher(A, 1, '2027-04', 100)), s('mes_fechado'));
});

test('fixa preenchida antes do dia: entra uma vez só, e o dia dela não lança outra', async () => {
  await criar(A, 1, ALUGUEL);
  assert.deepEqual(await preencher(B, 1, '2027-04', 31000, { dia: '2027-04-04' }), s('preenchida'));
  await passarPara('2027-04-06');
  assert.deepEqual(await vida(1), [['2027-04', '04-05', 30000, 31000]]);
});

test('dados inválidos ao criar: a mesma resposta para tudo, e nada muda', async () => {
  const sem = (o, k) => { const { [k]: _, ...resto } = o; return resto; };
  const casos = [
    ...['descricao', 'categoria', 'dia', 'quem_paga', 'primeira_competencia', 'valor_centavos'].map(k => sem(ALUGUEL, k)),
    ...[{ descricao: ' ' }, { descricao: 'x'.repeat(201) }, { descricao: 1 }, { categoria: '' }, { categoria: 'x'.repeat(61) }, { dia: 0 }, { dia: 32 }, { dia: '5' }, { dia: 5.5 },
      { quem_paga: C.uid }, { quem_paga: 'x' }, { quem_paga: null }, { primeira_competencia: '2027-13' }, { primeira_competencia: '2027-4' }, { primeira_competencia: '0000-01' },
      { valor_centavos: 0 }, { valor_centavos: -1 }, { valor_centavos: 100000000 }, { valor_centavos: 1e20 }, { valor_centavos: 'x' }, { valor_centavos: null },
      { variavel: 'sim' }, { total_centavos: 1000 }, { parcelas: 2 }, { parcela_inicial: 1 }, { casa_id: casaDe(C) }].map(x => ({ ...ALUGUEL, ...x })),
    { ...SOFA, total_centavos: 5, parcelas: 10 }, { ...SOFA, parcelas: 1 }, { ...SOFA, parcelas: 121 }, { ...SOFA, parcela_inicial: 4 }, { ...SOFA, parcela_inicial: 0 },
    { ...SOFA, variavel: true }, { ...SOFA, valor_centavos: 1 }, sem(SOFA, 'total_centavos'), sem(SOFA, 'parcelas'),
    { ...SOFA, total_centavos: 3 * 99999999 + 1 }, null, [], 'x',
  ];
  await nadaMuda(async () => { for (const c of casos) assert.deepEqual(await criar(A, 1, c), s('dados_invalidos'), JSON.stringify(c)); });
  await nadaMuda(async () => assert.deepEqual(await chamar(A, 'select casa_conta_criar($1, null, $2) r', [CASA, JSON.stringify(ALUGUEL)]), s('dados_invalidos')));
  // No limite: cada parcela pode ir até o teto de um lançamento.
  assert.deepEqual(await criar(A, 1, { ...SOFA, total_centavos: 120 * 99999999, parcelas: 120, dia: 1 }), criada());
  assert.equal((await oc(1, '2027-04')).valor, 99999999);
});

test('criar repetido ou atrasado: ja_existe sem efeito, mesmo mudada ou encerrada; outra casa e id de outra casa', async () => {
  await criar(A, 1, ALUGUEL);
  for (const quem of [A, B]) assert.deepEqual(await nadaMuda(() => criar(quem, 1, ALUGUEL)), jaExiste());
  await mudar(B, 1, '2027-04', 'proximos', { valor_centavos: 32000 });
  assert.deepEqual(await nadaMuda(() => criar(A, 1, ALUGUEL)), jaExiste());
  await encerrar(B, 1, '2027-04', 'proximos');
  assert.deepEqual(await nadaMuda(() => criar(A, 1, ALUGUEL)), jaExiste());
  assert.deepEqual(await nadaMuda(() => criar(A, 2, ALUGUEL, casaDe(C))), s('outra_casa'));
  assert.deepEqual(await nadaMuda(() => criar(C, 1, { ...ALUGUEL, quem_paga: C.uid }, casaDe(C))), s('id_em_uso'));
});

test('conta que começaria num mês já fechado: ele não muda, nem depois de reaberto', async () => {
  await passarPara('2027-05-02');
  await fechar(A);
  const abril = await mes('2027-04-01');
  assert.deepEqual(await criar(A, 1, ALUGUEL), criada());
  await passarPara('2027-05-06');
  assert.deepEqual(await mes('2027-04-01'), abril);
  assert.deepEqual(await vida(1), [['2027-05', '05-05', 30000, 30000]]);
  await chamar(A, 'select casa_reabrir($1, $2) r', [abril.id, abril.versao]);
  await nadaMuda(() => abrir(A));
  // Nem o admin põe ocorrência num mês fechado.
  await fechar(A);
  await assert.rejects(banco.admin(`insert into casa_ocorrencias (casa_id, mes_id, conta_id, competencia, dia, descricao, categoria, quem_paga, variavel, previsto_centavos)
    values ($1, $2, $3, '2027-04', '2027-04-05', 'x', 'x', $4, false, 1)`, [CASA, abril.id, conta(1), A.uid]), { code: '23514', message: 'mes fechado' });
});

test('mudar o valor de uma já lançada: muda o lançamento, e a diferença se reparte pelos dias do mês', async () => {
  await criar(A, 1, ALUGUEL);
  await passarPara('2027-04-06');
  const antes = await contaDo('2027-04-01');
  assert.deepEqual(await mudar(B, 1, '2027-04', 'este', { valor_centavos: 32000 }), salvo());
  const depois = await contaDo('2027-04-01');
  assert.deepEqual(await vida(1), [['2027-04', '04-05', 30000, 32000]]);
  assert.deepEqual([depois.livre, depois.hojeDa, depois.total], [antes.livre - 2000, antes.hojeDa - 2000 * 6 / 30, 32000]); // no dia 6
  const [l] = await admin('select alterado_por, versao from casa_lancamentos');
  assert.deepEqual(l, { alterado_por: B.uid, versao: 2 });
});

test('falta_preencher impede fechar, com os nomes; "não teve este mês" libera e deixa de separar o previsto', async () => {
  await criar(A, 1, LUZ);
  await criar(A, 2, { ...LUZ, descricao: 'Água', dia: 10 });
  await criar(A, 3, { ...ALUGUEL, dia: 30 });
  await hoje('2027-05-01'); // sem abrir: fechar também gera, e o aluguel do dia 30 entra
  const m = await mes('2027-04-01');
  assert.deepEqual(await chamar(A, 'select casa_fechar($1, 1, 0, 0) r', [m.id]), { situacao: 'falta_preencher', contas: ['Água', 'Luz'] });
  assert.equal((await oc(3, '2027-04')).valor, 30000);
  assert.deepEqual(await nadaMuda(() => fechar(A)), { situacao: 'falta_preencher', contas: ['Água', 'Luz'] });
  await abrir(A);
  const antes = await contaDo('2027-04-01');
  await preencher(B, 2, '2027-04', 5000);
  assert.deepEqual(await encerrar(A, 1, '2027-04', 'este'), salvo());
  const depois = await contaDo('2027-04-01');
  assert.deepEqual([depois.livre - antes.livre, depois.hojeDa - antes.hojeDa], [20000 + 15000, 20000 + 15000]); // o mês já terminou
  assert.equal((await fechar(A)).situacao, 'fechado');
  await passarPara('2027-05-20'); // só aquele mês: a conta segue
  assert.deepEqual((await vida(1))[1], ['2027-05', '05-15', 20000, null]);
});

test('só este mês e este e os próximos; o mês fechado fica igual nos dois casos', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, { ...ALUGUEL, dia: 20 });
  await passarPara('2027-05-04');
  await fechar(A);
  const fechado = () => admin('select to_jsonb(l) l, to_jsonb(o) o, to_jsonb(m) m from casa_lancamentos l join casa_ocorrencias o on o.id = l.ocorrencia_id join casa_meses m on m.id = l.mes_id where m.estado <> \'aberto\' order by l.id');
  const abril = await fechado();
  assert.equal(abril.length, 2);
  await mudar(A, 1, '2027-05', 'este', { valor_centavos: 32000 });
  await mudar(A, 2, '2027-05', 'proximos', { valor_centavos: 32000, descricao: 'Aluguel novo', quem_paga: B.uid });
  for (const alcance of ['este', 'proximos']) {
    assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-04', alcance, { valor_centavos: 1 })), s('mes_fechado'));
    assert.deepEqual(await nadaMuda(() => encerrar(A, 1, '2027-04', alcance)), s('mes_fechado'));
  }
  await passarPara('2027-06-25');
  assert.deepEqual((await vida(1)).map(o => o[3]), [30000, 32000, 30000]);
  assert.deepEqual((await vida(2)).map(o => o[3]), [30000, 32000, 32000]);
  const junho = await oc(2, '2027-06');
  assert.deepEqual([junho.texto, junho.pago_por, junho.previsto_centavos], ['Aluguel novo', B.uid, 32000]);
  assert.deepEqual(await fechado(), abril);
});

test('este e os próximos com o mês seguinte já criado: muda o que ninguém mexeu, e só isso', async () => {
  await criar(A, 1, ALUGUEL); // automática e já lançada em maio
  await criar(A, 2, { ...ALUGUEL, dia: 28 }); // ainda por lançar
  await criar(A, 3, LUZ); // maio preenchida à mão
  await criar(A, 4, { ...ALUGUEL, dia: 28 }); // maio ajustada só naquele mês
  await criar(A, 5, SOFA); // parcela de maio já lançada
  await criar(A, 6, { ...ALUGUEL, descricao: 'Clube' }); // maio corrigida pelo lançamento
  await criar(A, 7, { ...ALUGUEL, dia: 28 }); // maio dispensada
  await criar(A, 8, { ...LUZ, dia: 28 }); // variável sem valor
  await passarPara('2027-05-12');
  await preencher(B, 3, '2027-05', 17000);
  await mudar(B, 4, '2027-05', 'este', { valor_centavos: 35000 });
  const clube = await oc(6, '2027-05');
  await editar(B, clube.lancamento, 1, 31000, '2027-05-05');
  await encerrar(B, 7, '2027-05', 'este');
  const ficam = { 3: 'Luz', 4: 'Aluguel', 6: 'Aluguel' };
  for (let n = 1; n <= 8; n++) assert.deepEqual(await mudar(A, n, '2027-04', 'proximos', { valor_centavos: 40000 }), ficam[n] ? salvo(ficou('2027-05', ficam[n], 'valor_centavos')) : salvo(), String(n));
  const maio = async n => (await vida(n))[1].slice(2);
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(maio)), [
    [30000, 40000], [40000, null], [20000, 17000], [35000, null], [3333, 40000], [30000, 31000], [30000, null, 'dispensada'], [40000, null]]);
  await passarPara('2027-06-30');
  assert.deepEqual((await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map(async n => (await vida(n))[2][2]))), [40000, 40000, 17000, 40000, 40000, 40000, 40000, 40000]);
});

test('variável: o previsto digitado vale até haver um valor real mais novo; o valor já preenchido não muda', async () => {
  await criar(A, 1, LUZ);
  await preencher(A, 1, '2027-04', 18000);
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { valor_centavos: 25000 }), salvo(ficou('2027-04', 'Luz', 'valor_centavos')));
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-04', 'proximos', { valor_centavos: 25000 }, { o: 1, c: 1 })), salvo(ficou('2027-04', 'Luz', 'valor_centavos')));
  assert.deepEqual(await vida(1), [['2027-04', '04-15', 20000, 18000]]);
  await passarPara('2027-05-01');
  assert.equal((await vida(1))[1][2], 25000);
  await preencher(A, 1, '2027-05', 26000);
  await passarPara('2027-06-01');
  assert.equal((await vida(1))[2][2], 26000);
  await mudar(A, 1, '2027-06', 'proximos', { valor_centavos: 21000 }); // antes de preencher: depois, vale o real de junho
  await preencher(A, 1, '2027-06', 22000);
  await passarPara('2027-07-01');
  assert.deepEqual((await vida(1)).slice(2), [['2027-06', '06-15', 21000, 22000], ['2027-07', '07-15', 22000, null]]);
  // "Só este mês" corrige o valor real.
  await mudar(B, 1, '2027-06', 'este', { valor_centavos: 22500 });
  assert.equal((await vida(1))[2][3], 22500);
});

test('apagar o lançamento do aluguel: não volta; preencher traz de volta; o reenvio de cada um não tem efeito', async () => {
  await criar(A, 1, ALUGUEL);
  await passarPara('2027-04-06');
  const { lancamento } = await oc(1, '2027-04');
  assert.deepEqual(await apagar(B, lancamento, 1), s('apagado'));
  await nadaMuda(() => abrir(A));
  assert.deepEqual(await vida(1), [['2027-04', '04-05', 30000, null, 'dispensada']]);
  assert.deepEqual((await nadaMuda(() => preencher(A, 1, '2027-04', 30000, { v: 1 }))).situacao, 'mudou');
  assert.deepEqual(await preencher(A, 1, '2027-04', 30000), s('preenchida'));
  for (const f of [() => apagar(B, lancamento, 1), () => apagar(B, lancamento, 2)]) assert.deepEqual(await nadaMuda(f), s('apagado'));
  assert.deepEqual((await nadaMuda(() => encerrar(B, 1, '2027-04', 'este', { o: 1 }))).situacao, 'mudou');
  await passarPara('2027-05-06');
  assert.equal((await vida(1)).length, 2);
});

test('encerrar com os próximos: some deste mês e dos seguintes, com o lançamento, e o passado fica', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, LUZ);
  await passarPara('2027-06-06');
  await preencher(B, 2, '2027-06', 15000);
  const { lancamento } = await oc(1, '2027-05');
  assert.deepEqual(await encerrar(A, 1, '2027-05', 'proximos'), salvo());
  assert.deepEqual(await encerrar(A, 2, '2027-05', 'proximos'), salvo(ficou('2027-06', 'Luz', 'quem_paga', 'valor_centavos')));
  assert.deepEqual(await nadaMuda(() => encerrar(A, 1, '2027-05', 'proximos', { o: 1, c: 1 })), salvo());
  assert.deepEqual(await nadaMuda(() => apagar(B, lancamento, 1)), s('apagado'));
  await passarPara('2027-08-06');
  assert.deepEqual((await vida(1)).map(o => o.slice(3)), [[30000], [null, 'dispensada'], [null, 'dispensada']]);
  // O que alguém preencheu em junho foi pago de verdade: fica, e só sai no próprio mês.
  assert.deepEqual((await vida(2)).map(o => o.slice(3)), [[null], [null, 'dispensada'], [15000]]);
  const [k] = await admin('select ultima_competencia u from casa_contas where id = $1', [conta(1)]);
  assert.equal(k.u, '2027-04');
});

test('duas telas: o segundo recebe mudou com o que está valendo, e o reenvio do primeiro não tem efeito', async () => {
  await criar(A, 1, ALUGUEL);
  await passarPara('2027-05-04');
  assert.deepEqual(await mudar(A, 1, '2027-05', 'proximos', { valor_centavos: 32000 }, { o: 1, c: 1 }), salvo());
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-05', 'proximos', { valor_centavos: 32000 }, { o: 1, c: 1 })), salvo());
  for (const f of [() => mudar(B, 1, '2027-05', 'este', { valor_centavos: 1 }, { o: 1 }), () => mudar(B, 1, '2027-05', 'proximos', { valor_centavos: 1 }, { o: 1, c: 1 }),
    () => mudar(B, 1, '2027-05', 'proximos', { valor_centavos: 1 }, { c: 1 }), () => mudar(B, 1, '2027-05', 'este', { valor_centavos: 1 }, { o: null }),
    // De abril, que não mudou: a conta mudou, e a tela não sabia.
    () => mudar(B, 1, '2027-04', 'proximos', { valor_centavos: 1 }, { c: 1 }), () => encerrar(B, 1, '2027-04', 'proximos', { c: 1 }), () => encerrar(B, 1, '2027-05', 'este', { o: 1 })]) {
    const r = await nadaMuda(f);
    assert.deepEqual([r.situacao, r.atual.conta.valor_centavos], ['mudou', 32000]);
  }
  await mudar(B, 1, '2027-05', 'proximos', { valor_centavos: 33000 });
  assert.equal((await nadaMuda(() => mudar(A, 1, '2027-05', 'proximos', { valor_centavos: 32000 }, { o: 1, c: 1 }))).situacao, 'mudou');
  // Quem corrigiu o lançamento também muda a versão da conta do mês, e ao contrário.
  await passarPara('2027-05-05');
  const o = await oc(1, '2027-05');
  await editar(B, o.lancamento, 1, 34000, '2027-05-05');
  assert.equal((await nadaMuda(() => mudar(A, 1, '2027-05', 'este', { valor_centavos: 1 }, { o: o.versao }))).atual.lancamento.valor_centavos, 34000);
  await mudar(A, 1, '2027-05', 'este', { valor_centavos: 35000 });
  assert.equal((await nadaMuda(() => editar(B, o.lancamento, 2, 1, '2027-05-05'))).situacao, 'mudou');
});

test('mudar com dados inválidos ou que não cabem no alcance; nada enviado é salvo sem efeito', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, SOFA);
  await nadaMuda(async () => {
    for (const [n, alcance, dados] of [[1, 'este', { dia: 6 }], [1, 'este', { valor_centavos: 0 }], [1, 'proximos', { valor_centavos: 100000000 }], [1, 'proximos', { total_centavos: 9000 }],
      [1, 'proximos', { variavel: true }], [1, 'proximos', { primeira_competencia: '2027-01' }], [1, 'proximos', { ultima_competencia: '2027-05' }], [1, 'este', { quem_paga: C.uid }], [1, 'proximos', { dia: 32 }],
      [2, 'proximos', { total_centavos: 2 }], [2, 'proximos', { total_centavos: 9000, valor_centavos: 1 }], [2, 'este', { total_centavos: 9000 }], [2, 'proximos', { parcelas: 5 }], [1, 'este', []], [1, 'este', null]]) {
      assert.deepEqual(await mudar(A, n, '2027-04', alcance, dados), s('dados_invalidos'), JSON.stringify(dados));
    }
    for (const alcance of ['este', 'proximos']) assert.deepEqual(await mudar(A, 1, '2027-04', alcance, {}), salvo());
    for (const alcance of ['todos', null]) {
      await assert.rejects(mudar(A, 1, '2027-04', alcance, {}), INVALIDO);
      await assert.rejects(encerrar(A, 1, '2027-04', alcance), INVALIDO);
    }
  });
});

test('conta que só começa no mês que vem: muda e acaba pelo id dela, até aparecer a primeira', async () => {
  const daConta = (quem, v, dados) => chamar(quem, "select casa_conta_mudar($1, null, $2, 'proximos', $3) r", [conta(1), v, JSON.stringify(dados)]);
  const acabar = (n, v) => chamar(A, "select casa_conta_encerrar($1, null, $2, 'proximos') r", [conta(n), v]);
  for (const n of [1, 2]) await criar(A, n, { ...ALUGUEL, primeira_competencia: '2027-05' });
  assert.deepEqual(await vida(1), []);
  assert.deepEqual(await daConta(A, 1, { valor_centavos: 32000, dia: 3 }), salvo());
  assert.deepEqual(await nadaMuda(() => daConta(A, 1, { valor_centavos: 32000, dia: 3 })), salvo());
  assert.equal((await nadaMuda(() => daConta(B, 1, { valor_centavos: 1 }))).situacao, 'mudou');
  assert.deepEqual(await nadaMuda(() => chamar(A, "select casa_conta_mudar($1, null, 2, 'este', '{}') r", [conta(1)])), s('dados_invalidos'));
  assert.deepEqual(await nadaMuda(() => chamar(A, "select casa_conta_encerrar($1, null, 2, 'este') r", [conta(1)])), s('dados_invalidos'));
  assert.equal((await nadaMuda(() => acabar(2, 9))).situacao, 'mudou');
  assert.deepEqual(await acabar(2, 1), salvo());
  assert.deepEqual(await nadaMuda(() => acabar(2, 1)), salvo());
  await passarPara('2027-05-10');
  assert.deepEqual([await vida(1), await vida(2)], [[['2027-05', '05-03', 32000, 32000]], []]);
  assert.equal((await nadaMuda(() => daConta(A, 2, { valor_centavos: 1 }))).situacao, 'mudou'); // agora, só pelo mês
  assert.equal((await nadaMuda(() => acabar(1, 2))).situacao, 'mudou');
});

test('a 1ª parcela: com data até hoje é compra do dia; com data adiante é conta, e continua sendo depois de entrar ou de mudar o dia', async () => {
  await passarPara('2027-04-10');
  const marcadas = async n => (await admin('select parcela, no_dia_a_dia d from casa_ocorrencias where conta_id = $1 order by competencia', [conta(n)])).map(o => [o.parcela, o.d]);
  for (const [n, dia] of [[1, 9], [2, 10], [3, 11], [4, 25]]) await criar(A, n, { ...SOFA, dia });
  await criar(A, 5, { ...SOFA, dia: 1, primeira_competencia: '2027-05' });
  await criar(A, 6, { ...ALUGUEL, dia: 10 });
  const agora = async () => [await marcadas(1), await marcadas(2), await marcadas(3), await marcadas(4), await marcadas(5), await marcadas(6)];
  assert.deepEqual(await agora(), [[[1, true]], [[1, true]], [[1, false]], [[1, false]], [], [[null, false]]]);
  await criar(A, 3, { ...SOFA, dia: 1 }); // o pedido repetido não decide de novo
  await mudar(A, 4, '2027-04', 'proximos', { dia: 5 }); // antes de entrar: a de abril fica no dia 25, e separada
  await chamar(A, "select casa_conta_mudar($1, null, 1, 'proximos', $2) r", [conta(5), JSON.stringify({ dia: 20 })]);
  await passarPara('2027-04-25');
  assert.deepEqual([(await vida(3))[0], (await vida(4))[0]], [['2027-04', '04-11', 3334, 3334], ['2027-04', '04-25', 3334, 3334]]);
  await passarPara('2027-05-21');
  assert.deepEqual(await agora(), [[[1, true], [2, false]], [[1, true], [2, false]], [[1, false], [2, false]], [[1, false], [2, false]], [[1, false]], [[null, false], [null, false]]]);
});

test('parcelas: 10000 em 3 a partir de abril; a primeira, comprada no dia, é compra do dia; de 3 a 10, nenhuma é', async () => {
  await passarPara('2027-04-10');
  await criar(A, 1, SOFA);
  await criar(A, 2, { ...SOFA, total_centavos: 100000, parcelas: 10, parcela_inicial: 3 });
  await passarPara('2028-01-31');
  assert.deepEqual((await vida(1)).map(o => [o[0], o[3]]), [['2027-04', 3334], ['2027-05', 3333], ['2027-06', 3333]]);
  const linhas = await admin('select conta_id, parcela, no_dia_a_dia d from casa_ocorrencias order by competencia');
  assert.deepEqual(linhas.filter(o => o.conta_id === conta(1)).map(o => [o.parcela, o.d]), [[1, true], [2, false], [3, false]]);
  assert.deepEqual(linhas.filter(o => o.conta_id === conta(2)).map(o => [o.parcela, o.d]), [3, 4, 5, 6, 7, 8, 9, 10].map(n => [n, false]));
});

test('parcela: mudar o total ou o valor vale para as que ainda não entraram, e a deste mês', async () => {
  await criar(A, 1, { ...SOFA, parcelas: 4, total_centavos: 40000 });
  await passarPara('2027-05-02'); // abril entrou; maio, no dia 10
  await mudar(A, 1, '2027-05', 'proximos', { total_centavos: 80000 });
  await passarPara('2027-06-02');
  await mudar(A, 1, '2027-06', 'proximos', { valor_centavos: 15000 });
  await passarPara('2027-09-30');
  assert.deepEqual((await vida(1)).map(o => o[3]), [10000, 23334, 15000, 15000]);
});

// [início do mês da casa, dia de antes, dia novo, os dias que a conta teve e terá]
for (const [inicio, de, para, dias] of [
  [1, 5, 25, ['04-05', '05-25', '06-25', '07-25']], [1, 25, 5, ['04-25', '05-05', '06-05', '07-05']], [1, 5, 31, ['04-05', '05-31', '06-30', '07-31']],
  [10, 25, 5, ['04-25', '06-05', '07-05', '08-05']], [10, 5, 25, ['05-05', '05-25', '06-25', '07-25']], [10, 12, 31, ['04-12', '05-31', '06-30', '07-31']],
]) test(`mês que começa no dia ${inicio}, conta do dia ${de} para o ${para}: uma por mês da casa, e as parcelas em ordem`, async () => {
  await preparar({ inicio, dia: '2027-04-12' });
  const primeira_competencia = `2027-${dias[0].slice(0, 2)}`;
  await criar(A, 1, { ...ALUGUEL, dia: de, primeira_competencia });
  await criar(A, 2, { ...SOFA, dia: de, primeira_competencia, parcelas: 4 });
  const antes = [await vida(1), await vida(2)];
  for (const n of [1, 2]) assert.deepEqual(await mudar(A, n, primeira_competencia, 'proximos', { dia: para }), salvo(ficou(primeira_competencia, ['Aluguel', 'Sofá'][n - 1], 'dia')));
  assert.deepEqual([await vida(1), await vida(2)], antes); // este mês não ganha outra nem muda de dia
  for (const d of ['2027-05-12', '2027-06-12', '2027-07-12', '2027-09-30']) await passarPara(d);
  assert.deepEqual((await vida(1)).slice(0, 4).map(o => o[1]), dias);
  assert.deepEqual((await vida(2)).map(o => o[1]), dias);
  assert.deepEqual((await admin('select parcela from casa_ocorrencias where conta_id = $1 order by dia', [conta(2)])).map(o => o.parcela), [1, 2, 3, 4]);
  assert.deepEqual(await admin(`select m.inicio from casa_meses m left join casa_ocorrencias o on o.mes_id = m.id and o.conta_id = '${conta(1)}' where m.casa_id = '${CASA}' group by m.id having count(o.id) <> 1`), []);
  // Voltar ao dia de antes, sem abrir por dois meses, também não pula nem repete.
  const ultima = (await vida(1)).at(-1)[0];
  await mudar(B, 1, ultima, 'proximos', { dia: de });
  await passarPara('2027-12-05');
  assert.deepEqual(await admin(`select m.inicio from casa_meses m left join casa_ocorrencias o on o.mes_id = m.id and o.conta_id = '${conta(1)}' where m.casa_id = '${CASA}' group by m.id having count(o.id) <> 1`), []);
});

test('mês de transição, mais longo: trocar o dia não traz de volta a vez de um mês que estava fechado', async () => {
  await passarPara('2027-05-02'); // maio criado ainda sem contas; abril é fechado
  await fechar(A);
  await chamar(A, `select casa_ajustar('{"dia_inicio": 15}', 1) r`);
  await passarPara('2027-06-02'); // junho de transição: 1º de junho a 14 de julho
  assert.equal((await mes('2027-06-01')).fim, '2027-07-14');
  assert.equal((await fechar(A, '2027-05-01')).situacao, 'quites');
  await criar(A, 1, { ...ALUGUEL, dia: 20, primeira_competencia: '2027-05' });
  assert.deepEqual((await vida(1)).map(o => o[1]), ['06-20']);
  assert.deepEqual(await mudar(A, 1, '2027-06', 'proximos', { dia: 5 }), salvo(ficou('2027-06', 'Aluguel', 'dia')));
  await abrir(B);
  assert.deepEqual((await vida(1)).map(o => o[1]), ['06-20']);
  await passarPara('2027-08-20');
  assert.deepEqual((await vida(1)).map(o => o[1]), ['06-20', '08-05', '09-05']);
});

// O total guardado, e a soma das parcelas: as de antes do app, as criadas e não dispensadas, e as que ainda virão.
const somaDasParcelas = async n => {
  const [c] = await admin('select * from casa_contas where id = $1', [conta(n)]);
  const [{ fim }] = await admin('select max(fim)::text fim from casa_meses where casa_id = $1', [CASA]);
  const depois = ocorrenciasNoPeriodo(c, { inicio: fim, fim: '2040-01-01' }).filter(o => o.dia > fim).map(o => o.valor);
  const criadas = (await admin(`select coalesce(l.valor_centavos, o.previsto_centavos) v from casa_ocorrencias o left join casa_lancamentos l on l.ocorrencia_id = o.id
    where o.conta_id = $1 and not o.dispensada`, [conta(n)])).map(o => o.v);
  return [Number(c.total_centavos), [...criadas, ...depois].reduce((a, b) => a + b, 0)];
};
const valores = async n => (await vida(n)).map(o => o[3]);

test('próximos: só o campo ajustado à mão fica, e a resposta diz qual, também no reenvio', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, { ...SOFA, dia: 5 });
  await passarPara('2027-05-06');
  const maio = await oc(1, '2027-05');
  await chamar(B, "select casa_editar($1, 1, 30000, 'aluguel', 'Aluguel de maio', '2027-05-05T12:00:00-03:00', $2) r", [maio.lancamento, A.uid]);
  assert.deepEqual((await oc(1, '2027-05')).ajustados, ['descricao']);
  const v = await oc(1, '2027-04');
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { valor_centavos: 32000, quem_paga: B.uid }), salvo());
  let o = await oc(1, '2027-05');
  assert.deepEqual([o.valor, o.pago_por, o.texto, o.previsto_centavos], [32000, B.uid, 'Aluguel de maio', 30000]);
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-04', 'proximos', { valor_centavos: 32000, quem_paga: B.uid }, { o: v.versao, c: v.versao_conta })), salvo());
  // O nome, sim, foi ajustado: fica, e é dito.
  const nome = { descricao: 'Casa nova', quem_paga: A.uid };
  const w = await oc(1, '2027-04');
  const dito = salvo(ficou('2027-05', 'Aluguel de maio', 'descricao'));
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', nome), dito);
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-04', 'proximos', nome, { o: w.versao, c: w.versao_conta })), dito);
  o = await oc(1, '2027-05');
  assert.deepEqual([o.pago_por, o.texto], [A.uid, 'Aluguel de maio']);
  // Dito em maio com "próximos", o nome volta a acompanhar a conta.
  await mudar(A, 1, '2027-05', 'proximos', { descricao: 'Outro' });
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { descricao: 'Final' }), salvo());
  assert.equal((await oc(1, '2027-05')).texto, 'Final');
  // A parcela de maio, já lançada, também acompanha.
  assert.deepEqual(await mudar(A, 2, '2027-04', 'proximos', { quem_paga: B.uid }), salvo());
  assert.equal((await oc(2, '2027-05')).pago_por, B.uid);
});

test('próximos: quem pagou, dito ao preencher ou só naquele mês, fica e é dito; o dia novo não chega aos meses criados', async () => {
  await criar(A, 1, LUZ);
  await criar(A, 2, ALUGUEL);
  await passarPara('2027-05-16');
  await preencher(A, 1, '2027-05', 17000);
  await mudar(A, 2, '2027-05', 'este', { quem_paga: B.uid });
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { quem_paga: B.uid, categoria: 'energia' }), salvo(ficou('2027-05', 'Luz', 'quem_paga')));
  assert.deepEqual(await mudar(B, 1, '2027-04', 'proximos', { quem_paga: B.uid, descricao: 'Força' }), salvo(ficou('2027-05', 'Força', 'quem_paga')));
  assert.equal((await oc(1, '2027-05')).pago_por, A.uid);
  assert.deepEqual(await mudar(A, 2, '2027-04', 'proximos', { quem_paga: B.uid }), salvo()); // maio já era B
  assert.deepEqual(await mudar(A, 2, '2027-04', 'proximos', { quem_paga: A.uid, dia: 9 }), salvo(ficou('2027-04', 'Aluguel', 'dia'), ficou('2027-05', 'Aluguel', 'dia', 'quem_paga')));
});

test('próximos: cada campo corrigido no lançamento fica, e os outros mudam', async () => {
  const de = { valor_centavos: 30000, categoria: 'aluguel', descricao: 'Aluguel', quem_paga: A.uid };
  const corrigido = { valor_centavos: 29000, categoria: 'outros', descricao: 'Só maio', quem_paga: B.uid };
  const novo = { valor_centavos: 32000, categoria: 'luz', descricao: 'Casa nova' };
  const campos = Object.keys(de);
  for (const n of [1, 2, 3, 4]) await criar(A, n, ALUGUEL);
  await passarPara('2027-05-06');
  for (const [i, campo] of campos.entries()) {
    const l = { ...de, [campo]: corrigido[campo] };
    const pedido = { ...novo, quem_paga: campo === 'quem_paga' ? A.uid : B.uid };
    await chamar(A, "select casa_editar($1, 1, $2, $3, $4, '2027-05-05T12:00:00-03:00', $5) r", [(await oc(i + 1, '2027-05')).lancamento, l.valor_centavos, l.categoria, l.descricao, l.quem_paga]);
    assert.deepEqual((await oc(i + 1, '2027-05')).ajustados, [campo]);
    assert.deepEqual(await mudar(A, i + 1, '2027-04', 'proximos', pedido), salvo(ficou('2027-05', campo === 'descricao' ? corrigido.descricao : novo.descricao, campo)));
    const [e] = await admin('select l.* from casa_lancamentos l join casa_ocorrencias o on o.id = l.ocorrencia_id where o.conta_id = $1 and o.competencia = $2', [conta(i + 1), '2027-05']);
    assert.deepEqual({ valor_centavos: e.valor_centavos, categoria: e.categoria, descricao: e.descricao, quem_paga: e.pago_por }, { ...pedido, [campo]: corrigido[campo] });
  }
});

test('encerrar: o que alguém ajustou e já entrou fica, e a resposta diz, também no reenvio', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, { ...ALUGUEL, dia: 28 });
  await passarPara('2027-05-06');
  for (const n of [1, 2]) await mudar(B, n, '2027-05', 'este', { descricao: 'Só maio' });
  const v = await oc(1, '2027-04');
  const dito = salvo(ficou('2027-05', 'Só maio', 'descricao'));
  assert.deepEqual(await encerrar(A, 1, '2027-04', 'proximos'), dito);
  assert.deepEqual(await nadaMuda(() => encerrar(A, 1, '2027-04', 'proximos', { o: v.versao, c: v.versao_conta })), dito);
  assert.deepEqual(await encerrar(A, 2, '2027-04', 'proximos'), salvo()); // não tinha entrado: sai
  assert.deepEqual([await valores(1), await valores(2)], [[null, 30000], [null, null]]);
  // A que ficou volta a acompanhar a conta: continua lá, e o reenvio ainda a mostra.
  await mudar(A, 1, '2027-05', 'proximos', { descricao: 'Fim' });
  assert.deepEqual(await nadaMuda(() => encerrar(A, 1, '2027-04', 'proximos', { o: v.versao, c: v.versao_conta })), salvo(ficou('2027-05', 'Fim')));
  // Apagada e preenchida de novo, a conta guarda o nome que a pessoa escreveu no lançamento.
  const maio = await oc(1, '2027-05');
  await editar(A, maio.lancamento, maio.versao_l, 30000, '2027-05-05');
  await apagar(A, maio.lancamento, maio.versao_l + 1);
  await preencher(A, 1, '2027-05', 100);
  assert.equal((await oc(1, '2027-05')).texto, 'Aluguel');
});

test('parcelas: o total é o da compra inteira, e a diferença vai para as que ainda mudam', async () => {
  await criar(A, 1, SOFA);
  await criar(A, 2, { ...SOFA, parcelas: 10, parcela_inicial: 3 }); // duas de antes do app: 1000 + 1000
  await passarPara('2027-05-02');
  const v = await oc(1, '2027-05');
  assert.deepEqual(await mudar(A, 1, '2027-05', 'proximos', { total_centavos: 12001 }), salvo());
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-05', 'proximos', { total_centavos: 12001 }, { o: v.versao, c: v.versao_conta })), salvo());
  await mudar(A, 2, '2027-05', 'proximos', { total_centavos: 17003 });
  await passarPara('2027-06-30');
  assert.deepEqual(await valores(1), [3334, 4334, 4333]);
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-05', 'proximos', { total_centavos: 12001 }, { o: v.versao, c: v.versao_conta })), salvo());
  assert.deepEqual(await somaDasParcelas(1), [12001, 12001]);
  assert.deepEqual(await valores(2), [1000, 2003, 2000]); // 17003 - 3000 = 14003, em sete
  assert.deepEqual(await somaDasParcelas(2), [17003, 15003]);
});

test('parcelas: total que não cabe no que falta é recusado, sem mudar nada', async () => {
  await criar(A, 1, SOFA);
  await passarPara('2027-05-02');
  for (const total of [3334, 3335, 3000, 3334 + 2 * 99999999 + 1]) assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-05', 'proximos', { total_centavos: total })), s('nao_cabe'), String(total));
  assert.deepEqual(await mudar(A, 1, '2027-05', 'proximos', { total_centavos: 3336 }), salvo());
  assert.deepEqual(await somaDasParcelas(1), [3336, 3336]);
  // Uma tela antiga recebe antes o que está valendo.
  assert.equal((await nadaMuda(() => mudar(A, 1, '2027-05', 'proximos', { total_centavos: 3000 }, { o: 1, c: 1 }))).situacao, 'mudou');
  // Nenhuma falta: a última foi dispensada.
  await passarPara('2027-06-02');
  await encerrar(A, 1, '2027-06', 'este');
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-06', 'proximos', { total_centavos: 9000 })), s('nao_cabe'));
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-06', 'proximos', { valor_centavos: 9000 })), s('nao_cabe'));
});

test('parcelas: a de um mês fechado fica como está, e o resto vai para as outras', async () => {
  await criar(A, 1, SOFA);
  await passarPara('2027-06-02');
  await fechar(A, '2027-05-01'); // abril continua aberto
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { total_centavos: 12000 }), salvo(fechado('2027-05', 'Sofá', 'valor_centavos')));
  await passarPara('2027-06-30');
  assert.deepEqual(await valores(1), [4334, 3333, 4333]);
  assert.deepEqual(await somaDasParcelas(1), [12000, 12000]);
});

test('parcelas: mudar o valor refaz o total, e o que é mexido num mês só entra na soma', async () => {
  await criar(A, 1, { ...SOFA, parcelas: 6, total_centavos: 6000 });
  await passarPara('2027-05-12');
  const confere = async total => assert.deepEqual(await somaDasParcelas(1), [total, total]);
  await mudar(A, 1, '2027-05', 'proximos', { valor_centavos: 2000 });
  await confere(11000);
  const abril = await oc(1, '2027-04');
  await editar(A, abril.lancamento, 1, 1500, '2027-04-10');
  await confere(11500);
  await nadaMuda(() => editar(A, abril.lancamento, 1, 1500, '2027-04-10'));
  await mudar(A, 1, '2027-05', 'este', { valor_centavos: 2100 });
  await confere(11600);
  // Do primeiro em diante: maio, ajustada, fica, e a soma continua sendo o total.
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { total_centavos: 12103 }), salvo(ficou('2027-05', 'Sofá', 'valor_centavos')));
  await confere(12103);
  assert.deepEqual((await vida(1)).map(o => o[3]), [2003, 2100]);
  const maio = await oc(1, '2027-05');
  await apagar(A, maio.lancamento, maio.versao_l);
  await confere(10003);
  await preencher(A, 1, '2027-05', 2500);
  await confere(12503);
  await passarPara('2027-06-01'); // antes do dia dela
  await preencher(A, 1, '2027-06', 3000, { dia: '2027-06-01' });
  await confere(13503);
  await encerrar(A, 1, '2027-06', 'este');
  await confere(10503);
  await encerrar(A, 1, '2027-05', 'proximos');
  await confere(2003);
  await encerrar(A, 1, '2027-04', 'este');
  await confere(0);
});

// Passa o tempo até a última parcela: o que foi cobrado de verdade, uma por uma.
const cobradas = async n => {
  await passarPara('2028-06-30');
  return (await admin('select l.valor_centavos v from casa_lancamentos l join casa_ocorrencias o on o.id = l.ocorrencia_id where o.conta_id = $1 order by o.dia', [conta(n)])).map(l => l.v);
};

test('parcelas: qualquer junção de campos cobra o total, antes do começo, no meio e no fim, pelo mês e pelo id da conta', async () => {
  await chamar(A, `select casa_ajustar('{"dia_inicio": 20}', 1) r`);
  await passarPara('2027-05-20'); // de 20 de maio a 19 de junho
  const valores = [{}, { total_centavos: 12001 }, { valor_centavos: 6000 }], outros = [{}, { quem_paga: B.uid, descricao: 'Mesa', categoria: 'outros' }];
  const compras = [['2027-06', 28, 3], ['2027-05', 25, 3], ['2027-04', 28, 3], ['2027-04', 28, 2]]; // não começou, na 1ª, na 2ª, na última
  const esperado = new Map(); let n = 0;
  for (const [primeira_competencia, dia, parcelas] of compras) for (const novo of [10, 19, 20, 31]) for (const v of valores) for (const o of outros) {
    await criar(A, ++n, { ...SOFA, dia, parcelas, primeira_competencia });
    const pedido = { dia: novo, ...v, ...o }, vez = primeira_competencia === '2027-06' ? null : await oc(n, '2027-05');
    const r = vez ? await mudar(A, n, '2027-05', 'proximos', pedido) : await chamar(A, "select casa_conta_mudar($1, null, 1, 'proximos', $2) r", [conta(n), JSON.stringify(pedido)]);
    assert.equal(r.situacao, 'salvo', JSON.stringify([dia, parcelas, pedido]));
    esperado.set(n, [parcelas, v.total_centavos ?? 0, [dia, parcelas, primeira_competencia, pedido]]);
  }
  await chamar(A, `select casa_ajustar('{"dia_inicio": 3}', 2) r`); // e o mês da casa muda no meio da compra
  for (const [n, [parcelas, total, caso]] of esperado) {
    const pagas = await cobradas(n), [c] = await admin('select total_centavos::int t from casa_contas where id = $1', [conta(n)]);
    assert.equal(pagas.length, parcelas, JSON.stringify(caso));
    assert.equal(pagas.reduce((a, b) => a + b, 0), c.t, JSON.stringify(caso));
    if (total) assert.equal(c.t, total, JSON.stringify(caso));
    const daqui = await admin("select distinct l.pago_por, l.descricao, l.categoria from casa_lancamentos l join casa_ocorrencias o on o.id = l.ocorrencia_id where o.conta_id = $1 and o.competencia >= '2027-05'", [conta(n)]);
    const { quem_paga = A.uid, descricao = SOFA.descricao, categoria = SOFA.categoria } = caso[3];
    assert.deepEqual(daqui, [{ pago_por: quem_paga, descricao, categoria }], JSON.stringify(caso));
  }
});

test('dia novo que levaria a primeira vez para um mês já fechado: ela passa para o mês seguinte, sem perder nem repetir', async () => {
  await chamar(A, `select casa_ajustar('{"dia_inicio": 5}', 1) r`);
  await passarPara('2027-05-10'); // até 4 de junho
  await chamar(A, `select casa_ajustar('{"dia_inicio": 20}', 2) r`);
  await passarPara('2027-06-06'); // de 5 a 19 de junho
  await fechar(A, '2027-04-01');
  await fechar(A, '2027-05-01');
  assert.deepEqual(await criar(A, 1, { ...SOFA, dia: 25, parcelas: 2, primeira_competencia: '2027-06' }), criada(false));
  assert.deepEqual(await chamar(A, "select casa_conta_mudar($1, null, 1, 'proximos', $2) r", [conta(1), '{"dia": 2, "total_centavos": 12000}']), salvo());
  assert.deepEqual(await cobradas(1), [6000, 6000]);
  assert.deepEqual((await vida(1)).map(o => o.slice(0, 2)), [['2027-06', '07-02'], ['2027-07', '08-02']]);
});

test('o banco recusa gravar uma compra cujas parcelas não somam o total', async () => {
  await criar(A, 1, SOFA);
  await passarPara('2027-05-12');
  const abril = await oc(1, '2027-04');
  for (const [sql, id] of [['update casa_contas set total_centavos = total_centavos + 1 where id = $1', conta(1)], ['update casa_contas set valor_centavos = valor_centavos + 1 where id = $1', conta(1)],
    ['update casa_contas set dia = 1, deslocamento = 1 where id = $1', conta(1)], ['update casa_lancamentos set valor_centavos = 1 where id = $1', abril.lancamento],
    ['update casa_ocorrencias set dispensada = true where id = $1', abril.id]]) {
    await nadaMuda(() => assert.rejects(admin(sql, [id]), { code: '23514', message: 'as parcelas nao somam o total' }, sql));
  }
  await admin("update casa_contas set descricao = 'x' where id = $1", [conta(1)]);
});

// Meses de 14 de junho, julho (já fechado) e agosto; depois a casa passa a começar no dia 1. Conta do dia 1, desde junho:
// só a vez de julho entra num mês aberto; a de junho é de antes da casa, e a de agosto é do mês fechado.
const comMesFechadoNoMeio = async (...contas) => {
  await preparar({ inicio: 14, dia: '2027-06-20' });
  await passarPara('2027-08-20');
  assert.equal((await fechar(A, '2027-07-14')).situacao, 'quites');
  await chamar(A, `select casa_ajustar('{"dia_inicio": 1}', 1) r`);
  for (const [i, dados] of contas.entries()) assert.equal((await criar(A, i + 1, { ...dados, dia: 1, primeira_competencia: '2027-06' })).situacao, 'criada');
  await passarPara('2027-09-20');
};
const DO_MES = { descricao: 'Aluguel', categoria: 'aluguel', quem_paga: A.uid, valor_centavos: 30000 };

test('trocar o dia nunca traz de volta, para um mês que já existe, a vez que não entrou nele', async () => {
  for (const pedido of [{ dia: 20 }, { dia: 20, total_centavos: 40000 }]) {
    await comMesFechadoNoMeio({ ...SOFA, total_centavos: 30000 }, { ...SOFA, total_centavos: 50000, parcelas: 5 }, DO_MES);
    const antes = [await vida(1), await vida(2), await vida(3)];
    assert.deepEqual(antes[0], [['2027-07', '07-01', 10000, 10000]]);
    for (const n of [1, 2]) assert.equal((await mudar(A, n, '2027-07', 'proximos', pedido)).situacao, 'salvo', JSON.stringify([n, pedido]));
    assert.equal((await mudar(A, 3, '2027-07', 'proximos', { dia: 20 })).situacao, 'salvo');
    for (const n of [1, 2, 3]) assert.deepEqual((await vida(n)).map(o => o[1]), antes[n - 1].map(o => o[1]));
    await passarPara('2027-12-31');
    assert.equal((await vida(1)).length, 1);
    assert.deepEqual((await vida(2)).map(o => o[0]), ['2027-07', '2027-09', '2027-10']);
    assert.deepEqual((await vida(3)).map(o => o[0]), ['2027-07', '2027-09', '2027-10', '2027-11', '2027-12']); // agosto não é cobrado
  }
});

// A conta igual, sem a troca, diz quais vezes têm de entrar: as mesmas, nem uma a mais nem a menos.
test('trocar o dia não muda quais vezes entram, com mês fechado no meio e o começo do mês da casa mudado', async () => {
  let trocas = 0;
  for (const [inicio, depois] of [[14, 1], [20, 5], [5, 20], [28, 10]]) for (const quando of ['2027-08-20', '2027-09-20']) {
    await preparar({ inicio, dia: inicio === 28 ? '2027-06-05' : '2027-06-28' });
    await passarPara('2027-08-20');
    const [, meio] = await admin('select inicio::text from casa_meses where casa_id = $1 order by inicio', [CASA]);
    assert.equal((await fechar(A, meio.inicio)).situacao, 'quites');
    await chamar(A, 'select casa_ajustar($1, 1) r', [JSON.stringify({ dia_inicio: depois })]);
    let n = 0; const pares = [];
    for (const tipo of [DO_MES, SOFA]) for (const dia of [1, 10, 16, 25]) {
      const dados = { ...tipo, dia, primeira_competencia: '2027-06' }, igual = ++n;
      await criar(A, igual, dados);
      for (const novo of [1, 12, 20, 31].filter(d => d !== dia)) { await criar(A, ++n, dados); pares.push([igual, n, novo, dia]); }
    }
    await passarPara(quando);
    for (const [, k, novo, dia] of pares) {
      const [o] = await admin(`select o.competencia from casa_ocorrencias o join casa_meses m on m.id = o.mes_id and m.estado = 'aberto' where o.conta_id = $1 order by 1`, [conta(k)]);
      const r = o ? await mudar(A, k, o.competencia, 'proximos', { dia: novo }) : await chamar(A, "select casa_conta_mudar($1, null, 1, 'proximos', $2) r", [conta(k), JSON.stringify({ dia: novo })]);
      assert.equal(r.situacao, 'salvo', JSON.stringify({ inicio, quando, dia, novo }));
      trocas++;
    }
    await passarPara('2028-03-31');
    const vezes = async k => (await vida(k)).map(o => o[0]).filter(c => c < '2028-02');
    for (const [igual, k, novo, dia] of pares) assert.deepEqual(await vezes(k), await vezes(igual), JSON.stringify({ inicio, quando, dia, novo, k }));
  }
  assert.ok(trocas > 150);
});

test('trocar o dia com o mês da vez perdida já fechado também é aceito, e nada entra em mês fechado', async () => {
  await comMesFechadoNoMeio({ ...SOFA, total_centavos: 30000 });
  assert.equal((await fechar(A, '2027-08-14')).situacao, 'quites');
  assert.equal((await mudar(A, 1, '2027-07', 'proximos', { dia: 20 })).situacao, 'salvo');
  assert.deepEqual(await vida(1), [['2027-07', '07-01', 10000, 10000]]);
});

test('se uma soma errada existir, dá para mudar o nome, apagar, encerrar e corrigir o total, que volta a ser o cobrado', async () => {
  const saidas = {
    nome: () => mudar(A, 1, '2027-04', 'proximos', { descricao: 'Mesa' }),
    nomeSoAqui: () => mudar(A, 1, '2027-04', 'este', { descricao: 'Mesa', quem_paga: B.uid }),
    apagar: async () => { const o = await oc(1, '2027-04'); return apagar(A, o.lancamento, o.versao_l); },
    tirarSoEste: () => encerrar(A, 1, '2027-05', 'este'),
    encerrar: () => encerrar(A, 1, '2027-05', 'proximos'),
    valorSoAqui: () => mudar(A, 1, '2027-05', 'este', { valor_centavos: 5000 }),
    total: () => mudar(A, 1, '2027-04', 'proximos', { total_centavos: 12000 }),
  };
  for (const [nome, sair] of Object.entries(saidas)) for (const erro of [700, -700]) {
    await preparar();
    await criar(A, 1, SOFA);
    await passarPara('2027-05-12');
    await banco.admin('alter table casa_contas disable trigger user');
    await admin('update casa_contas set total_centavos = total_centavos + $2 where id = $1', [conta(1), erro]);
    await banco.admin('alter table casa_contas enable trigger user');
    assert.match((await sair()).situacao, /^(salvo|apagado)$/, nome);
    if (nome.startsWith('nome')) continue; // não mexe em valor: o total fica como estava
    const pagas = await cobradas(1), [c] = await admin('select total_centavos::int t from casa_contas where id = $1', [conta(1)]);
    assert.equal(pagas.reduce((a, b) => a + b, 0), c.t, nome);
    if (nome === 'total') assert.equal(c.t, 12000);
  }
});

test('mês fechado antes de a conta existir nunca a recebe, e a criação diz quando ela não cai em mês aberto', async () => {
  await passarPara('2027-05-02');
  await fechar(A);
  assert.deepEqual(await criar(A, 1, { ...SOFA, parcelas: 2, parcela_inicial: 2 }), criada(false, parcela('2027-04', 2, 5000))); // só a de abril
  assert.deepEqual(await nadaMuda(() => criar(A, 1, SOFA)), jaExiste(false, parcela('2027-04', 2, 5000)));
  assert.deepEqual(await criar(A, 2, { ...ALUGUEL, primeira_competencia: '2027-06' }), criada(false)); // só mês que vem
  const abril = await mes('2027-04-01');
  await chamar(A, 'select casa_reabrir($1, $2) r', [abril.id, abril.versao]);
  await nadaMuda(() => abrir(A));
  await criar(A, 3, ALUGUEL); // agora abril está aberto
  await passarPara('2027-06-07');
  assert.deepEqual([await vida(1), (await vida(2)).length, (await vida(3)).length], [[], 1, 3]);
  // Abril aberto e maio fechado: a conta nova pula só maio.
  await fechar(A, '2027-05-01');
  assert.deepEqual(await criar(A, 4, { ...SOFA, dia: 5 }), criada(true, parcela('2027-05', 2, 3333)));
  const maio = await mes('2027-05-01');
  await chamar(A, 'select casa_reabrir($1, $2) r', [maio.id, maio.versao]);
  await abrir(A);
  assert.deepEqual((await vida(4)).map(o => [o[0], o[3]]), [['2027-04', 3334], ['2027-06', 3333]]);
});

test('criar diz quais parcelas ficam de fora, com mês, número e valor, também no reenvio e depois de a conta mudar', async () => {
  await passarPara('2027-05-12');
  await fechar(A);
  const compra = { ...SOFA, total_centavos: 9001 }, foraDela = parcela('2027-04', 1, 3001);
  assert.deepEqual(await criar(A, 1, compra), criada(true, foraDela));
  assert.deepEqual(await nadaMuda(() => criar(A, 1, compra)), jaExiste(true, foraDela));
  await mudar(A, 1, '2027-05', 'proximos', { total_centavos: 12000, dia: 20 });
  const abril = await mes('2027-04-01');
  await chamar(A, 'select casa_reabrir($1, $2) r', [abril.id, abril.versao]);
  assert.deepEqual(await nadaMuda(() => criar(A, 1, compra)), jaExiste(true, foraDela));
  // De antes de a casa existir também não entram; as que já vinham de antes do app (parcela_inicial) não são ditas.
  assert.deepEqual(await criar(A, 2, { ...SOFA, parcelas: 5, parcela_inicial: 2, primeira_competencia: '2027-02' }), criada(true, parcela('2027-02', 2, 2000), parcela('2027-03', 3, 2000)));
  assert.deepEqual(await criar(A, 3, ALUGUEL), criada());
});

test('encerrar a partir do mês seguinte: este fica como está, tenha entrado ou não, e nada entra depois', async () => {
  await criar(A, 1, ALUGUEL); // já entrou
  await criar(A, 2, { ...ALUGUEL, dia: 28 }); // ainda vai entrar
  await criar(A, 3, LUZ); // espera o valor
  await passarPara('2027-04-06');
  const abril = async () => JSON.stringify(await Promise.all([1, 2, 3].map(async n => { const { versao_conta: _, ...o } = await oc(n, '2027-04'); return o; })));
  const antes = await abril();
  for (const n of [1, 2, 3]) assert.deepEqual(await encerrar(A, n, '2027-04', 'depois'), salvo());
  assert.equal(await abril(), antes);
  assert.deepEqual((await admin('select ultima_competencia u from casa_contas order by id')).map(c => c.u), ['2027-04', '2027-04', '2027-04']);
  await preencher(B, 3, '2027-04', 17000);
  await passarPara('2027-08-02');
  assert.deepEqual(await Promise.all([1, 2, 3].map(vida)), [[['2027-04', '04-05', 30000, 30000]], [['2027-04', '04-28', 30000, 30000]], [['2027-04', '04-15', 20000, 17000]]]);
});

test('encerrar a partir do mês seguinte: saem os abertos que já existem, menos o ajustado que entrou; o fechado fica', async () => {
  for (const n of [1, 2]) await criar(A, n, ALUGUEL);
  await passarPara('2027-07-06');
  await mudar(B, 2, '2027-07', 'este', { descricao: 'Só julho' });
  await fechar(A, '2027-05-01');
  const { lancamento } = await oc(1, '2027-06');
  const v = await oc(1, '2027-04');
  const dito = salvo(fechado('2027-05', 'Aluguel'));
  assert.deepEqual(await encerrar(A, 1, '2027-04', 'depois'), dito);
  assert.deepEqual(await encerrar(A, 2, '2027-04', 'depois'), salvo(fechado('2027-05', 'Aluguel'), ficou('2027-07', 'Só julho', 'descricao')));
  assert.deepEqual([await valores(1), await valores(2)], [[30000, 30000, null, null], [30000, 30000, null, 30000]]);
  assert.deepEqual(await nadaMuda(() => apagar(B, lancamento, 1)), s('apagado'));
  // O reenvio, com as versões de antes, responde igual e não muda nada.
  assert.deepEqual(await nadaMuda(() => encerrar(A, 1, '2027-04', 'depois', { o: v.versao, c: v.versao_conta })), dito);
  // Encerrada antes, não volta a valer por mais meses.
  await encerrar(A, 1, '2027-04', 'proximos');
  assert.deepEqual(await nadaMuda(() => encerrar(A, 1, '2027-04', 'depois')), dito);
});

test('encerrar a partir do mês seguinte: a compra passa a somar as parcelas que ficaram', async () => {
  await criar(A, 1, SOFA); // 33,34 + 33,33 + 33,33
  await criar(A, 2, { ...SOFA, parcela_inicial: 3 });
  assert.deepEqual(await encerrar(A, 1, '2027-04', 'depois'), salvo());
  assert.deepEqual(await encerrar(A, 2, '2027-04', 'depois'), salvo()); // a última: nada sai
  const totais = async () => (await admin('select total_centavos::int t from casa_contas order by id')).map(c => c.t);
  assert.deepEqual(await totais(), [3334, 10000]);
  await criar(A, 3, SOFA);
  await passarPara('2027-05-11');
  await encerrar(A, 3, '2027-04', 'depois'); // a de maio já tinha entrado, e sai
  await passarPara('2027-07-11');
  assert.deepEqual([await totais(), await valores(1), await valores(3)], [[3334, 10000, 3334], [3334], [3334, null]]);
});

test('encerrar a partir do mês seguinte, com duas pessoas: uma vale, a outra recebe mudou ou o mesmo resultado', async () => {
  for (const n of [1, 2, 3, 4]) await criar(A, n, ALUGUEL);
  await passarPara('2027-04-06');
  const v = await oc(1, '2027-04'), velha = { o: v.versao, c: v.versao_conta };
  assert.deepEqual(await encerrar(A, 1, '2027-04', 'depois', velha), salvo());
  assert.deepEqual(await nadaMuda(() => encerrar(B, 1, '2027-04', 'depois', velha)), salvo());
  // Quem tirou este mês também vale depois de quem encerrou a partir do seguinte, mas só com a conta como ela está.
  assert.equal((await nadaMuda(() => encerrar(B, 1, '2027-04', 'proximos', velha))).situacao, 'mudou');
  await mudar(B, 2, '2027-04', 'proximos', { valor_centavos: 32000 });
  assert.equal((await nadaMuda(() => encerrar(A, 2, '2027-04', 'depois', velha))).situacao, 'mudou');
  await mudar(B, 3, '2027-04', 'este', { valor_centavos: 32000 });
  assert.equal((await nadaMuda(() => encerrar(A, 3, '2027-04', 'depois', velha))).situacao, 'mudou');
  await passarPara('2027-05-02');
  assert.equal((await fechar(B)).situacao, 'fechado');
  assert.deepEqual(await nadaMuda(() => encerrar(A, 4, '2027-04', 'depois')), s('mes_fechado'));
  // Sem ocorrência não há "este mês" para deixar como está.
  await criar(A, 5, { ...ALUGUEL, primeira_competencia: '2027-06' });
  assert.deepEqual(await nadaMuda(() => chamar(A, "select casa_conta_encerrar($1, null, 1, 'depois') r", [conta(5)])), s('dados_invalidos'));
});

test('próximos e encerrar: o mês seguinte que está fechado não muda, e é dito quando mudaria', async () => {
  for (const n of [1, 2, 3, 4]) await criar(A, n, ALUGUEL);
  await passarPara('2027-06-02');
  await mudar(A, 2, '2027-05', 'este', { descricao: 'Só maio' });
  await mudar(A, 4, '2027-05', 'este', { descricao: 'Só maio' });
  await fechar(A, '2027-05-01'); // abril continua aberto
  const v = await oc(1, '2027-04');
  const dito = salvo(fechado('2027-05', 'Aluguel', 'valor_centavos'));
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { valor_centavos: 32000 }), dito);
  assert.deepEqual(await nadaMuda(() => mudar(A, 1, '2027-04', 'proximos', { valor_centavos: 32000 }, { o: v.versao, c: v.versao_conta })), dito);
  assert.deepEqual(await mudar(A, 1, '2027-04', 'proximos', { quem_paga: A.uid }), salvo()); // maio já era assim
  // O nome foi ajustado lá e ficaria de qualquer jeito; o dia nunca muda em mês que já existe.
  assert.deepEqual(await mudar(A, 2, '2027-04', 'proximos', { descricao: 'Casa nova' }), salvo());
  assert.deepEqual(await mudar(A, 2, '2027-04', 'proximos', { descricao: 'Casa', quem_paga: B.uid, dia: 9 }),
    salvo(ficou('2027-04', 'Casa', 'dia'), fechado('2027-05', 'Só maio', 'quem_paga'), ficou('2027-06', 'Casa', 'dia')));
  assert.deepEqual(await encerrar(A, 3, '2027-04', 'proximos'), salvo(fechado('2027-05', 'Aluguel')));
  assert.deepEqual(await encerrar(A, 4, '2027-04', 'proximos'), salvo(fechado('2027-05', 'Só maio', 'descricao')));
  assert.deepEqual(await valores(3), [null, 30000, null]);
  // O mês visto já fechado: o reenvio não o dá como "seguinte".
  await fechar(A);
  assert.deepEqual(await nadaMuda(() => encerrar(A, 3, '2027-04', 'proximos')), salvo(fechado('2027-05', 'Aluguel')));
});

test('variável sem ocorrência em mês aberto: o previsto novo, dito pelo id da conta, vale do próximo mês em diante', async () => {
  await criar(A, 1, { ...LUZ, dia: 25 });
  await passarPara('2027-05-26');
  await preencher(A, 1, '2027-04', 17000);
  await preencher(A, 1, '2027-05', 18000);
  await fechar(A);
  await chamar(A, `select casa_ajustar('{"dia_inicio": 20}', 1) r`);
  await passarPara('2027-06-02'); // junho vai do dia 1º ao 19
  await fechar(A, '2027-05-01');
  const pedir = () => chamar(A, "select casa_conta_mudar($1, null, 1, 'proximos', $2) r", [conta(1), '{"valor_centavos": 25000}']);
  assert.deepEqual(await pedir(), salvo());
  assert.deepEqual(await nadaMuda(pedir), salvo());
  await passarPara('2027-06-20');
  assert.equal((await oc(1, '2027-06')).previsto_centavos, 25000);
  // Um valor real mais novo volta a valer mais que o previsto.
  await passarPara('2027-06-26');
  await preencher(A, 1, '2027-06', 19000);
  await passarPara('2027-07-20');
  assert.equal((await oc(1, '2027-07')).previsto_centavos, 19000);
});

test('sem ocorrência em mês aberto, depois de mudar o início do mês da casa: muda e acaba pelo id da conta', async () => {
  for (const n of [1, 2]) await criar(A, n, { ...ALUGUEL, dia: 25 });
  await criar(A, 3, { ...SOFA, dia: 25, parcelas: 4 });
  await passarPara('2027-05-20');
  await fechar(A);
  await chamar(A, `select casa_ajustar('{"dia_inicio": 20}', 1) r`);
  await passarPara('2027-06-02'); // junho vai do dia 1º ao 19: nenhuma conta do dia 25
  await fechar(A, '2027-05-01');
  const pelaConta = (n, v, dados) => chamar(A, "select casa_conta_mudar($1, null, $2, 'proximos', $3) r", [conta(n), v, JSON.stringify(dados)]);
  assert.deepEqual(await pelaConta(1, 1, { valor_centavos: 32000, dia: 5 }), salvo());
  assert.deepEqual(await nadaMuda(() => pelaConta(1, 1, { valor_centavos: 32000, dia: 5 })), salvo());
  assert.equal((await nadaMuda(() => pelaConta(1, 1, { valor_centavos: 1 }))).situacao, 'mudou');
  assert.deepEqual(await pelaConta(3, 1, { total_centavos: 9001 }), salvo());
  const acabar = v => chamar(A, "select casa_conta_encerrar($1, null, $2, 'proximos') r", [conta(2), v]);
  assert.equal((await nadaMuda(() => acabar(9))).situacao, 'mudou');
  assert.deepEqual(await acabar(1), salvo());
  assert.deepEqual(await nadaMuda(() => acabar(1)), salvo());
  assert.equal((await admin('select ultima_competencia u from casa_contas where id = $1', [conta(2)]))[0].u, '2027-05');
  await passarPara('2027-08-10');
  assert.deepEqual((await vida(1)).map(o => [o[0], o[1], o[3]]), [['2027-04', '04-25', 30000], ['2027-05', '05-25', 30000], ['2027-06', '07-05', 32000], ['2027-07', '08-05', 32000]]);
  assert.deepEqual(await valores(2), [30000, 30000]);
  assert.deepEqual(await valores(3), [2500, 2500, 2001, 2000]);
  assert.deepEqual(await somaDasParcelas(3), [9001, 9001]);
});

test('dia novo numa conta cuja primeira vez caiu em mês fechado: a parcela que já passou não volta', async () => {
  await passarPara('2027-05-20');
  await chamar(A, `select casa_ajustar('{"dia_inicio": 20}', 1) r`);
  await passarPara('2027-06-02'); // junho vai do dia 1º ao 19
  await fechar(A, '2027-04-01');
  await fechar(A, '2027-05-01');
  assert.deepEqual(await criar(A, 1, { ...SOFA, dia: 25, primeira_competencia: '2027-05' }), criada(false, parcela('2027-05', 1, 3334))); // a 1ª seria em 25 de maio
  assert.deepEqual(await chamar(A, "select casa_conta_mudar($1, null, 1, 'proximos', $2) r", [conta(1), '{"dia": 5}']), salvo());
  assert.deepEqual(await vida(1), []); // 5 de junho cabe no mês aberto, mas ele já existia
  await passarPara('2027-08-10');
  assert.deepEqual((await vida(1)).map(o => [o[0], o[1], o[3]]), [['2027-06', '07-05', 3333], ['2027-07', '08-05', 3333]]);
});

test('lançamento de conta não vira Meu, e a casa com contas conta como casa com dados', async () => {
  await banco.admin("insert into ciclos (id, dono, inicio, dias, valor_livre_centavos) values ($1, $1, '2027-04-01', 30, 100000)", [A.uid]);
  await criar(A, 1, ALUGUEL);
  assert.equal((await admin('select privado.dados_da_casa($1) n', [CASA]))[0].n, 1);
  await passarPara('2027-04-05');
  const { lancamento } = await oc(1, '2027-04');
  assert.deepEqual(await nadaMuda(() => chamar(A, 'select casa_mover_para_meu($1, 1, $2) r', [lancamento, A.uid])), s('e_conta'));
});

test('apagar a própria casa leva contas, ocorrências e meses fechados, em qualquer ordem das chaves', async () => {
  await criar(C, 1, { ...ALUGUEL, quem_paga: C.uid }, casaDe(C));
  await hoje('2027-05-10');
  await abrir(C);
  await banco.admin("update casa_meses set estado = 'pago' where casa_id = $1 and inicio = '2027-04-01'", [casaDe(C)]);
  // A chave da casa em casa_contas nasceu depois; recriar a dos meses inverte a ordem em que o banco as segue.
  await banco.admin('alter table casa_meses drop constraint casa_meses_casa_id_fkey, add constraint casa_meses_casa_id_fkey foreign key (casa_id) references casas on delete cascade');
  await banco.admin('delete from casas where id = $1', [casaDe(C)]);
  for (const t of ['casa_contas', 'casa_ocorrencias', 'casa_meses', 'casa_lancamentos']) assert.deepEqual(await admin(`select 1 from ${t} where casa_id = $1`, [casaDe(C)]), [], t);
});

test('o retrato traz as contas e as ocorrências dos meses visíveis, iguais para os dois; a outra casa, só as dela', async () => {
  await criar(A, 1, ALUGUEL);
  await criar(A, 2, { ...LUZ, dia: 2 });
  await criar(C, 9, { ...ALUGUEL, quem_paga: C.uid }, casaDe(C));
  await encerrar(A, 2, '2027-04', 'proximos');
  await passarPara('2027-05-01');
  await fechar(A);
  for (const d of ['2027-06-01', '2027-07-01', '2027-08-01']) await passarPara(d);
  const r = await chamar(B, 'select casa_ler() r');
  assert.deepEqual(r.contas.map(c => [c.id, c.ultima_competencia]), [[conta(2), '2027-03'], [conta(1), null]]);
  assert.deepEqual(r.ocorrencias.map(o => o.competencia), ['2027-05', '2027-06', '2027-07', '2027-08']);
  assert.deepEqual({ ...await chamar(A, 'select casa_ler() r'), agora: 0 }, { ...r, agora: 0 });
  const abril = await chamar(B, 'select casa_ler_mes($1) r', [(await mes('2027-04-01')).id]);
  assert.deepEqual(abril.ocorrencias.map(o => o.descricao), ['Luz', 'Aluguel']);
  assert.deepEqual((await chamar(C, 'select casa_ler() r')).contas.map(c => c.id), [conta(9)]);
});
