// Duas pessoas, cada uma com dois aparelhos: nenhum centavo em dobro ou perdido, e nenhum texto do Pessoal na Casa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemDaCasa, itemMeu, OS_DOIS, semOsDaCasa } from '../../src/casa/lancar.js';
import { prepararRestauracao } from '../../src/dados/sincronizar.js';
import { A, abrirAba, B, campos, mundo, navegador, perder } from './apoio-aparelhos.mjs';

const MUDAR = { confirmado: true };
const descricoes = lista => lista.map(l => l.descricao).sort();
const limpo = t => t.replaceAll('\u00a0', ' ');

test('gasto enviado sem resposta, que outro aparelho levou para a Casa: o primeiro tira o gasto daqui e a fila segue', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), c = await abrirAba(m, A, navegador()), b = await abrirAba(m, B, navegador());
  for (const sumiuDaCasa of [false, true]) {
    a.falhar(n => (n === 'inserir' ? 'resposta' : null));
    const id = a.lancarNoMeu(campos({ descricao: 'x' }));
    a.lancarNoMeu(campos({ descricao: 'y' })); // no mesmo lote
    await a.sincronizar();
    await c.acalmar();
    assert.equal((await c.lancador.salvar({ item: itemMeu(c.noMeu(id)) }, campos({ descricao: 'x' }), MUDAR)).fim, 'feito');
    if (sumiuDaCasa) { await b.acalmar(); await b.lancador.apagar({ item: itemDaCasa(b.naCasa(id)) }); }
    a.falhar(null);
    a.lancarNoMeu(campos({ descricao: 'z' }));
    assert.ok(!await a.sincronizar());
    assert.equal(a.noMeu(id), undefined, 'não conta mais no "Disponível hoje"');
    assert.deepEqual([a.sinc.situacao().pendentes, a.sinc.novosAvisos()], [0, null]);
    await a.acalmar();
    const { meus, casa } = await m.noBanco();
    assert.deepEqual([meus.some(l => l.id === id), casa.some(l => l.id === id)], [false, !sumiuDaCasa]);
    assert.deepEqual(descricoes(a.estado.transacoes), descricoes(meus));
  }
});

test('o mesmo, com o download falhando depois: o gasto sai daqui na hora, com a edição presa dele, e o aviso diz da Casa', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), c = await abrirAba(m, A, navegador());
  a.falhar(n => (n === 'inserir' ? 'resposta' : null));
  const id = a.lancarNoMeu(campos({ descricao: 'x' }));
  await a.sincronizar();
  await a.lancador.salvar({ item: itemMeu(a.noMeu(id)) }, campos({ area: 'meu', descricao: 'editado' }));
  await c.acalmar();
  await c.lancador.salvar({ item: itemMeu(c.noMeu(id)) }, campos({ descricao: 'x' }), MUDAR);
  a.falhar(n => (n === 'listar' ? 'pedido' : null));
  assert.ok((await a.sincronizar()).semRede);
  assert.deepEqual([a.noMeu(id), a.sinc.situacao().pendentes], [undefined, 0]);
  assert.equal(a.sinc.novosAvisos(), '“editado” já tinha ido para a Casa em outro aparelho. A sua mudança não foi salva.');
  a.falhar(null);
  await a.acalmar();
  assert.deepEqual(a.estado.transacoes, []);
});

test('outra recusa por já existir continua como hoje, e sem resposta da Casa o gasto espera; sem casa, nenhum pedido a mais', async () => {
  const recusar = Object.assign(new Error('duplicado'), { code: '23505' });
  for (const casa of [true, false]) {
    const m = await mundo({ casa }), a = await abrirAba(m, A, navegador()), vistos = [];
    a.falhar(n => { vistos.push(n); return n === 'inserir' ? recusar : n === 'casa_quais' ? 'pedido' : null; });
    const id = a.lancarNoMeu(campos({ descricao: 'x' }));
    await a.sincronizar();
    assert.equal(vistos.includes('casa_quais'), casa);
    assert.deepEqual([Boolean(a.noMeu(id)), a.sinc.situacao().pendentes, Boolean(a.sinc.situacao().bloqueada)], [true, 1, !casa]);
    a.falhar(n => (n === 'inserir' ? recusar : null));
    await a.sincronizar();
    assert.deepEqual([Boolean(a.noMeu(id)), a.sinc.situacao().bloqueada?.linha.id, a.sinc.situacao().ultimoErro.code], [true, id, '23505']);
    // Uma edição de um gasto que outro aparelho apagou: o aviso de sempre
    a.falhar(null);
    await a.sincronizar();
    const c = await abrirAba(m, A, navegador());
    c.apagarNoMeu(id);
    await c.sincronizar();
    vistos.length = 0;
    a.falhar(n => { vistos.push(n); return null; });
    await a.lancador.salvar({ item: itemMeu(a.noMeu(id)) }, campos({ area: 'meu', descricao: 'editado' }));
    await a.sincronizar();
    assert.match(a.sinc.novosAvisos(), /já tinha sido apagado em outro aparelho/);
    assert.equal(vistos.includes('casa_quais'), casa);
  }
});

