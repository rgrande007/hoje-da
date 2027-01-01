// Três meses inteiros da Casa, com duas pessoas, os aparelhos de verdade e o banco de verdade. Os valores esperados foram
// feitos à mão, como num caderno: nenhum sai das funções do app. A cada passo, o banco e os dois aparelhos batem com o
// caderno, e o Pessoal de cada pessoa continua igual ao do começo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { apiDoBanco, contaDoBanco, memoria, pessoa } from '../apoio-casa.mjs';
import { criarBanco } from './pg.mjs';
import { criarLadoDoMeu, criarLancador, itemDaCasa, OS_DOIS } from '../../src/casa/lancar.js';
import { visaoDoMesDaCasa } from '../../src/casa/mesDaCasa.js';
import { criarCasaSync, retratoComFila } from '../../src/dados/casaSync.js';
import { criarSincronizador } from '../../src/dados/sessaoSync.js';

const { carregar } = createRequire(import.meta.url)('../extrair.js');
const { aplicarEdicao } = carregar(['aplicarEdicao', 'dataEditadaISO', 'dataLancamentoISO', 'fmtDateKey']);

const [A, B] = ['a', 'b'].map(pessoa);
const CASA = '10000000-0000-4000-8000-00000000000a';
const ABRIL = '2027-04-01', MAIO = '2027-05-01', JUNHO = '2027-06-01', JULHO = '2027-07-01';
const META = 600000;
const novoId = (n => () => `50000000-0000-4000-8000-${String(++n).padStart(12, '0')}`)(0);

async function comecar() {
  const banco = await criarBanco();
  const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
  const relogio = { agora: 0, dia: '' };
  const passarPara = async dia => {
    Object.assign(relogio, { dia, agora: Date.parse(`${dia}T15:00:00Z`) });
    await admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${dia}' $$`);
  };
  await passarPara('2027-04-12');
  for (const [i, quem] of [A, B].entries()) {
    const ciclo = `3000000${i}-0000-4000-8000-000000000001`;
    const meu = (sql, params) => banco.como(quem.uid, quem.email, sql, params);
    await admin('insert into auth.users (id, email) values ($1, $2)', [quem.uid, quem.email]);
    await admin('insert into privado.emails_autorizados values ($1)', [quem.email]);
    await meu("insert into perfis (id, modo, planejado_categorias) values ($1, 'com_outra_pessoa', '{\"lazer\": 9000}')", [quem.uid]);
    await meu("insert into ciclos (id, dono, valor_livre_centavos, inicio, dias) values ($1, $2, 240000, '2027-04-01T03:00:00Z', 30)", [ciclo, quem.uid]);
    for (const [j, valor] of [2400, 6000].entries()) {
      await meu("insert into lancamentos (id, ciclo_id, tipo, valor_centavos, categoria, descricao, data) values ($1, $2, 'gasto', $3, 'mercado', 'só meu', '2027-04-11T15:00:00Z')",
        [`4000000${i}-0000-4000-8000-00000000000${j}`, ciclo, valor]);
    }
  }
  const pessoal = async () => JSON.stringify({
    lancamentos: await admin('select * from lancamentos order by id'), ciclos: await admin('select * from ciclos order by id'), perfis: await admin('select * from perfis order by id'),
  });
  return { banco, admin, relogio, passarPara, pessoal };
}

