// Duas pessoas (ou dois aparelhos) no mesmo instante, em duas conexões de verdade: o que o Postgres embutido dos testes não
// consegue mostrar, porque só tem uma. Para rodar antes de ligar a Casa, num Postgres descartável DESTE computador:
//   npm install --no-save pg
//   HD_PG=postgres://postgres:<senha local>@localhost:5432/postgres node scripts/duas-conexoes-casa.mjs
// Cria um banco só dele, aplica as migrações, prova e apaga esse banco. Recusa qualquer endereço que não seja este computador.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const HOJE = '2027-04-12', DEPOIS = '2027-05-03', MEIO_DIA = '2027-04-10T15:00:00Z';
const f = (nome, args, quem, hoje = HOJE) => ({ quem, hoje, params: Object.values(args).map(v => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v)),
  sql: `select ${nome}(${Object.keys(args).map((n, i) => `${n} => $${i + 1}`).join(', ')}) r` });
const doMeu = (quem, sql, params) => ({ quem, hoje: HOJE, sql, params });
const entrar = { p_nome: 'Pessoa', p_foto: null };
const criar = (quem, id = randomUUID()) => f('casa_criar', { p_id: id, ...entrar, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null }, quem);
const lancar = (quem, casa, id = randomUUID(), valor = 1000, hoje) => f('casa_lancar', { p_casa: casa, p_id: id, p_valor: valor, p_categoria: 'mercado', p_descricao: '', p_data: MEIO_DIA, p_pago_por: quem.uid }, quem, hoje);
const noMeu = (quem, id, ciclo) => doMeu(quem, `insert into lancamentos (id, ciclo_id, tipo, valor_centavos, categoria, descricao, data) values ($1, $2, 'gasto', 700, 'comida', '', $3) on conflict (id) do nothing returning id`, [id, ciclo, MEIO_DIA]);
// Com o que o aparelho mostra de `noMeu`
const mover = (quem, id) => f('casa_mover_para_casa', { p_id: id, p_pedido: randomUUID(), p_valor: 700, p_categoria: 'comida', p_descricao: '', p_data: MEIO_DIA }, quem);
const conta = (lista, valor) => lista.filter(x => x === valor).length;

// O que cada cenário precisa: pessoas novas, e uma casa das duas.
export function preparar({ rodar, admin }) {
  const um = async (sql, params) => (await admin(sql, params))[0];
  const chamar = async op => (await rodar(op))[0].r;
  async function pessoa() {
    const p = { uid: randomUUID(), ciclo: randomUUID() };
    p.email = `${p.uid}@exemplo.test`;
    await admin('insert into auth.users (id, email) values ($1, $2)', [p.uid, p.email]);
    await admin('insert into privado.emails_autorizados values ($1)', [p.email]);
    await rodar(doMeu(p, 'insert into perfis (id) values ($1)', [p.uid]));
    await rodar(doMeu(p, "insert into ciclos (id, inicio, dias, valor_livre_centavos) values ($1, '2027-04-01T03:00:00Z', 30, 300000)", [p.ciclo]));
    return p;
  }
  const casaDe = async p => (await um('select casa_id from casa_membros where pessoa = $1 and saiu_em is null', [p.uid]))?.casa_id;
  const convite = async p => (await chamar(f('casa_convidar', { p_id: randomUUID(), p_atual: null }, p))).codigo;
  const aceitar = (p, codigo) => f('casa_aceitar', { p_codigo: codigo, ...entrar }, p);
  async function casal() {
    const a = await pessoa(), b = await pessoa();
    await chamar(criar(a));
    await chamar(aceitar(b, await convite(a)));
    const casa = await casaDe(a);
    await admin("update casa_membros set entrou_em = '2027-04-01T12:00:00Z' where casa_id = $1", [casa]);
    return { a, b, casa, mes: (await um('select id from casa_meses where casa_id = $1', [casa])).id };
  }
  const quantos = async (tabela, casa) => (await um(`select count(*)::int n from ${tabela} where casa_id = $1`, [casa])).n;
  // Onde um lançamento está: só pode ser num lugar.
  const lugares = async id => (await um(`select (select count(*) from lancamentos where id = $1)::int meu, (select count(*) from casa_lancamentos where id = $1)::int casa`, [id]));
  return { um, admin, chamar, rodar, pessoa, casaDe, convite, aceitar, casal, quantos, lugares };
}

