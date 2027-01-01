// Ensaio do dia de ligar a Casa: o banco como está hoje (0001 e 0002, com dados de duas pessoas), as migrações 0003 a 0006, e o
// programa que está no ar (o do git, não uma cópia) antes, no meio e depois. E a volta: o que fica quando a Casa é desligada.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { apiDoBanco, memoria, pessoa } from '../apoio-casa.mjs';
import { criarBanco } from './pg.mjs';
import { aparelhoDe, comandos, migracoesDaCasa, NO_AR, programa, temNoGit } from './apoio-ligar.mjs';
import { montar } from '../../scripts/montar-ligar-casa.mjs';
import { CENARIOS, HOJE_DO_ENSAIO, preparar, situacao } from '../../scripts/duas-conexoes-casa.mjs';
import { criarCasaSync } from '../../src/dados/casaSync.js';
import { chavesCom } from '../../src/dados/casaChaves.js';
import { contarFilaDaCasa, sairDaCasa } from '../../src/dados/casaFila.js';

const migracoes = migracoesDaCasa();
const falta = !migracoes ? 'faltam as migrações 0003 a 0006' : !temNoGit(NO_AR) ? `a versão ${NO_AR} não está neste clone` : false;
const ensaio = (nome, fn) => test(nome, { skip: falta }, fn);
const sql = nome => readFileSync(new URL(`../../supabase/ligar-casa/${nome}.sql`, import.meta.url), 'utf8');
const noAr = falta ? null : await programa(NO_AR), desta = await programa(null);
after(() => noAr && rmSync(noAr.pasta, { recursive: true, force: true }));

const [A, B, FORA] = ['a', 'b', 'c'].map(pessoa);
const AGORA = '2027-04-12T15:00:00.000Z', CASA = '10000000-0000-4000-8000-00000000000a';
const id = (tipo, n) => `${tipo}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DO_PESSOAL = ['perfis', 'ciclos', 'lancamentos'];

// Como no Supabase, quem cria as tabelas é dono delas, mas não superusuário.
async function bancoDeHoje() {
  const banco = await criarBanco({ ate: '0000' });
  const admin = async (texto, params) => (await banco.admin(texto, params)).rows;
  await banco.executar(`create role dono nosuperuser bypassrls createrole;
    do $$ begin execute format('grant create on database %I to dono', current_database()); end $$;
    alter schema public owner to dono; alter publication supabase_realtime owner to dono;
    grant usage on schema auth to dono; grant select, references on auth.users to dono;
    alter default privileges for role dono in schema public grant all on tables to anon, authenticated;
    alter default privileges for role dono in schema public grant execute on functions to anon, authenticated;`);
  const comoDono = async texto => {
    await banco.executar('set role dono');
    try { await banco.executar(texto); } catch (erro) { await banco.executar('rollback').catch(() => {}); throw erro; } finally { await banco.executar('reset role'); }
  };
  for (const nome of ['0001_base', '0002_grupos_e_planejado']) await comoDono(readFileSync(new URL(`../../supabase/migrations/${nome}.sql`, import.meta.url), 'utf8'));
  for (const quem of [A, B, FORA]) await admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
  for (const [i, quem] of [A, B].entries()) {
    const meu = (texto, params) => banco.como(quem.uid, quem.email, texto, params);
    await admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
    await meu(`insert into perfis (id, nome, modo, planejado_categorias, grupos_categorias) values ($1, 'Pessoa', $2, '{"comida": 30000, "de_antes": 500}', '{"lazer": "essencial"}')`, [quem.uid, i ? 'com_outra_pessoa' : 'so_eu']);
    await meu(`insert into ciclos (id, inicio, dias, valor_livre_centavos, encerrado_em, total_gastos_centavos, total_entradas_centavos, saldo_final_centavos)
      values ($1, '2027-03-01T03:00:00Z', 31, 200000, '2027-04-01T12:00:00Z', 1234, 0, 198766)`, [id(3, i * 10 + 1)]);
    await meu("insert into ciclos (id, inicio, dias, valor_livre_centavos) values ($1, '2027-04-01T03:00:00Z', 30, 300000)", [id(3, i * 10 + 2)]);
    for (const [j, [c, tipo, valor, categoria, descricao, data]] of [[1, 'gasto', 1234, 'lazer', 'do ciclo passado', '2027-03-10T15:00:00Z'], [2, 'gasto', 4850, 'comida', 'almoço', '2027-04-10T15:30:00Z'],
      [2, 'extra', 10000, 'outros', 'venda', '2027-04-11T15:00:00Z'], [2, 'gasto', 990, 'de_antes', '', '2027-04-11T18:00:00Z']].entries()) {
      await meu('insert into lancamentos (id, ciclo_id, tipo, valor_centavos, categoria, descricao, data) values ($1, $2, $3, $4, $5, $6, $7)', [id(4, i * 10 + j), id(3, i * 10 + c), tipo, valor, categoria, descricao, data]);
    }
  }
  const mundo = {
    banco, admin, comoDono,
    chamar: (quem, nome, args) => apiDoBanco(banco, quem).chamar(nome, args),
    linhas: async (tabelas = DO_PESSOAL) => JSON.stringify(await Promise.all(tabelas.map(t => admin(`select to_jsonb(t) l from ${t} t order by to_jsonb(t)::text`)))),
    hoje: dia => admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`),
    catalogo: () => catalogo(admin),
    aparelho: (prog, quem, mais = {}) => aparelhoDe(prog, banco, quem, { agora: AGORA, ...mais }),
  };
  return mundo;
}
const ligar = (mundo, textos = migracoes.map(m => m.sql)) => mundo.comoDono(montar(textos));

