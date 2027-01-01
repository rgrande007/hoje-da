// Acesso ao Supabase (src/dados/api.js), com um cliente falso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { criarApi, entrarComGoogle, sair, verificarAcesso } from '../src/dados/api.js';

const UID = '00000000-0000-4000-8000-00000000000a';
const RECUSA = { code: '42501', message: 'new row violates row-level security policy' };
const QUEDA = { error: { message: 'TypeError: Failed to fetch', code: '' }, status: 0 };

// Imita o encadeamento do supabase-js: cada chamada fica registrada e o `await` devolve o que
// `responder` disser. `responder` recebe { tabela, metodo, args } com tudo o que foi encadeado.
function clienteFalso(responder, sessao = { data: { session: { user: { id: UID } } }, error: null }) {
  const pedidos = [];
  return {
    pedidos,
    auth: { getSession: async () => sessao },
    from(tabela) {
      const pedido = { tabela, args: {}, ordem: [] };
      const elo = new Proxy({}, {
        get: (_, nome) => nome === 'then'
          ? (ok, falha) => {
              pedidos.push(pedido);
              return Promise.resolve({ data: null, error: null, status: 200, ...responder(pedido) }).then(ok, falha);
            }
          : (...args) => {
              if (nome === 'order') pedido.ordem.push(args[0]);
              else pedido.args[nome] = args;
              return elo;
            },
      });
      return elo;
    },
    rpc(funcao, args) {
      const pedido = { funcao, args };
      pedidos.push(pedido);
      return Promise.resolve({ data: null, error: null, status: 200, ...responder(pedido) });
    },
  };
}

const linhas = n => Array.from({ length: n }, (_, i) => ({ id: `id-${i}` }));
// Servidor que nunca devolve mais de `maximo` linhas, mesmo que se peçam mais.
const servidor = (todas, maximo) => ({ args }) => {
  const [de, ate] = args.range;
  return { data: todas.slice(de, Math.min(ate + 1, de + maximo)), count: todas.length };
};

test('listar junta todas as páginas, sem repetir nem pular', async () => {
  const todas = linhas(2300);
  const cliente = clienteFalso(servidor(todas, 1000));
  assert.deepEqual(await criarApi(cliente).listar('lancamentos'), todas);
  assert.deepEqual(cliente.pedidos.map(p => p.args.range[0]), [0, 1000, 2000]);
});

test('listar traz tudo mesmo se o servidor limitar a página a menos do que foi pedido', async () => {
  const todas = linhas(250);
  assert.deepEqual(await criarApi(clienteFalso(servidor(todas, 100))).listar('lancamentos'), todas);
});

test('listar faz um pedido só quando tudo cabe na primeira página, inclusive vazia ou cheia', async () => {
  for (const n of [0, 3, 1000]) {
    const cliente = clienteFalso(servidor(linhas(n), 1000));
    assert.equal((await criarApi(cliente).listar('ciclos')).length, n);
    assert.equal(cliente.pedidos.length, 1);
  }
});

test('listar termina se linhas sumirem do banco entre uma página e outra', async () => {
  const cliente = clienteFalso(({ args }) => ({ data: args.range[0] ? [] : linhas(1000), count: 1500 }));
  assert.equal((await criarApi(cliente).listar('lancamentos')).length, 1000);
});

test('listar usa uma ordem estável', async () => {
  const cliente = clienteFalso(servidor([], 1000));
  const api = criarApi(cliente);
  await api.listar('ciclos');
  await api.listar('lancamentos');
  assert.deepEqual(cliente.pedidos.map(p => p.ordem), [['inicio', 'id'], ['data', 'seq']]);
});

