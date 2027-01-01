// O convite recebido: guardado antes do login, lido e aceito depois dele (src/dados/conviteRecebido.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoria, pessoa, apiDoBanco } from './apoio-casa.mjs';
import { criarBanco } from './banco/pg.mjs';
import { CHAVE_CONVITE, chaveFilaCasa } from '../src/dados/casaChaves.js';
import { concluirEntrada, conviteGuardado, entrarPeloConvite, esquecerConvite, esquecerTentativa, lerQuemConvidou, pessoaParaCasa, receberConvite } from '../src/dados/conviteRecebido.js';

const CODIGO = 'a1'.repeat(32), AGORA = Date.parse('2027-04-12T15:00:00Z'), DIA = 864e5;
const link = `https://exemplo.test/#convite=${CODIGO}`;

test('receberConvite: guarda o código do endereço, e com a Casa desligada ignora', () => {
  const arm = memoria();
  assert.equal(receberConvite({ ligada: false, endereco: link, armazenamento: arm, agora: AGORA }), null);
  assert.equal(arm.getItem(CHAVE_CONVITE), null);
  assert.equal(receberConvite({ ligada: true, endereco: `https://exemplo.test/?convite=${CODIGO}`, armazenamento: arm, agora: AGORA }), null);
  assert.equal(receberConvite({ ligada: true, endereco: link, armazenamento: arm, agora: AGORA }), CODIGO);
  assert.equal(conviteGuardado(arm, AGORA).codigo, CODIGO);
});

test('o convite guardado sai em 7 dias, e o que não dá para ler também', () => {
  const arm = memoria();
  receberConvite({ ligada: true, endereco: link, armazenamento: arm, agora: AGORA });
  assert.equal(conviteGuardado(arm, AGORA + 7 * DIA - 1).codigo, CODIGO);
  assert.equal(conviteGuardado(arm, AGORA + 7 * DIA), null);
  assert.equal(arm.getItem(CHAVE_CONVITE), null);
  for (const ruim of ['{', 'null', '{"codigo":"curto","em":1}', `{"codigo":"${CODIGO}"}`]) {
    arm.setItem(CHAVE_CONVITE, ruim);
    assert.equal(conviteGuardado(arm, AGORA), null, ruim);
  }
});

test('aparelho que não guarda nada: o convite vale enquanto a página estiver aberta', () => {
  const recusa = { getItem: () => null, setItem() { throw new Error('cheio'); }, removeItem() {} };
  assert.equal(receberConvite({ ligada: true, endereco: link, armazenamento: recusa, agora: AGORA }), CODIGO);
});

test('pessoaParaCasa: nome sem sobras e com até 60 letras; sem nome, o começo do e-mail', () => {
  assert.deepEqual(pessoaParaCasa({ nome: ' Pessoa A ', foto_url: null, email: 'a@exemplo.test' }), { p_nome: 'Pessoa A', p_foto: null });
  assert.equal([...pessoaParaCasa({ nome: '🏡'.repeat(80) }).p_nome].length, 60);
  assert.equal(pessoaParaCasa({ nome: null, email: 'pessoa@exemplo.test' }).p_nome, 'pessoa');
});

const A = pessoa('a'), B = pessoa('b');
async function duasPessoas() {
  const banco = await criarBanco();
  for (const p of [A, B]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [p.uid, p.email]);
    await banco.admin('insert into privado.emails_autorizados (email) values ($1)', [p.email]);
  }
  const a = apiDoBanco(banco, A), b = apiDoBanco(banco, B);
  await a.chamar('casa_criar', { p_id: '00000000-0000-4000-8000-0000000000c1', p_nome: 'Caio', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: 600000 });
  const { codigo } = await a.chamar('casa_convidar', { p_id: '00000000-0000-4000-8000-0000000000d1', p_atual: null });
  return { banco, a, b, codigo };
}
const eu = { nome: 'Bia', foto_url: null, email: B.email };

test('aceito em "Só eu": grava o modo, e só então o convite sai do aparelho', async () => {
  const { b, codigo } = await duasPessoas(), arm = memoria();
  receberConvite({ ligada: true, endereco: codigo, armazenamento: arm, agora: Date.now() });
  assert.deepEqual(await lerQuemConvidou({ api: b, codigo }).then(r => [r.situacao, r.nome]), ['valido', 'Caio']);
  const modos = [];
  let falha = true;
  const salvar = async m => { if (falha) throw new Error('sem resposta'); modos.push(m); };
  assert.equal((await entrarPeloConvite({ api: b, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'so_eu', salvar })).situacao, 'falta_modo');
  assert.equal(conviteGuardado(arm, Date.now()).codigo, codigo);
  falha = false;
  assert.equal((await concluirEntrada({ armazenamento: arm, modo: 'so_eu', salvar })).situacao, 'entrou');
  assert.deepEqual(modos, ['com_outra_pessoa']);
  assert.equal(arm.getItem(CHAVE_CONVITE), null);
});

test('quem já usa "Com outra pessoa" não grava o modo de novo', async () => {
  const { b, codigo } = await duasPessoas(), arm = memoria();
  const r = await entrarPeloConvite({ api: b, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'com_outra_pessoa', salvar: () => assert.fail('gravou') });
  assert.equal(r.situacao, 'entrou');
});

test('a resposta do "Entrar" se perdeu e o app foi reaberto: a entrada é reconhecida, e não "não vale mais"', async () => {
  const { b, codigo } = await duasPessoas(), arm = memoria();
  receberConvite({ ligada: true, endereco: codigo, armazenamento: arm, agora: Date.now() });
  const perde = { chamar: async (n, args) => { await b.chamar(n, args); throw Object.assign(new Error('rede'), { semRede: true }); } };
  assert.equal((await entrarPeloConvite({ api: perde, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'so_eu', salvar: async () => {} })).situacao, 'sem_rede');
  assert.equal(conviteGuardado(arm, Date.now()).tentou, B.uid);
  assert.equal((await lerQuemConvidou({ api: b, codigo })).situacao, 'aceito');
});