// Tudo o que diz quem pode o quê, e a forma das tabelas: { chave: valor }.
async function catalogo(admin) {
  const acl = (coluna, tipo, dono) => `(select string_agg(coalesce(r.rolname, 'PUBLIC') || ':' || a.privilege_type, ' ' order by r.rolname nulls first, a.privilege_type)
    from aclexplode(coalesce(${coluna}, acldefault('${tipo}', ${dono}))) a left join pg_roles r on r.oid = a.grantee where a.grantee <> ${dono})`;
  const linhas = await admin(`
    select 'tabela ' || n.nspname || '.' || c.relname k, 'rls=' || c.relrowsecurity || ' ' || coalesce(${acl('c.relacl', 'r', 'c.relowner')}, '') v
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'privado', 'auth') and c.relkind in ('r', 'v', 'm', 'p')
    union all select 'coluna ' || c.relname || '.' || a.attname, format_type(a.atttypid, a.atttypmod) || ' ' || a.attnotnull || ' ' || coalesce(pg_get_expr(d.adbin, d.adrelid), '') || ' ' ||
        coalesce((select string_agg(r.rolname || ':' || x.privilege_type, ' ' order by 1) from aclexplode(a.attacl) x join pg_roles r on r.oid = x.grantee), '')
      from pg_attribute a join pg_class c on c.oid = a.attrelid left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
    union all select 'função ' || p.oid::regprocedure, 'definer=' || p.prosecdef || ' ' || coalesce(p.proconfig::text, '') || ' ' || coalesce(${acl('p.proacl', 'f', 'p.proowner')}, '') || ' ' || md5(pg_get_functiondef(p.oid))
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'privado')
    union all select 'política ' || tablename || '.' || policyname, cmd || ' ' || roles::text || ' ' || coalesce(qual, '') || ' ' || coalesce(with_check, '') from pg_policies
    union all select 'gatilho ' || tgrelid::regclass || '.' || tgname, pg_get_triggerdef(oid) from pg_trigger where not tgisinternal
    union all select 'regra ' || conrelid::regclass || '.' || conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace
    union all select 'índice ' || indexname, indexdef from pg_indexes where schemaname = 'public'
    union all select 'esquema ' || n.nspname, coalesce(${acl('n.nspacl', 'n', 'n.nspowner')}, '') from pg_namespace n where n.nspname in ('public', 'privado', 'auth')
    union all select 'tempo real ' || schemaname || '.' || tablename, pubname::text from pg_publication_tables`);
  return Object.fromEntries(linhas.map(l => [l.k, l.v]).sort());
}

