// A mesma cópia do aparelho trazida por duas contas: os ids são únicos no banco inteiro, não por pessoa.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';
import { memoria, semRede } from '../apoio-sync.mjs';
import { chaveEstado, chaveImportacao, chaveImportando } from '../../src/dados/cache.js';
import { lerOferta, trazerDados } from '../../src/dados/primeiroAcesso.js';
import { criarSincronizador } from '../../src/dados/sessaoSync.js';
import { prepararRestauracao } from '../../src/dados/sincronizar.js';

const A = { uid: '00000000-0000-4000-8000-00000000000a', email: 'a@exemplo.test' };
const B = { uid: '00000000-0000-4000-8000-00000000000b', email: 'b@exemplo.test' };

let banco;
beforeEach(async () => {
  banco = await criarBanco();
  for (const { uid, email } of [A, B]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [uid, email]);
    await banco.admin('insert into privado.emails_autorizados values ($1)', [email]);
    await banco.admin('insert into perfis (id) values ($1)', [uid]);
  }
});

// Os mesmos pedidos de src/dados/api.js, em SQL. `recusas`: códigos devolvidos pelo banco.
function apiDe({ uid, email }) {
  const como = (sql, params) => banco.como(uid, email, sql, params);
  const texto = linhas => JSON.parse(JSON.stringify(linhas)); // datas como texto, igual à API
  const upsert = (tabela, linhas, conflito) => {
    const colunas = Object.keys(linhas[0]);
    const valores = linhas.map((_, i) => `(${colunas.map((_, j) => `$${i * colunas.length + j + 1}`)})`);
    return como(`insert into ${tabela} (${colunas}) values ${valores} on conflict (id) do ${conflito ?? `update set ${colunas.map(c => `${c} = excluded.${c}`)}`} returning id`,
      linhas.flatMap(l => colunas.map(c => l[c])));
  };
  const gravar = async (tabela, fn) => {
    const erro = api.falha?.(tabela);
    if (erro) throw erro;
    try { return (await fn()).rows.map(l => l.id); } catch (e) { api.recusas.push(`${e.code} ${tabela}`); throw e; }
  };
  const api = {
    recusas: [],
    falha: null, // (tabela) => erro a lançar antes de gravar, ou nada
    salvar: async (tabela, linhas) => { await gravar(tabela, () => upsert(tabela, linhas)); },
    inserir: (tabela, linhas) => gravar(tabela, () => upsert(tabela, linhas, 'nothing')),
    atualizar: (tabela, ids, campos, { se = {} } = {}) => gravar(tabela, () => como(
      `update ${tabela} set ${Object.keys(campos).map((c, i) => `${c} = $${i + 2}`)} where id = any($1::uuid[])${Object.keys(se).map((c, i) => ` and ${c} is not distinct from $${Object.keys(campos).length + i + 2}`).join('')} returning id`,
      [ids, ...Object.values(campos), ...Object.values(se)])),
    listar: async tabela => texto((await como(`select * from ${tabela} order by ${tabela === 'ciclos' ? 'inicio, id' : 'data, seq'}`)).rows),
    lerPerfil: async () => (await como('select * from perfis')).rows[0] ?? null,
    salvarPerfil: async campos => { await upsert('perfis', [{ ...campos, id: uid }]); },
  };
  return api;
}

const id = n => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const tx = n => ({ id: id(n), tipo: 'gasto', valor: n, descricao: 't' + n, categoria: 'outros', data: `2026-12-0${n}T15:00:00.000Z` });
// Como o app grava hoje: tudo já tem uuid.
const copia = ({ comCicloId = true } = {}) => ({
  configurado: true, ...(comCicloId && { cicloId: id(100) }), valorMensal: 3000, diasDoMes: 30, dataInicio: '2026-12-01T03:00:00.000Z', transacoes: [tx(2), tx(1)],
  ciclosAnteriores: [{ ...(comCicloId && { id: id(101) }), dataInicio: '2026-11-01T03:00:00.000Z', dataFim: '2026-11-30T03:00:00.000Z', diasDoMes: 30, valorMensal: 2000, transacoes: [tx(3)] }],
});