test('listar pede só as colunas que o app usa e, se for o caso, os lançamentos de um ciclo', async () => {
  const cliente = clienteFalso(servidor([], 1000));
  const api = criarApi(cliente);
  await api.listar('ciclos');
  await api.listar('lancamentos', { ciclo: 'c1' });
  const [ciclos, lancamentos] = cliente.pedidos.map(p => p.args);
  assert.equal(ciclos.select[0], 'id,inicio,dias,valor_livre_centavos,encerrado_em,total_gastos_centavos,total_entradas_centavos,saldo_final_centavos,criado_em');
  assert.equal(ciclos.eq, undefined);
  assert.equal(lancamentos.select[0], 'id,ciclo_id,tipo,valor_centavos,categoria,descricao,data,origem,seq');
  assert.deepEqual(lancamentos.eq, ['ciclo_id', 'c1']);
});

test('salvar envia em partes de 500, por id', async () => {
  const cliente = clienteFalso(() => ({}));
  const todas = linhas(1201);
  await criarApi(cliente).salvar('lancamentos', todas);
  assert.deepEqual(cliente.pedidos.map(p => p.args.upsert[0].length), [500, 500, 201]);
  assert.deepEqual(cliente.pedidos.flatMap(p => p.args.upsert[0]), todas);
  assert.ok(cliente.pedidos.every(p => p.args.upsert[1].onConflict === 'id'));
});

test('inserir não mexe no que já existe, e diz o que entrou', async () => {
  const cliente = clienteFalso(() => ({ data: [{ id: 'id-1' }] }));
  assert.deepEqual(await criarApi(cliente).inserir('ciclos', linhas(2)), ['id-1']);
  assert.deepEqual(cliente.pedidos[0].args.upsert[1], { onConflict: 'id', ignoreDuplicates: true });
});

test('atualizar troca só as colunas pedidas, sem criar, e diz o que existia', async () => {
  const cliente = clienteFalso(({ args }) => ({ data: args.in[1].slice(0, 1).map(id => ({ id })) }));
  const ids = linhas(150).map(l => l.id);
  assert.deepEqual(await criarApi(cliente).atualizar('ciclos', ids, { dias: 5 }, { se: { encerrado_em: null } }), ['id-0', 'id-100']);
  assert.deepEqual(cliente.pedidos.map(p => [p.args.update, p.args.is, p.args.upsert]), Array(2).fill([[{ dias: 5 }], ['encerrado_em', null], undefined]));
  await criarApi(cliente).atualizar('lancamentos', ids.slice(0, 1), { ciclo_id: 'b' }, { se: { ciclo_id: 'a' } });
  assert.deepEqual(cliente.pedidos.at(-1).args.eq, ['ciclo_id', 'a']);
  await criarApi(cliente).atualizar('lancamentos', ids.slice(0, 1), { categoria: null });
  assert.equal(cliente.pedidos.at(-1).args.is, undefined);
});

test('apagar envia em partes pequenas: os ids vão no endereço do pedido', async () => {
  const cliente = clienteFalso(() => ({}));
  const ids = linhas(250).map(l => l.id);
  await criarApi(cliente).apagar('ciclos', ids);
  assert.ok(cliente.pedidos.every(p => p.args.delete && p.args.in[0] === 'id' && p.args.in[1].length <= 100));
  assert.deepEqual(cliente.pedidos.flatMap(p => p.args.in[1]), ids);
});

test('falha numa parte posterior é lançada e interrompe o envio', async () => {
  let n = 0;
  const erro = { code: '23514', message: 'recusado' };
  const cliente = clienteFalso(() => (++n === 2 ? { error: erro, status: 400 } : {}));
  await assert.rejects(criarApi(cliente).salvar('lancamentos', linhas(1500)), e => e === erro);
  assert.equal(n, 2);
});

test('queda de conexão vem com semRede; recusa do banco vem como está', async () => {
  const caiu = criarApi(clienteFalso(() => ({ ...QUEDA })));
  for (const chamada of [() => caiu.listar('ciclos'), () => caiu.salvar('ciclos', linhas(1)),
    () => caiu.apagar('ciclos', ['x']), () => caiu.lerPerfil(), () => caiu.salvarPerfil({})]) {
    await assert.rejects(chamada(), e => e.semRede === true);
  }
  const recusou = criarApi(clienteFalso(() => ({ error: RECUSA, status: 403 })));
  await assert.rejects(recusou.salvar('ciclos', linhas(1)), e => e === RECUSA && !e.semRede);
});

