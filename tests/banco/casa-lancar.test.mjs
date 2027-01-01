// Lançar, editar e mudar de área, com duas pessoas e três aparelhos contra o banco de verdade: o gasto nunca está nos dois
// lugares, nunca some, o do Meu nunca chega à outra pessoa, e uma resposta perdida nunca cria outro registro.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { abasDe, apiDoBanco, contaDoBanco, memoria, pessoa } from '../apoio-casa.mjs';
import { criarBanco } from './pg.mjs';
import { criarLadoDoMeu, criarLancador, itemDaCasa, itemMeu, OS_DOIS, semOItem } from '../../src/casa/lancar.js';
import { criarCasaSync } from '../../src/dados/casaSync.js';
import { criarSincronizador } from '../../src/dados/sessaoSync.js';
import { diaDeBrasilia } from '../../src/dados/regrasCasa.js';

const { carregar } = createRequire(import.meta.url)('../extrair.js');
const { aplicarEdicao } = carregar(['aplicarEdicao', 'dataEditadaISO', 'dataLancamentoISO', 'fmtDateKey']);

const [A, B] = ['a', 'b'].map(pessoa);
const AGORA = Date.parse('2027-04-12T15:00:00Z');
const CASA = '10000000-0000-4000-8000-00000000000a';
const ciclo = quem => quem.uid.replace(/^0/, '3');
const novoId = (n => () => `40000000-0000-4000-8000-${String(++n).padStart(12, '0')}`)(0);

let banco;
const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
beforeEach(async () => {
  banco = await criarBanco();
  await banco.admin("create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '2027-04-12' $$");
  for (const quem of [A, B]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2) on conflict do nothing', [quem.uid, quem.email]);
    await banco.admin('insert into privado.emails_autorizados values ($1) on conflict do nothing', [quem.email]);
    await banco.como(quem.uid, quem.email, 'insert into perfis (id) values ($1) on conflict do nothing', [quem.uid]);
    await banco.como(quem.uid, quem.email, `insert into ciclos (id, dono, valor_livre_centavos, inicio, dias) values ($1, $2, 300000, '2027-04-01T03:00:00Z', 30)`, [ciclo(quem), quem.uid]);
  }
  await apiDoBanco(banco, A).chamar('casa_criar', { p_id: CASA, p_nome: 'Pessoa Um', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null });
  await banco.admin('insert into casa_membros (casa_id, pessoa, posicao, nome) values ($1, $2, 2, $3)', [CASA, B.uid, 'Outra Pessoa']);
  await banco.admin("update casa_meses set inicio = '2027-04-01', fim = '2027-04-30'");
});

// O que o App faz com as duas sincronizações, sem a tela.
async function aparelho(quem, arm = memoria()) {
  const aba = abasDe(arm)();
  const conta = contaDoBanco(banco, quem), rede = apiDoBanco(banco, quem);
  const chamar = rede.chamar; // o relógio do banco é o de verdade; o dos testes, não
  rede.chamar = async (...x) => { const r = await chamar(...x); return r?.agora ? { ...r, agora: new Date(AGORA).toISOString() } : r; };
  const sinc = criarSincronizador({ api: conta, armazenamento: aba.armazenamento, uid: quem.uid });
  await sinc.abrir();
  let estado = JSON.parse(arm.getItem(`hd_estado_${quem.uid}`));
  const mostrar = novo => { estado = sinc.registrarMudanca(novo); };
  mostrar(estado);
  sinc.assinar(() => {});
  async function sincronizar() {
    const { estado: novo, erro } = await sinc.sincronizarAgora();
    if (novo && sinc.podeSubstituir(estado)) mostrar(novo);
    return erro;
  }
  const casa = criarCasaSync({ api: rede, armazenamento: aba.armazenamento, uid: quem.uid, relogio: () => AGORA, ouvirAbas: aba.ouvirAbas });
  await casa.sincronizar();
  const lancador = criarLancador({ casa, uid: quem.uid, meu: criarLadoDoMeu({ sinc, ler: () => estado, mostrar, sincronizar, aplicarEdicao }) });
  const ap = {
    quem, casa, sinc, conta, rede, lancador, sincronizar,
    get estado() { return estado; },
    ids: () => estado.transacoes.map(t => t.id).sort(),
    limpar() { for (const id of lancador.jaSaoDaCasa(estado)) mostrar(sinc.mudarSemEnviar(estado, semOItem(id)) ?? semOItem(id)(estado)); },
    async acalmar() { await casa.sincronizar(); ap.limpar(); await sincronizar(); await sincronizar(); },
    lancarNoMeu(c) { const id = novoId(); const novo = { ...estado, transacoes: [{ id, tipo: 'gasto', valor: c.valor / 100, categoria: c.categoria, descricao: c.descricao, data: new Date(AGORA).toISOString() }, ...estado.transacoes] }; sinc.guardar(novo); mostrar(novo); return id; },
    apagarNoMeu(id) { const novo = semOItem(id)(estado); sinc.guardar(novo); mostrar(novo); },
    casaTem: id => casa.situacao().retrato.lancamentos.find(l => l.id === id),
    falhar(qual) { conta.falha = rede.falha = qual; },
    naRede(sim) { conta.foraDoAr = rede.foraDoAr = !sim; },
  };
  return ap;
}
const campos = (resto = {}) => ({ valor: 4800, categoria: 'mercado', descricao: 'feira', dia: '2027-04-12', pagoPor: A.uid, area: 'casa', ...resto });
const noBanco = async () => ({ meus: await admin('select * from lancamentos order by id'), casa: await admin('select * from casa_lancamentos order by id') });
const limpo = t => t.replaceAll('\u00a0', ' ');
const perder = (nome, como, vezes = 1) => n => (n === nome && vezes-- > 0 ? como : null);

