// O casal com dois aparelhos cada um, contra as funções de verdade no banco: períodos sem internet, pedidos e respostas
// que se perdem, o app que fecha no meio, gastos editados, apagados e mudados de área, e um mês que fecha com lançamentos
// ainda na fila. No fim, os quatro aparelhos veem o mesmo, cada gasto existe uma vez, com o valor certo, e as filas estão
// vazias. A cada passo, quem lançou vê o gasto uma vez só na própria tela. Os sorteios vêm da semente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';
import { apiDoBanco, memoria, pessoa } from '../apoio-casa.mjs';
import { criarCasaSync, retratoComFila } from '../../src/dados/casaSync.js';
import { criarFilaDaCasa } from '../../src/dados/casaFila.js';

const [A, B] = ['a', 'b'].map(pessoa);
const CASA = '10000000-0000-4000-8000-000000000001';
const uuid = n => `30000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const vistos = new Set();

function sorteio(semente) { // mulberry32
  let a = semente;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  return { ate: n => Math.floor(r() * n), um: lista => lista[Math.floor(r() * lista.length)], chance: p => r() < p };
}

async function preparar() {
  const banco = await criarBanco();
  const hoje = d => banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${d}' $$`);
  await hoje('2027-04-28');
  for (const q of [A, B]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [q.uid, q.email]);
    await banco.admin('insert into privado.emails_autorizados values ($1)', [q.email]);
    await banco.admin('insert into perfis (id) values ($1)', [q.uid]);
    await banco.admin("insert into ciclos (id, dono, inicio, dias, valor_livre_centavos) values ($1, $1, '2027-04-01', 60, 100000)", [q.uid]);
  }
  return { banco, hoje };
}
async function juntar(banco) {
  await apiDoBanco(banco, A).chamar('casa_criar', { p_id: CASA, p_nome: 'Pessoa A', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: 500000 });
  const { codigo } = await apiDoBanco(banco, A).chamar('casa_convidar', { p_id: uuid(1), p_atual: null });
  await apiDoBanco(banco, B).chamar('casa_aceitar', { p_codigo: codigo, p_nome: 'Pessoa B', p_foto: null, p_apagar_minha: false });
}

test('criar, convidar, aceitar e lançar pelas funções de verdade', async () => {
  const { banco } = await preparar();
  const novo = q => criarCasaSync({ api: apiDoBanco(banco, q), armazenamento: memoria(), uid: q.uid });
  const a = novo(A), b = novo(B);
  await a.sincronizar();
  assert.equal(a.situacao().retrato.casa, null);
  assert.equal((await a.executar('casa_criar', { p_id: CASA, p_nome: 'Pessoa A', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: 500000 })).situacao, 'criada');
  assert.equal(a.situacao().retrato.casa.id, CASA);
  const { codigo } = await a.executar('casa_convidar', { p_id: uuid(1), p_atual: null });
  assert.equal(a.situacao().retrato.convite.id, uuid(1));
  assert.equal((await b.executar('casa_ver_convite', { p_codigo: codigo })).situacao, 'valido');
  assert.equal((await b.executar('casa_aceitar', { p_codigo: codigo, p_nome: 'Pessoa B', p_foto: null, p_apagar_minha: false })).situacao, 'aceito');
  const id = b.lancar({ valor: 4321, categoria: 'mercado', descricao: 'feira', data: '2027-04-20', pagoPor: B.uid });
  await b.sincronizar();
  await a.sincronizar();
  for (const s of [a, b]) assert.deepEqual(s.situacao().retrato.lancamentos.map(l => [l.id, l.dia, l.valor_centavos]), [[id, '2027-04-20', 4321]]);
  // A linha que o aparelho monta enquanto espera tem os campos que o banco devolve e a tela usa.
  const { retrato } = b.situacao(), [doBanco] = retrato.lancamentos;
  const [daFila] = retratoComFila({ ...retrato, lancamentos: [] }, [{ id, casa: CASA, valor: 4321, categoria: 'mercado', descricao: 'feira', data: '2027-04-20T15:00:00.000Z', pagoPor: B.uid, por: B.uid }]).lancamentos;
  for (const k of Object.keys(daFila)) if (k !== 'aguardando' && k !== 'data') assert.deepEqual(daFila[k], doBanco[k], k);
  assert.deepEqual(await b.executar('casa_quais', { p_ids: [id, uuid(9)] }), [id]);
  // Um dado que o banco recusa de verdade.
  b.lancar({ valor: 10, categoria: 'mercado', data: '2027-05-20', pagoPor: B.uid });
  b.lancar({ valor: 11, categoria: 'mercado', data: '2027-03-20', pagoPor: B.uid });
  await b.sincronizar();
  assert.deepEqual(b.situacao().recusados.map(r => r.recusado), ['data_futura', 'antes_do_inicio']);
  // Perder a autorização não apaga a cópia.
  await banco.admin('delete from privado.emails_autorizados where email = $1', [B.email]);
  await b.sincronizar();
  assert.deepEqual([b.situacao().erro.code, b.situacao().retrato.casa.id], ['42501', CASA]);
});