async function aparelho({ banco, relogio }, quem) {
  const armazenamento = memoria(), conta = contaDoBanco(banco, quem), rede = apiDoBanco(banco, quem);
  const chamar = rede.chamar; // `now()` no banco é o relógio de verdade; o do teste, não
  rede.chamar = async (...x) => { const r = await chamar(...x); return r?.agora ? { ...r, agora: new Date(relogio.agora).toISOString() } : r; };
  const sinc = criarSincronizador({ api: conta, armazenamento, uid: quem.uid });
  await sinc.abrir();
  let estado = JSON.parse(armazenamento.getItem(`hd_estado_${quem.uid}`));
  const mostrar = novo => { estado = sinc.registrarMudanca(novo); };
  mostrar(estado);
  const sincronizar = async () => { const r = await sinc.sincronizarAgora(); if (r.estado && sinc.podeSubstituir(estado)) mostrar(r.estado); return r.erro; };
  const casa = criarCasaSync({ api: rede, armazenamento, uid: quem.uid, relogio: () => relogio.agora, ouvirAbas: () => () => {} });
  const lancador = criarLancador({ casa, uid: quem.uid, meu: criarLadoDoMeu({ sinc, ler: () => estado, mostrar, sincronizar, aplicarEdicao }) });
  const ap = {
    quem, casa, rede, lancador,
    meus: () => JSON.stringify(estado),
    retrato: () => { const { retrato, pendentes } = casa.situacao(); return retratoComFila(retrato, pendentes); },
    mes: inicio => ap.retrato().meses.find(m => m.inicio === inicio),
    atualizar: async () => { await casa.sincronizar(); await sincronizar(); },
    naRede(sim) { conta.foraDoAr = rede.foraDoAr = !sim; },
    ver(inicio) {
      const r = ap.retrato();
      return visaoDoMesDaCasa({ mes: ap.mes(inicio), membros: r.membros, eu: quem.uid, hoje: casa.hoje(), listas: r, transferencias: r.transferencias });
    },
    achar: (inicio, descricao) => ap.retrato().lancamentos.find(l => l.mes_id === ap.mes(inicio).id && l.descricao === descricao),
    conta: (inicio, descricao) => ap.retrato().ocorrencias.find(o => o.mes_id === ap.mes(inicio).id && o.descricao === descricao),
    async pedir(nome, args, situacao) {
      const r = await casa.executar(nome, args);
      assert.equal(r.situacao, situacao, `${nome}: ${JSON.stringify(r)}`);
      return r;
    },
    async lancar(valor, descricao, resto = {}) {
      const r = await lancador.salvar(resto.pedido ?? {}, { valor, categoria: 'mercado', descricao, dia: relogio.dia, pagoPor: quem.uid, area: 'casa', ...resto });
      assert.equal(r.fim, 'feito', JSON.stringify(r));
    },
    // Fecha com o que esta tela mostra, como o botão faz.
    fechar(inicio, situacao) {
      const m = ap.mes(inicio), { conta: c } = ap.ver(inicio);
      return ap.pedir('casa_fechar', { p_mes: m.id, p_versao: m.versao, p_pago_1: c.pago1, p_pago_2: c.pago2, p_escolha: null }, situacao);
    },
    async pagar(inicio, valor, situacao) {
      const m = ap.mes(inicio), p_id = novoId();
      await ap.pedir('casa_pagar', { p_mes: m.id, p_versao: m.versao, p_id, p_falta: ap.ver(inicio).falta, p_valor: valor }, situacao);
      return p_id;
    },
  };
  return ap;
}

