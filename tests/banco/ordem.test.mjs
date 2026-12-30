// Ordem dos lançamentos com o mesmo horário (coluna `seq`) e ida e volta pelo Postgres.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';
import { garantirIds, estadoParaLinhas, linhasParaEstado } from '../../src/dados/converter.js';

const A = { uid: '00000000-0000-0000-0000-00000000000a', email: 'a@exemplo.test' };

let banco;
const como = (sql, params) => banco.como(A.uid, A.email, sql, params);

// Uma inserção com várias linhas, como a API do Supabase faz.
function inserir(tabela, linhas) {
  const colunas = Object.keys(linhas[0]);
  const valores = linhas.map((_, i) => `(${colunas.map((_, j) => `$${i * colunas.length + j + 1}`)})`);
  return como(`insert into ${tabela} (${colunas}) values ${valores}`, linhas.flatMap(l => colunas.map(c => l[c])));
}

before(async () => {
  banco = await criarBanco();
  await banco.admin('insert into auth.users (id, email) values ($1, $2)', [A.uid, A.email]);
  await banco.admin('insert into privado.emails_autorizados values ($1)', [A.email]);
});

test('o estado gravado e lido do banco volta igual, com empates de horário na mesma ordem', async () => {
  const meioDia = '2026-12-07T15:00:00.000Z';
  const gasto = descricao => ({ id: crypto.randomUUID(), tipo: 'gasto', valor: 10, descricao, categoria: 'outros', data: meioDia });
  const estado = garantirIds({
    configurado: true, valorMensal: 3000, diasDoMes: 30, dataInicio: '2026-12-05T03:00:00.000Z',
    transacoes: ['quarto', 'terceiro', 'segundo', 'primeiro'].map(gasto),
    ciclosAnteriores: [],
  });
  const { ciclos, lancamentos } = estadoParaLinhas(estado);
  await inserir('ciclos', ciclos);
  await inserir('lancamentos', lancamentos);

  const lidas = (await como('select * from lancamentos order by random()')).rows;
  const porSeq = [...lidas].sort((a, b) => Number(a.seq) - Number(b.seq));
  assert.deepEqual(porSeq.map(l => l.id), lancamentos.map(l => l.id), 'seq cresce na ordem inserida');
  assert.equal(new Set(porSeq.map(l => Number(l.seq))).size, 4);

  const volta = linhasParaEstado({
    ciclos: (await como('select * from ciclos')).rows, lancamentos: lidas, saldoPendenteCentavos: 0,
  });
  assert.deepEqual(volta, estado);
});

test('quem usa a API não escreve seq', async () => {
  const recusa = /cannot insert a non-DEFAULT value|can only be updated to DEFAULT/;
  const [{ id, ciclo_id }] = (await como('select id, ciclo_id from lancamentos limit 1')).rows;
  await assert.rejects(como(`insert into lancamentos (id, ciclo_id, tipo, valor_centavos, data, seq)
    values ($1, $2, 'gasto', 100, now(), 1)`, [crypto.randomUUID(), ciclo_id]), recusa);
  await assert.rejects(como('update lancamentos set seq = 1 where id = $1', [id]), recusa);
});
