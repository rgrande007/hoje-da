// Para ensaiar o dia de ligar a Casa: o programa que está no ar, tirado do git, e as quatro migrações.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { memoria } from '../apoio-sync.mjs';

export const NO_AR = '185bfb6';
const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: RAIZ, encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
export const temNoGit = ref => { try { git('cat-file', '-e', `${ref}^{commit}`); return true; } catch { return false; } };

// As da pasta. Enquanto a 0006 não chega a ela, as mais novas estão em `casa-telas-mes`, menos a 0004, que só muda aqui.
export function migracoesDaCasa() {
  const pasta = join(RAIZ, 'supabase/migrations'), ref = process.env.MIGRACOES_DE ?? 'casa-telas-mes';
  const daCasa = nomes => nomes.map(n => n.split('/').pop()).filter(n => /^000[3-6]_/.test(n)).sort();
  const aqui = daCasa(readdirSync(pasta));
  if (aqui.length === 4 && !process.env.MIGRACOES_DE) return aqui.map(nome => ({ nome, sql: readFileSync(join(pasta, nome), 'utf8') }));
  if (!temNoGit(ref)) return null;
  return daCasa(git('ls-tree', '--name-only', ref, 'supabase/migrations/').trim().split('\n')).map(nome => ({ nome, sql: !process.env.MIGRACOES_DE && nome.startsWith('0004') ? readFileSync(join(pasta, nome), 'utf8') : git('show', `${ref}:supabase/migrations/${nome}`) }));
}

// Os comandos de um arquivo, um a um: `;` dentro de $$, de aspas, de comentário ou de `begin atomic` não separa.
export function comandos(sql) {
  const partes = [];
  let atual = '';
  for (const [parte] of sql.matchAll(/--[^\n]*|\$\$[\s\S]*?\$\$|'(?:[^']|'')*'|"[^"]*"|;|[^;$'"-]+|[\s\S]/g)) {
    if (parte.startsWith('--')) continue;
    if (parte !== ';' || /\bbegin atomic\b/i.test(atual) && !/;\s*end\s*$/i.test(atual)) { atual += parte; continue; }
    partes.push(atual.trim());
    atual = '';
  }
  return [...partes, atual.trim()].filter(Boolean);
}

// O programa de uma versão: `ref` do git, ou null para o desta pasta.
export async function programa(ref) {
  let pasta = RAIZ;
  if (ref) {
    pasta = mkdtempSync(join(tmpdir(), 'hd-no-ar-'));
    for (const nome of git('ls-tree', '-r', '--name-only', ref, 'src', 'tests/extrair.js', 'package.json').trim().split('\n')) {
      if (!/\.(jsx?|json)$/.test(nome)) continue;
      mkdirSync(dirname(join(pasta, nome)), { recursive: true });
      writeFileSync(join(pasta, nome), git('show', `${ref}:${nome}`));
    }
  }
  const modulo = nome => import(pathToFileURL(join(pasta, 'src/dados', nome)).href);
  const [{ criarApi }, { criarSincronizador }, cache, { prepararRestauracao }] = await Promise.all(['api.js', 'sessaoSync.js', 'cache.js', 'sincronizar.js'].map(modulo));
  return { ref, pasta, criarApi, criarSincronizador, cache, prepararRestauracao, carregar: createRequire(import.meta.url)(join(pasta, 'tests/extrair.js')).carregar };
}