// Uma pessoa usando o app: abre, lança, edita, apaga, planeja, encerra o ciclo e começa outro. Um aparelho novo lê o mesmo.
async function usar(mundo, prog, quem) {
  const ap = await mundo.aparelho(prog, quem), { tela } = ap, n = quem === A ? 0 : 10;
  const conferir = async () => { assert.equal(await ap.sincronizar(), null); assert.deepEqual([ap.sinc.situacao().pendentes, ap.sinc.situacao().bloqueada], [0, null]); };
  assert.deepEqual(ap.estado.transacoes.map(t => [t.descricao, t.valor]).sort(), [['', 9.9], ['almoço', 48.5], ['venda', 100]]);
  assert.deepEqual([ap.estado.ciclosAnteriores.length, ap.estado.planejadoCategorias], [1, { comida: 300, de_antes: 5 }]);
  const novo = { id: id(5, n), tipo: 'gasto', valor: 12.34, categoria: 'comida', descricao: 'lanche', data: AGORA };
  ap.mudar({ ...ap.estado, transacoes: [novo, ...ap.estado.transacoes] });
  await conferir();
  ap.mudar(tela.aplicarEdicao(ap.estado, novo.id, { valor: 20, descricao: 'jantar', categoria: 'lazer', dataLancamento: '2027-04-09' }).estado);
  await conferir();
  ap.mudar({ ...ap.estado, transacoes: ap.estado.transacoes.filter(t => t.id !== id(4, n + 3)) });
  const inicial = tela.planoDoEstado(ap.estado);
  ap.mudar(tela.aplicarPlano(ap.estado, inicial, { ...inicial, lazer: { ...inicial.lazer, valor: 80 } }));
  await conferir();
  const antes = await mundo.admin('select descricao, valor_centavos v, categoria from lancamentos where dono = $1 and ciclo_id = $2 order by descricao', [quem.uid, id(3, n + 2)]);
  assert.deepEqual(antes.map(l => [l.descricao, l.v, l.categoria]), [['almoço', 4850, 'comida'], ['jantar', 2000, 'lazer'], ['venda', 10000, 'outros']]);
  ap.mudar(tela.estadoNovoCiclo(ap.estado, { carregarSaldo: true }));
  await conferir();
  ap.mudar(tela.estadoIniciado(ap.estado, null, { valorMensal: 1000 + ap.estado.saldoAnterior, diasDoMes: 30, dataInicio: '2027-04-12' }));
  await conferir();
  const outro = await mundo.aparelho(prog, quem);
  assert.deepEqual([outro.estado.configurado, outro.estado.valorMensal, outro.estado.ciclosAnteriores.map(c => [c.totalGastos, c.totalEntradas]), outro.estado.planejadoCategorias],
    [true, 1000 + 3000 + 100 - 68.5, [[12.34, 0], [68.5, 100]], { comida: 300, lazer: 80, de_antes: 5 }]);
}

// Uma Casa em uso, pelas funções dela.
const ENTRAR = { p_nome: 'Pessoa', p_foto: null };
async function usarACasa(mundo) {
  await mundo.hoje('2027-04-12');
  const feito = async (quem, nome, args, situacao) => {
    if (nome === 'casa_mover_para_casa') { // com o que a pessoa vê
      const [l] = await mundo.admin('select valor_centavos p_valor, categoria p_categoria, descricao p_descricao, data p_data from lancamentos where id = $1', [args.p_id]);
      args = { ...args, ...l, p_data: l.p_data.toISOString() };
    }
    const r = await mundo.chamar(quem, nome, args); assert.equal(r.situacao, situacao, `${nome}: ${JSON.stringify(r)}`);
    return r;
  };
  await feito(A, 'casa_criar', { p_id: CASA, ...ENTRAR, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: 500000 }, 'criada');
  const { codigo } = await feito(A, 'casa_convidar', { p_id: id(6, 1), p_atual: null }, 'criado');
  await feito(B, 'casa_aceitar', { p_codigo: codigo, ...ENTRAR }, 'aceito');
  await feito(A, 'casa_abrir', {}, 'pronta');
  await feito(A, 'casa_conta_criar', { p_casa: CASA, p_id: id(6, 2), p_dados: { primeira_competencia: '2027-04', descricao: 'Aluguel', categoria: 'aluguel', dia: 5, quem_paga: B.uid, valor_centavos: 150000 } }, 'criada');
  await feito(A, 'casa_planejar', { p_planejado: { mercado: 70000 }, p_grupos: { mercado: 'essencial' } }, 'salvo');
  for (const [n, quem] of [[1, A], [2, B]]) {
    await feito(quem, 'casa_lancar', { p_casa: CASA, p_id: id(7, n), p_valor: 5000 + n, p_categoria: 'mercado', p_descricao: 'feira', p_data: AGORA, p_pago_por: quem.uid }, 'lancado');
  }
  return feito;
}
const daCasa = async mundo => (await mundo.admin("select relname n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relname like 'casa%' order by 1")).map(l => l.n);