test('lançar na Casa não toca no Pessoal; "Os dois" vira dois lançamentos que somam o valor', async () => {
  const a = await aparelho(A);
  const antes = JSON.stringify(a.estado);
  const r = await a.lancador.salvar({}, campos({ valor: 4801, pagoPor: OS_DOIS }));
  assert.equal(limpo(r.texto), '✅ Gasto de R$ 48,01 lançado na Casa');
  await a.acalmar();
  const { meus, casa } = await noBanco();
  assert.deepEqual(casa.map(l => [l.pago_por, l.valor_centavos]).sort(), [[A.uid, 2401], [B.uid, 2400]]);
  assert.equal(meus.length, 0);
  assert.equal(JSON.stringify(a.estado), antes);
});

test('um toque duplo grava uma vez, e um formulário que já gravou não grava de novo', async () => {
  const a = await aparelho(A), pedido = {};
  const [um, dois] = await Promise.all([a.lancador.salvar(pedido, campos()), a.lancador.salvar(pedido, campos())]);
  assert.deepEqual([um.fim, dois], ['feito', null]);
  assert.equal(await a.lancador.salvar(pedido, campos()), null);
  await a.acalmar();
  assert.equal((await noBanco()).casa.length, 1);
});

test('gasto repetido: pergunta antes, e cada saída grava no máximo uma vez', async () => {
  const a = await aparelho(A), b = await aparelho(B);
  await b.lancador.salvar({}, campos({ pagoPor: B.uid }));
  await b.acalmar();
  await a.acalmar();
  const pedido = {};
  const r = await a.lancador.salvar(pedido, campos());
  assert.deepEqual([r.fim, r.achado.tipo, r.aviso.principal], ['repetido', 'igual', 'Não lançar de novo']);
  assert.equal((await noBanco()).casa.length, 1);
  assert.equal((await a.lancador.salvar(pedido, campos(), { ...r.escolha, repetido: 'lancar' })).fim, 'feito');
  await a.acalmar();
  assert.equal((await noBanco()).casa.length, 2);
});

test('do Meu para a Casa: sem envio não muda; pergunta; e o texto antigo nunca chega lá', async () => {
  const a = await aparelho(A), b = await aparelho(B);
  const id = a.lancarNoMeu({ valor: 1000, categoria: 'lazer', descricao: 'segredo' });
  await a.acalmar();
  const pedido = { item: itemMeu(a.estado.transacoes[0]) };
  const c = campos({ valor: 1200, descricao: 'cinema', pagoPor: B.uid });
  const pergunta = await a.lancador.salvar(pedido, c);
  assert.deepEqual([pergunta.fim, pergunta.texto, pergunta.sim], ['perguntar', 'Outra vai ver este gasto.', 'Mudar para Casa']);
  a.naRede(false);
  assert.equal((await a.lancador.salvar(pedido, c, pergunta.escolha)).fim, 'nao');
  assert.deepEqual(a.ids(), [id]);
  a.naRede(true);
  const vistos = [];
  a.falhar(nome => { vistos.push(nome); return null; });
  assert.equal((await a.lancador.salvar(pedido, c, pergunta.escolha)).texto, '✅ O gasto agora é da Casa');
  assert.ok(vistos.indexOf('atualizar') < vistos.indexOf('casa_mover_para_casa'), 'a edição vai antes');
  assert.deepEqual(a.ids(), []);
  await b.acalmar();
  const l = b.casaTem(id);
  assert.deepEqual([l.descricao, l.valor_centavos, l.pago_por], ['cinema', 1200, B.uid]);
  await a.acalmar();
  assert.deepEqual(a.ids(), []);
  assert.equal(a.sinc.situacao().pendentes, 0);
  assert.equal(a.sinc.novosAvisos(), null);
});