// O cliente do Supabase, com o que `criarApi` usa, respondendo pelo Postgres embutido com o acesso da pessoa.
export function clienteDoBanco(banco, { uid, email }) {
  const rodar = async (sql, params) => JSON.parse(JSON.stringify((await banco.como(uid, email, sql, params)).rows));
  const valor = v => (v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v);
  function consulta(tabela) {
    const filtros = [], params = [], ordem = [];
    const p = v => `$${params.push(valor(v))}`;
    let acao = 'select', linhas, opcoes = {}, colunas = '*', faixa = null, uma = false;
    const onde = () => (filtros.length ? ` where ${filtros.join(' and ')}` : '');
    async function responder() {
      if (acao === 'select') {
        const todas = await rodar(`select ${colunas} from ${tabela}${onde()}${ordem.length ? ` order by ${ordem.join(', ')}` : ''}`, params);
        return { data: uma ? todas[0] ?? null : faixa ? todas.slice(faixa[0], faixa[1] + 1) : todas, count: todas.length };
      }
      if (acao === 'delete') return { data: await rodar(`delete from ${tabela}${onde()} returning id`, params) };
      if (acao === 'update') return { data: await rodar(`update ${tabela} set ${Object.entries(linhas).map(([c, v]) => `${c} = ${p(v)}`).join(', ')}${onde()} returning id`, params) };
      const c = Object.keys(linhas[0]); // um pedido só: uma linha recusada recusa todas
      return { data: await rodar(`insert into ${tabela} (${c.join(', ')}) values ${linhas.map(l => `(${c.map(n => p(l[n])).join(', ')})`).join(', ')} on conflict (id) do ${
        opcoes.ignoreDuplicates || c.length === 1 ? 'nothing' : `update set ${c.filter(n => n !== 'id').map(n => `${n} = excluded.${n}`).join(', ')}`} returning id`, params) };
    }
    const q = {
      select(c) { if (acao === 'select') colunas = c; return q; },
      upsert(l, o) { acao = 'insert'; linhas = [].concat(l); opcoes = o; return q; },
      update(l) { acao = 'update'; linhas = l; return q; },
      delete() { acao = 'delete'; return q; },
      eq(c, v) { filtros.push(`${c} = ${p(v)}`); return q; },
      is(c) { filtros.push(`${c} is null`); return q; },
      in(c, v) { filtros.push(`${c} = any(${p(v)})`); return q; },
      order(c) { ordem.push(c); return q; },
      range(de, ate) { faixa = [de, ate]; return q; },
      maybeSingle() { uma = true; return q; },
      then: (ok, erro) => responder().then(r => ({ error: null, status: 200, ...r }), e => ({ data: null, status: 400, error: Object.assign(new Error(e.message), { code: e.code }) })).then(ok, erro),
    };
    return q;
  }
  return { from: consulta, auth: { getSession: async () => ({ data: { session: { user: { id: uid, email } } }, error: null }) } };
}

// Um aparelho com o programa de uma versão: a API, a sincronização e as funções de tela dela.
export async function aparelhoDe(prog, banco, quem, { arm = memoria(), agora }) {
  const real = prog.criarApi(clienteDoBanco(banco, quem), quem.uid), rede = { caiu: false, perder: null };
  const api = Object.fromEntries(Object.entries(real).map(([nome, fn]) => [nome, async (...args) => {
    const semRede = () => Object.assign(new Error('Failed to fetch'), { semRede: true });
    if (rede.caiu) throw semRede();
    const r = await fn(...args);
    if (rede.perder === nome) { rede.perder = null; rede.caiu = true; throw semRede(); }
    return r;
  }]));
  const fixo = Date.parse(agora);
  const { ref } = prog;
  const tela = prog.carregar(['T', 'CATS', 'GRUPOS', 'getCat', 'emCentavos', 'grupoDaCategoria', 'fmtDateKey', 'diaDoApp', 'hojeDoApp', 'inicioDoCiclo', 'janelaDoCiclo', 'lancamentosDoCiclo', 'calcStats', 'arquivarCiclo',
    'preferenciasDe', ...(ref ? [] : ['CATS_NOVAS']), 'dataLancamentoISO', 'dataEditadaISO', 'temHoraReal', 'aplicarEdicao', 'estadoNovoCiclo', 'comLancamentosDepoisDoFim', 'estadoIniciado', 'planoDoEstado', 'mudancasDoPlano', 'aplicarPlano'],
  { Date: class extends Date { constructor(...a) { super(...(a.length ? a : [fixo])); } static now() { return fixo; } } });
  const sinc = prog.criarSincronizador({ api, armazenamento: arm, uid: quem.uid });
  const ap = { arm, api, rede, sinc, tela, estado: null };
  ap.mudar = novo => { sinc.guardar(novo); ap.estado = sinc.registrarMudanca(novo); };
  // Como o App: envia, baixa e troca o estado, até não haver o que refazer.
  ap.sincronizar = async () => {
    let erro;
    for (let i = 0; i < 4; i++) {
      const r = await sinc.sincronizarAgora();
      erro = r.erro;
      if (r.estado && sinc.podeSubstituir(ap.estado)) ap.estado = sinc.registrarMudanca(r.estado);
      if (erro) break;
    }
    return erro ?? null;
  };
  await sinc.abrir();
  ap.estado = JSON.parse(JSON.stringify(JSON.parse(arm.getItem(`hd_estado_${quem.uid}`))));
  ap.estado = sinc.registrarMudanca(ap.estado);
  return ap;
}
