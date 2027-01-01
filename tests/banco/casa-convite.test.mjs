// Criar a casa, convidar, aceitar e ajustar, inclusive por quem tenta entrar sem poder.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';

const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
const [A, B, C, D] = ['a', 'b', 'c', 'd'].map(pessoa); // D fora da lista
const casaDe = quem => quem.uid.replace(/^0/, '1');
const INVALIDO = { situacao: 'invalido' };

let banco;
const como = (quem, sql, params) => banco.como(quem.uid, quem.email, sql, params);
const chamar = async (quem, sql, params) => (await como(quem, sql, params)).rows[0].r;
const admin = async (sql, params) => (await banco.admin(sql, params)).rows;

const criar = (quem, { id = casaDe(quem), inicio = 1, acerto = 10, meta = null } = {}) =>
  chamar(quem, 'select casa_criar($1, $2, null, $3, $4, $5) r', [id, `Pessoa ${quem.email[0]}`, inicio, acerto, meta]);
const convite = n => `40000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// O convite aberto da casa desta pessoa, como numa tela em dia.
const aberto = async quem => (await admin(`select c.id from casa_convites c join casa_membros m using (casa_id)
  where m.pessoa = $1 and m.saiu_em is null and c.usado_em is null and c.cancelado_em is null and c.vence_em > now()`, [quem.uid]))[0]?.id ?? null;
let proximo = 1;
const convidar = async (quem, id = convite(proximo++), atual) =>
  chamar(quem, 'select casa_convidar($1, $2) r', [id, atual === undefined ? await aberto(quem) : atual]);
const cancelar = (quem, id) => chamar(quem, 'select casa_cancelar_convite($1) r', [id]);
const ver = (quem, codigo) => chamar(quem, 'select casa_ver_convite($1) r', [codigo]);
const aceitar = (quem, codigo, apagar = false) =>
  chamar(quem, 'select casa_aceitar($1, $2, null, $3) r', [codigo, `Pessoa ${quem.email[0]}`, apagar]);
// Sem `v`, a versão é a atual, como numa tela em dia.
const ajustar = async (quem, mudancas, v) => chamar(quem, 'select casa_ajustar($1, $2) r', [JSON.stringify(mudancas),
  v === undefined ? (await admin('select versao from casas where id = $1', [casaDe(quem)]))[0]?.versao : v]);

const membros = async casa => (await admin('select pessoa from casa_membros where casa_id = $1 and saiu_em is null order by posicao', [casa])).map(m => m.pessoa);
const versao = async casa => Number((await admin('select versao from casa_sinais where casa_id = $1', [casa]))[0].versao);
const tudo = async () => JSON.stringify([
  await admin('select * from casas order by id'), await admin('select * from casa_membros order by 1, 2'),
  await admin('select * from casa_meses order by 1'), await admin('select * from casa_lancamentos order by 1'),
  await admin('select * from casa_convites order by 1'), await admin('select * from casa_sinais order by 1')]);

beforeEach(async () => {
  banco = await criarBanco();
  for (const quem of [A, B, C, D]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
    if (quem !== D) await banco.admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
  }
  await criar(A);
});

test('criar a casa: um membro na posição 1, o sinal, e repetir responde ja_tem', async () => {
  assert.deepEqual(await criar(C, { inicio: 5, acerto: 28, meta: 300000 }), { situacao: 'criada' });
  const [casa] = await admin('select dia_inicio, dia_acerto, meta_centavos from casas where id = $1', [casaDe(C)]);
  assert.deepEqual(casa, { dia_inicio: 5, dia_acerto: 28, meta_centavos: 300000 });
  assert.deepEqual(await membros(casaDe(C)), [C.uid]);
  assert.equal(await versao(casaDe(C)), 0);
  // O mês que contém hoje, com o dia escolhido.
  assert.deepEqual(await admin(`select meta_centavos, estado, extract(day from inicio)::int dia, privado.hoje() between inicio and fim "contém hoje" from casa_meses where casa_id = $1`, [casaDe(C)]),
    [{ meta_centavos: 300000, estado: 'aberto', dia: 5, 'contém hoje': true }]);
  const antes = await tudo();
  assert.deepEqual(await criar(C), { situacao: 'ja_tem' });
  assert.deepEqual(await criar(C, { id: '10000000-0000-4000-8000-000000000099' }), { situacao: 'ja_tem' });
  assert.equal(await tudo(), antes);
});

test('criar com o id da casa de outra pessoa não entra nela, não a muda nem conta que ela existe', async () => {
  const antes = await admin('select * from casas');
  assert.deepEqual(await criar(C, { id: casaDe(A), meta: 1 }), { situacao: 'criada' });
  assert.deepEqual(await admin('select * from casas where id = $1', [casaDe(A)]), antes);
  assert.deepEqual(await membros(casaDe(A)), [A.uid]);
  const minhas = (await como(C, 'select id, meta_centavos from casas')).rows;
  assert.equal(minhas.length, 1);
  assert.notEqual(minhas[0].id, casaDe(A));
});

test('dias de 1 a 28 e meta positiva, ao criar e ao ajustar; o erro não traz a linha da casa', async () => {
  const recusa = e => e.code === '23514' && e.message === 'valor invalido' && !e.detail;
  for (const dia of [29, 0, -1, null, 70000]) {
    await assert.rejects(criar(C, { inicio: dia }), recusa, `início ${dia}`);
    await assert.rejects(criar(C, { acerto: dia }), recusa, `acerto ${dia}`);
    await assert.rejects(ajustar(A, { dia_inicio: dia }), recusa, `início ${dia}`);
    await assert.rejects(ajustar(A, { dia_acerto: dia }), recusa, `acerto ${dia}`);
  }
  await assert.rejects(criar(C, { meta: 0 }), recusa);
  await assert.rejects(ajustar(A, { meta_centavos: -1 }), recusa);
  assert.deepEqual(await membros(casaDe(C)), []);
  assert.equal(await versao(casaDe(A)), 0);
});

test('ajustar muda só o que veio, e só sinaliza quando algo mudou', async () => {
  assert.deepEqual(await ajustar(A, { dia_inicio: 5, meta_centavos: 400000 }), { situacao: 'salvo' });
  assert.deepEqual(await ajustar(A, { dia_acerto: 12 }), { situacao: 'salvo' });
  const ler = async () => (await admin('select dia_inicio, dia_acerto, meta_centavos from casas'))[0];
  assert.deepEqual(await ler(), { dia_inicio: 5, dia_acerto: 12, meta_centavos: 400000 });
  assert.equal(await versao(casaDe(A)), 2);
  for (const nada of [{ dia_acerto: 12 }, {}, { id: casaDe(C), nome: 'x' }]) assert.deepEqual(await ajustar(A, nada), { situacao: 'salvo' });
  assert.equal(await versao(casaDe(A)), 2);
  await ajustar(A, { meta_centavos: null });
  assert.equal((await ler()).meta_centavos, null);
  await ajustar(A, { meta_centavos: 1 });
  for (const errado of [null, ['meta_centavos'], 'meta_centavos']) await assert.rejects(ajustar(A, errado), { code: '22023' });
  assert.equal((await ler()).meta_centavos, 1);
});

test('nome e foto: cada um muda só os seus, e só sinaliza quando mudaram', async () => {
  await aceitar(B, (await convidar(A)).codigo);
  const antes = await versao(casaDe(A));
  const atualizar = nome => chamar(B, "select casa_me_atualizar($1, 'https://exemplo.test/b.png') r", [nome]);
  assert.deepEqual(await atualizar('Pessoa B'), { situacao: 'salvo' });
  assert.deepEqual(await atualizar('Pessoa B'), { situacao: 'salvo' });
  assert.equal(await versao(casaDe(A)), antes + 1);
  assert.deepEqual(await admin('select nome, foto_url from casa_membros order by posicao'),
    [{ nome: 'Pessoa a', foto_url: null }, { nome: 'Pessoa B', foto_url: 'https://exemplo.test/b.png' }]);
});

test('convite: 64 dígitos hexadecimais, 7 dias, e o código não está em nenhuma coluna', async () => {
  const convite = await convidar(A);
  assert.equal(convite.situacao, 'criado');
  assert.match(convite.codigo, /^[0-9a-f]{64}$/);
  const dias = (new Date(convite.vence_em) - Date.now()) / 86400000;
  assert.ok(dias > 6.99 && dias < 7.01, `${dias} dias`);
  const tabelas = await admin("select format('%I.%I', schemaname, tablename) t from pg_tables where schemaname in ('public', 'privado', 'auth')");
  for (const { t } of tabelas) {
    // Como texto e também como os bytes do código.
    assert.deepEqual(await admin(`select 1 from ${t} x where x::text ilike '%' || $1 || '%' or x::text ilike '%' || encode(convert_to($1, 'UTF8'), 'hex') || '%'`,
      [convite.codigo]), [], t);
  }
  assert.notEqual((await convidar(A)).codigo, convite.codigo);
});

test('ver mostra só quem convidou, não gasta o convite, e B entra com ele', async () => {
  const { codigo } = await convidar(A);
  const antes = await tudo();
  const esperado = { situacao: 'valido', nome: 'Pessoa a', foto_url: null, tem_lancamentos: false, tem_mes_anterior: false };
  assert.deepEqual(await ver(B, codigo), esperado);
  assert.deepEqual(await ver(C, codigo), esperado);
  assert.equal(await tudo(), antes);
  assert.equal((await como(B, 'select id from casas')).rows.length, 0);
  const v = await versao(casaDe(A));
  assert.deepEqual(await aceitar(B, codigo), { situacao: 'aceito' });
  assert.deepEqual(await membros(casaDe(A)), [A.uid, B.uid]);
  assert.equal(await versao(casaDe(A)), v + 1);
  assert.equal((await como(B, 'select id from casas')).rows.length, 1);
});

test('dois tentam o mesmo link, um depois do outro: só o primeiro entra', async () => {
  const { codigo } = await convidar(A);
  await aceitar(B, codigo);
  const antes = await tudo();
  assert.deepEqual(await aceitar(C, codigo), INVALIDO);
  assert.equal(await tudo(), antes);
});

test('aceitar de novo depois de ter entrado responde aceito, sem mudar nada', async () => {
  const { codigo } = await convidar(A);
  await aceitar(B, codigo);
  const antes = await tudo();
  assert.deepEqual(await aceitar(B, codigo), { situacao: 'aceito' });
  assert.deepEqual(await aceitar(B, codigo, true), { situacao: 'aceito' });
  assert.equal(await tudo(), antes);
});

test('errado, usado, cancelado, trocado por outro e vencido: respostas idênticas, e nada muda', async () => {
  const trocado = (await convidar(A)).codigo;
  const cancelado = (await convidar(A, convite(71))).codigo; // criar outro cancela o anterior
  assert.deepEqual(await cancelar(A, convite(71)), { situacao: 'cancelado' });
  const vencido = (await convidar(A, convite(72))).codigo;
  await banco.admin("update casa_convites set vence_em = now() - interval '1 second' where cancelado_em is null");
  assert.deepEqual(await cancelar(A, convite(72)), { situacao: 'nao_havia' });
  await criar(C);
  const usado = (await convidar(C)).codigo;
  await banco.admin('update casa_convites set usado_em = now(), usado_por = $1 where casa_id = $2', [A.uid, casaDe(C)]);
  const hash = (await admin("select encode(codigo_sha256, 'hex') h from casa_convites limit 1"))[0].h;
  const antes = await tudo();
  for (const codigo of [trocado, cancelado, vencido, usado, 'f'.repeat(64), hash, `${vencido}0`, '', null]) {
    assert.deepEqual(await ver(B, codigo), INVALIDO, String(codigo));
    assert.deepEqual(await aceitar(B, codigo, true), INVALIDO, String(codigo));
  }
  assert.equal(await tudo(), antes);
});

test('quem convidou não vê nem aceita o próprio convite, e ele continua valendo', async () => {
  const { codigo } = await convidar(A);
  assert.deepEqual(await ver(A, codigo), INVALIDO);
  assert.deepEqual(await aceitar(A, codigo, true), INVALIDO);
  assert.deepEqual(await membros(casaDe(A)), [A.uid]);
  assert.deepEqual(await aceitar(B, codigo), { situacao: 'aceito' });
});

test('casa com duas pessoas: não convida, e a terceira recebe cheia até com um convite aberto', async () => {
  const { codigo } = await convidar(A);
  await banco.admin('insert into casa_membros (casa_id, pessoa, posicao) values ($1, $2, 2)', [casaDe(A), B.uid]);
  const antes = await tudo();
  for (const quem of [A, B]) assert.deepEqual(await convidar(quem), { situacao: 'cheia' });
  assert.deepEqual(await aceitar(C, codigo), { situacao: 'cheia' });
  assert.equal(await tudo(), antes);
  // Nem o admin põe a terceira, nem a mesma pessoa em duas casas.
  for (const posicao of [1, 2]) {
    await assert.rejects(banco.admin('insert into casa_membros (casa_id, pessoa, posicao) values ($1, $2, $3)', [casaDe(A), C.uid, posicao]), { code: '23505' });
  }
  await assert.rejects(banco.admin('insert into casa_membros (casa_id, pessoa, posicao) values ($1, $2, 3)', [casaDe(A), C.uid]), { code: '23514' });
  await criar(C);
  await assert.rejects(banco.admin('insert into casa_membros (casa_id, pessoa, posicao) values ($1, $2, 2)', [casaDe(C), A.uid]), { code: '23505' });
});

test('sozinho com a casa vazia, aceita, e a vazia some com o convite que tinha', async () => {
  await criar(C);
  const deC = (await convidar(C)).codigo;
  assert.deepEqual(await aceitar(C, (await convidar(A)).codigo), { situacao: 'aceito' });
  assert.deepEqual((await admin('select id from casas')).map(c => c.id), [casaDe(A)]);
  assert.deepEqual(await membros(casaDe(A)), [A.uid, C.uid]);
  assert.deepEqual(await aceitar(B, deC), INVALIDO);
});

test('convites cruzados: o segundo já está na casa do primeiro, e ninguém fica sem casa', async () => {
  await criar(C);
  const deA = (await convidar(A)).codigo;
  const deC = (await convidar(C)).codigo;
  assert.deepEqual(await aceitar(A, deC), { situacao: 'aceito' });
  assert.deepEqual(await aceitar(C, deA), INVALIDO);
  assert.deepEqual(await membros(casaDe(C)), [C.uid, A.uid]);
});

test('casa com outra pessoa nunca é apagada para aceitar um convite, nem pedindo', async () => {
  await aceitar(B, (await convidar(A)).codigo);
  await criar(C);
  const { codigo } = await convidar(C);
  const antes = await tudo();
  for (const quem of [A, B]) assert.deepEqual(await aceitar(quem, codigo, true), { situacao: 'tem_casa_com_outra_pessoa' });
  assert.equal(await tudo(), antes);
  // Quem já saiu também conta: o que essa pessoa pagou está ali.
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  assert.deepEqual(await aceitar(A, codigo, true), { situacao: 'tem_casa_com_outra_pessoa' });
});

test('casa com dados só é apagada com um sim explícito', async () => {
  await banco.admin("create or replace function privado.dados_da_casa(p_casa uuid) returns integer language sql stable security definer set search_path = '' as 'select 3'");
  await criar(C);
  const { codigo } = await convidar(A);
  const antes = await tudo();
  for (const resposta of [false, null]) {
    assert.deepEqual(await aceitar(C, codigo, resposta), { situacao: 'tem_casa_com_dados', itens: 3, contas: 0, meta_centavos: null, dias: false, planejado: false, na_fila: 0 }, String(resposta));
  }
  assert.deepEqual(await chamar(C, "select casa_aceitar($1, 'Pessoa c', null) r", [codigo]), { situacao: 'tem_casa_com_dados', itens: 3, contas: 0, meta_centavos: null, dias: false, planejado: false, na_fila: 0 });
  assert.equal(await tudo(), antes);
  assert.deepEqual(await aceitar(C, codigo, true), { situacao: 'aceito' });
  assert.deepEqual((await admin('select id from casas')).map(c => c.id), [casaDe(A)]);
});

test('meta, dias e lançamentos à espera de envio também contam: nada disso é apagado sem um sim', async () => {
  const { codigo } = await convidar(A);
  const casos = [[{ meta_centavos: 450000 }, 0, { meta_centavos: 450000 }], [{ dia_inicio: 5 }, 0, { dias: true }], [{ dia_acerto: 12 }, 0, { dias: true }], [null, 2, { na_fila: 2 }],
    [{ planejado: { mercado: 90000 } }, 0, { planejado: true }], [{ grupos: { mercado: 'desejos' } }, 0, { planejado: true }]];
  for (const [mudanca, naFila, tem] of casos) {
    await criar(C);
    if (casaDe(C)) await banco.admin("update casas set meta_centavos = null, dia_inicio = 1, dia_acerto = 10, planejado_categorias = '{}', grupos_categorias = '{}' where id = $1", [casaDe(C)]);
    if (tem.planejado) await chamar(C, 'select casa_planejar($1, $2) r', [JSON.stringify(mudanca.planejado ?? {}), JSON.stringify(mudanca.grupos ?? {})]);
    else if (mudanca) await ajustar(C, mudanca);
    const antes = await tudo();
    assert.deepEqual(await chamar(C, "select casa_aceitar($1, 'Pessoa c', null, false, $2) r", [codigo, naFila]),
      { situacao: 'tem_casa_com_dados', itens: 0, contas: 0, meta_centavos: null, dias: false, planejado: false, na_fila: 0, ...tem });
    assert.equal(await tudo(), antes);
  }
  assert.deepEqual(await aceitar(C, codigo, true), { situacao: 'aceito' });
});

test('ver o convite que a própria pessoa usou diz que ela já entrou; para as outras, não vale mais', async () => {
  const { codigo } = await convidar(A);
  await aceitar(B, codigo);
  const antes = await tudo();
  assert.deepEqual([await ver(B, codigo), await ver(C, codigo), await ver(A, codigo)], [{ situacao: 'aceito' }, INVALIDO, INVALIDO]);
  assert.equal(await tudo(), antes);
});

test('quem mudou os ajustes por último fica escrito, e a resposta de quem chegou depois diz', async () => {
  await aceitar(B, (await convidar(A)).codigo);
  const [{ versao }] = await admin('select versao from casas where id = $1', [casaDe(A)]);
  await ajustar(B, { meta_centavos: 200000 }, versao);
  const r = await ajustar(A, { meta_centavos: 300000 }, versao);
  assert.deepEqual([r.situacao, r.atual.meta_centavos, r.atual.alterada_por], ['mudou', 200000, B.uid]);
});

test('quem saiu não lê nada, o lugar fica livre, e quem saiu não volta pelo próprio link', async () => {
  const { codigo } = await convidar(A);
  await aceitar(B, codigo);
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [A.uid]);
  for (const [tabela, coluna] of [['casas', 'id'], ['casa_membros', 'pessoa'], ['casa_convites', 'casa_id'], ['casa_sinais', 'casa_id']]) {
    assert.deepEqual((await como(A, `select ${coluna} from ${tabela}`)).rows, [], tabela);
  }
  assert.deepEqual(await convidar(A), { situacao: 'sem_casa' });
  assert.deepEqual(await aceitar(A, codigo), INVALIDO);
  // Outra pessoa entra no lugar 1; B sai com um link aberto e não volta por ele.
  assert.deepEqual(await aceitar(C, (await convidar(B)).codigo), { situacao: 'aceito' });
  assert.deepEqual(await membros(casaDe(A)), [C.uid, B.uid]);
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [C.uid]);
  const deB = (await convidar(B)).codigo;
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  assert.deepEqual(await ver(B, deB), INVALIDO);
  assert.deepEqual(await aceitar(B, deB), INVALIDO);
  assert.deepEqual(await membros(casaDe(A)), []);
});

test('quem saiu volta com um convite novo, na mesma linha', async () => {
  await aceitar(B, (await convidar(A)).codigo);
  await banco.admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  assert.deepEqual(await aceitar(B, (await convidar(A)).codigo), { situacao: 'aceito' });
  assert.deepEqual(await membros(casaDe(A)), [A.uid, B.uid]);
});

test('casa_abrir diz de que casa é a versão: a troca de casa aparece com as duas versões iguais, e só para quem está nela', async () => {
  const abrir = quem => chamar(quem, 'select casa_abrir() r');
  const igualar = () => admin('update casa_sinais set versao = 7');
  await criar(C);
  await igualar();
  assert.deepEqual(await abrir(A), { situacao: 'pronta', casa: casaDe(A), versao: 7 });
  assert.deepEqual(await abrir(C), { situacao: 'pronta', casa: casaDe(C), versao: 7 });
  assert.deepEqual(await abrir(B), { situacao: 'sem_casa', casa: null }); // autorizada, sem casa
  await assert.rejects(abrir(D), e => e.code === '42501' && !JSON.stringify(e).includes(casaDe(A)));
  // B tinha a sua, na versão 7, e passa para a de A, também na 7.
  await criar(B);
  await igualar();
  assert.deepEqual(await abrir(B), { situacao: 'pronta', casa: casaDe(B), versao: 7 });
  await aceitar(B, (await convidar(A)).codigo);
  await igualar();
  assert.deepEqual(await abrir(B), { situacao: 'pronta', casa: casaDe(A), versao: 7 });
  await admin('update casa_membros set saiu_em = now() where pessoa = $1', [B.uid]);
  assert.deepEqual(await abrir(B), { situacao: 'sem_casa', casa: null }); // quem saiu não recebe mais o id
  assert.deepEqual(await abrir(C), { situacao: 'pronta', casa: casaDe(C), versao: 7 });
});

test('fora da lista, nem com o convite certo na mão', async () => {
  const { codigo } = await convidar(A);
  const antes = await tudo();
  await assert.rejects(ver(D, codigo), { code: '42501', message: 'sem acesso' });
  await assert.rejects(aceitar(D, codigo), { code: '42501', message: 'sem acesso' });
  await assert.rejects(ver({ uid: null }, codigo), { code: '42501', message: /permission denied/ });
  assert.equal(await tudo(), antes);
});

// O PGlite tem uma conexão só. Estes dois imitam o que muda enquanto se espera uma trava:
// `privado.minha_casa()` é a leitura feita logo antes e logo depois dela.
const minhaCasaQueMuda = corpo => banco.admin(`create or replace function privado.minha_casa() returns uuid
  language plpgsql volatile security definer set search_path = '' as $$ begin ${corpo}
  return (select casa_id from public.casa_membros where pessoa = auth.uid() and saiu_em is null); end $$`);

test('a casa do convite some durante a espera: invalido, e a casa de quem aceitava fica', async () => {
  await criar(C);
  const { codigo } = await convidar(A);
  await minhaCasaQueMuda(`delete from public.casas where id = '${casaDe(A)}';`);
  assert.deepEqual(await aceitar(C, codigo, true), INVALIDO);
  assert.deepEqual(await membros(casaDe(C)), [C.uid]);
});

test('a pessoa troca de casa durante a espera: a casa devolvida é a nova, e está travada', async () => {
  await criar(C);
  await banco.admin('create sequence vez');
  await minhaCasaQueMuda(`if nextval('public.vez') = 1 then return '${casaDe(A)}'; end if;`);
  await banco.admin(`do $$ begin
    perform set_config('request.jwt.claims', '${JSON.stringify({ sub: C.uid, email: C.email })}', true);
    assert privado.exigir_casa() = '${casaDe(C)}', 'a casa nova';
    assert (select xmax::text = pg_current_xact_id()::text from public.casas where id = '${casaDe(C)}'), 'travada';
  end $$`);
});

test('nome de até 60 letras e foto só https de até 500: igual ao criar, aceitar e atualizar', async () => {
  const { codigo } = await convidar(A);
  await criar(C);
  const gravar = {
    criar: (nome, foto) => chamar(B, 'select casa_criar($1, $2, $3, 1, 10, null) r', [casaDe(B), nome, foto]),
    aceitar: (nome, foto) => chamar(B, 'select casa_aceitar($1, $2, $3) r', [codigo, nome, foto]),
    atualizar: (nome, foto) => chamar(C, 'select casa_me_atualizar($1, $2) r', [nome, foto]),
  };
  const recusa = e => e.code === '23514' && e.message === 'valor invalido' && !e.detail;
  const antes = await tudo();
  for (const [como_, f] of Object.entries(gravar)) await assert.rejects(f('n'.repeat(61), null), recusa, como_);
  assert.equal(await tudo(), antes);

  const lida = async quem => (await admin('select nome, foto_url from casa_membros where pessoa = $1', [quem.uid]))[0];
  const nome = 'ã'.repeat(60);
  const endereco = n => 'https://exemplo.test/'.padEnd(n, 'f');
  for (const [foto, esperada] of [[endereco(500), endereco(500)], [endereco(501), null], ['http://exemplo.test/a.png', null],
    ['javascript:alert(1)', null], ['data:image/png;base64,AAAA', null], ['x https://exemplo.test/a.png', null],
    ['https://exemplo.test/a b', null], ['https://', null], ['', null], [null, null]]) {
    for (const [f, quem] of [[gravar.criar, B], [gravar.aceitar, B], [gravar.atualizar, C]]) {
      if (quem === B) await banco.admin('delete from casas where id = $1', [casaDe(B)]);
      if (f === gravar.aceitar) await banco.admin('delete from casa_membros where pessoa = $1', [B.uid]);
      if (f === gravar.aceitar) await banco.admin('update casa_convites set usado_em = null, usado_por = null');
      if (f === gravar.criar) await banco.admin('delete from casa_membros where pessoa = $1', [B.uid]);
      await f(nome, foto);
      assert.deepEqual(await lida(quem), { nome, foto_url: esperada }, String(foto));
    }
  }
  // Nem o admin grava o que as funções recusam.
  await assert.rejects(banco.admin("update casa_membros set foto_url = 'http://exemplo.test/a.png'"), { code: '23514' });
  await assert.rejects(banco.admin("update casa_membros set nome = repeat('n', 61)"), { code: '23514' });
});

test('o convite deixa de valer quando quem convidou perde a autorização, e volta com ela', async () => {
  const { codigo } = await convidar(A);
  await banco.admin('delete from privado.emails_autorizados where email = $1', [A.email]);
  const antes = await tudo();
  assert.deepEqual(await ver(B, codigo), INVALIDO);
  assert.deepEqual(await aceitar(B, codigo, true), INVALIDO);
  assert.equal(await tudo(), antes);
  // O e-mail da conta é comparado sem diferença de maiúsculas, como no login.
  await banco.admin('update auth.users set email = upper(email) where id = $1', [A.uid]);
  await banco.admin('insert into privado.emails_autorizados values ($1)', [A.email]);
  assert.equal((await ver(B, codigo)).situacao, 'valido');
  assert.deepEqual(await aceitar(B, codigo), { situacao: 'aceito' });
  // Resposta perdida: quem já entrou continua recebendo aceito.
  await banco.admin('delete from privado.emails_autorizados where email = $1', [A.email]);
  assert.deepEqual(await aceitar(B, codigo), { situacao: 'aceito' });
});

const hoje = dia => banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`);
const lancar = (quem, n, dia) => chamar(quem, "select casa_lancar($1, $2, 1000, 'mercado', '', $3, $4) r",
  [casaDe(quem), `20000000-0000-4000-8000-00000000000${n}`, `${dia}T12:00:00-03:00`, quem.uid]);