test('da Casa para o Meu: só quem pagou, pergunta, e o gasto volta ao ciclo', async () => {
  const a = await aparelho(A), b = await aparelho(B);
  await a.lancador.salvar({}, campos());
  await a.acalmar(); await b.acalmar();
  const l = b.casa.situacao().retrato.lancamentos[0];
  assert.match((await b.lancador.salvar({ item: itemDaCasa(l) }, campos({ area: 'meu' }))).texto, /Só quem pagou/);
  const pedido = { item: itemDaCasa(a.casaTem(l.id)) }, c = campos({ area: 'meu', descricao: 'só minha' });
  const pergunta = await a.lancador.salvar(pedido, c);
  assert.equal(pergunta.texto, 'Ele some para Outra.');
  a.falhar(perder('casa_mover_para_meu', 'resposta'));
  assert.equal((await a.lancador.salvar(pedido, c, pergunta.escolha)).fim, 'nao');
  assert.equal((await a.lancador.salvar(pedido, { ...c, descricao: 'outra coisa' }, {})).texto, '✅ O gasto agora é só seu');
  await a.acalmar(); await b.acalmar();
  const { meus, casa } = await noBanco();
  assert.deepEqual([meus.map(m => [m.id, m.descricao]), casa], [[[l.id, 'outra coisa']], []]);
  assert.deepEqual(a.ids(), [l.id]);
  assert.ok(!JSON.stringify(b.casa.situacao()).includes('outra coisa'));
});

test('edição sem resposta: o próximo toque corrige o mesmo, sem dizer que outra pessoa mudou; a mudança da outra pessoa pergunta', async () => {
  const a = await aparelho(A), b = await aparelho(B);
  await a.lancador.salvar({}, campos());
  await a.acalmar(); await b.acalmar();
  const l = a.casa.situacao().retrato.lancamentos[0], pedido = { item: itemDaCasa(l) };
  a.falhar(perder('casa_editar', 'resposta', 2));
  assert.match((await a.lancador.salvar(pedido, campos({ valor: 5000 }))).texto, /continua aqui/);
  assert.equal((await a.lancador.salvar(pedido, campos({ valor: 5100 }))).fim, 'nao');
  assert.equal((await a.lancador.salvar(pedido, campos({ valor: 5200 }))).fim, 'feito');
  await b.lancador.salvar({ item: itemDaCasa((await b.acalmar(), b.casaTem(l.id))) }, campos({ valor: 9000 }));
  const outro = { item: itemDaCasa(l) };
  const r = await a.lancador.salvar(outro, campos({ valor: 5300 }));
  assert.equal(limpo(r.texto), 'Outra mudou este lançamento para R$ 90,00. Salvar o seu assim mesmo?');
  assert.equal((await a.lancador.salvar(outro, campos({ valor: 5300 }), r.escolha)).fim, 'feito');
  const { casa } = await noBanco();
  assert.deepEqual(casa.map(x => x.valor_centavos), [5300]);
});

test('preencher a conta: a resposta se perde, e o que foi digitado depois corrige a mesma conta', async () => {
  const a = await aparelho(A);
  await a.rede.chamar('casa_conta_criar', { p_casa: CASA, p_id: novoId(), p_dados: { descricao: 'Luz', categoria: 'luz', valor_centavos: 20000, variavel: true, dia: 20, quem_paga: A.uid, primeira_competencia: '2027-04' } });
  await a.acalmar();
  const conta = a.casa.situacao().retrato.ocorrencias[0];
  if (!conta) return assert.fail('a conta do teste não foi criada');
  const pedido = {}, c = campos({ categoria: 'luz', descricao: '', valor: 18000 });
  const r = await a.lancador.salvar(pedido, c);
  assert.equal(r.achado.tipo, 'preencher');
  a.falhar(perder('casa_preencher', 'resposta'));
  assert.equal((await a.lancador.salvar(pedido, c, { ...r.escolha, repetido: 'preencher' })).fim, 'nao');
  assert.equal((await a.lancador.salvar(pedido, { ...c, valor: 18100 })).fim, 'feito');
  await a.acalmar();
  let { casa } = await noBanco();
  assert.deepEqual(casa.map(l => [l.ocorrencia_id, l.valor_centavos]), [[conta.id, 18100]]);
  // Apagar não volta: a conta espera o valor de novo.
  assert.deepEqual(await a.lancador.apagar({ item: itemDaCasa(a.casaTem(casa[0].id)) }), { fim: 'feito', texto: 'Lançamento apagado' });
  ({ casa } = await noBanco());
  assert.deepEqual(casa, []);
});