test('outro aparelho muda o texto no Meu no meio da mudança: a Casa nunca o mostra, a tela diz o novo e pergunta, e o "sim" leva o que está nela', async () => {
  const m = await mundo();
  let c, feito = false;
  const a = await abrirAba(m, A, navegador(), { antes: async (nome, quando) => {
    assert.ok(!JSON.stringify((await m.noBanco()).casa).includes('segredo'));
    if (nome !== 'atualizar' || quando !== 'depois' || feito || !c) return;
    feito = true;
    await c.sincronizar();
    await c.lancador.salvar({ item: itemMeu(c.estado.transacoes[0]) }, campos({ area: 'meu', descricao: 'segredo novo', valor: 9000 }));
    await c.sincronizar();
  } });
  const id = a.lancarNoMeu(campos({ descricao: 'um' }));
  await a.sincronizar();
  c = await abrirAba(m, A, navegador());
  const pedido = { item: itemMeu(a.noMeu(id)) }, digitado = campos({ descricao: 'compras' });
  const r = await a.lancador.salvar(pedido, digitado, MUDAR);
  assert.deepEqual([r.fim, limpo(r.texto), r.sim], ['perguntar', 'Em outro aparelho, este gasto agora é: “segredo novo”, R$ 90,00. Mudar para Casa como está aqui?', 'Mudar para Casa']);
  assert.deepEqual([descricoes((await m.noBanco()).meus), (await m.noBanco()).casa], [['segredo novo'], []]);
  assert.equal((await a.lancador.salvar(pedido, digitado, r.escolha)).fim, 'feito');
  const { meus, casa } = await m.noBanco();
  assert.deepEqual([meus, casa.map(l => [l.id, l.descricao, l.valor_centavos])], [[], [[id, 'compras', 4800]]]);
});

test('da Casa para o Meu: o que a outra pessoa mudou é mostrado antes, e nada muda sem a resposta', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), b = await abrirAba(m, B, navegador());
  await a.lancador.salvar({}, campos());
  await a.acalmar(); await b.acalmar();
  const [l] = a.casa.situacao().retrato.lancamentos, pedido = { item: itemDaCasa(l) }, c = campos({ area: 'meu' });
  await b.lancador.salvar({ item: itemDaCasa(b.naCasa(l.id)) }, campos({ valor: 9000 }));
  const r = await a.lancador.salvar(pedido, c, MUDAR);
  assert.deepEqual([r.fim, limpo(r.texto)], ['perguntar', 'Outra mudou este lançamento para R$ 90,00. Mudar para Meu assim mesmo?']);
  assert.deepEqual([(await m.noBanco()).meus, (await m.noBanco()).casa.length], [[], 1]);
  assert.equal((await a.lancador.salvar(pedido, c, r.escolha)).fim, 'feito');
  assert.deepEqual([a.noMeu(l.id).valor, (await m.noBanco()).casa], [48, []]);
});