const itens = async casa => (await admin('select privado.dados_da_casa($1) n', [casa]))[0].n;

test('o convite conta se já há lançamentos e se há mês anterior por dividir, sem nenhum valor', async () => {
  await hoje('2027-04-12');
  await criar(C);
  const { codigo } = await convidar(C);
  const conferir = async (tem_lancamentos, tem_mes_anterior) =>
    assert.deepEqual(await ver(B, codigo), { situacao: 'valido', nome: 'Pessoa c', foto_url: null, tem_lancamentos, tem_mes_anterior });
  const mesReal = (await admin('select id from casa_meses where casa_id = $1', [casaDe(C)]))[0].id;
  await conferir(false, false);
  await lancar(C, 1, '2027-04-10');
  await conferir(true, false);
  await hoje('2027-05-01');
  await conferir(true, true);
  await banco.admin("update casa_meses set estado = 'pago' where id = $1", [mesReal]);
  await conferir(true, false);
});

test('apagar a própria casa para aceitar leva mês fechado, lançamento e item à espera; o que foi apagado não volta', async () => {
  await hoje('2027-04-12');
  await criar(C);
  const vazia = await itens(casaDe(C));
  await lancar(C, 1, '2027-04-10');
  await lancar(C, 2, '2027-04-10');
  await chamar(C, "select casa_apagar('20000000-0000-4000-8000-000000000002', 1) r");
  await hoje('2027-05-01');
  await lancar(C, 3, '2027-05-01');
  await banco.admin("update casa_meses set estado = 'pago' where casa_id = $1 and inicio = '2027-04-01'", [casaDe(C)]);
  assert.deepEqual(await lancar(C, 4, '2027-04-11'), { situacao: 'para_resolver' });
  assert.deepEqual([vazia, await itens(casaDe(C))], [0, 3]); // apagado, convite e mês vazio não contam
  // Uma conta também é dado, mesmo antes do primeiro lançamento.
  assert.deepEqual(await chamar(C, 'select casa_conta_criar($1, $2, $3) r', [casaDe(C), convite(1), JSON.stringify({ descricao: 'Luz', categoria: 'luz', dia: 15, quem_paga: C.uid,
    primeira_competencia: '2027-05', valor_centavos: 20000, variavel: true })]), { situacao: 'criada', em_mes_aberto: true, de_fora: [] });

  const { codigo } = await convidar(A);
  assert.deepEqual(await aceitar(C, codigo), { situacao: 'tem_casa_com_dados', itens: 4, contas: 1, meta_centavos: null, dias: false, planejado: false, na_fila: 0 });
  assert.deepEqual(await aceitar(C, codigo, true), { situacao: 'aceito' });
  for (const t of ['casa_contas', 'casa_ocorrencias', 'casa_meses', 'casa_lancamentos', 'casa_resolver', 'casa_membros', 'casa_sinais']) {
    assert.deepEqual(await admin(`select 1 from ${t} where casa_id = $1`, [casaDe(C)]), [], t);
  }
  assert.equal((await admin('select 1 from casa_apagados')).length, 1);
  // Reenvio atrasado, com o id da casa que não existe mais ou com o da nova.
  assert.deepEqual(await lancar(C, 2, '2027-04-10'), { situacao: 'outra_casa' });
  assert.deepEqual(await chamar(C, "select casa_lancar($1, '20000000-0000-4000-8000-000000000002', 1, 'x', '', now(), $2) r", [casaDe(A), C.uid]), { situacao: 'id_em_uso' });
});