// Cada um devolve as duas operações e `certo(ra, rb)`, com a situação de cada uma ({ erro } se foi recusada).
// `espera: false`: a segunda não tem por que esperar a primeira.
export const CENARIOS = {
  'a mesma pessoa cria a casa em dois aparelhos': async c => {
    const a = await c.pessoa();
    return { ops: [criar(a), criar(a)], certo: async (...r) => conta(r, 'criada') === 1 && conta(r, 'ja_tem') === 1 };
  },
  'duas pessoas aceitam o mesmo convite': async c => {
    const [a, b, d] = [await c.pessoa(), await c.pessoa(), await c.pessoa()];
    await c.chamar(criar(a));
    const codigo = await c.convite(a), casa = await c.casaDe(a);
    return { ops: [c.aceitar(b, codigo), c.aceitar(d, codigo)], certo: async (...r) => conta(r, 'aceito') === 1 && conta(r, 'invalido') === 1 && await c.quantos('casa_membros', casa) === 2 };
  },
  'cada um aceita o convite do outro': async c => {
    const [a, b] = [await c.pessoa(), await c.pessoa()];
    await c.chamar(criar(a)); await c.chamar(criar(b));
    const [deA, deB] = [await c.convite(a), await c.convite(b)];
    return { ops: [c.aceitar(a, deB), c.aceitar(b, deA)], certo: async (...r) => conta(r, 'aceito') === 1 && conta(r, 'invalido') === 1 && await c.casaDe(a) === await c.casaDe(b) };
  },
  'o mesmo lançamento enviado duas vezes': async c => {
    const { a, casa } = await c.casal(), id = randomUUID();
    return { ops: [lancar(a, casa, id), lancar(a, casa, id)], certo: async (...r) => conta(r, 'lancado') === 1 && conta(r, 'ja_lancado') === 1 && await c.quantos('casa_lancamentos', casa) === 1 };
  },
  'os dois abrem num mês novo, com uma conta': async c => {
    const { a, b, casa } = await c.casal();
    await c.chamar(f('casa_conta_criar', { p_casa: casa, p_id: randomUUID(), p_dados: { primeira_competencia: '2027-05', descricao: 'Aluguel', categoria: 'aluguel', dia: 1, quem_paga: a.uid, valor_centavos: 5000 } }, a));
    return { ops: [f('casa_abrir', {}, a, DEPOIS), f('casa_abrir', {}, b, DEPOIS)],
      certo: async (...r) => conta(r, 'pronta') === 2 && await c.quantos('casa_meses', casa) === 2 && await c.quantos('casa_ocorrencias', casa) === 1 && await c.quantos('casa_lancamentos', casa) === 1 };
  },
  'os dois preenchem a mesma conta': async c => {
    const { a, b, casa } = await c.casal();
    await c.chamar(f('casa_conta_criar', { p_casa: casa, p_id: randomUUID(), p_dados: { primeira_competencia: '2027-04', descricao: 'Luz', categoria: 'luz', dia: 5, quem_paga: a.uid, valor_centavos: 100, variavel: true } }, a));
    const o = await c.um('select id, versao from casa_ocorrencias where casa_id = $1', [casa]);
    const preencher = (p, v) => f('casa_preencher', { p_ocorrencia: o.id, p_versao: o.versao, p_valor: v, p_pago_por: p.uid, p_data: MEIO_DIA }, p);
    return { ops: [preencher(a, 100), preencher(b, 200)], certo: async (...r) => conta(r, 'preenchida') === 1 && conta(r, 'ja_preenchida') === 1 && await c.quantos('casa_lancamentos', casa) === 1 };
  },
  'os dois fecham o mesmo mês': async c => {
    const { a, b, casa, mes } = await c.casal();
    await c.chamar(lancar(a, casa));
    const fechar = p => f('casa_fechar', { p_mes: mes, p_versao: 1, p_pago_1: 1000, p_pago_2: 0, p_escolha: null }, p, DEPOIS);
    return { ops: [fechar(a), fechar(b)], certo: async (...r) => conta(r, 'fechado') === 1 && conta(r, 'ja_fechado') === 1 };
  },
  'um fecha o mês enquanto o outro lança nele': async c => {
    const { a, b, casa, mes } = await c.casal();
    await c.chamar(lancar(a, casa));
    return { ops: [f('casa_fechar', { p_mes: mes, p_versao: 1, p_pago_1: 1000, p_pago_2: 0, p_escolha: null }, a, DEPOIS), lancar(b, casa, randomUUID(), 400, DEPOIS)],
      // ou o gasto entrou antes, e o fechamento é refeito, ou o mês fechou sem ele, e ele espera uma decisão
      certo: async (fechou, lancou) => `${fechou} ${lancou}` === 'mudou lancado' || `${fechou} ${lancou}` === 'fechado para_resolver' && await c.quantos('casa_lancamentos', casa) === 1 };
  },
  'os dois marcam o acerto como pago': async c => {
    const { a, b, casa, mes } = await c.casal();
    await c.chamar(lancar(a, casa));
    const { falta } = await c.chamar(f('casa_fechar', { p_mes: mes, p_versao: 1, p_pago_1: 1000, p_pago_2: 0, p_escolha: null }, a, DEPOIS));
    const { versao } = await c.um('select versao from casa_meses where id = $1', [mes]);
    const pagar = p => f('casa_pagar', { p_mes: mes, p_versao: versao, p_id: randomUUID(), p_falta: falta, p_valor: Math.abs(falta) }, p, DEPOIS);
    return { ops: [pagar(a), pagar(b)], certo: async (...r) => conta(r, 'pago') === 1 && conta(r, 'ja_pago') === 1 && await c.quantos('casa_transferencias', casa) === 1 };
  },
  'os dois planejam categorias diferentes': async c => {
    const { a, b, casa } = await c.casal();
    return { ops: [f('casa_planejar', { p_planejado: { mercado: 100 }, p_grupos: {} }, a), f('casa_planejar', { p_planejado: { lazer: 200 }, p_grupos: {} }, b)],
      certo: async () => JSON.stringify((await c.um('select planejado_categorias p from casas where id = $1', [casa])).p) === '{"lazer":200,"mercado":100}' };
  },
  'um edita e o outro apaga': async c => {
    const { a, b, casa } = await c.casal(), id = randomUUID();
    await c.chamar(lancar(a, casa, id));
    return { ops: [f('casa_editar', { p_id: id, p_versao: 1, p_valor: 9, p_categoria: 'mercado', p_descricao: '', p_data: MEIO_DIA, p_pago_por: a.uid }, a), f('casa_apagar', { p_id: id, p_versao: 1 }, b)],
      certo: async (...r) => { const { casa: la } = await c.lugares(id); return r.join() === 'salvo,mudou' ? la === 1 : r.join() === 'apagado,apagado' && la === 0; } };
  },
  'dois aparelhos movem o mesmo gasto para a Casa': async c => {
    const { a } = await c.casal(), id = randomUUID();
    await c.rodar(noMeu(a, id, a.ciclo));
    return { ops: [mover(a, id), mover(a, id)], certo: async (...r) => { const l = await c.lugares(id); return conta(r, 'movido') === 2 && l.meu === 0 && l.casa === 1; } };
  },
  'um aparelho move para a Casa, e outro reenvia o mesmo gasto ao Pessoal': async c => {
    const { a } = await c.casal(), id = randomUUID();
    await c.rodar(noMeu(a, id, a.ciclo));
    return { ops: [mover(a, id), noMeu(a, id, a.ciclo)],
      certo: async moveu => { const l = await c.lugares(id); return moveu === 'movido' && l.meu === 0 && l.casa === 1; } };
  },
  'um aparelho move para a Casa, e outro muda o texto no Pessoal': async c => {
    const { a, casa } = await c.casal(), id = randomUUID();
    await c.rodar(noMeu(a, id, a.ciclo));
    return { ops: [mover(a, id), doMeu(a, "update lancamentos set descricao = 'segredo' where id = $1 returning id", [id])],
      // O texto novo nunca aparece na Casa: ou o gasto foi com o que a pessoa viu, ou não foi
      certo: async (...r) => {
        const l = await c.lugares(id), naCasa = (await c.um('select descricao d from casa_lancamentos where id = $1 and casa_id = $2', [id, casa]))?.d;
        return r.join() === 'movido,0 linha(s)' ? l.meu === 0 && naCasa === '' : r.join() === 'mudou,1 linha(s)' && l.meu === 1 && l.casa === 0;
      } };
  },
  'um aparelho move para a Casa, e outro apaga no Pessoal': async c => {
    const { a } = await c.casal(), id = randomUUID();
    await c.rodar(noMeu(a, id, a.ciclo));
    return { ops: [mover(a, id), doMeu(a, 'delete from lancamentos where id = $1 returning id', [id])],
      certo: async (...r) => { const l = await c.lugares(id); return l.meu === 0 && (r.join() === 'movido,0 linha(s)' ? l.casa === 1 : r.join() === 'sumiu,1 linha(s)' && l.casa === 0); } };
  },
  // No app são dois pedidos seguidos, um de cada metade: aqui numa transação só, para as duas filas se cruzarem inteiras.
  '"Os dois" enviado duas vezes': async c => {
    const { a, b, casa } = await c.casal(), ids = [randomUUID(), randomUUID()];
    const par = () => ({ quem: a, hoje: HOJE, params: [casa, ...ids, MEIO_DIA, a.uid, b.uid],
      sql: "select jsonb_build_object('situacao', concat_ws('+', casa_lancar($1, $2, 2401, 'mercado', '', $4, $5) ->> 'situacao', casa_lancar($1, $3, 2400, 'mercado', '', $4, $6) ->> 'situacao')) r" });
    return { ops: [par(), par()], certo: async (...r) => conta(r, 'lancado+lancado') === 1 && conta(r, 'ja_lancado+ja_lancado') === 1
      && (await c.um('select count(*)::int * 10000 + sum(valor_centavos)::int n from casa_lancamentos where casa_id = $1', [casa])).n === 24801 };
  },
  'quem pagou traz da Casa, e a outra pessoa edita': async c => {
    const { a, b, casa } = await c.casal(), id = randomUUID();
    await c.chamar(lancar(a, casa, id));
    return { ops: [f('casa_mover_para_meu', { p_id: id, p_versao: 1, p_ciclo: a.ciclo }, a),
      f('casa_editar', { p_id: id, p_versao: 1, p_valor: 9, p_categoria: 'mercado', p_descricao: 'de outro', p_data: MEIO_DIA, p_pago_por: a.uid }, b)],
      certo: async (...r) => {
        const l = await c.lugares(id), valor = (await c.um('select valor_centavos v from lancamentos where id = $1 union all select valor_centavos from casa_lancamentos where id = $1', [id])).v;
        return r.join() === 'movido,apagado' ? l.meu === 1 && l.casa === 0 && valor === 1000 : r.join() === 'mudou,salvo' && l.meu === 0 && l.casa === 1 && valor === 9;
      } };
  },
  'um gasto entra na Casa e no Pessoal com o mesmo id': async c => {
    const { a, casa } = await c.casal(), id = randomUUID();
    return { ops: [lancar(a, casa, id), noMeu(a, id, a.ciclo)], certo: async () => { const l = await c.lugares(id); return l.meu + l.casa === 1; } };
  },
  'um aparelho traz da Casa, e outro encerra o ciclo': async c => {
    const { a, casa } = await c.casal(), id = randomUUID();
    await c.chamar(lancar(a, casa, id));
    return { ops: [f('casa_mover_para_meu', { p_id: id, p_versao: 1, p_ciclo: a.ciclo }, a),
      doMeu(a, 'update ciclos set encerrado_em = now(), total_gastos_centavos = 0, total_entradas_centavos = 0, saldo_final_centavos = 0 where id = $1 and encerrado_em is null returning id', [a.ciclo])],
      certo: async moveu => { const l = await c.lugares(id); return moveu === 'movido' ? l.meu === 1 && l.casa === 0 : moveu === 'sem_ciclo' && l.meu === 0 && l.casa === 1; } };
  },
  'casas diferentes não esperam uma pela outra': async c => {
    const [x, y] = [await c.casal(), await c.casal()];
    return { espera: false, ops: [lancar(x.a, x.casa), lancar(y.a, y.casa)], certo: async (...r) => conta(r, 'lancado') === 2 };
  },
};

