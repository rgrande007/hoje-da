// Sequências ao acaso: duas pessoas, cada uma com dois aparelhos (um deles com duas abas), respostas perdidas, o app fechado em qualquer
// gravação e outro aparelho agindo no meio de um pedido. Mais: `DE=1 ATE=500 node --test tests/banco/casa-aparelhos-acaso.test.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemDaCasa, itemMeu, OS_DOIS } from '../../src/casa/lancar.js';
import { A, abrirAba, B, campos, mundo, navegador } from './apoio-aparelhos.mjs';

const { DE = 1, ATE = 8 } = process.env;
const sorteio = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// Cada texto é único ("T3.7": o sétimo texto, do gasto 3) e nasce para o Meu ou para a Casa: um texto do Meu na Casa é um vazamento.
async function sequencia(semente) {
  const r = sorteio(semente * 104729), um = l => l[Math.floor(r() * l.length)], log = [], diz = t => log.push(t);
  const m = await mundo(), gastos = new Map(), doMeu = new Map(), daCasa = new Set();
  let aps = [], n = 0, k = 0, mesAberto = true, ativo = null, dentro = false;
  const nomeDe = ap => ['A1', 'A1b', 'A2', 'B1', 'B2'][aps.indexOf(ap)], tagDe = d => d.split('.')[0];
  const texto = (tag, area, quem) => { const descricao = `${tag}.${++k}`, valor = 101 + 2 * k; gastos.get(tag).valores.set(descricao, valor); if (area === 'meu') doMeu.set(descricao, quem); else daCasa.add(descricao); return { descricao, valor }; };
  const gasto = (ap, mais) => { gastos.set(`T${++n}`, { valores: new Map(), ap, partes: 1, ...mais }); return `T${n}`; };
  async function conferir(onde) {
    const { meus, casa, resolver } = await m.noBanco(), la = new Set([...casa, ...resolver].map(l => l.id)), visto = JSON.stringify([casa, resolver]);
    assert.deepEqual(meus.filter(l => la.has(l.id)).map(l => l.descricao), [], `${onde}: nos dois lugares`);
    for (const t of doMeu.keys()) assert.ok(!visto.includes(`"${t}"`), `${onde}: o texto ${t}, do Meu, apareceu na Casa`);
  }
  async function antes(nome, quando, ap) {
    await conferir(nome);
    if (!ativo || ap !== ativo || dentro || r() > 0.12) return;
    dentro = true;
    try {
      if (r() < 0.12) { mesAberto = !mesAberto; await m.mes(mesAberto); return diz(`   [mês ${mesAberto ? 'aberto' : 'fechado'}]`); }
      const outro = um(aps.filter(x => x.nav !== ap.nav));
      await Promise.race([outro.morte, (async () => { if (r() < 0.6) await outro.acalmar(); await passo(outro, `   no meio de ${nome}, ${quando}: `); })()]);
    } finally { dentro = false; }
  }
  const limite = p => { let fim; return Promise.race([p, new Promise((_, e) => { fim = setTimeout(() => e(new Error('travou')), 20000); })]).finally(() => clearTimeout(fim)); };
  const abrir = (quem, nav, o) => abrirAba(m, quem, nav, { antes, ...o });
  const falhar = () => { const p = r(); return p < 0.08 ? 'pedido' : p < 0.2 ? 'resposta' : null; };

  async function passo(ap, prefixo = '') {
    const eu = ap.quem, conta = t => diz(`${prefixo}${nomeDe(ap)} ${t}`);
    const meus = ap.estado.transacoes, deLa = (ap.casa.situacao().retrato?.lancamentos ?? []).filter(l => !l.aguardando);
    const acao = um(['meu', 'casa', 'mover', 'mover', 'mover', 'mover', 'editar', 'apagar']);
    if (acao === 'meu') {
      const t = gasto(ap), c = texto(t, 'meu', eu);
      ap.lancarNoMeu({ ...c, categoria: 'lazer' });
      if (ap.t.morto) gastos.get(t).apagar = true; // fechou no meio do toque: pode não ter ficado
      return conta(`lança no Meu ${c.descricao}`);
    }
    if (acao === 'casa') {
      const pagoPor = um([A.uid, B.uid, OS_DOIS]), t = gasto(ap, { partes: pagoPor === OS_DOIS ? 2 : 1 }), c = texto(t, 'casa');
      const x = await ap.lancador.salvar({}, campos({ ...c, pagoPor }), { repetido: 'lancar', reabrir: true });
      if (x?.fim !== 'feito') gastos.delete(t);
      return conta(`lança na Casa ${c.descricao}${pagoPor === OS_DOIS ? ' (os dois)' : ''}: ${x?.texto}`);
    }
    const lado = r() < 0.5 && meus.length ? 'meu' : 'casa', lista = lado === 'meu' ? meus : deLa;
    if (!lista.length) return;
    const l = um(lista), t = tagDe(l.descricao), pedido = { item: lado === 'meu' ? itemMeu(l) : itemDaCasa(l) };
    if (acao === 'apagar') {
      gastos.get(t).apagar = true;
      if (lado === 'meu') { ap.apagarNoMeu(l.id); return conta(`apaga do Meu ${l.descricao}`); }
      let x = await ap.lancador.apagar(pedido);
      if (x?.fim === 'perguntar') x = await ap.lancador.apagar(pedido, x.escolha);
      return conta(`apaga da Casa ${l.descricao}: ${x?.texto}`);
    }
    const area = acao === 'editar' ? lado : lado === 'meu' ? 'casa' : l.pago_por === eu.uid ? 'meu' : 'casa';
    let c = texto(t, area, eu), escolha = { confirmado: true }, x;
    for (let i = 0, toques = 1 + Math.floor(r() * 5); i < toques; i++) { // o mesmo formulário: às vezes muda o texto, ou desiste de mudar a área
      const agora = i && r() < 0.15 ? lado : area;
      if (i && r() < 0.3 || doMeu.has(c.descricao) !== (agora === 'meu')) c = texto(t, agora, eu);
      x = await ap.lancador.salvar(pedido, campos({ ...c, categoria: l.categoria, pagoPor: area === 'meu' ? eu.uid : um([A.uid, B.uid]), area: agora }), escolha);
      conta(`${acao} ${l.descricao}, ${lado}→${agora}, ${c.descricao}: ${x?.fim} ${x?.texto}`);
      if (!x || x.fim === 'feito') return;
      escolha = { confirmado: true, ...x.escolha };
    }
  }

  // O que o app não chegou a guardar antes de fechar não conta como perdido.
  async function reabrir(ap) {
    const { arm } = ap.nav, guardado = JSON.stringify(Array.from({ length: arm.length }, (_, i) => arm.getItem(arm.key(i)))) + JSON.stringify(await m.noBanco());
    for (const [t, g] of gastos) if (g.ap === ap && !guardado.includes(`${t}.`)) g.apagar = true;
    ap.morrer();
    diz(`${nomeDe(ap)} fechou`);
    const i = aps.indexOf(ap);
    aps[i] = await abrir(ap.quem, ap.nav, { offline: r() < 0.3 });
    for (const g of gastos.values()) if (g.ap === ap) g.ap = aps[i];
  }

  try {
    const navs = [A, A, B, B].map(navegador);
    for (const [quem, nav] of [[A, 0], [A, 0], [A, 1], [B, 2], [B, 3]]) aps.push(await abrir(quem, navs[nav]));
    for (let p = 0; p < 18; p++) {
      const ap = um(aps);
      if (r() < 0.6) { ap.falhar(null); ap.naRede(true); await limite(ap.acalmar()); }
      ap.naRede(r() > 0.08);
      ap.falhar(falhar);
      if (r() < 0.35) ap.t.morreNa = ap.t.gravacoes + 1 + Math.floor(r() * 14);
      ativo = ap;
      await limite(Promise.race([passo(ap), ap.morte]));
      if (r() < 0.5) await limite(Promise.race([ap.sincronizar(), ap.morte]));
      ativo = null;
      if (ap.t.morto) await limite(reabrir(ap));
      ap.t.morreNa = Infinity;
      await conferir(`passo ${p}`);
    }
    if (!mesAberto) await m.mes(true);
    for (let v = 0; v < 4; v++) for (const ap of aps) { ap.falhar(null); ap.naRede(true); await limite(ap.acalmar()); }
    await conferir('fim');
    const { meus, casa, resolver } = await m.noBanco(), todos = [...meus, ...casa, ...resolver], erros = [];
    for (const [t, g] of gastos) {
      const ficaram = todos.filter(l => tagDe(l.descricao) === t);
      if (ficaram.length > g.partes) erros.push(`${t} em dobro: ${ficaram.map(l => l.descricao)}`);
      if (ficaram.length < g.partes && !g.apagar) erros.push(`${t} sumiu: ${ficaram.length} de ${g.partes}`);
      const inteiro = [...g.valores][0];
      if (g.partes === 2 && ficaram.length === 2 && ficaram.every(l => l.descricao === inteiro[0])) {
        if (ficaram[0].valor_centavos + ficaram[1].valor_centavos !== inteiro[1]) erros.push(`${t}: as metades não somam ${inteiro[1]}`);
      } else for (const l of ficaram) if (g.valores.get(l.descricao) !== l.valor_centavos && !(g.partes === 2 && l.descricao === inteiro[0])) erros.push(`${l.descricao} com ${l.valor_centavos}`);
    }
    for (const ap of aps) {
      const s = ap.sinc.situacao(), c = ap.casa.situacao();
      if (s.pendentes || c.pendentes.length || c.recusados.length) erros.push(`${nomeDe(ap)}: preso ${s.pendentes} (${s.ultimoErro?.code}), ${c.pendentes.length}, ${c.recusados.length}`);
      const naConta = meus.filter(l => l.dono === ap.quem.uid).map(l => `${l.descricao}=${l.valor_centavos}`).sort(), naTela = ap.estado.transacoes.map(l => `${l.descricao}=${Math.round(l.valor * 100)}`).sort();
      if (String(naConta) !== String(naTela)) erros.push(`${nomeDe(ap)} mostra ${naTela}, e a conta tem ${naConta}`);
      const naCasa = c.retrato.lancamentos.map(l => `${l.descricao}=${l.valor_centavos}`).sort(), daConta = casa.map(l => `${l.descricao}=${l.valor_centavos}`).sort();
      if (String(naCasa) !== String(daConta)) erros.push(`${nomeDe(ap)} mostra na Casa ${naCasa}, e ela tem ${daConta}`);
    }
    assert.deepEqual(erros, []);
  } catch (e) {
    console.log(`--- ${semente}: ${e.message}\n${log.join('\n')}`);
    throw e;
  } finally { for (const ap of aps) ap.morrer(); }
}

for (let s = Number(DE); s <= Number(ATE); s++) test(`dois aparelhos por pessoa, ao acaso (${s})`, () => sequencia(s));