// ─── 1. Ligar ───────────────────────────────────────────────────────────────
ensaio('as quatro juntas: nenhuma linha do Pessoal muda, e a conferência não acha problema', async () => {
  const m = await bancoDeHoje(), antes = await m.linhas(), digitais = await m.admin(sql('digitais'));
  await ligar(m);
  assert.equal(await m.linhas(), antes);
  assert.deepEqual(await m.admin(sql('digitais')), digitais);
  assert.deepEqual(digitais.map(d => [d.tabela, Number(d.linhas)]), [['ciclos', 4], ['lancamentos', 8], ['perfis', 2]]);
  assert.deepEqual(await m.admin(sql('conferir')), []);
  for (const t of await daCasa(m)) assert.deepEqual(await m.admin(`select * from ${t}`), [], t);
  const separadas = await bancoDeHoje();
  for (const { sql: texto } of migracoes) await separadas.comoDono(texto);
  assert.deepEqual(await separadas.catalogo(), await m.catalogo());
});

ensaio('a versão no ar lê, lança, edita, apaga, planeja, encerra e começa outro ciclo igual, antes e depois', async () => {
  const resultado = [];
  for (const comCasa of [false, true]) {
    const m = await bancoDeHoje();
    if (comCasa) await ligar(m);
    for (const quem of [A, B]) await usar(m, noAr, quem);
    resultado.push(await m.admin("select dono, tipo, valor_centavos, categoria, descricao, data, seq from lancamentos order by seq"));
  }
  assert.deepEqual(resultado[0], resultado[1]);
});

ensaio('repetidas: cada arquivo para no primeiro comando, e nada muda', async () => {
  const m = await bancoDeHoje();
  await ligar(m);
  const antes = [await m.linhas(), await m.catalogo()];
  for (const { nome, sql: texto } of migracoes) {
    for (const t of [texto, montar([texto])]) await assert.rejects(m.comoDono(t), e => ['42P07', '42723'].includes(e.code), nome);
    assert.deepEqual([await m.linhas(), await m.catalogo()], antes, nome);
  }
});

ensaio('uma falha em qualquer comando, com a transação: o banco fica como estava, e dá para começar de novo', async () => {
  const m = await bancoDeHoje(), antes = [await m.linhas(), await m.catalogo()];
  const todos = migracoes.flatMap(x => comandos(x.sql));
  for (let n = 1; n <= todos.length; n++) {
    await assert.rejects(ligar(m, [`${todos.slice(0, n).join(';\n')};\nselect 1 / 0;`]), { code: '22012' });
    if (n % 20 === 0 || n === todos.length) assert.deepEqual([await m.linhas(), await m.catalogo()], antes, `depois de ${n}`);
  }
  // E o Pessoal mudando no meio também desfaz tudo
  await assert.rejects(ligar(m, [...migracoes.map(x => x.sql), 'update public.perfis set nome = null;']), /O Pessoal mudou/);
  assert.deepEqual([await m.linhas(), await m.catalogo()], antes);
  await ligar(m);
  assert.deepEqual(await m.admin(sql('conferir')), []);
});

ensaio('sem a transação, comando a comando: o Pessoal nunca para, mas parar no meio deixa tabelas abertas a quem não entrou', async () => {
  const m = await bancoDeHoje(), inteiro = await bancoDeHoje();
  await ligar(inteiro);
  const provar = async () => {
    const r = await m.banco.como(A.uid, A.email, `with n as (insert into lancamentos (id, ciclo_id, tipo, valor_centavos, data) values ($1, $2, 'gasto', 1, now()) returning id) select count(*)::int n from n`, [id(9, 1), id(3, 2)]);
    assert.equal(r.rows[0].n, 1);
    assert.equal((await m.banco.como(A.uid, A.email, 'update lancamentos set valor_centavos = 2 where id = $1', [id(9, 1)])).affectedRows, 1);
    assert.equal((await m.banco.como(A.uid, A.email, 'delete from lancamentos where id = $1', [id(9, 1)])).affectedRows, 1);
    assert.equal((await m.banco.como(B.uid, B.email, 'select * from lancamentos')).rows.length, 4);
  };
  const antes = await m.admin('select id, dono, valor_centavos from lancamentos order by id');
  const abertas = {}, atendem = {};
  for (const { nome, sql: texto } of migracoes) {
    abertas[nome] = 0; atendem[nome] = 0;
    for (const comando of comandos(texto)) {
      await m.comoDono(comando);
      await provar();
      const [{ t, f }] = await m.admin(`select (select count(*)::int from pg_class c where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity and has_table_privilege('anon', c.oid, 'insert')) t,
        (select count(*)::int from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'casa%' and has_function_privilege('anon', p.oid, 'execute')) f`);
      if (t) abertas[nome]++;
      if (f) atendem[nome]++;
    }
    assert.deepEqual(await m.admin("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity"), [], `${nome} inteiro`);
  }
  // Em 0003, 0004 e 0005 há uma janela; em 0006, sem tabela nova, só a da função.
  assert.deepEqual(Object.values(abertas).map(Boolean), [true, true, true, false]);
  assert.deepEqual(Object.values(atendem).map(Boolean), [true, true, true, true]);
  // Retomar do comando seguinte ao que entrou chega ao mesmo banco.
  assert.deepEqual(await m.admin('select id, dono, valor_centavos from lancamentos order by id'), antes);
  assert.deepEqual(await m.catalogo(), await inteiro.catalogo());
  // Parado no meio, a conferência diz
  const parado = await bancoDeHoje();
  for (const comando of comandos(migracoes[0].sql).slice(0, 5)) await parado.comoDono(comando);
  const achou = (await parado.admin(sql('conferir'))).map(l => l.problema);
  for (const p of ['falta a tabela', 'falta a função', 'tabela sem acesso por linha', 'tabela aberta a quem não entrou']) assert.ok(achou.includes(p), p);
});