const LIMPO = ({ agora, hoje, ...retrato }) => retrato;
for (const semente of (process.env.SEMENTES ?? '1,2,3').split(',').map(Number)) test(`o casal com quatro aparelhos e uma rede ruim, semente ${semente}`, async () => {
  const { ate, um, chance } = sorteio(semente);
  const { banco, hoje } = await preparar();
  await juntar(banco);
  let dia = '2027-04-28', numero = 100, tempo = Date.parse('2027-04-28T15:00:00Z');
  const lancados = new Map();  // descrição (única por toque) → { valor, dono: aparelho }
  const mexidos = new Set();   // ids que alguém editou, apagou ou mudou de área
  const ouvintes = new Set();
  let versao = 0;

  const aparelhos = [[A, 'A1'], [A, 'A2'], [B, 'B1'], [B, 'B2']].map(([quem, nome]) => {
    const arm = memoria(), api = apiDoBanco(banco, quem);
    const ap = { quem, nome, arm, api, pedidos: [], meus: new Map() }; // pedidos: ações cuja resposta não chegou
    const chamar = api.chamar;
    api.falha = () => { const n = ate(100); return n < 12 ? 'pedido' : n < 26 ? 'resposta' : null; };
    api.chamar = async (...a) => {
      try { return await chamar(...a); } finally { // o tempo real chega a quem está com internet
        const agora = Number((await banco.admin('select versao from casa_sinais')).rows[0].versao);
        if (agora !== versao) { versao = agora; for (const o of [...ouvintes]) if (!o.ap.api.foraDoAr) queueMicrotask(() => o.fn(agora)); }
      }
    };
    ap.abrir = () => {
      ap.sync?.parar();
      ap.sync = criarCasaSync({ api, armazenamento: arm, uid: quem.uid, relogio: () => tempo, ouvirSinal: (_, fn) => { const o = { ap, fn }; ouvintes.add(o); return () => ouvintes.delete(o); } });
    };
    ap.abrir();
    return ap;
  });
  for (const ap of aparelhos) { const { falha } = ap.api; ap.api.falha = null; await ap.sync.sincronizar(); ap.api.falha = falha; }

  // Na tela de quem lançou, o gasto em que ninguém mexeu aparece uma vez, sempre.
  const conferirTelas = passo => {
    for (const ap of aparelhos) {
      const { retrato, pendentes, recusados } = ap.sync.situacao(), t = retratoComFila(retrato, pendentes);
      const ids = [...t.lancamentos, ...t.resolver, ...recusados].map(l => l.id);
      assert.equal(new Set(ids).size, ids.length, `${passo}: ${ap.nome} vê um gasto duas vezes`);
      for (const id of ap.meus.keys()) if (!mexidos.has(id)) assert.ok(ids.includes(id), `${passo}: ${ap.nome} deixou de ver o que lançou`);
    }
  };
  const executar = async (ap, nome, args) => {
    const r = await ap.sync.executar(nome, args);
    vistos.add(`${nome} ${r.situacao}`);
    if (r.situacao === 'sem_rede' || r.situacao === 'erro' && !r.definitivo) ap.pedidos.push([nome, args]); // o mesmo pedido, depois
    else if (r.situacao === 'erro') throw r.erro;
  };

  for (let i = 0; i < 260; i++) {
    const ap = um(aparelhos), { sync, quem } = ap;
    if (i === 130) { // o mês vira, os dois aparelhos com internet fecham abril, e quem está fora ainda tem gasto de abril
      dia = '2027-05-02';
      tempo = Date.parse('2027-05-02T15:00:00Z');
      await hoje(dia);
      const semQueda = apiDoBanco(banco, A);
      await semQueda.chamar('casa_abrir');
      const r = await semQueda.chamar('casa_ler'), abril = r.meses[0];
      const soma = q => r.lancamentos.filter(l => l.mes_id === abril.id && l.pago_por === q.uid).reduce((s, l) => s + l.valor_centavos, 0);
      const feito = await semQueda.chamar('casa_fechar', { p_mes: abril.id, p_versao: abril.versao, p_pago_1: soma(A), p_pago_2: soma(B), p_escolha: null });
      assert.ok(['fechado', 'quites'].includes(feito.situacao), feito.situacao);
    }
    const acao = ate(100);
    if (acao < 38) {
      const valor = 1 + ate(50000), descricao = `gasto ${++numero}`;
      const data = `${um(['2027-04-25', '2027-04-28', dia])}T12:00:00-03:00`;
      const id = sync.lancar({ valor, categoria: 'mercado', descricao, data, pagoPor: um([A, B]).uid });
      lancados.set(descricao, { id, valor });
      ap.meus.set(id, descricao);
    } else if (acao < 50) ap.api.foraDoAr = !ap.api.foraDoAr;
    else if (acao < 57) ap.abrir(); // o app fecha no meio do que estiver fazendo
    else if (acao < 67) void sync.sincronizar();
    else if (acao < 75 && ap.pedidos.length) { const [nome, args] = ap.pedidos.shift(); await executar(ap, nome, args); }
    else if (acao < 97) {
      const t = retratoComFila(sync.situacao().retrato, sync.situacao().pendentes), l = um(t.lancamentos);
      const meu = um((await banco.admin("select * from lancamentos where dono = $1 order by descricao", [quem.uid])).rows);
      if (meu && chance(0.4)) { mexidos.add(meu.id); await executar(ap, 'casa_mover_para_casa', { p_id: meu.id, p_pedido: uuid(++numero), p_valor: meu.valor_centavos, p_categoria: meu.categoria, p_descricao: meu.descricao, p_data: meu.data.toISOString() }); }
      else if (l) {
        mexidos.add(l.id);
        const feito = um([
          ['casa_editar', { p_id: l.id, p_versao: l.versao, p_valor: 1 + ate(50000), p_categoria: 'mercado', p_descricao: l.descricao, p_data: l.data, p_pago_por: l.pago_por }],
          ['casa_apagar', { p_id: l.id, p_versao: l.versao }],
          ['casa_mover_para_meu', { p_id: l.id, p_versao: l.versao, p_ciclo: quem.uid }],
        ]);
        if (chance(0.5)) await executar(ap, ...feito); else void executar(ap, ...feito);
      }
    } else { const r = um(sync.situacao().retrato.resolver); if (r) { mexidos.add(r.id); await executar(ap, 'casa_resolver_item', { p_id: r.id, p_acao: 'descartar' }); } }
    if (chance(0.5)) await new Promise(r => setTimeout(r, ate(6)));
    conferirTelas(`semente ${semente}, passo ${i}`);
  }

  // A rede volta para todos.
  for (const ap of aparelhos) { ap.api.falha = null; ap.api.foraDoAr = false; }
  for (const ap of aparelhos) { await ap.sync.sincronizar(); while (ap.pedidos.length) await executar(ap, ...ap.pedidos.shift()); }
  for (const ap of aparelhos) await ap.sync.sincronizar();
  for (const ap of aparelhos) await ap.sync.sincronizar();

  const [um1, ...outros] = aparelhos.map(ap => LIMPO(retratoComFila(ap.sync.situacao().retrato, ap.sync.situacao().pendentes)));
  for (const outro of outros) assert.deepEqual(outro, um1);
  for (const ap of aparelhos) {
    assert.deepEqual(criarFilaDaCasa(ap.arm, ap.quem.uid).ler(), [], ap.nome);
    assert.equal(ap.sync.situacao().erro, null);
  }
  const linhas = async sql => (await banco.admin(sql)).rows;
  const casa = await linhas('select id, descricao, valor_centavos, versao from casa_lancamentos'), resolver = await linhas('select id, descricao, valor_centavos from casa_resolver');
  const meus = await linhas('select id, descricao, valor_centavos from lancamentos'), apagados = new Set((await linhas("select id from casa_apagados where motivo = 'apagado'")).map(l => l.id));
  assert.deepEqual(um1.lancamentos.map(l => l.id).sort(), casa.map(l => l.id).sort());
  const existentes = [...casa, ...resolver, ...meus];
  assert.equal(new Set(existentes.map(l => l.descricao)).size, existentes.length, 'um toque virou dois gastos');
  for (const [descricao, { id, valor }] of lancados) {
    const linha = existentes.find(l => l.id === id);
    assert.equal(Boolean(linha), !apagados.has(id), `${descricao}: perdido`);
    if (!linha) assert.ok(mexidos.has(id), `${descricao}: apagado sem ninguém pedir`);
    else if (!mexidos.has(id)) assert.deepEqual([linha.descricao, linha.valor_centavos], [descricao, valor]);
  }
  assert.ok(existentes.every(l => lancados.has(l.descricao)));
  if (resolver.length) vistos.add('para resolver');
  for (const ap of aparelhos) {
    const vezes = new Map();
    for (const c of ap.api.chamadas) if (c.nome === 'casa_lancar') vezes.set(c.args.p_id, (vezes.get(c.args.p_id) ?? 0) + 1);
    if ([...vezes.values()].some(n => n > 1)) vistos.add('lançamento reenviado');
    ap.sync.parar();
  }
});

test('o sorteio passou pelos casos que interessam', () => {
  for (const caso of ['lançamento reenviado', 'para resolver', 'casa_editar salvo', 'casa_editar mudou', 'casa_apagar apagado', 'casa_editar sem_rede', 'casa_mover_para_meu movido', 'casa_mover_para_casa movido', 'casa_mover_para_casa sem_rede']) {
    assert.ok(vistos.has(caso), `sem "${caso}": ${[...vistos].sort().join('; ')}`);
  }
});