test('ajuste que chega atrasado não desfaz o mais novo; repetido logo em seguida, salvo', async () => {
  const velho = () => ajustar(A, { meta_centavos: 400000 }, 1);
  assert.deepEqual(await velho(), { situacao: 'salvo' });
  let antes = await tudo();
  assert.deepEqual(await velho(), { situacao: 'salvo' });
  assert.equal(await tudo(), antes);
  await ajustar(A, { meta_centavos: 500000 });
  antes = await tudo();
  for (const v of [1, 2, null]) {
    const r = await ajustar(A, { meta_centavos: 400000 }, v);
    assert.deepEqual([r.situacao, r.atual.meta_centavos, r.atual.versao], ['mudou', 500000, 3]);
  }
  assert.equal(await tudo(), antes);
  assert.deepEqual(await admin("select pg_get_function_identity_arguments(oid) a from pg_proc where proname = 'casa_ajustar'"), [{ a: 'p_mudancas jsonb, p_versao integer' }]);
});

test('pedido de link repetido ou atrasado não cria, não troca nem cancela o mais novo', async () => {
  const velho = () => convidar(A, convite(81), null);
  const { codigo: primeiro } = await velho();
  let antes = await tudo();
  assert.deepEqual(await velho(), { situacao: 'ja_criado' }); // sem o código, que só sai uma vez
  assert.equal(await tudo(), antes);
  assert.equal((await ver(B, primeiro)).situacao, 'valido');

  const { codigo: novo } = await convidar(A, convite(82), convite(81));
  assert.deepEqual(await ver(B, primeiro), INVALIDO);
  antes = await tudo();
  assert.deepEqual(await velho(), { situacao: 'ja_criado' });
  // Um pedido que nunca tinha chegado, feito quando a tela mostrava outro convite, ou nenhum.
  for (const visto of [null, convite(81), convite(99)]) {
    const r = await convidar(A, convite(83), visto);
    assert.deepEqual([r.situacao, r.atual.id, Object.keys(r.atual).sort()], ['mudou', convite(82), ['criado_por', 'id', 'vence_em']]);
  }
  for (let i = 0; i < 2; i++) assert.deepEqual(await cancelar(A, convite(81)), { situacao: 'cancelado' });
  assert.equal(await tudo(), antes);
  assert.equal((await ver(B, novo)).situacao, 'valido');

  assert.deepEqual(await cancelar(A, convite(82)), { situacao: 'cancelado' });
  antes = await tudo();
  assert.deepEqual(await cancelar(A, convite(82)), { situacao: 'cancelado' });
  assert.deepEqual(await convidar(A, convite(82), convite(81)), { situacao: 'ja_criado' });
  assert.deepEqual(await velho(), { situacao: 'ja_criado' });
  assert.equal(await tudo(), antes);
  assert.deepEqual(await ver(B, novo), INVALIDO);
});