test('excluir da Casa não tem "Desfazer": os dois excluem, ou um leva para o Meu, e nada volta', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), b = await abrirAba(m, B, navegador());
  for (const pagoPor of [A.uid, B.uid]) await a.lancador.salvar({}, campos({ pagoPor }), { repetido: 'lancar' });
  await a.acalmar(); await b.acalmar();
  const [deA, deB] = [A, B].map(q => a.casa.situacao().retrato.lancamentos.find(l => l.pago_por === q.uid));
  await b.lancador.salvar({ item: itemDaCasa(deB) }, campos({ area: 'meu', pagoPor: B.uid }), MUDAR);
  const respostas = [await a.lancador.apagar({ item: itemDaCasa(deB) }), await a.lancador.apagar({ item: itemDaCasa(deA) }), await b.lancador.apagar({ item: itemDaCasa(deA) })];
  for (const r of respostas) assert.deepEqual(Object.keys(r), ['fim', 'texto']);
  await a.acalmar(); await b.acalmar();
  const { meus, casa } = await m.noBanco();
  assert.deepEqual([meus.map(l => [l.dono, l.valor_centavos]), casa], [[[B.uid, 4800]], []]);
});

test('ida e volta entre Meu e Casa, com a resposta perdida nos dois sentidos e em dois aparelhos: é sempre o mesmo gasto', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), c = await abrirAba(m, A, navegador());
  const id = a.lancarNoMeu(campos());
  await a.acalmar(); await c.acalmar();
  for (const [ap, outro, area] of [[a, c, 'casa'], [c, a, 'meu'], [a, c, 'casa'], [a, c, 'meu']]) {
    await ap.acalmar();
    const item = area === 'casa' ? itemMeu(ap.noMeu(id)) : itemDaCasa(ap.naCasa(id)), pedido = { item };
    ap.falhar(perder(area === 'casa' ? 'casa_mover_para_casa' : 'casa_mover_para_meu', 'resposta'));
    assert.equal((await ap.lancador.salvar(pedido, campos({ area }), MUDAR)).fim, 'nao');
    await outro.acalmar();
    assert.equal((await ap.lancador.salvar(pedido, campos({ area }), MUDAR)).fim, 'feito');
    await ap.acalmar(); await outro.acalmar();
    const { meus, casa } = await m.noBanco();
    assert.deepEqual([...meus, ...casa].map(l => [l.id, l.valor_centavos]), [[id, 4800]]);
    for (const x of [a, c]) assert.deepEqual([Boolean(x.noMeu(id)), Boolean(x.naCasa(id))], [area === 'meu', area === 'casa']);
  }
});

test('"Os dois", com o app fechado em cada gravação: ou as duas metades, ou nada', async () => {
  const somas = new Set();
  for (let k = 1; k <= 8; k++) {
    const m = await mundo(), nav = navegador(), a = await abrirAba(m, A, nav);
    a.t.morreNa = a.t.gravacoes + k;
    await Promise.race([a.lancador.salvar({}, campos({ valor: 4801, pagoPor: OS_DOIS })).then(() => a.casa.sincronizar()), a.morte]).catch(() => {});
    a.morrer();
    const b = await abrirAba(m, A, nav);
    await b.acalmar();
    const { casa } = await m.noBanco();
    somas.add(casa.reduce((s, l) => s + l.valor_centavos, 0));
    assert.ok([0, 2].includes(casa.length), `gravação ${k}: ${casa.length}`);
    assert.deepEqual([b.casa.situacao().pendentes, b.casa.situacao().recusados], [[], []]);
  }
  assert.deepEqual([...somas].sort(), [0, 4801]);
});

test('"Os dois" no lugar de um gasto que não entrou: ele sai, e as metades entram uma vez só', async () => {
  const m = await mundo(), nav = navegador(), a = await abrirAba(m, A, nav);
  a.falhar(perder('casa_lancar', Object.assign(new Error('recusado'), { code: '22023' })));
  await a.lancador.salvar({}, campos({ valor: 9000 }));
  await a.casa.sincronizar();
  const [recusado] = a.casa.situacao().recusados, outra = await abrirAba(m, A, nav), c = campos({ valor: 4801, pagoPor: OS_DOIS });
  assert.ok(recusado?.recusado);
  assert.equal((await a.lancador.salvar({ noLugarDe: recusado.id }, c)).fim, 'feito');
  assert.match((await outra.lancador.salvar({ noLugarDe: recusado.id }, c, { repetido: 'lancar' })).texto, /já foi resolvido em outra janela/);
  await a.acalmar(); await outra.acalmar();
  assert.deepEqual((await m.noBanco()).casa.map(l => l.valor_centavos).sort(), [2400, 2401]);
  for (const x of [a, outra]) assert.deepEqual([x.casa.situacao().recusados, x.casa.situacao().pendentes], [[], []]);
});