test('sessão que não pôde ser renovada por falta de rede não vira pedido anônimo', async () => {
  const erro = Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 });
  const cliente = clienteFalso(() => ({}), { data: { session: null }, error: erro });
  await assert.rejects(criarApi(cliente).listar('ciclos'), e => e.semRede === true);
  assert.equal(cliente.pedidos.length, 0);
});

test('servidor fora do ar ao renovar a sessão não é falta de internet', async () => {
  for (const status of [500, 503]) {
    const erro = Object.assign(new Error('HTTP ' + status), { name: 'AuthRetryableFetchError', status });
    const cliente = clienteFalso(() => ({}), { data: { session: null }, error: erro });
    await assert.rejects(criarApi(cliente).listar('ciclos'), e => e === erro && !e.semRede);
    assert.equal(cliente.pedidos.length, 0);
  }
});

test('sem sessão, nada é enviado e o erro não é de rede', async () => {
  const cliente = clienteFalso(() => ({}), { data: { session: null }, error: null });
  await assert.rejects(criarApi(cliente).salvar('ciclos', linhas(1)), e => e instanceof Error && !e.semRede);
  assert.equal(cliente.pedidos.length, 0);
});

test('salvarPerfil grava na linha da própria pessoa; lerPerfil devolve a linha ou null', async () => {
  const cliente = clienteFalso(() => ({}));
  const api = criarApi(cliente);
  await api.salvarPerfil({ saldo_pendente_centavos: 10 });
  assert.deepEqual(cliente.pedidos[0].args.upsert, [{ saldo_pendente_centavos: 10, id: UID }, { onConflict: 'id' }]);
  assert.equal(await api.lerPerfil(), null);
  assert.deepEqual(cliente.pedidos[1].args.eq, ['id', UID]);
  const perfil = { id: UID, nome: 'Pessoa' };
  assert.equal(await criarApi(clienteFalso(() => ({ data: perfil }))).lerPerfil(), perfil);
});

// ─── Quem pode entrar ───────────────────────────────────────────────────────
const usuario = { id: UID, user_metadata: { full_name: 'Pessoa', avatar_url: 'https://exemplo.test/f.png' } };

test('quem já tem perfil entra sem gravar nada', async () => {
  const cliente = clienteFalso(() => ({ data: { id: UID } }));
  assert.equal(await verificarAcesso(criarApi(cliente), usuario), 'liberado');
  assert.equal(cliente.pedidos.length, 1);
});

test('autorizado sem perfil: cria o perfil com nome e foto da conta e entra', async () => {
  const cliente = clienteFalso(() => ({}));
  assert.equal(await verificarAcesso(criarApi(cliente), usuario), 'liberado');
  assert.deepEqual(cliente.pedidos[1].args.upsert[0],
    { nome: 'Pessoa', foto_url: 'https://exemplo.test/f.png', id: UID });
});

test('verificarAcesso entrega o perfil lido, ou um vazio para quem acabou de entrar', async () => {
  const lidos = [];
  const perfil = { id: UID, modo: 'so_eu' };
  await verificarAcesso(criarApi(clienteFalso(() => ({ data: perfil }))), usuario, p => lidos.push(p));
  await verificarAcesso(criarApi(clienteFalso(() => ({}))), usuario, p => lidos.push(p));
  const recusado = clienteFalso(({ args }) => (args.upsert ? { error: RECUSA, status: 403 } : {}));
  await verificarAcesso(criarApi(recusado), usuario, p => lidos.push(p));
  assert.deepEqual(lidos, [perfil, {}]);
});

test('perfil vazio e gravação recusada: não autorizado', async () => {
  const cliente = clienteFalso(({ args }) => (args.upsert ? { error: RECUSA, status: 403 } : {}));
  assert.equal(await verificarAcesso(criarApi(cliente), usuario), 'negado');
});