test('só abrir o convite não entra na Casa', async () => {
  const pedidos = [];
  await lerQuemConvidou({ api: { chamar: async nome => { pedidos.push(nome); return { situacao: 'valido' }; } }, codigo: CODIGO });
  assert.deepEqual(pedidos, ['casa_ver_convite']);
});

test('quem tem uma Casa com dados precisa confirmar: sem isso nada é apagado e o convite fica', async () => {
  const { banco, b, codigo } = await duasPessoas(), arm = memoria();
  receberConvite({ ligada: true, endereco: codigo, armazenamento: arm, agora: Date.now() });
  await b.chamar('casa_criar', { p_id: '00000000-0000-4000-8000-0000000000c2', p_nome: 'Bia', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null });
  await b.chamar('casa_abrir', {});
  const { casa } = await b.chamar('casa_ler', {});
  await b.chamar('casa_lancar', { p_casa: casa.id, p_id: '00000000-0000-4000-8000-0000000000e2', p_valor: 1850, p_categoria: 'mercado', p_descricao: '', p_data: new Date().toISOString(), p_pago_por: B.uid }).catch(e => { throw new Error('assinatura de casa_lancar: ' + e.message); });
  const dados = { api: b, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'com_outra_pessoa', salvar: async () => {} };
  const r = await entrarPeloConvite(dados);
  assert.deepEqual([r.situacao, r.itens], ['tem_casa_com_dados', 1]);
  assert.ok(conviteGuardado(arm, Date.now()));
  assert.equal((await entrarPeloConvite({ ...dados, apagarMinha: true })).situacao, 'entrou');
  assert.equal((await banco.admin('select count(*)::int n from casas')).rows[0].n, 1);
});

test('usado, cancelado ou vencido: a mesma resposta, e o convite só sai quando a pessoa segue', async () => {
  const { banco, a, b, codigo } = await duasPessoas(), arm = memoria();
  receberConvite({ ligada: true, endereco: codigo, armazenamento: arm, agora: Date.now() });
  await a.chamar('casa_cancelar_convite', { p_id: '00000000-0000-4000-8000-0000000000d1' });
  assert.equal((await lerQuemConvidou({ api: b, codigo })).situacao, 'invalido');
  await banco.admin("update casa_convites set cancelado_em = null, vence_em = now() - interval '1 minute', criado_em = now() - interval '8 days'").catch(() => banco.admin("update casa_convites set cancelado_em = null, vence_em = now() - interval '1 minute'"));
  assert.equal((await entrarPeloConvite({ api: b, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'so_eu', salvar: () => assert.fail('gravou') })).situacao, 'invalido');
  assert.ok(conviteGuardado(arm, Date.now()));
  esquecerConvite(arm);
  assert.equal(conviteGuardado(arm, Date.now()), null);
});

test('a tentativa é de quem tocou: sai com a conta, e abrir o convite não põe outra pessoa na Casa', async () => {
  const { banco, b, codigo } = await duasPessoas(), arm = memoria(), C = pessoa('c');
  await banco.admin('insert into auth.users (id, email) values ($1, $2)', [C.uid, C.email]);
  await banco.admin('insert into privado.emails_autorizados (email) values ($1)', [C.email]);
  receberConvite({ ligada: true, endereco: codigo, armazenamento: arm, agora: Date.now() });
  const semRede = { chamar: async () => { throw Object.assign(new Error('rede'), { semRede: true }); } };
  await entrarPeloConvite({ api: semRede, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'so_eu', salvar: async () => {} });
  assert.equal(conviteGuardado(arm, Date.now()).tentou, B.uid);
  esquecerTentativa(arm);
  assert.deepEqual([conviteGuardado(arm, Date.now()).codigo, conviteGuardado(arm, Date.now()).tentou], [codigo, null]);
  // o formato antigo, sem dono, não vale para ninguém
  arm.setItem(CHAVE_CONVITE, JSON.stringify({ codigo, em: Date.now(), tentou: true }));
  assert.equal(conviteGuardado(arm, Date.now()).tentou, null);
  assert.equal((await lerQuemConvidou({ api: apiDoBanco(banco, C), codigo })).situacao, 'valido');
  assert.equal((await lerQuemConvidou({ api: b, codigo })).situacao, 'valido');
  assert.equal((await banco.admin('select count(*)::int n from casa_membros')).rows[0].n, 1);
});

test('o que está na fila do aparelho conta: a casa vazia no banco não é trocada sem perguntar', async () => {
  const { b, codigo } = await duasPessoas(), arm = memoria();
  await b.chamar('casa_criar', { p_id: '00000000-0000-4000-8000-0000000000c2', p_nome: 'Bia', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null });
  const dados = { api: b, armazenamento: arm, uid: B.uid, codigo, eu, modo: 'com_outra_pessoa', salvar: async () => {} };
  arm.setItem(`${chaveFilaCasa(B.uid)}_1`, JSON.stringify({ id: '1', em: 1, casa: 'x', valor: 500, categoria: 'mercado', descricao: '', data: '2027-04-10T12:00:00-03:00', pagoPor: B.uid, por: B.uid }));
  const r = await entrarPeloConvite(dados);
  assert.deepEqual([r.situacao, r.itens, r.na_fila], ['tem_casa_com_dados', 0, 1]);
  arm.removeItem(`${chaveFilaCasa(B.uid)}_1`);
  assert.equal((await entrarPeloConvite(dados)).situacao, 'entrou'); // nada nela: troca sem perguntar
});
