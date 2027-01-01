// Confere a fila da Casa em duas abas de um navegador de verdade, com o localStorage, a trava e o evento `storage` dele.
// Os testes comuns não pegam o que acontece aqui: cada aba é um processo, e vê o que a outra gravou com atraso.
//
//   node scripts/conferir-duas-abas.mjs
//
// Leva cerca de um minuto e não faz parte do `npm test`. Usa o Chrome ou o Edge instalado (ou o de NAVEGADOR=caminho), num
// perfil temporário, sem dependência nova. O banco é o falso dos testes, num servidor local. Sai com erro se um gasto se
// perder, se repetir ou sumir da tela. FONTE=pasta usa outra cópia do repositório.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { casaFalsa, pessoa } from '../tests/apoio-casa.mjs';

const RAIZ = path.resolve(process.env.FONTE ?? path.join(import.meta.dirname, '..'));
const A = pessoa('a'), CASA = '10000000-0000-4000-8000-000000000001';
const esperar = ms => new Promise(r => setTimeout(r, ms));
const navegador = [process.env.NAVEGADOR, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(c => c && existsSync(c));
if (!navegador) throw new Error('Nenhum Chrome ou Edge encontrado. Diga onde está em NAVEGADOR.');

// ─── Servidor: o banco falso e os módulos do repositório, como estão ────────
let banco, api, atraso = 8, foraDoAr = false;
async function zerar() {
  banco = casaFalsa();
  api = banco.de(A);
  await api.chamar('casa_criar', { p_id: CASA });
}
const servidor = createServer(async (pedido, resposta) => {
  if (pedido.method === 'POST') {
    let corpo = '';
    for await (const parte of pedido) corpo += parte;
    const { nome, args } = JSON.parse(corpo);
    await esperar(1 + Math.random() * atraso);
    let saida;
    if (foraDoAr) saida = { code: 'XX000' };
    else try { saida = { data: await api.chamar(nome, args) }; } catch (e) { saida = { code: e.code ?? 'XX000' }; }
    await esperar(Math.random() * atraso);
    return resposta.end(JSON.stringify(saida));
  }
  if (/^\/src\/dados\/\w+\.js$/.test(pedido.url)) {
    resposta.setHeader('content-type', 'text/javascript');
    return resposta.end(readFileSync(path.join(RAIZ, pedido.url)));
  }
  resposta.setHeader('content-type', 'text/html');
  resposta.end('<!doctype html><title>aba</title>');
});
await new Promise(r => servidor.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${servidor.address().port}/`;

// ─── Navegador, pelo protocolo de depuração dele ────────────────────────────
const perfil = mkdtempSync(path.join(tmpdir(), 'duas-abas-'));
const processo = spawn(navegador, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`, '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', 'about:blank'], { stdio: 'ignore' });
const porta = path.join(perfil, 'DevToolsActivePort');
let falhas = 0;
try {
  for (let i = 0; !existsSync(porta) || !readFileSync(porta, 'utf8').includes('\n'); i++) { if (i > 150) throw new Error('O navegador não abriu.'); await esperar(100); }
  const [numero, caminho] = readFileSync(porta, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${numero}${caminho.trim()}`);
  await new Promise((ok, nao) => { ws.onopen = ok; ws.onerror = nao; });
  let n = 0;
  const abertos = new Map();
  ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { const [ok, nao] = abertos.get(m.id); abertos.delete(m.id); if (m.error) nao(new Error(m.error.message)); else ok(m.result); } };
  const enviar = (method, params = {}, sessionId) => new Promise((ok, nao) => { abertos.set(++n, [ok, nao]); ws.send(JSON.stringify({ id: n, method, params, sessionId })); });
  async function novaAba() {
    const { targetId } = await enviar('Target.createTarget', { url });
    const { sessionId } = await enviar('Target.attachToTarget', { targetId, flatten: true });
    return async (fn, ...args) => {
      const { result, exceptionDetails } = await enviar('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true }, sessionId);
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
  }
  const abas = [await novaAba(), await novaAba()];
  await esperar(500);
  const { product } = await enviar('Browser.getVersion');
  const { processInfo } = await enviar('SystemInfo.getProcessInfo');
  console.log(`${product}, ${processInfo.filter(p => p.type === 'renderer').length} processos de página\n`);

  const nasDuas = (fn, ...args) => Promise.all(abas.map((aba, k) => aba(fn, k, ...args)));
  async function comecar() {
    await nasDuas(() => { window.s?.parar(); });
    await abas[0](() => localStorage.clear());
    await zerar();
    await esperar(100);
    await nasDuas(async (k, uid) => {
      const { criarCasaSync, retratoComFila } = await import('/src/dados/casaSync.js');
      const api = { async chamar(nome, args = {}) {
        const r = await (await fetch('/', { method: 'POST', body: JSON.stringify({ nome, args }) })).json();
        if (r.code) throw Object.assign(new Error(r.code), { code: r.code });
        return r.data;
      } };
      window.s = criarCasaSync({ api, armazenamento: localStorage, uid, comTrava: fn => navigator.locks.request('casa-' + uid, fn) });
      window.meus = [];
      window.sumiu = new Set();
      window.lancar = (valor, mais) => { const id = s.lancar({ valor, categoria: 'mercado', data: '2027-04-10', pagoPor: uid }, mais); if (id) meus.push(id); return id; };
      await s.sincronizar();
      s.assinar(({ retrato, pendentes }) => { // o que esta aba lançou está sempre na tela dela, uma vez
        const vistos = new Map();
        for (const l of retratoComFila(retrato, pendentes).lancamentos) vistos.set(l.id, (vistos.get(l.id) ?? 0) + 1);
        for (const id of meus) if (vistos.get(id) !== 1) sumiu.add(id);
      });
    }, A.uid);
  }
  async function conferir(nome) {
    for (let i = 0; i < 4; i++) await nasDuas(() => s.sincronizar());
    await esperar(200);
    const ids = (await nasDuas(() => meus)).flat(), sumiram = (await nasDuas(() => sumiu.size)).reduce((a, b) => a + b);
    const naTela = await nasDuas(() => s.situacao().retrato.lancamentos.length);
    const noBanco = banco.casaDe(A.uid).lancamentos.map(l => l.id);
    const perdidos = ids.filter(id => !noBanco.includes(id)).length, repetidos = ids.length - new Set(ids).size + noBanco.length - new Set(ids).size + perdidos;
    const naFila = await abas[0](() => Object.keys(localStorage).filter(k => /^hd_casa_(fila|recusa)/.test(k) && localStorage[k] !== '[]').length);
    const bom = !perdidos && !repetidos && !sumiram && !naFila && naTela.every(t => t === noBanco.length);
    if (!bom) falhas++;
    console.log(`${bom ? 'ok   ' : 'FALHA'} ${nome}: ${ids.length} lançados, ${perdidos} perdidos, ${repetidos} repetidos, ${sumiram} sumiram da tela, ${naFila} na fila, ${naTela.join(' e ')} em cada aba`);
  }
  const afirmar = (nome, bom, detalhe) => { if (!bom) falhas++; console.log(`${bom ? 'ok   ' : 'FALHA'} ${nome}: ${detalhe}`); };

  for (const [nome, vezes, intervalo, rede, soUma] of [['as duas lançam a cada 0 a 20 ms', 300, 20, 8], ['as duas lançam a cada 0 a 300 ms, rede lenta', 60, 300, 80], ['uma lança e a outra só envia', 300, 20, 8, true]]) {
    atraso = rede;
    await comecar();
    await nasDuas(async (k, vezes, intervalo, soUma) => {
      for (let i = 0; i < vezes; i++) {
        if (soUma && k) s.sincronizar(); else lancar(1 + i);
        await new Promise(r => setTimeout(r, Math.random() * intervalo));
      }
    }, vezes, intervalo, soUma);
    await conferir(nome);
  }
  atraso = 8;
  await comecar();
  const naHora = async (k, quando, mais) => { while (Date.now() < quando); return lancar(5, mais); };
  for (let i = 0; i < 60; i++) { await nasDuas(naHora, Date.now() + 25); await esperar(30); }
  await conferir('as duas lançam no mesmo milissegundo');

  // O mesmo recusado, lançado de novo pelas duas no mesmo instante.
  await comecar();
  let recusados = 0, vazias = 0;
  for (let i = 0; i < 30; i++) {
    await abas[0](async uid => { s.lancar({ valor: 9, categoria: 'x', data: '2027-04-20', pagoPor: uid }); await s.sincronizar(); }, A.uid);
    await esperar(20);
    const id = await abas[1](() => s.situacao().recusados[0]?.id);
    if (id) recusados++;
    const ids = await nasDuas(naHora, Date.now() + 25, { noLugarDe: id });
    vazias += ids.filter(x => !x).length;
  }
  for (let i = 0; i < 3; i++) await nasDuas(() => s.sincronizar());
  const noBanco = banco.casaDe(A.uid).lancamentos.length;
  afirmar('o mesmo recusado lançado de novo nas duas', recusados === 30 && noBanco === 30, `${recusados} recusados viraram ${noBanco} gastos (${vazias} toques sem efeito)`);

  // Sair com a outra aba lançando e sem conseguir enviar: tudo o que ela deu como guardado foi mostrado a quem saiu.
  let semAviso = 0, lancados = 0, perguntas = 0;
  for (let i = 0; i < 20; i++) {
    await comecar();
    foraDoAr = true;
    const outra = abas[1](async duracao => {
      for (const fim = Date.now() + duracao; Date.now() < fim;) { try { lancar(1); } catch { /* a outra aba está saindo */ } await new Promise(r => setTimeout(r, Math.random() * 6)); }
      return meus;
    }, 150 + Math.random() * 500);
    await esperar(Math.random() * 100);
    const { vistos, vezes } = await abas[0](async uid => {
      const { contarFilaDaCasa, sairDaCasa } = await import('/src/dados/casaFila.js');
      let vistos = contarFilaDaCasa(localStorage, uid).ids, vezes = 1;
      for (;; vezes++) {
        await new Promise(r => setTimeout(r, Math.random() * 60)); // a pergunta aberta
        const r = await sairDaCasa(localStorage, uid, { vistos });
        if (r.situacao === 'saiu') { s.parar(); return { vistos, vezes }; }
        vistos = r.ids;
      }
    }, A.uid);
    const ids = await outra;
    foraDoAr = false;
    lancados += ids.length;
    perguntas += vezes;
    semAviso += ids.filter(id => !vistos.includes(id)).length;
  }
  afirmar('sair com a outra aba lançando sem internet, 20 vezes', lancados > 0 && semAviso === 0, `${lancados} dados como guardados, ${semAviso} apagados sem aparecer na pergunta (${perguntas} perguntas)`);

  // Sair numa aba com a outra lançando, enviando e lendo.
  let sobras = 0, depois = 0;
  for (let i = 0; i < 20; i++) {
    await comecar();
    const outra = abas[1](async () => { for (let j = 0; j < 40; j++) { try { lancar(1); } catch { return; } await new Promise(r => setTimeout(r, 2)); } });
    await esperar(10 + Math.random() * 40);
    await abas[0](async uid => { s.parar(); (await import('/src/dados/casaChaves.js')).apagarCopiaDaCasa(localStorage, uid); }, A.uid);
    await outra;
    await esperar(60);
    const contar = () => abas[0](() => Object.keys(localStorage).filter(k => !k.startsWith('hd_casa_saiu_')).length);
    sobras += await contar();
    await abas[0](async () => (await import('/src/dados/casaChaves.js')).limparCasaDeQuemSaiu?.(localStorage));
    depois += await contar();
  }
  afirmar('sair numa aba com a outra em uso, 20 vezes', depois === 0, `${sobras} chaves sobraram na hora, ${depois} depois de abrir sem sessão`);
  await enviar('Browser.close').catch(() => {});
} finally {
  processo.kill();
  servidor.closeAllConnections();
  servidor.close();
  await esperar(500);
  try { rmSync(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.log(`O perfil temporário ficou em ${perfil}`); }
}
console.log(falhas ? `\n${falhas} com falha` : '\nTudo certo');
process.exit(falhas ? 1 : 0);