test('falta de rede ou outro erro não é tratado como falta de autorização', async () => {
  const caiu = clienteFalso(({ args }) => (args.upsert ? { ...QUEDA } : {}));
  await assert.rejects(verificarAcesso(criarApi(caiu), usuario), e => e.semRede === true);
  const quebrou = clienteFalso(({ args }) => (args.upsert ? { error: { code: 'XX000' }, status: 500 } : {}));
  await assert.rejects(verificarAcesso(criarApi(quebrou), usuario), e => e.code === 'XX000');
});

// ─── Entrar e sair ──────────────────────────────────────────────────────────
test('entrarComGoogle pede o Google e volta para o próprio endereço', async t => {
  globalThis.window = { location: { origin: 'https://exemplo.test' } };
  t.after(() => { delete globalThis.window; });
  let pedido;
  const cliente = resposta => ({ auth: { signInWithOAuth: async p => { pedido = p; return resposta; } } });
  await entrarComGoogle(cliente({ error: null }));
  assert.deepEqual(pedido, { provider: 'google', options: { redirectTo: 'https://exemplo.test' } });
  const erro = new Error('falhou');
  await assert.rejects(entrarComGoogle(cliente({ error: erro })), e => e === erro);
});

test('sair encerra só este aparelho', async () => {
  let pedido;
  await sair({ auth: { signOut: async p => { pedido = p; return { error: null }; } } });
  assert.deepEqual(pedido, { scope: 'local' });
});

test('api de uma pessoa não atende com a sessão de outra', async () => {
  const cliente = clienteFalso(() => ({}));
  await criarApi(cliente, UID).salvar('ciclos', linhas(1));
  const daOutra = criarApi(cliente, '00000000-0000-4000-8000-00000000000b');
  await assert.rejects(daOutra.salvar('ciclos', linhas(1)), e => !e.semRede);
  assert.equal(cliente.pedidos.length, 1);
});

test('a sessão trocar de pessoa no meio de uma chamada interrompe as partes seguintes', async () => {
  for (const [chamar, resposta] of [
    [api => api.listar('lancamentos'), { data: linhas(1000), count: 3000 }],
    [api => api.salvar('lancamentos', linhas(1500)), {}],
    [api => api.apagar('lancamentos', linhas(300).map(l => l.id)), {}],
  ]) {
    const sessao = { data: { session: { user: { id: UID } } }, error: null };
    const cliente = clienteFalso(() => {
      sessao.data = { session: { user: { id: '00000000-0000-4000-8000-00000000000b' } } };
      return resposta;
    }, sessao);
    await assert.rejects(chamar(criarApi(cliente, UID)), /outra pessoa/);
    assert.equal(cliente.pedidos.length, 1);
  }
});

// ─── Casa ───────────────────────────────────────────────────────────────────
test('chamar roda a função do banco com os argumentos e devolve o que ela respondeu', async () => {
  const cliente = clienteFalso(() => ({ data: { situacao: 'lancado' } }));
  assert.deepEqual(await criarApi(cliente, UID).chamar('casa_lancar', { p_valor: 10 }), { situacao: 'lancado' });
  await criarApi(cliente, UID).chamar('casa_abrir');
  assert.deepEqual(cliente.pedidos, [{ funcao: 'casa_lancar', args: { p_valor: 10 } }, { funcao: 'casa_abrir', args: {} }]);
});

test('chamar lança a queda com semRede e a recusa como veio, e não atende com a sessão de outra pessoa', async () => {
  await assert.rejects(criarApi(clienteFalso(() => ({ ...QUEDA }))).chamar('casa_ler'), e => e.semRede === true);
  await assert.rejects(criarApi(clienteFalso(() => ({ error: RECUSA, status: 403 }))).chamar('casa_ler'), e => e === RECUSA && !e.semRede);
  const cliente = clienteFalso(() => ({}));
  await assert.rejects(criarApi(cliente, '00000000-0000-4000-8000-00000000000b').chamar('casa_ler'), /outra pessoa/);
  const semSessao = clienteFalso(() => ({}), { data: { session: null }, error: null });
  await assert.rejects(criarApi(semSessao, UID).chamar('casa_ler'), e => !e.semRede);
  assert.deepEqual([cliente.pedidos, semSessao.pedidos], [[], []]);
});
