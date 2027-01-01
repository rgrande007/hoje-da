// A versão nova do app: quando a página passa para ela (src/dados/atualizacao.js) e o que o service worker guarda (sw.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { criarAtualizacao, enderecoDeUmaVezSo } from '../src/dados/atualizacao.js';

const tique = () => new Promise(r => setTimeout(r));

// ── A página ──
function pagina({ controlada = true, endereco = 'https://app.exemplo.test/' } = {}) {
  const alvo = () => {
    const ouvintes = {};
    return { addEventListener: (tipo, fn) => { (ouvintes[tipo] ??= []).push(fn); }, disparar: tipo => (ouvintes[tipo] || []).forEach(fn => fn()) };
  };
  const pedidos = [], pedidas = [];
  const registro = { ...alvo(), waiting: null, installing: null, update: async () => { pedidos.push('conferiu'); } };
  const servico = { ...alvo(), controller: controlada ? { ...alvo(), state: 'activated' } : null, ready: Promise.resolve(registro) };
  const documento = { ...alvo(), visibilityState: 'visible' };
  const { search, hash } = new URL(endereco);
  const janela = { ...alvo(), navigator: { serviceWorker: servico }, document: documento, fetch: async url => { pedidas.push(url); }, performance: { getEntriesByType: () => ['https://fonts.gstatic.com/letra', 'https://app.exemplo.test/x.js'].map(name => ({ name })) }, location: { search, hash, reload: () => pedidos.push('recarregou') } };
  return {
    janela, pedidos, pedidas, servico,
    // como o navegador: a versão nova só assume quando a página pede, e avisa todas as páginas
    chegar(assumeSozinha = true) {
      registro.installing = alvo();
      registro.disparar('updatefound');
      registro.waiting = { postMessage: m => { pedidos.push(m.type); if (assumeSozinha) this.assumir(); } };
      registro.installing.disparar('statechange');
    },
    assumir(state = 'activated') { registro.waiting = null; servico.controller = { ...alvo(), state }; servico.disparar('controllerchange'); },
    terminarDeAssumir() { servico.controller.state = 'activated'; servico.controller.disparar('statechange'); },
    tocar: () => janela.disparar('pointerdown'),
    sairEVoltar() { for (const v of ['hidden', 'visible']) { documento.visibilityState = v; documento.disparar('visibilitychange'); } },
  };
}

test('primeira visita: o app passa a funcionar sem internet, e a página não recarrega', async () => {
  const p = pagina({ controlada: false });
  criarAtualizacao(p.janela).quandoPuder(() => true);
  await tique();
  p.assumir();
  p.sairEVoltar();
  assert.deepEqual(p.pedidos, []);
  assert.deepEqual(p.pedidas, ['https://fonts.gstatic.com/letra'], 'a letra, para abrir com ela sem internet');
  p.chegar(); // mas uma versão nova, depois, é usada
  assert.deepEqual(p.pedidos, ['ASSUMIR', 'recarregou']);
});

test('versão nova com nada aberto e sem ninguém ter tocado: passa para ela na hora', async () => {
  const p = pagina();
  criarAtualizacao(p.janela).quandoPuder(() => true);
  await tique();
  p.chegar();
  assert.deepEqual(p.pedidos, ['ASSUMIR', 'recarregou']);
});

test('versão nova com algo aberto ou depois de um toque: só na volta ao app, e com nada aberto', async () => {
  for (const [nome, preparar] of [['aberto', p => { p.livre = false; }], ['tocou', p => p.tocar()]]) {
    const p = pagina();
    p.livre = true;
    criarAtualizacao(p.janela).quandoPuder(() => p.livre);
    await tique();
    preparar(p);
    p.chegar();
    assert.deepEqual(p.pedidos, [], nome);
    if (!p.livre) { p.sairEVoltar(); assert.deepEqual(p.pedidos, [], 'voltou, e continua aberto'); }
    p.livre = true;
    assert.deepEqual(p.pedidos, [], 'fechar não recarrega: pode haver um "Desfazer" na tela');
    p.sairEVoltar();
    assert.deepEqual(p.pedidos, ['ASSUMIR', 'recarregou'], nome);
  }
});

test('a página sabe se ainda está intacta: um toque conta para sempre, mesmo depois de sair e voltar', async () => {
  const p = pagina(), vistos = [];
  criarAtualizacao(p.janela).quandoPuder(intacto => { vistos.push(intacto); return false; });
  await tique();
  p.sairEVoltar();
  assert.deepEqual([...new Set(vistos)], [true]);
  p.tocar();
  p.sairEVoltar();
  assert.equal(vistos.at(-1), false);
});

