// As contas do banco e as de src/dados/regrasCasa.js, com a mesma tabela de casos.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';
import { CASOS_DO_ACERTO, CASOS_DO_MES, CASOS_DO_PROXIMO } from '../casos-casa.mjs';
import { acertoDoMes, mesQueContem, ocorrenciasNoPeriodo, prazoDoAcerto, proximoMes } from '../../src/dados/regrasCasa.js';

let banco;
const uma = async (sql, params) => (await banco.admin(sql, params)).rows[0];
before(async () => { banco = await criarBanco(); });

test('acerto: a tabela de casos e totais ímpares dos dois lados', async () => {
  const pares = CASOS_DO_ACERTO.map(c => [c.entrada.pago1, c.entrada.pago2, c.acerto]);
  for (let a = 0; a < 8; a++) for (let b = 0; b < 8; b++) pares.push([a, b, acertoDoMes({ pago1: a, pago2: b }).acerto]);
  for (const [p1, p2, esperado] of pares) assert.equal((await uma('select privado.acerto($1, $2) r', [p1, p2])).r, esperado, `${p1} ${p2}`);
});

test('falta do mês fechado: com transferências nos dois sentidos, e sem acerto', async () => {
  const [p1, p2, casa, mes] = [1, 2, 3, 4].map(n => `30000000-0000-4000-8000-00000000000${n}`);
  await banco.admin('insert into casas (id) values ($1)', [casa]);
  for (const { entrada, falta } of CASOS_DO_ACERTO) {
    for (const semAcerto of entrada.transferencias.length ? [false] : [false, true]) {
      await banco.admin('delete from casa_meses');
      await banco.admin(`insert into casa_meses (id, casa_id, inicio, fim, estado, escolha, pessoa_1, pessoa_2, pago_1_centavos, pago_2_centavos)
        values ($1, $2, '2027-04-01', '2027-04-30', 'pago', $3, $4, $5, $6, $7)`, [mes, casa, semAcerto ? 'sem_acerto' : null, p1, p2, entrada.pago1, entrada.pago2]);
      for (const { de, valor } of entrada.transferencias) {
        await banco.admin('insert into casa_transferencias (id, casa_id, mes_id, de, para, valor_centavos, marcado_por) values (gen_random_uuid(), $1, $2, $3, $4, $5, $3)',
          [casa, mes, de === 1 ? p1 : p2, de === 1 ? p2 : p1, valor]);
      }
      const { r } = await uma('select privado.falta_do_mes($1) r', [mes]);
      assert.equal(r, semAcerto ? 0 : falta);
      assert.equal(r, acertoDoMes({ ...entrada, semAcerto }).falta);
    }
  }
});

test('meses: a tabela de casos e todos os dias de dois anos, em vários inícios', async () => {
  for (const c of CASOS_DO_MES) {
    assert.deepEqual(await uma('select inicio::text, fim::text from privado.mes_que_contem($1, $2)', [c.dia, c.diaInicio]), { inicio: c.inicio, fim: c.fim });
  }
  for (const c of CASOS_DO_PROXIMO) {
    assert.deepEqual(await uma('select inicio::text, fim::text from privado.proximo_mes($1, $2)', [c.fimAnterior, c.diaInicio]), { inicio: c.inicio, fim: c.fim });
  }
  const { rows } = await banco.admin(`select d::date::text dia, i, m.inicio::text, m.fim::text, p.inicio::text pi, p.fim::text pf, privado.prazo_do_acerto(d::date, i)::text prazo
    from generate_series(timestamp '2027-01-01', '2028-12-31', '1 day') d, unnest(array[1, 2, 10, 15, 16, 28]) i,
      privado.mes_que_contem(d::date, i) m, privado.proximo_mes(d::date, i) p`);
  assert.equal(rows.length, 731 * 6);
  for (const r of rows) {
    const [m, p] = [mesQueContem(r.dia, r.i), proximoMes(r.dia, r.i)];
    assert.deepEqual([r.inicio, r.fim, r.pi, r.pf, r.prazo], [m.inicio, m.fim, p.inicio, p.fim, prazoDoAcerto(r.dia, r.i)], `${r.dia} início ${r.i}`);
  }
});

test('contas: a mesma lista em 24 meses, para vários dias, inícios, prazos, parcelas e deslocamentos', async () => {
  const base = { primeira_competencia: '2027-03', ultima_competencia: null, parcelas: null, parcela_inicial: 1, valor_centavos: 30000, total_centavos: null, deslocamento: 0, sobra_centavos: 0, sobra_em: null };
  const parcelada = { ...base, valor_centavos: 1428, sobra_centavos: 4, sobra_em: 1, total_centavos: 10000, parcelas: 7 };
  const contas = [];
  for (const dia of [1, 5, 28, 29, 30, 31]) {
    for (const extra of [base, { ...base, primeira_competencia: '2027-11', ultima_competencia: '2028-02' }, parcelada, { ...parcelada, parcela_inicial: 3 },
      { ...parcelada, valor_centavos: 1500, sobra_centavos: 1, sobra_em: 3 }, { ...parcelada, valor_centavos: 99999999, sobra_centavos: 0, total_centavos: 120 * 99999999, parcelas: 120 }, { ...parcelada, deslocamento: 1 }, { ...base, deslocamento: -1, ultima_competencia: '2028-02' }]) contas.push({ dia, ...extra });
  }
  let comparadas = 0;
  for (const inicio of [1, 10, 28]) {
    const meses = [mesQueContem('2027-01-15', inicio)];
    while (meses.length < 24) meses.push(proximoMes(meses.at(-1).fim, inicio));
    const { rows } = await banco.admin(`select c.n, m.n mes, o.competencia, o.dia::text, o.parcela, o.valor
      from rows from (jsonb_array_elements($1::jsonb)) with ordinality c(j, n), rows from (jsonb_array_elements($2::jsonb)) with ordinality m(j, n),
        privado.ocorrencias(jsonb_populate_record(null::casa_contas, c.j), (m.j ->> 'inicio')::date, (m.j ->> 'fim')::date) o order by c.n, m.n, o.dia`, [JSON.stringify(contas), JSON.stringify(meses)]);
    const esperado = contas.flatMap((c, n) => meses.flatMap((m, k) => ocorrenciasNoPeriodo(c, m).map(o => ({ n: n + 1, mes: k + 1, competencia: o.competencia, dia: o.dia, parcela: o.parcela, valor: o.valor }))));
    assert.deepEqual(rows, esperado, `início ${inicio}`);
    comparadas += rows.length;
  }
  assert.ok(comparadas > 1500, String(comparadas));
});

test('parcelas: a prévia do aparelho, só com o total, é o que o banco guarda ao criar', async () => {
  const nova = { dia: 5, primeira_competencia: '2027-03', parcela_inicial: 1, total_centavos: 10000, parcelas: 7 };
  const periodo = { inicio: '2027-01-01', fim: '2028-12-31' };
  const guardada = { ...nova, valor_centavos: 1428, sobra_centavos: 4, sobra_em: 1 };
  assert.deepEqual(ocorrenciasNoPeriodo(nova, periodo), ocorrenciasNoPeriodo(guardada, periodo));
  assert.deepEqual(ocorrenciasNoPeriodo({ ...guardada, sobra_em: 3 }, periodo).map(o => o.valor), [1428, 1428, 1432, 1428, 1428, 1428, 1428]);
});