test('mês fechado: nada é gravado antes da escolha; reabrir sem resposta e tocar de novo lança uma vez', async () => {
  const a = await aparelho(A);
  await banco.admin("insert into casa_meses (id, casa_id, inicio, fim, estado, pessoa_1, pessoa_2, pago_1_centavos, pago_2_centavos, fechado_por, fechado_em) values ($1, $2, '2027-03-01', '2027-03-31', 'fechado', $3, $4, 1000, 0, $3, now())", [novoId(), CASA, A.uid, B.uid]);
  await banco.admin('update casa_sinais set versao = versao + 1');
  await a.acalmar();
  const pedido = {}, c = campos({ dia: '2027-03-20' });
  const r = await a.lancador.salvar(pedido, c);
  assert.deepEqual([r.fim, r.aviso.titulo, r.aviso.principal], ['fechado', 'Março já foi fechado', 'Reabrir março e lançar']);
  assert.equal((await noBanco()).casa.length, 0);
  a.falhar(perder('casa_reabrir', 'resposta'));
  assert.equal((await a.lancador.salvar(pedido, c, r.escolha)).fim, 'nao');
  await a.casa.sincronizar();
  assert.equal((await a.lancador.salvar(pedido, c, r.escolha)).fim, 'feito');
  await a.acalmar();
  assert.deepEqual((await noBanco()).casa.map(l => diaDeBrasilia(l.data)), ['2027-03-20']);
});