test('abriu um formulário entre o pedido e a troca, ou outra aba pediu: a página espera', async () => {
  const p = pagina();
  p.livre = true;
  criarAtualizacao(p.janela).quandoPuder(() => p.livre);
  await tique();
  p.chegar(false);
  p.livre = false;
  p.assumir();
  assert.deepEqual(p.pedidos, ['ASSUMIR']);
  p.livre = true;
  p.sairEVoltar();
  assert.deepEqual(p.pedidos, ['ASSUMIR', 'recarregou']);
});

test('começou um lançamento enquanto a versão nova ainda assumia: a página só recarrega na próxima volta', async () => {
  for (const comecou of [false, true]) {
    const p = pagina();
    p.livre = true;
    criarAtualizacao(p.janela).quandoPuder(() => p.livre);
    await tique();
    p.chegar(false);
    p.assumir('activating');
    assert.deepEqual(p.pedidos, ['ASSUMIR'], 'recarregar agora deixaria a página aberta, aceitando o que se digita');
    if (comecou) { p.tocar(); p.livre = false; }
    p.terminarDeAssumir();
    assert.deepEqual(p.pedidos, comecou ? ['ASSUMIR'] : ['ASSUMIR', 'recarregou']);
    if (!comecou) continue;
    p.sairEVoltar();
    assert.deepEqual(p.pedidos, ['ASSUMIR'], 'o formulário continua aberto');
    p.livre = true;
    p.sairEVoltar();
    assert.deepEqual(p.pedidos, ['ASSUMIR', 'recarregou']);
  }
});

test('o app que nunca é fechado confere se há versão nova na volta, no máximo uma vez por hora', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const p = pagina();
  criarAtualizacao(p.janela);
  await tique();
  for (const minuto of [30, 59, 61, 90, 120, 122]) { t.mock.timers.setTime(minuto * 60000); p.sairEVoltar(); }
  assert.deepEqual(p.pedidos, ['conferiu', 'conferiu']);
});

test('fora do app (trazer dados, tela de erro) nada recarrega; quando o app abre, sim', async () => {
  const p = pagina();
  const versao = criarAtualizacao(p.janela);
  await tique();
  p.chegar();
  p.sairEVoltar();
  assert.deepEqual(p.pedidos, []);
  const largar = versao.quandoPuder(() => false);
  largar();
  versao.quandoPuder(() => true);
  assert.deepEqual(p.pedidos, ['ASSUMIR', 'recarregou']);
});

test('nunca recarrega com um endereço que só vale uma vez', async () => {
  for (const fim of ['?code=abc', '#convite=abc', '?x=1&code=abc']) {
    assert.equal(enderecoDeUmaVezSo(new URL('https://app.exemplo.test/' + fim)), true, fim);
    const p = pagina({ endereco: 'https://app.exemplo.test/' + fim });
    criarAtualizacao(p.janela).quandoPuder(() => true);
    await tique();
    p.chegar();
    p.sairEVoltar();
    assert.deepEqual(p.pedidos, [], fim);
  }
  for (const fim of ['', '?action=gasto', '#outra']) assert.equal(enderecoDeUmaVezSo(new URL('https://app.exemplo.test/' + fim)), false, fim);
});

test('navegador sem service worker: nada acontece', () => {
  criarAtualizacao({ navigator: {} }).quandoPuder(() => true)();
});

// ── "Tentar de novo" e "Recarregar" ──
// A função vive no index.html, sem depender do programa: roda aqui o código real dela.
const PAGINA = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const FUNCAO = PAGINA.match(/  async function abrirMaisNova[\s\S]+?\n  }\n/)[0];

function comBotao({ semServico, semRegistro, conferir = async () => {}, installing = null, waiting = null } = {}) {
  const feito = [], ouvintes = [], prazos = [];
  const trabalhador = () => ({ postMessage: m => { feito.push(m.type); }, addEventListener: (_, fn) => { ouvintes.push(fn); } });
  const registro = { installing: installing && trabalhador(), waiting: waiting && trabalhador(), update: () => conferir(registro, trabalhador) };
  const servico = { trocar: () => {}, getRegistration: async () => semRegistro ? undefined : registro, addEventListener: (_, fn) => { servico.trocar = fn; } };
  const botao = { disabled: false };
  const abrir = vm.runInNewContext(FUNCAO + '; abrirMaisNova', { navigator: semServico ? {} : { serviceWorker: servico }, location: { reload: () => feito.push('recarregou') }, setTimeout: (fn, ms) => prazos.push([fn, ms]) });
  return { feito, registro, servico, botao, prazos, tocar: () => abrir(botao), avisar: () => ouvintes.splice(0).forEach(fn => fn()) };
}