ensaio('rodar de novo ignorando os erros volta funções a versões antigas: as seguintes, na ordem, consertam, menos índices e uma função repetidos', async () => {
  const m = await bancoDeHoje();
  await ligar(m);
  const certo = await m.catalogo();
  const aForca = async texto => { for (const c of comandos(texto)) await m.comoDono(c).catch(() => {}); };
  // Índice e chave estrangeira sem nome entram outra vez, com um número no fim: sobram, mas não mudam nada.
  const mudou = async () => { const agora = await m.catalogo(); return Object.keys({ ...certo, ...agora }).filter(k => certo[k] !== agora[k] && !(!certo[k] && /^(índice|regra) .*\d$/.test(k))); };
  await aForca(migracoes[1].sql);
  const velhas = await mudou();
  assert.ok(velhas.some(k => k.includes('dados_da_casa')), velhas.join());
  await aForca(migracoes[2].sql); await aForca(migracoes[3].sql);
  assert.deepEqual(await mudou(), []);
  await aForca(migracoes[0].sql);
  assert.deepEqual(await mudou(), ['função casa_ajustar(jsonb)']);
  assert.deepEqual(await m.admin(sql('conferir')), [{ problema: 'função repetida', onde: 'public.casa_ajustar' }]);
  await m.comoDono('drop function public.casa_ajustar(jsonb)');
  assert.deepEqual(await mudou(), []);
});