test('da Casa para o Meu, sem conseguir ler a Casa depois: aberto de novo sem internet, o gasto continua no Meu', async () => {
  const m = await mundo(), nav = navegador();
  let a = await abrirAba(m, A, nav);
  await a.lancador.salvar({}, campos());
  await a.acalmar();
  const [l] = a.casa.situacao().retrato.lancamentos;
  let moveu = false;
  a.falhar(n => { if (moveu) return 'pedido'; moveu = n === 'casa_mover_para_meu'; return null; });
  assert.equal((await a.lancador.salvar({ item: itemDaCasa(l) }, campos({ area: 'meu', descricao: 'só meu' }), MUDAR)).fim, 'feito');
  a.morrer();
  a = await abrirAba(m, A, nav, { offline: true });
  assert.deepEqual([a.noMeu(l.id)?.descricao, a.naCasa(l.id)], ['só meu', undefined]);
  a.naRede(true);
  await a.acalmar();
  assert.deepEqual([a.noMeu(l.id)?.descricao, descricoes((await m.noBanco()).meus), (await m.noBanco()).casa], ['só meu', ['só meu'], []]);
  // E volta para a Casa: a marca de que ele saiu não o esconde
  assert.equal((await a.lancador.salvar({ item: itemMeu(a.noMeu(l.id)) }, campos(), MUDAR)).fim, 'feito');
  assert.ok(a.naCasa(l.id));
});

test('editar sem internet um gasto que outro aparelho levou para a Casa: o aviso diz isso, e não que foi apagado', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), c = await abrirAba(m, A, navegador());
  const ids = ['x', 'z'].map(descricao => a.lancarNoMeu(campos({ descricao })));
  await a.acalmar(); await c.acalmar();
  a.naRede(false);
  for (const id of ids) await a.lancador.salvar({ item: itemMeu(a.noMeu(id)) }, campos({ area: 'meu', descricao: `editado ${a.noMeu(id).descricao}` }));
  await c.lancador.salvar({ item: itemMeu(c.noMeu(ids[0])) }, campos({ descricao: 'x' }), MUDAR);
  c.apagarNoMeu(ids[1]);
  await c.sincronizar();
  a.naRede(true);
  await a.acalmar();
  assert.equal(a.sinc.novosAvisos(), '“editado x” já tinha ido para a Casa em outro aparelho. A sua mudança não foi salva. “editado z” já tinha sido apagado em outro aparelho. A sua mudança não foi salva.');
  assert.deepEqual(a.estado.transacoes, []);
});

test('recuperar uma cópia depois de sair da casa: o que ficou lá não volta a contar no Meu', async () => {
  const m = await mundo(), a = await abrirAba(m, A, navegador()), b = await abrirAba(m, B, navegador());
  const ids = Object.fromEntries(['na casa', 'apagado por outra pessoa', 'voltou', 'sempre meu'].map(d => [d, a.lancarNoMeu(campos({ descricao: d }))]));
  await a.acalmar();
  const copia = structuredClone(a.estado);
  for (const d of Object.keys(ids).slice(0, 3)) assert.equal((await a.lancador.salvar({ item: itemMeu(a.noMeu(ids[d])) }, campos({ descricao: d }), MUDAR)).fim, 'feito');
  await b.acalmar();
  await b.lancador.apagar({ item: itemDaCasa(b.naCasa(ids['apagado por outra pessoa'])) });
  await a.lancador.salvar({ item: itemDaCasa(a.naCasa(ids.voltou)) }, campos({ area: 'meu', descricao: 'voltou' }), MUDAR);
  await m.admin('update casa_membros set saiu_em = now() where pessoa = $1', [A.uid]);
  await m.admin('update casa_sinais set versao = versao + 1');
  await a.acalmar();
  const preparar = c => prepararRestauracao(c, a.estado, A.uid);
  const r = await semOsDaCasa(copia, { perguntar: ids => a.casa.executar('casa_quais', { p_ids: ids }), preparar });
  assert.deepEqual([r.ficaram, descricoes(r.estado.transacoes)], [2, ['sempre meu', 'voltou']]);
  a.sinc.guardar(preparar(r.estado));
  await a.sincronizar();
  const { meus, casa } = await m.noBanco();
  assert.deepEqual([descricoes(meus), descricoes(casa)], [['sempre meu', 'voltou'], ['na casa']]);
});