test('"Tentar de novo" sai de uma versão com defeito: busca a mais nova, faz ela assumir e recarrega', async () => {
  const b = comBotao({ conferir: async (registro, trabalhador) => { registro.installing = trabalhador(); } });
  await b.tocar();
  assert.deepEqual(b.feito, [], 'ainda baixando');
  await b.tocar(); // de novo, sem paciência: um pedido só
  b.registro.waiting = b.registro.installing; b.registro.installing = null;
  b.avisar();
  assert.deepEqual(b.feito, ['ASSUMIR']);
  b.servico.trocar();
  assert.deepEqual(b.feito, ['ASSUMIR', 'recarregou']);
});

test('"Tentar de novo" sempre faz algo: sem internet, sem versão nova, sem service worker, e com prazo', async () => {
  const semRede = async () => { throw new TypeError('Failed to fetch'); };
  for (const caso of [{}, { conferir: semRede }, { semServico: true }, { semRegistro: true }]) {
    const b = comBotao(caso);
    await b.tocar();
    assert.deepEqual(b.feito, ['recarregou'], JSON.stringify(caso));
  }
  const guardada = comBotao({ conferir: semRede, waiting: true });
  await guardada.tocar();
  assert.deepEqual(guardada.feito, ['ASSUMIR'], 'sem internet, a que já estava baixada serve');
  const presa = comBotao({ conferir: () => new Promise(() => {}) });
  presa.tocar();
  await tique();
  assert.deepEqual(presa.feito, []);
  const [[prazo, ms]] = presa.prazos;
  assert.ok(ms <= 10000);
  prazo();
  assert.deepEqual(presa.feito, ['recarregou']);
  const caiu = comBotao({ installing: true });
  await caiu.tocar();
  caiu.registro.installing = null; // a instalação não terminou
  caiu.avisar();
  assert.deepEqual(caiu.feito, ['recarregou']);
});

test('os dois botões usam a mesma função', () => {
  assert.match(PAGINA, /onclick="abrirMaisNova\(this\)"[^>]*>Tentar de novo</);
  assert.match(readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8'), /window\.abrirMaisNova\(e\.currentTarget\); }}[^>]*>\{bloqueado \? 'Tentar de novo' : 'Recarregar'\}/);
});

// ── O service worker ──
const CODIGO = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const SITE = 'https://app.exemplo.test';
const versao = nome => {
  const arquivos = { '/': `<script src="/assets/${nome}.js"></script><link href="/assets/${nome}.css">`, [`/assets/${nome}.js`]: `js ${nome}`, [`/assets/${nome}.css`]: `css ${nome}` };
  for (const fixo of ['/index.html', '/icons/icon-192.png', '/icons/icon-512.png', '/papel.webp']) arquivos[fixo] = `${fixo} ${nome}`;
  return { nome, arquivos, manifesto: [`assets/${nome}.js`, `assets/${nome}.css`, 'index.html'].map(url => ({ url, revision: null })) };
};

function navegador() {
  const guardado = new Map(); // nome do cache → Map(endereço → resposta)
  const caminho = r => { const u = new URL(r.url ?? r, SITE); return u.pathname + u.search; };
  const resposta = corpo => ({ ok: corpo !== undefined, status: corpo === undefined ? 404 : 200, corpo, text: async () => corpo, blob: async () => corpo, headers: new Map(), clone() { return this; } });
  const n = {
    guardado, servidor: null, pedidos: [], janelas: 1, pulou: 0,
    fetch: async r => {
      n.pedidos.push(caminho(r));
      if (!n.servidor || n.corta?.(caminho(r))) throw new TypeError('Failed to fetch');
      return resposta(n.servidor.arquivos[caminho(r)]);
    },
  };
  const abrirCache = nome => {
    if (!guardado.has(nome)) guardado.set(nome, new Map());
    const m = guardado.get(nome);
    const cache = {
      match: async r => m.get(caminho(r)), put: async (r, res) => { m.set(caminho(r), res); },
    };
    return cache;
  };
  const caches = { open: async nome => abrirCache(nome), keys: async () => [...guardado.keys()], has: async nome => guardado.has(nome), delete: async nome => guardado.delete(nome) };
  n.carregar = v => {
    const ouvintes = {};
    const self = {
      __WB_MANIFEST: v.manifesto, location: new URL(SITE + '/sw.js'), addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; },
      skipWaiting: async () => { n.pulou++; }, clients: { claim: async () => {}, matchAll: async () => Array(n.janelas).fill({}) },
    };
    class Response { constructor(corpo, { status }) { this.corpo = corpo; this.status = status; } }
    vm.runInNewContext(CODIGO, { self, caches, location: self.location, URL, Response, fetch: n.fetch });
    const esperar = async (tipo, extra) => { let p; ouvintes[tipo]({ waitUntil: x => { p = x; }, ...extra }); await p; };
    return {
      instalar: () => esperar('install'), ativar: () => esperar('activate'), pedir: tipo => esperar('message', { data: { type: tipo } }),
      abrir: async (url, mode = 'navigate') => { let r; ouvintes.fetch({ request: { url: SITE + url, method: 'GET', mode }, respondWith: x => { r = x; }, waitUntil: x => { n.depois = x; } }); return r; },
    };
  };
  return n;
}