// ─── 2. A volta ─────────────────────────────────────────────────────────────
for (const [nome, prog] of [['a versão no ar', noAr], ['esta versão com a Casa desligada', desta]]) {
  ensaio(`volta: ${nome} sobre o banco novo, com uma Casa em uso: o Pessoal funciona, e nada da Casa muda`, async () => {
    const m = await bancoDeHoje();
    await ligar(m);
    const feito = await usarACasa(m), tabelas = await daCasa(m), casa = await m.linhas(tabelas);
    for (const quem of [A, B]) await usar(m, prog, quem);
    assert.equal(await m.linhas(tabelas), casa);
    // Dois meses depois a Casa volta: os meses e as contas que faltavam entram ao abrir.
    await m.hoje('2027-06-10');
    await feito(B, 'casa_abrir', {}, 'pronta');
    const r = await m.chamar(B, 'casa_ler', {});
    assert.deepEqual([r.meses.length, r.lancamentos.filter(l => l.descricao === 'feira').length, r.lancamentos.filter(l => l.descricao === 'Aluguel').length], [3, 2, 3]);
  });

  ensaio(`volta: ${nome}, com gastos que mudaram de área`, async () => {
    const m = await bancoDeHoje();
    await ligar(m);
    const feito = await usarACasa(m);
    const atrasado = await m.aparelho(prog, A); // ainda mostra o gasto no Pessoal
    await feito(A, 'casa_mover_para_casa', { p_id: id(4, 1), p_pedido: id(6, 9) }, 'movido');
    await feito(A, 'casa_mover_para_meu', { p_id: id(7, 1), p_versao: 1, p_ciclo: id(3, 2) }, 'movido');
    const tabelas = await daCasa(m), casa = await m.linhas(tabelas);
    const copia = atrasado.estado;
    // Editar lá o que já é da Casa não tem efeito, e ele sai da lista. O que virou Meu aparece, com a categoria da Casa.
    atrasado.mudar(atrasado.tela.aplicarEdicao(atrasado.estado, id(4, 1), { valor: 99, descricao: 'x', categoria: 'lazer' }).estado);
    assert.equal(await atrasado.sincronizar(), null);
    assert.ok(atrasado.sinc.novosAvisos());
    assert.deepEqual(atrasado.estado.transacoes.map(t => [t.id, t.valor, t.categoria]).sort(), [[id(4, 2), 100, 'outros'], [id(4, 3), 9.9, 'de_antes'], [id(7, 1), 50.01, 'mercado']]);
    assert.equal(atrasado.tela.getCat('mercado').id, prog === noAr ? 'outros' : 'mercado');
    assert.equal(await m.linhas(tabelas), casa);
    // Recuperar uma cópia de antes da mudança, sem a Casa para perguntar: o gasto fica nos dois lugares.
    atrasado.mudar(prog.prepararRestauracao(copia, atrasado.estado, A.uid));
    assert.equal(await atrasado.sincronizar(), null);
    const doMeu = atrasado.estado.transacoes.filter(t => t.descricao === 'almoço');
    assert.equal(doMeu.length, 1);
    assert.notEqual(doMeu[0].id, id(4, 1));
    assert.equal(await m.linhas(tabelas), casa);
  });

  ensaio(`volta: ${nome}, reenviando um gasto que outro aparelho já pôs na Casa: a fila para, e descartar resolve sem duplicar`, async () => {
    const m = await bancoDeHoje();
    await ligar(m);
    const feito = await usarACasa(m), ap = await m.aparelho(prog, A);
    ap.rede.perder = 'inserir'; // gravou, e a resposta não chegou
    ap.mudar({ ...ap.estado, transacoes: [{ id: id(5, 7), tipo: 'gasto', valor: 30, categoria: 'comida', descricao: 'padaria', data: AGORA }, ...ap.estado.transacoes] });
    assert.ok((await ap.sincronizar()).semRede);
    await feito(A, 'casa_mover_para_casa', { p_id: id(5, 7), p_pedido: id(6, 8) }, 'movido');
    ap.rede.caiu = false;
    ap.mudar({ ...ap.estado, transacoes: [{ id: id(5, 8), tipo: 'gasto', valor: 5, categoria: 'comida', descricao: 'café', data: AGORA }, ...ap.estado.transacoes] });
    assert.equal((await ap.sincronizar()).code, '23505');
    const { bloqueada, pendentes } = ap.sinc.situacao();
    assert.deepEqual([bloqueada.linha.id, pendentes], [id(5, 7), 2]);
    const troca = await ap.sinc.descartarBloqueada(bloqueada);
    ap.estado = troca.depois;
    assert.equal(await ap.sincronizar(), null);
    assert.deepEqual((await m.admin('select descricao from lancamentos where id = any($1)', [[id(5, 7), id(5, 8)]])).map(l => l.descricao), ['café']);
    assert.equal((await m.admin('select * from casa_lancamentos where id = $1', [id(5, 7)])).length, 1);
  });
}

ensaio('volta: o que esperava envio para a Casa fica no aparelho e entra quando ela volta; ao sair, só esta versão limpa', async () => {
  const m = await bancoDeHoje();
  await ligar(m);
  await usarACasa(m);
  const arm = memoria(), rede = apiDoBanco(m.banco, A);
  const abrir = () => criarCasaSync({ api: rede, armazenamento: arm, uid: A.uid, relogio: () => Date.parse(AGORA), ouvirAbas: () => () => {} });
  const casa = abrir();
  await casa.sincronizar();
  rede.foraDoAr = true;
  casa.lancar({ valor: 777, categoria: 'mercado', descricao: 'sem rede', data: AGORA, pagoPor: A.uid });
  await casa.sincronizar();
  casa.parar();
  await (await m.aparelho(noAr, A, { arm })).sincronizar();
  assert.equal(contarFilaDaCasa(arm, A.uid).esperando, 1);
  rede.foraDoAr = false;
  const sobrou = memoria();
  for (const chave of chavesCom(arm, '')) sobrou.setItem(chave, arm.getItem(chave));
  await abrir().sincronizar();
  assert.equal((await m.admin("select * from casa_lancamentos where descricao = 'sem rede'")).length, 1);
  assert.equal(contarFilaDaCasa(arm, A.uid).esperando, 0);
  // "Sair" na versão no ar não conhece as chaves da Casa: a cópia dela fica no aparelho.
  noAr.cache.apagarCopia(sobrou, A.uid);
  assert.ok(chavesCom(sobrou, 'hd_casa_').length > 0);
  await sairDaCasa(sobrou, A.uid, { vistos: contarFilaDaCasa(sobrou, A.uid).ids });
  assert.deepEqual(chavesCom(sobrou, 'hd_casa_').filter(c => !c.startsWith('hd_casa_saiu_')), []);
});