test('convite usado, vencido, de outra casa ou inexistente: cancelar não muda nada; id de outra casa não cria', async () => {
  const { codigo } = await convidar(A, convite(81));
  await criar(C);
  const antes = await tudo();
  for (const id of [convite(81), convite(99), null]) assert.deepEqual(await cancelar(C, id), { situacao: 'nao_havia' });
  assert.deepEqual(await convidar(C, convite(81)), { situacao: 'id_em_uso' });
  await assert.rejects(convidar(C, null), { code: '23514', message: 'valor invalido' });
  assert.equal(await tudo(), antes);
  // Vencido, o que a tela mostrava já não segura um novo.
  await banco.admin("update casa_convites set vence_em = now() - interval '1 second'");
  assert.equal((await convidar(A, convite(84), null)).situacao, 'criado');
  assert.deepEqual(await aceitar(B, codigo), INVALIDO);
  await aceitar(B, (await convidar(A, convite(85))).codigo);
  const cheia = await tudo();
  assert.deepEqual(await cancelar(A, convite(85)), { situacao: 'nao_havia' });
  assert.deepEqual(await convidar(A, convite(84), null), { situacao: 'cheia' });
  assert.equal(await tudo(), cheia);
});

test('o retrato traz o id do convite aberto, e nunca o código', async () => {
  const { codigo } = await convidar(A, convite(81));
  const { convite: lido } = await chamar(A, 'select casa_ler() r');
  assert.deepEqual([lido.id, lido.criado_por], [convite(81), A.uid]);
  assert.ok(!JSON.stringify(lido).includes(codigo));
  assert.deepEqual(await admin(`select proname, pg_get_function_identity_arguments(oid) a from pg_proc where proname in ('casa_convidar', 'casa_cancelar_convite') order by 1`),
    [{ proname: 'casa_cancelar_convite', a: 'p_id uuid' }, { proname: 'casa_convidar', a: 'p_id uuid, p_atual uuid' }]);
});