test('cada versão no seu cache: a página guardada só muda com a versão nova inteira', async () => {
  const n = navegador(), a = versao('a'), b = versao('b');
  n.servidor = a;
  const swA = n.carregar(a);
  await swA.instalar(); await swA.ativar();
  assert.equal(n.pulou, 0, 'quem decide quando assumir é a página');
  n.servidor = b; // publicaram outra
  assert.match((await swA.abrir('/')).corpo, /a\.js/);
  assert.match((await swA.abrir('/')).corpo, /a\.js/, 'abrir com a versão antiga não guarda a página nova');
  const swB = n.carregar(b);
  for (const falta of Object.keys(b.arquivos)) { // a rede cai em cada arquivo
    n.corta = c => c === falta;
    await assert.rejects(swB.instalar(), undefined, falta);
    assert.equal(n.guardado.size, 1, 'nem abre o cache novo antes de ter tudo');
    assert.equal((await swA.abrir('/assets/a.js', 'no-cors')).corpo, 'js a');
    assert.match((await swA.abrir('/')).corpo, /a\.js/);
  }
  n.corta = null;
  await swB.instalar();
  n.servidor = null;
  assert.equal((await swA.abrir('/assets/a.js', 'no-cors')).corpo, 'js a', 'instalada mas esperando: a antiga continua inteira');
  await swB.ativar();
  assert.equal(n.guardado.size, 1);
  assert.match((await swB.abrir('/')).corpo, /b\.js/);
  assert.equal((await swB.abrir('/assets/b.js', 'no-cors')).corpo, 'js b');
});

test('a página de outra publicação não entra no cache desta versão', async () => {
  const n = navegador(), a = versao('a');
  n.servidor = { arquivos: { ...a.arquivos, '/': versao('b').arquivos['/'] } };
  const sw = n.carregar(a);
  await assert.rejects(sw.instalar());
  n.servidor = a;
  await sw.instalar();
});

test('o navegador apagou o cache: a abertura seguinte com internet guarda tudo de novo, menos se já há outra publicação', async () => {
  const n = navegador(), a = versao('a');
  n.servidor = a;
  const sw = n.carregar(a);
  await sw.instalar(); await sw.ativar();
  n.guardado.clear();
  n.servidor = versao('b');
  await sw.abrir('/'); await n.depois;
  assert.ok([...n.guardado.values()].every(m => m.size === 0));
  n.servidor = a;
  await sw.abrir('/'); await n.depois;
  n.servidor = null;
  assert.match((await sw.abrir('/')).corpo, /a\.js/);
  assert.equal((await sw.abrir('/assets/a.js', 'no-cors')).corpo, 'js a');
});

test('vindo da versão publicada antes (cache hoje-da-v3): ele só sai quando a nova assume', async () => {
  const n = navegador(), b = versao('b');
  n.guardado.set('hoje-da-v3', new Map([['/', { corpo: 'antiga' }]]));
  n.guardado.set('hoje-da-fonts-v1', new Map([['/letra', {}]]));
  n.servidor = b;
  const sw = n.carregar(b);
  await sw.instalar();
  assert.ok(n.guardado.has('hoje-da-v3'));
  n.janelas = 2; // a página antiga recarrega sozinha quando a versão muda: pode ter um formulário aberto
  await sw.pedir('ASSUMIR');
  assert.equal(n.pulou, 0);
  n.janelas = 1;
  await sw.pedir('ASSUMIR');
  assert.equal(n.pulou, 1);
  await sw.ativar();
  assert.deepEqual([...n.guardado.keys()].map(k => k.replace(/^hoje-da-(?!fonts).+/, 'versão')).sort(), ['hoje-da-fonts-v1', 'versão']);
  n.janelas = 2;
  await sw.pedir('ASSUMIR');
  assert.equal(n.pulou, 2, 'daí em diante, outras abas não impedem: elas esperam a hora delas');
});

test('abrir o app sai do aparelho, sem esperar a rede: pelo ícone, pelos atalhos e na volta do Google', async () => {
  const n = navegador(), a = versao('a');
  n.servidor = a;
  const sw = n.carregar(a);
  await sw.instalar(); await sw.ativar();
  n.pedidos.length = 0;
  n.servidor = null;
  for (const url of ['/', '/?action=gasto', '/?action=entrada', '/?code=abc']) assert.match((await sw.abrir(url)).corpo, /a\.js/, url);
  assert.deepEqual(n.pedidos, []);
  assert.ok(![...n.guardado.values()].some(m => [...m.keys()].some(k => k.includes('?'))), 'o endereço com "?" não fica guardado');
});