// Como a API do Supabase: uma transação por pedido, com o papel e a pessoa.
export const comoPessoa = ({ quem, hoje }) => [["select set_config('request.jwt.claims', $1, true), set_config('hd.hoje', $2, true)", [JSON.stringify({ sub: quem.uid, email: quem.email, role: 'authenticated' }), hoje]], ['set local role authenticated', []]];
export const situacao = linhas => linhas[0]?.r?.situacao ?? `${linhas.length} linha(s)`;
export const HOJE_DO_ENSAIO = `create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select coalesce(nullif(current_setting('hd.hoje', true), ''), '${HOJE}')::date $$`;

async function principal() {
  const url = new URL(process.env.HD_PG ?? 'nada:');
  if (!/^postgres(ql)?:$/.test(url.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || [...url.searchParams].length) {
    throw new Error('HD_PG precisa ser um Postgres deste computador (localhost), sem parâmetros no endereço');
  }
  const { default: pg } = await import('pg').catch(() => { throw new Error('Falta o pg: npm install --no-save pg'); });
  const { AMBIENTE_SUPABASE } = await import('../tests/banco/pg.mjs');
  const abrir = async endereco => { const c = new pg.Client({ connectionString: String(endereco) }); await c.connect(); return c; };
  const nome = `hd_duas_conexoes_${process.pid}`, chefe = await abrir(url), abertas = [];
  await chefe.query(`create database ${nome}`);
  let falhas = 0;
  try {
    const daqui = new URL(url); daqui.pathname = `/${nome}`;
    const [base, a, b] = [await abrir(daqui), await abrir(daqui), await abrir(daqui)];
    abertas.push(base, a, b);
    // Os papéis são do servidor inteiro, e podem já existir.
    await base.query(AMBIENTE_SUPABASE.replace(/create role (\w+) nologin;/g, "do $$$$ begin create role $1 nologin; exception when duplicate_object then null; end $$$$;"));
    const pasta = new URL('../supabase/migrations/', import.meta.url);
    for (const n of readdirSync(pasta).filter(x => x.endsWith('.sql')).sort()) await base.query(readFileSync(new URL(n, pasta), 'utf8'));
    await base.query(HOJE_DO_ENSAIO);
    const pid = async c => (await c.query('select pg_backend_pid() p')).rows[0].p;
    const [pidA, pidB] = [await pid(a), await pid(b)];
    const comecar = async (con, op) => { await con.query('begin'); await con.query("set local lock_timeout = '20s'"); for (const x of comoPessoa(op)) await con.query(...x); return (await con.query(op.sql, op.params)).rows; };
    const inteiro = async (con, op) => { try { const r = await comecar(con, op); await con.query('commit'); return r; } catch (e) { await con.query('rollback'); throw e; } };
    const resposta = p => p.then(situacao, e => `erro ${e.code}`);
    const c = preparar({ admin: async (sql, params) => (await base.query(sql, params)).rows, rodar: op => inteiro(base, op) });

    for (const [titulo, cenario] of Object.entries(CENARIOS)) {
      const problemas = [];
      const conferir = async (modo, certo, r) => {
        // 40P01 é um travar o outro; 55P03, espera demais
        if (r.some(x => /40P01|55P03/.test(x)) || !await certo(...r)) problemas.push(`${modo}: ${r.join(' | ')}`);
      };
      for (const primeira of [0, 1]) { // a primeira segura a transação aberta; a segunda tem de esperar
        const { ops, certo, espera = true } = await cenario(c);
        const r = [];
        r[primeira] = await resposta(comecar(a, ops[primeira]));
        let acabou = false;
        const outra = resposta(inteiro(b, ops[1 - primeira])).finally(() => { acabou = true; });
        let esperou = false;
        for (let i = 0; i < 40 && !acabou && !esperou; i++) {
          esperou = (await base.query('select $1::int = any (pg_blocking_pids($2)) e', [pidA, pidB])).rows[0].e;
          if (!esperou) await new Promise(ok => setTimeout(ok, 25));
        }
        await a.query(r[primeira].startsWith('erro') ? 'rollback' : 'commit');
        r[1 - primeira] = await outra;
        if (esperou !== espera) problemas.push(`${primeira ? 'segunda' : 'primeira'} antes: ${esperou ? 'esperou' : 'não esperou'}`);
        await conferir(`${primeira ? 'segunda' : 'primeira'} antes`, certo, r);
      }
      for (let i = 0; i < 30; i++) { // e as duas soltas, no mesmo instante
        const { ops, certo } = await cenario(c);
        await conferir('ao mesmo tempo', certo, await Promise.all([resposta(inteiro(a, ops[0])), resposta(inteiro(b, ops[1]))]));
      }
      if (problemas.length) falhas++;
      console.log(`${problemas.length ? 'FALHOU' : 'certo '} ${titulo}${problemas.length ? `\n   ${[...new Set(problemas)].join('\n   ')}` : ''}`);
    }
  } finally {
    for (const con of abertas) await con.end();
    await chefe.query(`drop database ${nome}`);
    await chefe.end();
  }
  if (falhas) process.exitCode = 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();