// ─── 3. Permissões ──────────────────────────────────────────────────────────
ensaio('permissões, tudo comparado: do que existia, só o gatilho do Pessoal e a execução de autorizado() mudam', async () => {
  const m = await bancoDeHoje(), antes = await m.catalogo();
  await ligar(m);
  const depois = await m.catalogo();
  assert.deepEqual(Object.keys(antes).filter(k => antes[k] !== depois[k]), ['função privado.autorizado()']);
  assert.match(antes['função privado.autorizado()'], /PUBLIC:EXECUTE/);
  assert.match(depois['função privado.autorizado()'], /^definer=true \{"search_path=\\"\\""\} authenticated:EXECUTE \w+$/);
  const novos = Object.keys(depois).filter(k => !(k in antes));
  assert.deepEqual(novos.filter(k => !/casa/.test(k) && !k.startsWith('função privado.')), []);
  assert.deepEqual(novos.filter(k => /^gatilho lancamentos\./.test(k)), ['gatilho lancamentos.lancamento_que_e_da_casa', 'gatilho lancamentos.lancamento_que_vira_da_casa']);
  const so = k => novos.filter(n => n.startsWith(k)).map(n => [n.slice(k.length), depois[n]]);
  const SEM_LEITURA = ['casa_apagados', 'casa_pedidos', 'casa_convites']; // a do convite é por coluna
  const tabelas = so('tabela public.');
  assert.equal(tabelas.length, 12);
  for (const [t, v] of tabelas) assert.equal(v, SEM_LEITURA.includes(t) ? 'rls=true ' : 'rls=true authenticated:SELECT', t);
  const colunas = so('coluna ').filter(([, v]) => /authenticated|anon/.test(v));
  assert.deepEqual(colunas.map(([c]) => c).sort(), ['cancelado_em', 'casa_id', 'criado_por', 'id', 'usado_em', 'vence_em'].map(c => `casa_convites.${c}`));
  for (const [c, v] of colunas) assert.match(v, /authenticated:SELECT$/, c);
  for (const [p, v] of so('política ')) assert.match(v, /^SELECT \{authenticated\} \(?\(?privado\.autorizado\(\) AND/i, p);
  for (const [f, v] of so('função casa')) assert.match(v, /^definer=(true|false) \{"search_path=\\"\\""\} authenticated:EXECUTE \w+$/, f);
  // As duas que não são `security definer` só leem, com o acesso da pessoa
  assert.deepEqual(so('função casa').filter(([, v]) => v.startsWith('definer=false')).map(([f]) => f), ['_ler()', '_ler_mes(uuid)']);
  for (const [f, v] of so('função privado.')) assert.match(v, /^(hoje|minha_casa)/.test(f) ? /authenticated:EXECUTE \w+$/ : /^definer=(true|false) \{"search_path=\\"\\""\}  \w+$/, f);
  assert.deepEqual(so('tempo real '), [['public.casa_sinais', 'supabase_realtime']]);

  // Sem entrar: nenhuma tabela e nenhuma função, nem a que existia
  const anon = await m.admin(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'privado') and has_function_privilege('anon', p.oid, 'execute')`);
  assert.deepEqual(anon, []);
  for (const [t] of tabelas) await assert.rejects(m.banco.como(null, null, `select * from ${t}`), { code: '42501' }, t);
  // Com login e fora da lista: nada se lê, e criar é recusado
  for (const [t, v] of tabelas) if (v.endsWith('SELECT')) assert.deepEqual((await m.banco.como(FORA.uid, FORA.email, `select * from ${t}`)).rows, [], t);
  await assert.rejects(m.chamar(FORA, 'casa_criar', { p_id: CASA, ...ENTRAR, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null }), { code: '42501' });
});

ensaio('a conferência acha cada descuido', async () => {
  const m = await bancoDeHoje();
  await ligar(m);
  for (const [descuido, problema] of [
    ['grant select on casa_meses to anon', 'tabela aberta a quem não entrou'], ['grant insert on casa_lancamentos to authenticated', 'tabela da Casa que se grava direto'],
    ['grant select on casa_convites to authenticated', 'o código do convite pode ser lido'], ['grant select on casa_apagados to authenticated', 'tabela da Casa que ninguém devia ler'],
    ['alter table casa_contas disable row level security', 'tabela sem acesso por linha'], ['grant execute on function casa_abrir() to public', 'função que atende quem não entrou'],
    ['revoke execute on function casa_ler() from authenticated', 'função da Casa fechada a quem entrou'], ['grant execute on function privado.sinalizar(uuid) to authenticated', 'função interna aberta'],
    ['revoke execute on function privado.autorizado() from authenticated', 'o Pessoal perdeu o acesso'], ['alter function casa_abrir() reset search_path', 'função sem search_path fixo'],
    ['grant usage on schema privado to authenticated', 'esquema privado aberto'], ['alter publication supabase_realtime drop table casa_sinais', 'tempo real: falta casa_sinais'],
    ['alter publication supabase_realtime add table lancamentos', 'tempo real: tabela a mais'], ['drop function casa_planejar(jsonb, jsonb)', 'falta a função'],
  ]) {
    await m.banco.executar(`begin; ${descuido};`);
    const achou = await m.admin(sql('conferir'));
    await m.banco.executar('rollback');
    assert.ok(achou.some(l => l.problema === problema), `${descuido}: ${JSON.stringify(achou)}`);
  }
});

// ─── 4. A cópia de antes ────────────────────────────────────────────────────
ensaio('a cópia dos dados volta inteira num banco que perdeu linhas, antes e depois de ligar a Casa', async () => {
  const m = await bancoDeHoje(), antes = await m.linhas();
  const [{ copia }] = await m.admin(sql('copia'));
  assert.deepEqual([copia.quantos, copia.emails_autorizados], [{ perfis: 2, ciclos: 4, lancamentos: 8 }, [A.email, B.email]]);
  const recuperar = sql('recuperar').split('COLE_A_COPIA');
  assert.equal(recuperar.length, 3); // no comentário e no lugar
  const texto = `${recuperar[0]}a cópia${recuperar[1]}${JSON.stringify(copia)}${recuperar[2]}`;
  for (const comCasa of [false, true]) {
    if (comCasa) await ligar(m);
    await m.comoDono(texto); // sem nada faltando, nada muda
    assert.equal(await m.linhas(), antes);
    await m.admin('delete from ciclos where dono = $1', [A.uid]);
    await m.admin('delete from perfis where id = $1', [B.uid]);
    assert.notEqual(await m.linhas(), antes);
    await m.comoDono(texto);
    assert.equal(await m.linhas(), antes);
  }
  // Um gasto que hoje é da Casa: o banco recusa a cópia inteira, e nada é gravado.
  const feito = await usarACasa(m);
  await feito(A, 'casa_mover_para_casa', { p_id: id(4, 1), p_pedido: id(6, 9) }, 'movido');
  await m.admin('delete from perfis where id = $1', [B.uid]);
  const agora = await m.linhas([...DO_PESSOAL, ...await daCasa(m)]);
  await assert.rejects(m.comoDono(texto), { code: '23505' });
  assert.equal(await m.linhas([...DO_PESSOAL, ...await daCasa(m)]), agora);
});

// ─── 5. Duas conexões ───────────────────────────────────────────────────────
// Aqui só há uma: uma operação depois da outra, nas duas ordens. No mesmo instante, só com scripts/duas-conexoes-casa.mjs.
ensaio('os cenários das duas conexões, uma operação depois da outra', async () => {
  const m = await bancoDeHoje();
  await ligar(m);
  await m.banco.executar(HOJE_DO_ENSAIO);
  const rodar = async ({ quem, hoje, sql: texto, params }) => {
    await m.admin("select set_config('hd.hoje', $1, false)", [hoje]);
    return (await m.banco.como(quem.uid, quem.email, texto, params)).rows;
  };
  const c = preparar({ admin: m.admin, rodar });
  for (const [titulo, cenario] of Object.entries(CENARIOS)) {
    for (const primeira of [0, 1]) {
      const { ops, certo } = await cenario(c), r = [];
      for (const i of [primeira, 1 - primeira]) r[i] = await rodar(ops[i]).then(situacao, e => `erro ${e.code}`);
      assert.ok(await certo(...r), `${titulo}, ${primeira}: ${r.join(' | ')}`);
    }
  }
});