// ─── Ao acaso ───────────────────────────────────────────────────────────────
const sorteio = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const SEMENTES = Array.from({ length: Number(process.env.SEMENTES) || 6 }, (_, i) => i + 1);
for (const semente of SEMENTES) test(`sequências ao acaso, duas pessoas e três aparelhos (${semente})`, async () => {
  const r = sorteio(semente * 7919), um = lista => lista[Math.floor(r() * lista.length)], n = (a, b) => a + Math.floor(r() * (b - a + 1));
  const aps = [await aparelho(A), await aparelho(A), await aparelho(B)];
  let conta = 0;
  const proibidos = new Map(); // textos que só o dono pode ver
  async function conferir(onde) {
    const { meus, casa } = await noBanco();
    const daCasa = new Set(casa.map(l => l.id));
    assert.deepEqual(meus.filter(m => daCasa.has(m.id)), [], `${onde}: nos dois lugares`);
    const visivel = JSON.stringify([casa, await admin('select * from casa_resolver')]);
    for (const texto of proibidos.keys()) assert.ok(!visivel.includes(`"${texto}"`), `${onde}: "${texto}" chegou à Casa`);
  }
  for (const ap of aps) for (const api of [ap.conta, ap.rede]) { const chamar = api.chamar; api.chamar = async (...x) => { try { return await chamar(...x); } finally { await conferir(x[0]); } }; for (const m of ['listar', 'salvar', 'inserir', 'atualizar', 'apagar', 'lerPerfil', 'salvarPerfil']) if (api[m]) api[m] = (...args) => api.chamar(m, { args }); }
  const ruim = () => { const p = r(); return p < 0.15 ? 'pedido' : p < 0.35 ? 'resposta' : null; };
  const esperado = new Map(); // id → { lado, dono, valor, descricao } do que terminou em 'feito'

  for (let passo = 0; passo < 14; passo++) {
    const ap = um(aps), eu = ap.quem;
    await ap.acalmar();
    const meus = ap.estado.transacoes, daCasa = ap.casa.situacao().retrato.lancamentos;
    const acao = um(['meu', 'casa', 'mover', 'mover', 'mover', 'editar', 'apagar']);
    const texto = () => `t${++conta}`;
    if (acao === 'meu') {
      const c = { valor: n(100, 9000), categoria: 'lazer', descricao: texto() };
      proibidos.set(c.descricao, eu);
      if (r() < 0.3) ap.naRede(false);
      const id = ap.lancarNoMeu(c);
      await ap.sincronizar(); ap.naRede(true);
      esperado.set(id, { lado: 'meu', dono: eu.uid, valor: c.valor, descricao: c.descricao });
    } else if (acao === 'casa') {
      const c = campos({ valor: n(100, 9000), descricao: texto(), pagoPor: um([A.uid, B.uid]) });
      ap.falhar(ruim);
      const resposta = await ap.lancador.salvar({}, c, { repetido: 'lancar' });
      assert.equal(resposta.fim, 'feito');
      ap.falhar(null);
      await ap.acalmar();
      const l = ap.casa.situacao().retrato.lancamentos.filter(x => x.descricao === c.descricao);
      assert.equal(l.length, 1);
      esperado.set(l[0].id, { lado: 'casa', valor: c.valor, descricao: c.descricao });
    } else {
      const deQuem = r() < 0.5 ? 'meu' : 'casa', lista = deQuem === 'meu' ? meus : daCasa;
      if (!lista.length) continue;
      const linha = um(lista), pedido = { item: deQuem === 'meu' ? itemMeu(linha) : itemDaCasa(linha) };
      if (acao === 'apagar' && deQuem === 'meu') { ap.apagarNoMeu(linha.id); await ap.sincronizar(); esperado.delete(linha.id); continue; }
      if (acao === 'apagar') {
        ap.falhar(ruim);
        let resposta = await ap.lancador.apagar(pedido);
        ap.falhar(null);
        for (let k = 0; resposta.fim !== 'feito' && k < 4; k++) resposta = await ap.lancador.apagar(pedido, resposta.escolha);
        assert.equal(resposta.fim, 'feito', resposta.texto);
        esperado.delete(linha.id);
        continue;
      }
      const podeMeu = deQuem === 'meu' || linha.pago_por === eu.uid;
      const area = acao === 'mover' ? (deQuem === 'meu' ? 'casa' : podeMeu ? 'meu' : 'casa') : deQuem;
      let c = campos({ valor: n(100, 9000), descricao: texto(), categoria: linha.categoria, pagoPor: deQuem === 'casa' && area === 'meu' ? eu.uid : um([A.uid, B.uid]), area });
      if (area === 'meu') proibidos.set(c.descricao, eu);
      if (area === 'casa' && deQuem === 'meu') proibidos.set(linha.descricao, eu);
      let resposta = {}, escolha = { confirmado: true };
      for (let toque = 0; toque < 12 && resposta.fim !== 'feito'; toque++) {
        ap.falhar(toque < 4 ? ruim : null);
        if (toque > 1 && toque < 5 && r() < 0.5) { c = { ...c, valor: n(100, 9000), descricao: texto() }; if (c.area === 'meu') proibidos.set(c.descricao, eu); }
        // outro aparelho da mesma pessoa se atualiza no meio
        if (r() < 0.3) { const outro = um(aps); if (outro !== ap) await outro.acalmar(); }
        if (r() < 0.3) { await ap.casa.sincronizar(); ap.limpar(); }
        resposta = await ap.lancador.salvar(pedido, c, escolha);
        escolha = { confirmado: true, ...resposta.escolha };
      }
      ap.falhar(null);
      assert.equal(resposta.fim, 'feito', `${acao} de ${deQuem} para ${area}: ${resposta.texto}`);
      esperado.set(linha.id, { lado: area, ...(area === 'meu' && { dono: eu.uid }), valor: c.valor, descricao: c.descricao });
      // O Pessoal já mostra o certo, sem esperar a rede
      assert.equal(ap.ids().includes(linha.id), area === 'meu');
      if (area === 'casa') { await ap.casa.sincronizar(); assert.ok(ap.casaTem(linha.id)); }
    }
  }
  for (const ap of aps) { ap.falhar(null); await ap.acalmar(); }
  for (const ap of aps) await ap.acalmar();
  const { meus, casa } = await noBanco();
  const achado = Object.fromEntries([
    ...meus.map(m => [m.id, { lado: 'meu', dono: m.dono, valor: m.valor_centavos, descricao: m.descricao }]),
    ...casa.map(l => [l.id, { lado: 'casa', valor: l.valor_centavos, descricao: l.descricao }])]);
  assert.deepEqual(achado, Object.fromEntries(esperado));
  for (const ap of aps) {
    assert.deepEqual(ap.ids(), meus.filter(m => m.dono === ap.quem.uid).map(m => m.id).sort(), 'o aparelho mostra o que a conta tem');
    assert.equal(ap.sinc.situacao().pendentes, 0);
    const copia = JSON.stringify(ap.casa.situacao());
    for (const [texto, dono] of proibidos) if (dono !== ap.quem) assert.ok(!copia.includes(`"${texto}"`));
  }
});