test('três meses a dois: o app, o banco e o caderno dizem o mesmo, e o Pessoal não muda', async () => {
  const mundo = await comecar();
  const { admin, passarPara } = mundo;
  const noComeco = await mundo.pessoal();
  const a = await aparelho(mundo, A), b = await aparelho(mundo, B);
  await a.atualizar(); await b.atualizar();
  const meus = [a.meus(), b.meus()];

  async function pessoalIgual(onde) {
    assert.equal(await mundo.pessoal(), noComeco, `${onde}: a conta do Pessoal mudou`);
    assert.deepEqual([a.meus(), b.meus()], meus, `${onde}: o Pessoal do aparelho mudou`);
  }
  // `c`: o que o caderno diz do mês. `falta` positiva: A passa para B. `hoje`: "Hoje ainda dá" (ou o que sobrou da meta).
  function naTela(onde, inicio, c, quem) {
    const v = quem.ver(inicio), letra = quem === a ? 'A' : 'B';
    assert.deepEqual({ a: v.conta.pago1, b: v.conta.pago2, total: v.conta.total, falta: v.falta, estado: v.mes.estado, ...('hoje' in c && { hoje: v.conta.hojeDa }), ...('separado' in c && { separado: v.conta.contas }) },
      { a: c.a, b: c.b, total: c.a + c.b, falta: c.falta, estado: c.estado ?? 'aberto', ...('hoje' in c && { hoje: c.hoje }), ...('separado' in c && { separado: c.separado }) }, `${onde}, no aparelho de ${letra}`);
  }
  async function conferir(onde, inicio, c, { quem = [a, b] } = {}) {
    for (const ap of quem) { await ap.atualizar(); assert.deepEqual(ap.casa.situacao().recusados, []); }
    const [noBanco] = await admin(`select m.estado, (select coalesce(sum(valor_centavos), 0)::int from casa_lancamentos where mes_id = m.id and pago_por = $2) a,
      (select coalesce(sum(valor_centavos), 0)::int from casa_lancamentos where mes_id = m.id and pago_por = $3) b,
      (select coalesce(sum(case when de = $2 then valor_centavos else -valor_centavos end), 0)::int from casa_transferencias where mes_id = m.id) passou
      from casa_meses m where m.inicio = $1`, [inicio, A.uid, B.uid]);
    assert.deepEqual(noBanco, { estado: c.estado ?? 'aberto', a: c.a, b: c.b, passou: c.passou ?? 0 }, `${onde}, no banco`);
    for (const ap of quem) naTela(onde, inicio, c, ap);
    await pessoalIgual(onde);
  }
  const porCategoria = async inicio => Object.fromEntries((await admin(`select l.categoria c, sum(l.valor_centavos)::int v from casa_lancamentos l join casa_meses m on m.id = l.mes_id
    where m.inicio = $1 group by 1`, [inicio])).map(({ c, v }) => [c, v]));
  const planejadoDe = async inicio => (await admin('select planejado_categorias p from casa_meses where inicio = $1', [inicio]))[0].p;

  // ─── Abril ────────────────────────────────────────────────────────────────
  await a.pedir('casa_criar', { p_id: CASA, p_nome: 'Ana', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: META }, 'criada');
  const { codigo } = await a.pedir('casa_convidar', { p_id: novoId(), p_atual: null }, 'criado');
  await b.pedir('casa_aceitar', { p_codigo: codigo, p_nome: 'Bruno', p_foto: null }, 'aceito');
  await admin("update casa_membros set entrou_em = '2027-04-12T12:00:00Z'"); // entraram no dia do teste, não no de verdade
  // 6.000,00 em 30 dias são 200,00 por dia; até o dia 12, 2.400,00
  await conferir('a Casa vazia', ABRIL, { a: 0, b: 0, falta: 0, hoje: 240000, separado: 0 });

  await a.pedir('casa_planejar', { p_planejado: { mercado: 80000 }, p_grupos: {} }, 'salvo');
  const contas = { aluguel: novoId(), internet: novoId(), luz: novoId(), geladeira: novoId() };
  const criar = (ap, id, p_dados) => ap.pedir('casa_conta_criar', { p_casa: CASA, p_id: id, p_dados: { primeira_competencia: '2027-04', ...p_dados } }, 'criada');
  await criar(b, contas.aluguel, { descricao: 'Aluguel', categoria: 'aluguel', dia: 5, quem_paga: B.uid, valor_centavos: 200000 });
  await criar(a, contas.internet, { descricao: 'Internet', categoria: 'internet', dia: 20, quem_paga: A.uid, valor_centavos: 10000 });
  await criar(a, contas.luz, { descricao: 'Luz', categoria: 'luz', dia: 15, quem_paga: A.uid, valor_centavos: 18000, variavel: true });
  await criar(b, contas.geladeira, { descricao: 'Geladeira', categoria: 'outros', dia: 10, quem_paga: B.uid, total_centavos: 100000, parcelas: 3 });
  // Separado: 200000 + 10000 + 18000 = 228000. Livre: 372000, ou 12400 por dia; até o dia 12, 148800.
  // Já entraram o aluguel (dia 5) e a 1ª parcela (dia 10), de 33334, que conta como compra.
  await conferir('contas criadas', ABRIL, { a: 0, b: 233334, falta: 116667, hoje: 148800 - 33334, separado: 228000 });

  await a.lancar(62000, 'compra do mês');
  await b.lancar(24000, 'feira');
  await a.lancar(4801, 'pizza', { pagoPor: OS_DOIS, categoria: 'comer_fora' }); // 2401 e 2400
  // B − A = 259734 − 64401 = 195333; a metade é 97666,5, e o meio centavo fica com quem transfere
  await conferir('compras do dia 12', ABRIL, { a: 64401, b: 259734, falta: 97666, hoje: 148800 - 33334 - 62000 - 24000 - 4801 });

  await passarPara('2027-04-15');
  await a.atualizar();
  await a.lancar(21050, 'Luz', { pedido: { preenchendo: a.conta(ABRIL, 'Luz') }, categoria: 'luz' });
  // A luz veio 3050 acima do previsto: separado 231050, livre 368950. 368950 × 15 ÷ 30 = 184475; compras: 124135
  await conferir('a luz veio mais cara', ABRIL, { a: 85451, b: 259734, falta: 87141, hoje: 184475 - 124135 });

  await passarPara('2027-04-20');
  // 368950 × 20 ÷ 30 = 245966,7
  await conferir('a internet entra sozinha', ABRIL, { a: 95451, b: 259734, falta: 82141, hoje: 245967 - 124135 });

  // Uma pessoa corrige o que a outra lançou, e um lançamento errado sai.
  const editar = async (ap, l, valor) => assert.equal((await ap.lancador.salvar({ item: itemDaCasa(l) }, { valor, categoria: l.categoria, descricao: l.descricao, dia: l.dia, pagoPor: l.pago_por, area: 'casa' })).fim, 'feito');
  await editar(a, a.achar(ABRIL, 'feira'), 25266);
  await b.lancar(5000, 'engano');
  await b.atualizar();
  assert.equal((await b.lancador.apagar({ item: itemDaCasa(b.achar(ABRIL, 'engano')) })).fim, 'feito');
  await b.lancar(124000, 'conserto', { categoria: 'manutencao' });
  // A resposta se perde depois de o banco gravar: o mesmo lançamento vai de novo, e entra uma vez.
  let perder = 1;
  a.rede.falha = nome => (nome === 'casa_lancar' && perder-- > 0 ? 'resposta' : null);
  await a.lancar(105549, 'dentista', { categoria: 'saude' });
  await a.atualizar();
  a.rede.falha = null;
  // Compras: 33334 + 62000 + 25266 + 4801 + 124000 + 105549 = 354950
  await conferir('abril como no desenho', ABRIL, { a: 201000, b: 385000, falta: 92000, hoje: 245967 - 354950 });
  await a.fechar(ABRIL, 'cedo');

  // ─── A virada, com B sem internet ─────────────────────────────────────────
  await passarPara('2027-04-30');
  await conferir('último dia', ABRIL, { a: 201000, b: 385000, falta: 92000, hoje: 368950 - 354950 });
  b.naRede(false);
  await b.lancar(10000, 'feira do dia 30');
  await passarPara('2027-05-01');
  await b.lancar(7000, 'padaria', { categoria: 'comer_fora' });
  await b.atualizar();
  naTela('sem internet, abril', ABRIL, { a: 201000, b: 395000, falta: 97000 }, b);
  // O mês novo ainda sem as contas: 600000 ÷ 31 = 19354,8
  naTela('sem internet, maio', MAIO, { a: 0, b: 7000, falta: 3500, hoje: 19355 - 7000, separado: 0 }, b);

  await a.atualizar();
  assert.equal((await a.fechar(ABRIL, 'fechado')).falta, 92000);
  await conferir('abril fechado', ABRIL, { a: 201000, b: 385000, falta: 92000, estado: 'fechado' }, { quem: [a] });
  assert.deepEqual(await planejadoDe(ABRIL), { mercado: 80000 });
  await a.pagar(ABRIL, 92000, 'pago');
  await conferir('abril pago', ABRIL, { a: 201000, b: 385000, passou: 92000, falta: 0, estado: 'pago' }, { quem: [a] });
  await a.pedir('casa_planejar', { p_planejado: { mercado: 90000 }, p_grupos: {} }, 'salvo');

  // B volta: o que é de maio entra, e o de abril, já pago, espera alguém decidir.
  b.naRede(true);
  await b.atualizar(); await a.atualizar();
  for (const ap of [a, b]) assert.deepEqual(ap.retrato().resolver.map(r => [r.valor_centavos, r.pago_por]), [[10000, B.uid]]);
  await conferir('abril espera', ABRIL, { a: 201000, b: 385000, passou: 92000, falta: 0, estado: 'pago' });
  // Separado em maio: 200000 + 10000 + 21050 (a última luz) + 33333 (2ª parcela) = 264383. Livre: 335617 ÷ 31 = 10826,35
  await conferir('maio começa', MAIO, { a: 0, b: 7000, falta: 3500, hoje: 10826 - 7000, separado: 264383 });

  await b.pedir('casa_resolver_item', { p_id: b.retrato().resolver[0].id, p_acao: 'reabrir_e_lancar' }, 'lancado');
  // (395000 − 201000) ÷ 2 = 97000, e 92000 já passaram
  await conferir('abril reaberto', ABRIL, { a: 201000, b: 395000, passou: 92000, falta: 5000 });
  assert.equal(await planejadoDe(ABRIL), null);
  await b.fechar(ABRIL, 'fechado');
  await a.atualizar();
  await a.fechar(ABRIL, 'ja_fechado'); // as duas pessoas tocam em fechar
  await conferir('abril fechado de novo', ABRIL, { a: 201000, b: 395000, passou: 92000, falta: 5000, estado: 'fechado' });
  await a.pagar(ABRIL, 5000, 'pago');
  const abrilPronto = { a: 201000, b: 395000, passou: 97000, falta: 0, estado: 'pago' };
  await conferir('abril pronto', ABRIL, abrilPronto);
  assert.deepEqual(await porCategoria(ABRIL), { aluguel: 200000, internet: 10000, luz: 21050, outros: 33334, mercado: 97266, comer_fora: 4801, manutencao: 124000, saude: 105549 });
  assert.deepEqual(await planejadoDe(ABRIL), { mercado: 90000 }); // o plano do dia do fechamento que vale

  // ─── Maio ─────────────────────────────────────────────────────────────────
  await passarPara('2027-05-10');
  // Entraram o aluguel e a 2ª parcela: 200000 + 33333 + 7000. 335617 × 10 ÷ 31 = 108263,5
  await conferir('maio, dia 10', MAIO, { a: 0, b: 240333, falta: 120166, hoje: 108264 - 7000 });
  // O aluguel sobe deste mês em diante; abril, pago, fica como estava.
  const [aluguel] = [b.conta(MAIO, 'Aluguel')], modelo = b.retrato().contas.find(c => c.id === contas.aluguel);
  await b.pedir('casa_conta_mudar', { p_ocorrencia: aluguel.id, p_versao: aluguel.versao, p_versao_conta: modelo.versao, p_alcance: 'proximos', p_dados: { valor_centavos: 210000 } }, 'salvo');
  // Separado: 264383 + 10000. Livre: 325617 × 10 ÷ 31 = 105037,7
  await conferir('aluguel novo', MAIO, { a: 0, b: 250333, falta: 125166, hoje: 105038 - 7000, separado: 274383 });
  await conferir('aluguel novo não muda abril', ABRIL, abrilPronto);

  await passarPara('2027-05-15');
  await a.atualizar();
  await a.lancar(19900, 'Luz', { pedido: { preenchendo: a.conta(MAIO, 'Luz') }, categoria: 'luz' });
  // A luz veio 1150 abaixo: separado 273233, livre 326767. 326767 × 15 ÷ 31 = 158113,1
  await conferir('a luz veio mais barata', MAIO, { a: 19900, b: 250333, falta: 115216, hoje: 158113 - 7000 });

  await passarPara('2027-05-18');
  await a.atualizar();
  const internet = a.conta(MAIO, 'Internet');
  await a.pedir('casa_conta_encerrar', { p_ocorrencia: internet.id, p_versao: internet.versao, p_versao_conta: null, p_alcance: 'este' }, 'salvo');
  await a.lancar(150001, 'compra grande');
  // Sem os 10000 da internet: separado 263233, livre 336767. 336767 × 18 ÷ 31 = 195542,1. Falta: 80432 ÷ 2
  await conferir('sem internet em maio', MAIO, { a: 169901, b: 250333, falta: 40216, hoje: 195542 - 7000 - 150001, separado: 263233 });
  assert.deepEqual(await porCategoria(MAIO), { aluguel: 210000, luz: 19900, outros: 33333, mercado: 150001, comer_fora: 7000 });

  await passarPara('2027-06-01');
  const fimDeMaio = { a: 169901, b: 250333, estado: 'fechado' };
  await a.atualizar(); await b.atualizar();
  await a.fechar(MAIO, 'fechado');
  await conferir('maio fechado', MAIO, { ...fimDeMaio, falta: 40216 });
  await a.pagar(MAIO, 30000, 'registrado');
  await conferir('pagou uma parte', MAIO, { ...fimDeMaio, passou: 30000, falta: 10216 });
  const aMais = await a.pagar(MAIO, 12000, 'registrado');
  await conferir('pagou a mais: a diferença é de B para A', MAIO, { ...fimDeMaio, passou: 42000, falta: -1784 });
  await b.pedir('casa_desfazer_pagamento', { p_mes: b.mes(MAIO).id, p_versao: b.mes(MAIO).versao, p_pagamento: aMais }, 'desfeito');
  await conferir('um pagamento não aconteceu', MAIO, { ...fimDeMaio, passou: 30000, falta: 10216 });
  await b.pedir('casa_reabrir', { p_mes: b.mes(MAIO).id, p_versao: b.mes(MAIO).versao }, 'reaberto');
  await editar(b, b.achar(MAIO, 'padaria'), 7003);
  // (250336 − 169901) ÷ 2 = 40217,5, e 30000 já passaram
  await conferir('maio reaberto', MAIO, { a: 169901, b: 250336, passou: 30000, falta: 10217 });
  await b.fechar(MAIO, 'fechado');
  await a.atualizar();
  await a.pagar(MAIO, 10217, 'pago');
  const maioPronto = { a: 169901, b: 250336, passou: 40217, falta: 0, estado: 'pago' };
  await conferir('maio pronto', MAIO, maioPronto);

  // ─── Junho ────────────────────────────────────────────────────────────────
  // Separado: 210000 + 10000 + 19900 + 33333 (3ª e última) = 273233. Livre: 326767 ÷ 30 = 10892,2
  await conferir('junho começa', JUNHO, { a: 0, b: 0, falta: 0, hoje: 10892, separado: 273233 });
  await passarPara('2027-06-02');
  await a.pedir('casa_ajustar', { p_mudancas: { meta_centavos: 700000 }, p_versao: a.retrato().casa.versao }, 'salvo');
  // 426767 × 2 ÷ 30 = 28451,1
  await conferir('meta nova', JUNHO, { a: 0, b: 0, falta: 0, hoje: 28451 });
  assert.deepEqual((await admin('select meta_centavos m from casa_meses order by inicio')).map(l => l.m), [META, META, 700000]);

  await passarPara('2027-06-05');
  await a.atualizar();
  const deJunho = a.conta(JUNHO, 'Aluguel');
  await a.pedir('casa_conta_mudar', { p_ocorrencia: deJunho.id, p_versao: deJunho.versao, p_versao_conta: null, p_alcance: 'este', p_dados: { quem_paga: A.uid } }, 'salvo');
  // 426767 × 5 ÷ 30 = 71127,8
  await conferir('só em junho, A paga o aluguel', JUNHO, { a: 210000, b: 0, falta: -105000, hoje: 71128 });

  await passarPara('2027-06-16');
  await b.atualizar();
  await b.lancar(20100, 'Luz', { pedido: { preenchendo: b.conta(JUNHO, 'Luz') }, categoria: 'luz' });
  // B: 33333 + 20100. (53433 − 210000) ÷ 2 = −78283,5. A luz, 200 acima: livre 426567 × 16 ÷ 30 = 227502,4
  await conferir('junho, dia 16', JUNHO, { a: 210000, b: 53433, falta: -78283, hoje: 227502 });

  await passarPara('2027-06-20');
  await b.atualizar(); // a internet entra, paga por A
  await a.atualizar();
  a.naRede(false);
  await a.lancar(50000, 'compra sem sinal');
  await conferir('B ainda não vê', JUNHO, { a: 220000, b: 53433, falta: -83283 }, { quem: [b] });
  naTela('A já vê', JUNHO, { a: 270000, b: 53433, falta: -108283 }, a);
  a.naRede(true);
  // 426567 × 20 ÷ 30 = 284378
  await conferir('a compra chega', JUNHO, { a: 270000, b: 53433, falta: -108283, hoje: 284378 - 50000 });

  await passarPara('2027-07-01');
  await a.atualizar(); await b.atualizar();
  await b.fechar(JUNHO, 'fechado');
  await b.pagar(JUNHO, 108283, 'pago');
  await conferir('junho pronto', JUNHO, { a: 270000, b: 53433, passou: -108283, falta: 0, estado: 'pago' });

  // ─── O que ficou ──────────────────────────────────────────────────────────
  await conferir('abril no fim', ABRIL, abrilPronto);
  await conferir('maio no fim', MAIO, maioPronto);
  // Julho: sem parcela, e o aluguel volta a ser de B. Separado: 210000 + 10000 + 20100
  await conferir('julho começa', JULHO, { a: 0, b: 0, falta: 0, hoje: Math.round(459900 / 31), separado: 240100 });
  assert.deepEqual(a.retrato().ocorrencias.filter(o => o.mes_id === a.mes(JULHO).id).map(o => [o.descricao, o.previsto_centavos, o.quem_paga]).sort(),
    [['Aluguel', 210000, B.uid], ['Internet', 10000, A.uid], ['Luz', 20100, A.uid]]);
  assert.deepEqual((await admin("select o.parcela p, l.valor_centavos v from casa_ocorrencias o join casa_lancamentos l on l.ocorrencia_id = o.id where o.conta_id = $1 order by 1", [contas.geladeira])).map(x => [x.p, x.v]),
    [[1, 33334], [2, 33333], [3, 33333]]);
  // No fim das contas, cada pessoa bancou metade de cada mês, a menos do centavo ímpar:
  // A: 201000 + 169901 + 270000 pagos, mais 97000 + 40217 passados, menos 108283 recebidos = 669835
  // B: 395000 + 250336 + 53433 pagos, menos 137217 recebidos, mais 108283 passados = 669835
  const [fim] = await admin(`select (select sum(valor_centavos)::int from casa_lancamentos where pago_por = $1) + (select sum(case when de = $1 then valor_centavos else -valor_centavos end)::int from casa_transferencias) a,
    (select sum(valor_centavos)::int from casa_lancamentos where pago_por = $2) + (select sum(case when de = $2 then valor_centavos else -valor_centavos end)::int from casa_transferencias) b`, [A.uid, B.uid]);
  assert.deepEqual(fim, { a: 669835, b: 669835 });

  // ─── Julho, com duas compras parceladas ───────────────────────────────────
  // O sofá é combinado no dia 1º para entrar no dia 3: 60000 separados o mês inteiro. 700000 − 240100 − 60000 = 399900, ou 12900 por dia
  await criar(a, novoId(), { descricao: 'Sofá', categoria: 'moradia', dia: 3, quem_paga: A.uid, total_centavos: 180000, parcelas: 3, primeira_competencia: '2027-07' });
  await conferir('o sofá combinado antes', JULHO, { a: 0, b: 0, falta: 0, hoje: 12900, separado: 300100 });
  await passarPara('2027-07-02');
  await conferir('a véspera do sofá', JULHO, { a: 0, b: 0, falta: 0, hoje: 25800, separado: 300100 });
  await passarPara('2027-07-03');
  await conferir('o sofá entra, e o dia só ganha a cota', JULHO, { a: 60000, b: 0, falta: -30000, hoje: 38700, separado: 300100 });
  await passarPara('2027-07-04');
  // O fogão é comprado no próprio dia 4: 10000 são compra de hoje, e nada a mais fica separado
  await criar(b, novoId(), { descricao: 'Fogão', categoria: 'moradia', dia: 4, quem_paga: B.uid, total_centavos: 30000, parcelas: 3, primeira_competencia: '2027-07' });
  await conferir('o fogão comprado no dia', JULHO, { a: 60000, b: 10000, falta: -25000, hoje: 51600 - 10000, separado: 300100 });
  assert.deepEqual([a, b].map(ap => ap.ver(JULHO).conta.comprasHoje), [10000, 10000]);
  for (const ap of [a, b]) assert.deepEqual([ap.casa.situacao().pendentes, ap.retrato().resolver], [[], []]);
  await pessoalIgual('no fim');
});