async function entrar(quem, armazenamento, antiga) {
  const api = apiDe(quem);
  const sinc = criarSincronizador({ api, armazenamento, uid: quem.uid });
  const lerEstado = () => JSON.parse(armazenamento.getItem(chaveEstado(quem.uid)));
  await sinc.abrir(lerEstado());
  const oferta = () => lerOferta(armazenamento, quem.uid, () => antiga);
  return { api, sinc, lerEstado, oferta, trazer: (estado = oferta()?.estado) => trazerDados({ api, sinc, armazenamento, uid: quem.uid, estado, lerEstado }) };
}
const linhas = async ({ uid }) => ({
  ciclos: (await banco.admin('select * from ciclos where dono = $1 order by inicio', [uid])).rows,
  lancamentos: (await banco.admin('select * from lancamentos where dono = $1 order by data', [uid])).rows,
});

async function confere(deA) {
  assert.deepEqual(await linhas(A), deA, 'as linhas de A mudaram');
  const deB = await linhas(B);
  assert.deepEqual([deB.ciclos.length, deB.ciclos.filter(c => !c.encerrado_em).length], [2, 1]);
  const [anterior, atual] = deB.ciclos.map(c => c.id);
  assert.deepEqual(deB.lancamentos.map(l => [l.descricao, l.ciclo_id]), [['t1', atual], ['t2', atual], ['t3', anterior]]);
  const idsDeA = new Set([...deA.ciclos, ...deA.lancamentos].map(l => l.id));
  assert.ok(![...deB.ciclos, ...deB.lancamentos].some(l => idsDeA.has(l.id)));
}

for (const [nome, opcoes] of [['com id nos ciclos', {}], ['sem id nos ciclos, como o app antigo gravava', { comCicloId: false }]]) {
  test(`B traz a mesma cópia em outro aparelho, ${nome}: a recusa troca os ids e termina sozinha`, async () => {
    await (await entrar(A, memoria(), copia(opcoes))).trazer();
    const deA = await linhas(A);
    const b = await entrar(B, memoria(), copia(opcoes));
    assert.equal((await b.trazer()).lancamentos, 3);
    assert.deepEqual(b.api.recusas, [`42501 ${opcoes.comCicloId === false ? 'lancamentos' : 'ciclos'}`]);
    await confere(deA);
  });
}

// Só para quem já tinha começado a trazer: a oferta não aparece mais para a segunda conta.
test('no mesmo aparelho, os ids são trocados antes e o banco não recusa nada', async () => {
  const arm = memoria();
  await (await entrar(A, arm, copia())).trazer();
  const deA = await linhas(A);
  const b = await entrar(B, arm, copia());
  assert.equal(b.oferta().confirmar, true);
  await b.trazer(copia());
  assert.deepEqual(b.api.recusas, []);
  await confere(deA);
});

test('B para no meio depois da troca e repete: usa os mesmos ids e nada duplica', async () => {
  await (await entrar(A, memoria(), copia())).trazer();
  const deA = await linhas(A);
  const arm = memoria();
  const b = await entrar(B, arm, copia());
  b.api.falha = tabela => tabela === 'lancamentos' ? semRede() : null; // os ciclos já entraram com ids novos
  await assert.rejects(b.trazer());
  const preparo = arm.getItem(chaveImportando(B.uid));
  assert.equal((await linhas(B)).ciclos.length, 2);

  const depois = await entrar(B, arm, copia()); // o app reabre
  await depois.trazer();
  assert.deepEqual(depois.api.recusas, []);
  await confere(deA);
  const usados = (await linhas(B)).lancamentos.map(l => l.id).sort();
  const { transacoes, ciclosAnteriores } = JSON.parse(preparo);
  assert.deepEqual(usados, [...transacoes, ...ciclosAnteriores[0].transacoes].map(t => t.id).sort());
});

