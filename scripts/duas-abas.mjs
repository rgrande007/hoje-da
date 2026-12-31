// Duas abas da mesma pessoa, abertas ao mesmo tempo num Chrome de verdade: nenhum lançamento pode se perder nem ir duas vezes.
// Executar: node scripts/duas-abas.mjs [fila,normal,junto,semInternet,fechada,antiga] [quantos por aba]
//
// Sem dependências: usa o Chrome instalado (ou CHROME=caminho), o build deste código e uma conta de mentira, só na memória
// deste programa. Nada sai do computador. Os testes de tests/ não alcançam isto: cada aba é um processo, e o que uma grava
// chega à outra com um pequeno atraso.
//   ATRASO     milissegundos entre o toque numa aba e na outra (0)
//   HD_APP     outra pasta com o app, para comparar
//   HD_ANTIGO  pasta `dist` de uma versão anterior, para o caso `antiga` (montada com VITE_SUPABASE_URL=http://127.0.0.1:5472)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const APP = resolve(process.env.HD_APP ?? new URL('..', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
const [quais = 'fila,normal,junto,semInternet,fechada', vezes = '40'] = process.argv.slice(2);
const N = Number(vezes), ATRASO = Number(process.env.ATRASO ?? 0), PORTA = 5471, API = PORTA + 1, UID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const espera = ms => new Promise(r => setTimeout(r, ms));
const temporaria = mkdtempSync(join(tmpdir(), 'hd-duas-abas-'));
const dist = join(temporaria, 'dist');

// ── A conta de mentira: o suficiente do PostgREST para o app ──
let conta, inseridos;
const zerar = () => { conta = { ciclos: new Map(), lancamentos: new Map(), perfis: new Map([[UID, { id: UID, modo: 'so_eu', saldo_pendente_centavos: 0, planejado_categorias: {}, grupos_categorias: {} }]]) }; inseridos = new Map(); };
let seq = 0;
const servidorDaApi = http.createServer(async (req, res) => {
  let corpo = '';
  for await (const parte of req) corpo += parte;
  await espera(20);
  const url = new URL(req.url, 'http://x'), tabela = conta[url.pathname.replace('/rest/v1/', '')], prefer = req.headers.prefer ?? '';
  const dizer = (status, dados, mais = {}) => {
    res.writeHead(status, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, prefer, x-client-info, accept-profile, content-profile, range, x-supabase-api-version, x-retry-count', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*', 'content-type': 'application/json', ...mais });
    res.end(dados === undefined ? '' : JSON.stringify(dados));
  };
  if (req.method === 'OPTIONS') return dizer(200);
  if (!tabela) return dizer(url.pathname.startsWith('/auth/') ? 200 : 404, {});
  const filtros = [...url.searchParams].filter(([k]) => !['select', 'order', 'offset', 'limit', 'on_conflict', 'columns'].includes(k));
  const passa = l => filtros.every(([k, v]) => v.startsWith('in.') ? v.includes(l[k]) : v === 'is.null' ? l[k] == null
    : String(l[k]) === v.slice(3) || (/^\d{4}-/.test(l[k]) && new Date(l[k]).getTime() === new Date(v.slice(3)).getTime()));
  const achadas = [...tabela.values()].filter(passa);
  if (req.method === 'GET') return (req.headers.accept ?? '').includes('pgrst.object') ? dizer(200, achadas[0]) : dizer(200, achadas, { 'content-range': `0-${Math.max(0, achadas.length - 1)}/${achadas.length}` });
  if (req.method === 'DELETE') { for (const l of achadas) tabela.delete(l.id); return dizer(204); }
  const linhas = [].concat(JSON.parse(corpo));
  if (req.method === 'PATCH') { for (const l of achadas) Object.assign(l, linhas[0]); return dizer(200, achadas); }
  const entraram = [];
  for (const l of linhas) {
    if (tabela === conta.lancamentos) inseridos.set(l.id, (inseridos.get(l.id) ?? 0) + 1);
    if (tabela.has(l.id) && prefer.includes('ignore-duplicates')) continue;
    tabela.set(l.id, { criado_em: new Date().toISOString(), seq: ++seq, ...tabela.get(l.id), ...l });
    entraram.push(tabela.get(l.id));
  }
  dizer(201, prefer.includes('return=representation') ? entraram : undefined);
});

// ── O site: `/?antiga` abre a versão anterior, e `/vazia` uma página sem nada, para o caso `fila` ──
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const site = http.createServer((req, res) => {
  const { pathname, search } = new URL(req.url, 'http://x'), antigo = process.env.HD_ANTIGO;
  const caminho = pathname === '/' ? join(search === '?antiga' ? antigo : dist, 'index.html')
    : pathname.startsWith('/src/dados/') ? join(APP, pathname) : [dist, antigo].filter(Boolean).map(p => join(p, pathname)).find(existsSync);
  if (pathname === '/vazia') { res.writeHead(200, { 'content-type': TIPOS['.html'] }); return res.end('<!doctype html><title>vazia</title>'); }
  if (!caminho || pathname === '/sw.js' || !existsSync(caminho)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TIPOS[extname(caminho)] ?? 'application/octet-stream' });
  res.end(readFileSync(caminho));
});

// ── O Chrome, pelo protocolo de depuração ──
const CHROME = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
async function abrirChrome() {
  if (!CHROME) throw new Error('Chrome não encontrado: informe CHROME=caminho');
  const perfil = join(temporaria, 'perfil');
  const processo = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1', 'about:blank'], { stdio: 'ignore' });
  const arquivo = join(perfil, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(arquivo); i++) await espera(100);
  await espera(200);
  const [porta, caminho] = readFileSync(arquivo, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${porta}${caminho}`);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  let id = 0;
  const pedidos = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), p = pedidos.get(m.id); if (p) { pedidos.delete(m.id); if (m.error) p.erro(new Error(m.error.message)); else p.ok(m.result); } };
  const pedir = (method, params = {}, sessionId) => new Promise((ok, erro) => { pedidos.set(++id, { ok, erro }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  async function aba(contexto, endereco, largura = 1440) {
    const { targetId } = await pedir('Target.createTarget', { url: 'about:blank', browserContextId: contexto, newWindow: true, width: largura, height: 900 });
    const { sessionId } = await pedir('Target.attachToTarget', { targetId, flatten: true });
    const a = {
      cdp: (metodo, params) => pedir(metodo, params, sessionId),
      async rodar(codigo) {
        const r = await a.cdp('Runtime.evaluate', { expression: `(async () => { ${codigo} })()`, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      ir: async url => { await a.cdp('Page.navigate', { url: `http://localhost:${PORTA}${url}` }); await espera(1500); },
      internet: ligada => a.cdp('Network.emulateNetworkConditions', { offline: !ligada, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
      fechar: () => pedir('Target.closeTarget', { targetId }),
    };
    await a.cdp('Page.enable'); await a.cdp('Network.enable'); await a.cdp('Runtime.enable');
    await a.cdp('Emulation.setTimezoneOverride', { timezoneId: 'America/Sao_Paulo' });
    await a.ir(endereco);
    return a;
  }
  return { novoContexto: async () => (await pedir('Target.createBrowserContext')).browserContextId, aba, fechar: async () => { await pedir('Browser.close').catch(() => {}); processo.kill(); } };
}

// ── O que a pessoa faz ──
const token = () => ['{"alg":"HS256"}', JSON.stringify({ sub: UID, role: 'authenticated', exp: 4e9 })].map(t => Buffer.from(t).toString('base64url')).join('.') + '.x';
const NA_PAGINA = `
  const dormir = ms => new Promise(r => setTimeout(r, ms));
  const visivel = e => e.offsetParent !== null || e.closest('dialog');
  const botao = async re => { for (let i = 0; i < 100; i++) { const b = [...document.querySelectorAll('button')].filter(b => visivel(b) && re.test((b.getAttribute('aria-label') || b.innerText).trim())).at(-1); if (b && !b.disabled) return b; await dormir(50); } throw new Error('sem botão ' + re + ': ' + document.body.innerText.slice(0, 300)); };
  const escrever = (campo, texto) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(campo, texto); campo.dispatchEvent(new Event('input', { bubbles: true })); };
  const preencher = async (nome, valor) => {
    (await botao(/^(Gastei|Registrar gasto)/)).click();
    let campos; for (let i = 0; i < 100; i++) { campos = [...document.querySelectorAll('dialog[open] input')]; if (campos.length >= 2) break; await dormir(30); }
    escrever(campos.find(c => c.inputMode === 'numeric' || c.inputMode === 'decimal'), valor); await dormir(30);
    escrever(campos.find(c => !['numeric', 'decimal'].includes(c.inputMode) && c.type === 'text'), nome); await dormir(30);
  };
  const confirmar = async () => { (await botao(/^Confirmar/)).click(); for (let i = 0; i < 100 && document.querySelector('dialog[open]'); i++) await dormir(30); };`;
const lancar = (aba, nome) => aba.rodar(`${NA_PAGINA} await preencher('${nome}', '1,00'); await confirmar();`);
// Confirma no instante marcado: as duas abas gravam no mesmo milissegundo.
const lancarAs = (aba, nome, hora) => aba.rodar(`${NA_PAGINA} await preencher('${nome}', '1,00'); const b = await botao(/^Confirmar/); while (Date.now() < ${hora}); b.click(); await dormir(600);`);
const naFila = aba => aba.rodar(`return Object.keys(localStorage).filter(k => k.startsWith('hd_fila_')).reduce((n, k) => n + [].concat(JSON.parse(localStorage[k])).length, 0)`);
const noAparelho = aba => aba.rodar(`const e = JSON.parse(localStorage['hd_estado_${UID}']); return e.transacoes.map(t => t.descricao)`);
const naTela = aba => aba.rodar(`${NA_PAGINA} (await botao(/^Histórico/)).click(); await dormir(500); const t = document.body.innerText; (await botao(/^Hoje/)).click(); await dormir(300); return t`);

async function duasAbas(chrome, segunda = '/') {
  zerar();
  const contexto = await chrome.novoContexto();
  const a = await chrome.aba(contexto, '/vazia');
  const sessao = JSON.stringify({ access_token: token(), token_type: 'bearer', expires_in: 1e9, expires_at: 4e9, refresh_token: 'x', user: { id: UID, email: 'pessoa.a@exemplo.test', user_metadata: { full_name: 'Pessoa A' } } });
  await a.rodar(`localStorage.setItem('hd_sessao', ${JSON.stringify(sessao)}); localStorage.setItem('onboardingSeen', 'true');`);
  const inicio = new Date(Date.now() - 2 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  conta.ciclos.set('c', { id: '00000000-0000-4000-8000-000000000900', inicio: inicio + 'T03:00:00+00:00', dias: 30, valor_livre_centavos: 300000, encerrado_em: null, total_gastos_centavos: null, total_entradas_centavos: null, saldo_final_centavos: null, criado_em: new Date().toISOString() });
  await a.ir('/');
  const b = await chrome.aba(contexto, segunda);
  return [a, b, contexto];
}

async function conferir(nome, abas, nomes) {
  for (let i = 0; i < 40; i++) { await espera(250); if (!await naFila(abas[0])) break; }
  await espera(500);
  const chegaram = new Set([...conta.lancamentos.values()].map(l => l.descricao));
  const r = { lancados: nomes.length, perdidos: nomes.filter(n => !chegaram.has(n)).length, enviadosDuasVezes: [...inseridos.values()].filter(n => n > 1).length, naFila: await naFila(abas[0]) };
  for (const [i, aba] of abas.entries()) { await aba.rodar(`document.dispatchEvent(new Event('visibilitychange'))`); await espera(800); const t = await naTela(aba); r['faltamNaAba' + (i + 1)] = nomes.filter(n => !t.includes(n)).length; }
  console.log(nome.padEnd(12), JSON.stringify(r), nomes.filter(n => !chegaram.has(n)).join(' ').slice(0, 200));
  return r.perdidos + r.enviadosDuasVezes + r.naFila + r.faltamNaAba1 + (r.faltamNaAba2 ?? 0);
}

const CASOS = {
  // Só a fila: as duas abas acrescentam sem parar, enquanto uma delas envia e retira.
  async fila(chrome) {
    zerar();
    const contexto = await chrome.novoContexto(), abas = [await chrome.aba(contexto, '/vazia'), await chrome.aba(contexto, '/vazia')], total = 250, hora = Date.now() + 1500;
    const [enviadas, outras] = await Promise.all(abas.map((aba, i) => aba.rodar(`
      const { criarFila } = await import('/src/dados/fila.js'), fila = criarFila(localStorage, 'hd_fila_x'), dormir = ms => new Promise(r => setTimeout(r, ms)), saiu = [];
      while (Date.now() < ${hora}) await dormir(1);
      addEventListener('storage', e => fila.mudouFora?.(e));
      let acabou = false;
      const enviar = async () => { for (let vazias = 0; vazias < 40;) { await navigator.locks.request('x', async () => { await fila.assentar?.(); const ops = fila.ler().slice(0, 5); if (!ops.length) { vazias += acabou; return; } vazias = 0; await dormir(2); saiu.push(...ops.map(o => o.id)); fila.retirar(${/retirar\(n\)|retirar: n/.test(readFileSync(join(APP, 'src/dados/fila.js'), 'utf8')) ? 'ops.length' : 'ops'}); }); await dormir(1); } };
      const envio = enviar();
      for (let n = 0; n < ${total}; n++) { fila.acrescentar([{ tipo: 'apagar', tabela: 'lancamentos', id: '${i}-' + n }]); await dormir(Math.random() * 4); }
      acabou = true; await envio; return saiu;`)));
    const saidas = [...enviadas, ...outras], distintas = new Set(saidas);
    const r = { acrescentadas: total * 2, nuncaEnviadas: total * 2 - distintas.size, enviadasDuasVezes: saidas.length - distintas.size };
    console.log('fila'.padEnd(12), JSON.stringify(r));
    return r.nuncaEnviadas + r.enviadasDuasVezes;
  },
  // Uma pessoa, uma aba de cada vez, com internet.
  async normal(chrome) {
    const [a, b] = await duasAbas(chrome), nomes = [];
    for (let i = 0; i < N; i++) for (const [aba, l] of [[a, 'a'], [b, 'b']]) { nomes.push(`${l}${i}.`); await lancar(aba, `${l}${i}.`); }
    return conferir('normal', [a, b], nomes);
  },
  async junto(chrome) {
    const [a, b] = await duasAbas(chrome), nomes = [];
    for (let i = 0; i < N; i++) { const hora = Date.now() + 700; nomes.push(`a${i}.`, `b${i}.`); await Promise.all([lancarAs(a, `a${i}.`, hora), lancarAs(b, `b${i}.`, hora + ATRASO)]); }
    return conferir('junto', [a, b], nomes);
  },
  // As duas sem internet; uma é recarregada no fim, ainda sem internet, e precisa mostrar tudo.
  async semInternet(chrome) {
    const [a, b] = await duasAbas(chrome), nomes = [];
    await Promise.all([a.internet(false), b.internet(false)]);
    for (let i = 0; i < N; i++) { const hora = Date.now() + 700; nomes.push(`a${i}.`, `b${i}.`); await Promise.all([lancarAs(a, `a${i}.`, hora), lancarAs(b, `b${i}.`, hora + ATRASO)]); }
    const guardados = new Set(await noAparelho(a)), telas = [await naTela(a), await naTela(b)];
    console.log('  sem internet: faltam no aparelho', nomes.filter(n => !guardados.has(n)).length, 'e na tela de cada aba', telas.map(t => nomes.filter(n => !t.includes(n)).length).join(' e '));
    await Promise.all([a.internet(true), b.internet(true)]);
    return await conferir('semInternet', [a, b], nomes) + nomes.filter(n => !guardados.has(n)).length;
  },
  // As abas são fechadas no instante em que gravam, sem internet; o app é aberto de novo depois.
  async fechada(chrome) {
    let ruins = 0;
    for (let vez = 0; vez < Math.ceil(N / 8); vez++) {
      const [a, b, contexto] = await duasAbas(chrome), nomes = ['a0.', 'b0.', 'a1.', 'b1.'];
      await lancar(a, 'a0.'); await espera(300); await lancar(b, 'b0.'); await espera(500);
      await Promise.all([a.internet(false), b.internet(false)]);
      const hora = Date.now() + 700, deixar = (aba, nome) => aba.rodar(`${NA_PAGINA} await preencher('${nome}', '1,00'); const b = await botao(/^Confirmar/); setTimeout(() => { while (Date.now() < ${hora}); b.click(); setTimeout(() => location.replace('/vazia')); }, 0);`);
      await Promise.all([deixar(a, 'a1.'), deixar(b, 'b1.')]);
      await espera(1500);
      await Promise.all([a.fechar(), b.fechar()]);
      const c = await chrome.aba(contexto, '/');
      ruins += await conferir('fechada', [c], nomes);
      await c.fechar();
    }
    return ruins;
  },
  // Uma aba com a versão anterior ainda aberta ao lado de uma nova.
  async antiga(chrome) {
    const [a, b] = await duasAbas(chrome, '/?antiga'), nomes = [];
    for (let i = 0; i < N; i++) { const hora = Date.now() + 700; nomes.push(`a${i}.`, `b${i}.`); await Promise.all([lancarAs(a, `a${i}.`, hora), lancarAs(b, `b${i}.`, hora + ATRASO)]); }
    await b.rodar(`document.dispatchEvent(new Event('visibilitychange'))`);
    return conferir('antiga', [a, b], nomes);
  },
};

let ruins = 0, chrome;
try {
  if (quais !== 'fila') {
    const r = spawnSync(process.execPath, [join(APP, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', dist, '--emptyOutDir'],
      { cwd: APP, encoding: 'utf8', env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${API}`, VITE_SUPABASE_ANON_KEY: 'chave-inventada' } });
    if (r.status) throw new Error(r.stdout + r.stderr);
  }
  await new Promise((ok, erro) => servidorDaApi.once('error', erro).listen(API, '127.0.0.1', ok));
  await new Promise((ok, erro) => site.once('error', erro).listen(PORTA, 'localhost', ok));
  chrome = await abrirChrome();
  for (const caso of quais.split(',')) ruins += await CASOS[caso](chrome);
} finally {
  await chrome?.fechar();
  for (const s of [servidorDaApi, site]) { s.closeAllConnections(); s.close(); }
  await espera(500);
  try { rmSync(temporaria, { recursive: true, force: true }); } catch { /* o Chrome ainda soltando os arquivos */ }
}
console.log(ruins ? `Falhou: ${ruins}` : 'Tudo certo.');
process.exitCode = ruins ? 1 : 0;