test('preparo antigo, parado com os ciclos de B já na conta: só o que falta ganha id novo', async () => {
  await (await entrar(A, memoria(), copia({ comCicloId: false }))).trazer();
  const deA = await linhas(A);
  const arm = memoria();
  const b = await entrar(B, arm, copia({ comCicloId: false }));
  b.api.falha = tabela => tabela === 'lancamentos' ? semRede() : null;
  await assert.rejects(b.trazer());
  const ciclos = (await linhas(B)).ciclos.map(c => c.id);
  await (await entrar(B, arm, copia({ comCicloId: false }))).trazer();
  assert.deepEqual((await linhas(B)).ciclos.map(c => c.id), ciclos);
  await confere(deA);
  assert.equal(arm.getItem(chaveImportacao(B.uid)), 'feita');
});

test('quem perdeu o acesso no meio não tem os ids trocados: a conta parece vazia, mas não está', async () => {
  const arm = memoria();
  const b = await entrar(B, arm, copia());
  b.api.falha = tabela => tabela === 'lancamentos' ? semRede() : null;
  await assert.rejects(b.trazer());
  const preparo = arm.getItem(chaveImportando(B.uid));
  await banco.admin('delete from privado.emails_autorizados where email = $1', [B.email]);
  b.api.falha = null;
  await assert.rejects(b.trazer(), e => e.code === '42501');
  assert.equal(arm.getItem(chaveImportando(B.uid)), preparo);
  await banco.admin('insert into privado.emails_autorizados values ($1)', [B.email]);
  await b.trazer();
  assert.deepEqual([(await linhas(B)).ciclos.length, (await linhas(B)).lancamentos.length], [2, 3]);
});

// Como o app em produção grava: ciclos sem id e, nos lançamentos mais antigos, Date.now().
const comNumeros = () => {
  const c = copia({ comCicloId: false });
  [...c.transacoes, ...c.ciclosAnteriores[0].transacoes].forEach((t, i) => { t.id = 1715000000000 + i; });
  return c;
};

for (const [nome, antiga] of [['com uuid', () => copia({ comCicloId: false })], ['com ids numéricos', comNumeros]]) {
  test(`B traz a cópia que A já trouxe, em dois aparelhos, lançamentos ${nome}: cada item entra uma vez`, async () => {
    await (await entrar(A, memoria(), antiga())).trazer();
    const deA = await linhas(A);
    await (await entrar(B, memoria(), antiga())).trazer();
    const deB = await linhas(B);
    await (await entrar(B, memoria(), antiga())).trazer();
    assert.deepEqual(await linhas(B), deB);
    await confere(deA);
  });
}

test('com ids numéricos, a segunda conta não é recusada', async () => {
  await (await entrar(A, memoria(), comNumeros())).trazer();
  const b = await entrar(B, memoria(), comNumeros());
  await b.trazer();
  assert.deepEqual(b.api.recusas, []);
});

test('B restaura duas vezes um backup de A: o banco aceita, nada duplica e A não muda', async () => {
  const a = await entrar(A, memoria(), copia());
  await a.trazer();
  const deA = await linhas(A);
  const backup = a.lerEstado(); // tem os ids da conta de A

  const b = await entrar(B, memoria(), null);
  const restaurar = async () => {
    b.sinc.registrarMudanca(prepararRestauracao(backup, b.lerEstado(), B.uid));
    await b.sinc.sincronizarAgora();
    assert.deepEqual([b.sinc.situacao().pendentes, b.api.recusas], [0, []]);
  };
  await restaurar();
  const deB = await linhas(B);
  await restaurar();
  assert.deepEqual(await linhas(B), deB);
  await confere(deA);
});
