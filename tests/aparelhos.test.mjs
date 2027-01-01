// Uma pessoa com dois aparelhos, um deles atrasado: ele não desfaz o que é mais novo, não traz de volta o que foi
// apagado e nunca deixa dois ciclos abertos.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { chaveEstado } from '../src/dados/cache.js';
import { avisoDeEnvio, conferirDeTemposEmTempos, criarSincronizador, esperaDaConferencia, textoDoBloqueio } from '../src/dados/sessaoSync.js';
import { prepararRestauracao } from '../src/dados/sincronizar.js';
import { apiFalsa, falharEm, memoria, semRede } from './apoio-sync.mjs';

const uid = '00000000-0000-4000-8000-00000000000a';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const parar = () => new Promise(r => setTimeout(r));
const tx = (n, valor, dia = '2026-12-05', tipo = 'gasto') => ({ id: id(n), tipo, valor, descricao: `t${n}`, categoria: 'outros', data: `${dia}T15:00:00.000Z` });
const ciclo = (transacoes = [], extra = {}) => ({
  configurado: true, cicloId: id(900), valorMensal: 3000, diasDoMes: 10, dataInicio: '2026-12-01T03:00:00.000Z', transacoes, ciclosAnteriores: [], ...extra });
const somar = (lista, tipo) => lista.reduce((s, t) => s + (t.tipo === tipo ? t.valor : 0), 0);

// O que o app faz em cada gesto (ver estadoNovoCiclo e estadoIniciado, em main.jsx).
const encerrar = (s, { levar = true, em = '2026-12-10T15:00:00.000Z' } = {}) => {
  const totalGastos = somar(s.transacoes, 'gasto'), totalEntradas = somar(s.transacoes, 'extra'), saldoFinal = s.valorMensal + totalEntradas - totalGastos;
  return { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], saldoAnterior: levar ? saldoFinal : 0,
    ciclosAnteriores: [...s.ciclosAnteriores, { id: s.cicloId, dataInicio: s.dataInicio, dataFim: em, diasDoMes: s.diasDoMes, valorMensal: s.valorMensal, transacoes: s.transacoes, totalGastos, totalEntradas, saldoFinal }] };
};
const iniciar = (s, valor, dia = '2026-12-10') => ({ configurado: true, valorMensal: valor + (s.saldoAnterior || 0), diasDoMes: 30, dataInicio: `${dia}T03:00:00.000Z`, transacoes: [], ciclosAnteriores: s.ciclosAnteriores });
const lancar = t => s => ({ ...s, transacoes: [t, ...s.transacoes] });
const editar = (n, campos) => s => ({ ...s, transacoes: s.transacoes.map(t => t.id === id(n) ? { ...t, ...campos } : t) });
const excluir = n => s => ({ ...s, transacoes: s.transacoes.filter(t => t.id !== id(n)) });

async function dois(estado) {
  const banco = apiFalsa();
  await banco.salvarPerfil({ nome: 'x' });
  const abrir = async () => {
    const ap = { semRede: false, estado: null };
    // Cada aparelho tem a sua conexão com o mesmo banco. `perder`: grava, e a resposta não chega ('cai': nem o resto).
    const api = Object.fromEntries(Object.entries(banco).filter(([, v]) => typeof v === 'function').map(([nome, fn]) => [nome, async (...args) => {
      if (ap.semRede) throw semRede();
      await ap.aoGravar?.(nome, args[0]);
      const r = await fn(...args);
      if (ap.perder && /salvar|inserir|atualizar/.test(nome)) { ap.semRede = ap.perder === 'cai'; ap.perder = false; throw semRede(); }
      return r;
    }]));
    const arm = memoria();
    ap.reabrir = () => { ap.sinc = criarSincronizador({ api, armazenamento: arm, uid }); if (ap.estado) ap.estado = ap.sinc.registrarMudanca(structuredClone(ap.estado)); };
    ap.reabrir();
    ap.fazer = async fn => {
      const novo = fn(ap.estado);
      arm.setItem(chaveEstado(uid), JSON.stringify(novo));
      ap.estado = ap.sinc.registrarMudanca(novo);
      await parar();
    };
    ap.conferir = async () => {
      for (let i = 0; i < 3; i++) {
        const r = await ap.sinc.sincronizarAgora();
        if (r.estado && ap.sinc.podeSubstituir(ap.estado)) ap.estado = ap.sinc.registrarMudanca(r.estado);
        await parar();
      }
    };
    return ap;
  };
  const a = await abrir(), b = await abrir();
  await a.fazer(() => estado); await b.sinc.abrir(); b.estado = a.estado; await b.fazer(s => structuredClone(s)); await b.conferir();
  const c = { banco, a, b, abrir };
  c.linhas = () => [...banco.tabelas.lancamentos.values()].map(l => [l.descricao, l.valor_centavos]).sort();
  c.abertos = () => [...banco.tabelas.ciclos.values()].filter(x => !x.encerrado_em);
  c.todos = async () => { await a.conferir(); await b.conferir(); await a.conferir(); };
  return c;
}
const cotas = ap => ap.estado.valorMensal - somar(ap.estado.transacoes, 'gasto');

test('C1: a edição leva só o que a pessoa mudou', async () => {
  const c = await dois(ciclo([tx(1, 10)]));
  await c.a.fazer(editar(1, { valor: 100 }));
  await c.b.fazer(editar(1, { descricao: 'nova' }));
  assert.deepEqual(c.linhas(), [['nova', 10000]]);
});

test('C7: editar o que outro aparelho apagou não o traz de volta, e a pessoa fica sabendo', async () => {
  const c = await dois(ciclo([tx(1, 10)]));
  await c.a.fazer(excluir(1));
  await c.b.fazer(editar(1, { valor: 12 }));
  assert.deepEqual(c.linhas(), []);
  assert.match(c.b.sinc.novosAvisos(), /“t1” já tinha sido apagado em outro aparelho/);
  assert.equal(c.b.sinc.novosAvisos(), null);
  assert.equal(c.b.sinc.situacao().refazer, true); // o aparelho baixa de novo sozinho
  await c.b.conferir();
  assert.deepEqual(c.b.estado.transacoes, []);
});

test('C7: reenviar o que já tinha chegado não desfaz a mudança de outro aparelho', async () => {
  const c = await dois(ciclo());
  c.a.perder = true;
  await c.a.fazer(lancar(tx(1, 10)));
  assert.equal(c.a.sinc.situacao().pendentes, 1);
  await c.b.conferir();
  await c.b.fazer(editar(1, { valor: 25 }));
  await c.todos();
  assert.deepEqual(c.linhas(), [['t1', 2500]]);
  assert.equal(c.a.sinc.novosAvisos(), null);
});

test('perder o acesso não parece um lançamento apagado: a mudança continua na fila', async () => {
  const c = await dois(ciclo([tx(1, 10)]));
  c.banco.falha = ({ metodo, campos }) => { if (campos) c.banco.tabelas.lancamentos.clear(); return metodo === 'lerPerfil' && Object.assign(new Error('x'), { code: '42501' }); };
  await c.b.fazer(editar(1, { valor: 12 }));
  assert.equal(c.b.sinc.situacao().pendentes, 1);
  assert.equal(c.b.sinc.novosAvisos(), null);
});

test('C2: encerrar nos dois, com ou sem internet, deixa um ciclo aberto e cada gasto conta uma vez', async () => {
  for (const offline of [false, true]) {
    const c = await dois(ciclo([tx(1, 100)]));
    c.b.semRede = offline;
    await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000)); await c.a.fazer(lancar(tx(2, 7, '2026-12-11')));
    await c.b.fazer(encerrar); await c.b.fazer(s => iniciar(s, 1000)); await c.b.fazer(lancar(tx(3, 9, '2026-12-11')));
    c.b.semRede = false;
    await c.todos();
    assert.equal(c.abertos().length, 1);
    assert.equal(c.banco.tabelas.ciclos.size, 2);
    assert.deepEqual([cotas(c.a), cotas(c.b)], [3884, 3884]); // 1000 + 2900 − 7 − 9
    assert.equal(c.b.sinc.novosAvisos(), null);
  }
});

test('C2: um leva o saldo e o outro começa do zero: continua um ciclo só', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000)); await c.a.fazer(lancar(tx(2, 7, '2026-12-11')));
  await c.b.fazer(s => encerrar(s, { levar: false })); await c.b.fazer(s => iniciar(s, 500, '2026-12-12')); await c.b.fazer(lancar(tx(3, 9, '2026-12-13')));
  c.b.semRede = false;
  await c.todos();
  assert.equal(c.abertos().length, 1);
  assert.deepEqual(c.a.estado.transacoes.map(t => t.valor).sort(), [7, 9]);
  assert.deepEqual(c.a.estado, c.b.estado);
  assert.equal(c.a.estado.ciclosAnteriores.length, 1);
});

test('C2: outro valor no ciclo já iniciado: vale o da conta, e a pessoa fica sabendo', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  await c.b.fazer(encerrar); await c.b.fazer(s => iniciar(s, 2000));
  c.b.semRede = false;
  await c.todos();
  assert.equal(c.b.estado.valorMensal, 3900);
  assert.match(c.b.sinc.novosAvisos(), /já tinha sido iniciado em outro aparelho/);
});

test('os dois encerram sabendo de gastos diferentes: o saldo levado é o do ciclo encerrado, com todos os gastos', async () => {
  for (const levarB of [true, false]) {
    for (const naTelaDoValor of [false, true]) { // a conta responde antes ou depois de a pessoa digitar o valor
      const c = await dois(ciclo([tx(1, 100)]));
      c.a.semRede = true;
      await c.a.fazer(lancar(tx(2, 500)));
      await c.a.fazer(encerrar);
      if (!naTelaDoValor) await c.a.fazer(s => iniciar(s, 1000));
      const iguais = levarB && !naTelaDoValor;
      await c.b.fazer(s => encerrar(s, { levar: levarB, em: '2026-12-10T18:00:00.000Z' })); if (iguais) await c.b.fazer(s => iniciar(s, 1000));
      c.a.semRede = false;
      if (naTelaDoValor) { await c.a.sinc.sincronizarAgora(); await c.a.fazer(s => iniciar(s, 1000)); }
      await c.todos();
      for (const ap of [c.a, c.b]) assert.deepEqual([ap.estado.valorMensal, ap.estado.ciclosAnteriores[0].saldoFinal, c.abertos().length], [3400, 2400, 1], `${levarB} ${naTelaDoValor}`);
      assert.equal(c.a.sinc.novosAvisos(), null); // o mesmo valor digitado, nada a dizer
    }
  }
});

test('a resposta perdida ao encerrar não perde o saldo a levar', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.a.perder = true;
  await c.a.fazer(encerrar);
  await c.todos();
  assert.equal(c.b.estado.saldoAnterior, 2900);
  assert.equal(c.a.estado.saldoAnterior, 2900);
});

test('C4: gasto atrasado entra nos totais do ciclo encerrado e sai do saldo levado', async () => {
  for (const antesDeIniciar of [true, false]) {
    const c = await dois(ciclo([tx(1, 100)]));
    c.b.semRede = true;
    await c.b.fazer(lancar(tx(2, 500)));
    await c.a.fazer(encerrar);
    if (!antesDeIniciar) await c.a.fazer(s => iniciar(s, 1000));
    c.b.semRede = false;
    await c.todos();
    if (antesDeIniciar) { // o saldo à espera é o de quando a pessoa encerrou: só muda, uma vez, com o próximo ciclo criado
      assert.deepEqual([c.a.estado.saldoAnterior, c.a.estado.ciclosAnteriores[0].saldoFinal, c.a.estado.ciclosAnteriores[0].transacoes.length], [2900, 2900, 2]); await c.a.fazer(s => iniciar(s, 1000)); await c.todos(); }
    for (const ap of [c.a, c.b]) {
      const [anterior] = ap.estado.ciclosAnteriores;
      assert.deepEqual([anterior.totalGastos, anterior.saldoFinal, ap.estado.valorMensal, ap.estado.transacoes.length], [600, 2400, 3400, 0]);
    }
  }
});

test('C4: gasto que chega à conta enquanto a pessoa digita o valor do próximo ciclo sai do saldo levado', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.b.fazer(lancar(tx(2, 500)));
  await c.a.fazer(encerrar);
  c.b.semRede = false;
  await c.b.conferir(); // A está na tela do valor e não baixa nada
  await c.a.fazer(s => iniciar(s, 1000));
  await c.todos();
  for (const ap of [c.a, c.b]) assert.deepEqual([ap.estado.ciclosAnteriores[0].saldoFinal, ap.estado.valorMensal], [2400, 3400]);
});

test('C4: começando do zero, o gasto atrasado só mexe no ciclo dele', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.b.fazer(lancar(tx(2, 500)));
  await c.a.fazer(s => encerrar(s, { levar: false })); await c.a.fazer(s => iniciar(s, 1000));
  c.b.semRede = false;
  await c.todos();
  assert.deepEqual([c.a.estado.ciclosAnteriores[0].saldoFinal, c.a.estado.valorMensal], [2400, 1000]);
});

test('C4: gasto feito dias depois do encerramento, no aparelho sem internet, conta no ciclo atual', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.b.fazer(lancar(tx(2, 50, '2026-12-14')));
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  c.b.semRede = false;
  await c.todos();
  assert.deepEqual([c.a.estado.ciclosAnteriores[0].saldoFinal, c.a.estado.valorMensal, cotas(c.a), cotas(c.b)], [2900, 3900, 3850, 3850]);
});

test('edição à espera num aparelho, de um lançamento que passou para o ciclo novo no outro: muda o valor e não o leva de volta', async () => {
  for (const jaEditado of [false, true]) {
    const tardio = tx(2, 80, '2026-12-12');
    const c = await dois(ciclo([tardio, tx(1, 100)]));
    c.b.semRede = true;
    await c.b.fazer(editar(2, { valor: 90 }));
    if (jaEditado) await c.b.fazer(editar(2, { descricao: 'nova' }));
    // Como estadoIniciado faz ao começar do zero: o lançamento vai para o ciclo novo.
    await c.a.fazer(s => encerrar(s, { levar: false, em: '2026-12-12T18:00:00.000Z' }));
    await c.a.fazer(s => {
      const [velho] = s.ciclosAnteriores;
      return { ...iniciar({ ...s, ciclosAnteriores: [{ ...velho, transacoes: velho.transacoes.filter(t => t.id !== tardio.id), totalGastos: 100, saldoFinal: 2900 }] }, 1000, '2026-12-11'), transacoes: [tardio] };
    });
    c.b.semRede = false;
    await c.todos();
    for (const ap of [c.a, c.b]) {
      const [anterior] = ap.estado.ciclosAnteriores;
      assert.deepEqual([ap.estado.transacoes.map(t => t.valor), anterior.transacoes.length, anterior.totalGastos, anterior.saldoFinal], [[90], 1, 100, 2900]);
    }
  }
});

test('C4: "Editar ciclo" num aparelho atrasado não reabre nem muda o ciclo encerrado', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  await c.b.fazer(s => ({ ...s, valorMensal: 3500 }));
  await c.todos();
  assert.equal(c.abertos().length, 1);
  assert.deepEqual([c.b.estado.valorMensal, c.b.estado.ciclosAnteriores[0].valorMensal, c.b.estado.ciclosAnteriores[0].saldoFinal], [3900, 3000, 2900]);
  assert.match(c.b.sinc.novosAvisos(), /já tinha sido encerrado em outro aparelho/);
});

test('cancelar o novo ciclo continua reabrindo o que a pessoa acabou de encerrar', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  const antes = c.a.estado;
  await c.a.fazer(encerrar); await c.a.fazer(() => antes);
  await c.todos();
  assert.deepEqual([c.a.estado.configurado, c.b.estado.configurado, c.a.estado.valorMensal, c.abertos().length], [true, true, 3000, 1]);
});

test('encerrar e cancelar num aparelho atrasado não reabre o ciclo que o outro já encerrou', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  const antes = c.b.estado;
  await c.b.fazer(encerrar); await c.b.fazer(() => antes);
  await c.a.fazer(s => encerrar(s, { em: '2026-12-10T18:00:00.000Z' }));
  c.b.semRede = false;
  await c.b.conferir();
  assert.deepEqual([c.abertos().length, c.b.estado.saldoAnterior], [0, 2900]); // o saldo de A continua à espera
  await c.a.fazer(s => iniciar(s, 1000));
  await c.todos();
  assert.deepEqual([c.a.estado.valorMensal, c.b.estado.valorMensal, c.b.estado.ciclosAnteriores.length], [3900, 3900, 1]);
});

test('cancelar atrasado não reabre um ciclo cujo seguinte outro aparelho já iniciou', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  const antes = c.a.estado;
  await c.a.fazer(encerrar);
  await c.b.conferir();
  c.a.semRede = true;
  await c.a.fazer(() => antes);
  await c.b.fazer(s => iniciar(s, 1000)); // o encerramento era de A, e o ciclo seguinte é de B
  c.a.semRede = false;
  await c.todos();
  for (const ap of [c.a, c.b]) assert.deepEqual([ap.estado.valorMensal, ap.estado.ciclosAnteriores.length, ap.estado.ciclosAnteriores[0].saldoFinal], [3900, 1, 2900]);
  assert.match(c.a.sinc.novosAvisos(), /já tinha sido encerrado em outro aparelho/);
});

test('o ciclo que os dois iniciaram e encerraram não aparece duas vezes', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.a.semRede = true;
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  await c.a.fazer(s => encerrar(s, { levar: false, em: '2026-12-12T15:00:00.000Z' })); await c.a.fazer(s => iniciar(s, 1200, '2026-12-12'));
  await c.b.fazer(encerrar); await c.b.fazer(s => iniciar(s, 900)); await c.b.fazer(s => encerrar(s, { em: '2026-12-12T18:00:00.000Z' }));
  c.a.semRede = false;
  await c.todos();
  assert.deepEqual([c.banco.tabelas.ciclos.size, c.a.estado.valorMensal, c.b.estado.valorMensal, c.abertos().length], [3, 1200, 1200, 1]);
});

test('sem ciclo aberto, iniciar um sempre funciona, mesmo se o seguinte do ciclo anterior já existiu', async () => {
  for (const visto of [true, false]) { // o aparelho sabe, ou não, que o ciclo seguinte já existiu
    const c = await dois(ciclo([tx(1, 100)]));
    await c.a.fazer(s => encerrar(s, { levar: false })); await c.a.fazer(s => iniciar(s, 1000));
    await c.a.fazer(s => encerrar(s, { levar: false, em: '2026-12-12T15:00:00.000Z' }));
    const [um, dois_] = c.a.estado.ciclosAnteriores;
    // Reaberto e encerrado de novo (a versão antiga do app faz isso): o seguinte dele já existe, e acabou.
    const estado = { ...c.a.estado, ciclosAnteriores: visto ? [dois_, um] : [um] };
    c.a.sinc = null;
    const n = await c.abrir();
    n.estado = estado;
    if (visto) { await n.sinc.abrir(); await n.fazer(() => estado); } else await n.fazer(() => estado);
    await n.fazer(s => iniciar(s, 1500, '2026-12-13')); await n.fazer(lancar(tx(5, 5, '2026-12-13')));
    await n.conferir();
    assert.deepEqual([c.abertos().length, n.estado.configurado, n.estado.valorMensal, n.estado.transacoes.length], [1, true, 1500, 1], String(visto));
    await n.conferir();
    assert.equal(n.estado.valorMensal, 1500);
  }
});

test('o valor de um ciclo que foi juntado ao de outro aparelho não some sem aviso', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  await c.b.fazer(s => encerrar(s, { levar: false })); await c.b.fazer(s => iniciar(s, 500));
  c.b.semRede = false;
  await c.b.conferir();
  for (const x of c.banco.tabelas.ciclos.values()) x.criado_em = '2026-12-10T15:00:00Z'; // passou o tempo de uma cópia sendo recuperada
  await c.todos();
  assert.equal(c.abertos().length, 1);
  assert.equal([c.a, c.b].filter(ap => /já tinha sido iniciado em outro aparelho/.test(ap.sinc.novosAvisos() ?? '')).length, 1);
});

test('falha ao gravar o conserto: a conta aparece como está, e o próximo download conserta', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.b.fazer(lancar(tx(2, 500)));
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  c.b.semRede = false;
  c.banco.falha = falharEm('salvar', 'ciclos');
  await c.todos();
  assert.equal(c.a.estado.valorMensal, 3900);
  assert.equal(c.a.estado.ciclosAnteriores[0].transacoes.length, 2);
  c.banco.falha = null;
  await c.todos();
  assert.equal(c.a.estado.valorMensal, 3400);
});

// B tem um gasto que não chegou; A encerra e inicia outro. `durante(c)` roda quando B vai gravar o conserto dos ciclos.
async function consertoDisputado(durante) {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  await c.b.fazer(lancar(tx(2, 500)));
  await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
  c.b.semRede = false;
  let vez = 0;
  c.b.aoGravar = async (nome, tabela) => { if (tabela === 'ciclos' && /salvar|atualizar/.test(nome)) await durante(c, ++vez); };
  await c.b.conferir();
  c.b.aoGravar = null;
  return c;
}

test('"Recomeçar do zero" durante o conserto de outro aparelho: os ciclos não voltam', async () => {
  const c = await consertoDisputado((c, vez) => vez === 1 && c.a.fazer(() => ({ configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], ciclosAnteriores: [] })));
  await c.todos();
  assert.equal(c.banco.tabelas.ciclos.size, 0);
  assert.equal(c.b.estado.configurado, false);
});

test('valor do ciclo mudado durante o conserto de outro aparelho: vale o que a pessoa digitou', async () => {
  // Se a diferença ainda não tinha saído do valor, sai do que foi digitado, como se o gasto chegasse depois da edição.
  for (const [quando, valor] of [[1, 4500], [2, 5000]]) {
    const c = await consertoDisputado((c, vez) => vez === quando && c.a.fazer(s => ({ ...s, valorMensal: 5000 })));
    await c.todos();
    assert.deepEqual([c.a.estado.valorMensal, c.b.estado.valorMensal, c.a.estado.ciclosAnteriores[0].saldoFinal], [valor, valor, 2400]);
  }
});

test('ciclo encerrado durante o conserto de outro aparelho: o saldo levado continua certo nos dois', async () => {
  for (const quando of [1, 2]) {
    const c = await consertoDisputado((c, vez) => vez === quando && c.a.fazer(encerrar));
    await c.a.fazer(s => iniciar(s, 100, '2026-12-12'));
    await c.todos();
    for (const ap of [c.a, c.b]) assert.deepEqual([ap.estado.valorMensal, ...ap.estado.ciclosAnteriores.map(x => [x.valorMensal, x.saldoFinal])], [3500, [3000, 2400], [3400, 3400]], `gravação ${quando}`);
  }
});

test('conserto que para entre um ciclo e outro: o próximo download termina, mesmo com o app reaberto', async () => {
  for (const chegou of [false, true]) { // a gravação que falhou chegou ou não à conta
    const c = await consertoDisputado((c, vez) => {
      if (vez !== 2) return;
      if (chegou) c.b.perder = 'cai';
      else { c.b.semRede = true; throw semRede(); }
    });
    assert.equal(c.b.estado.valorMensal, 3900); // mostra a conta como estava
    c.b.reabrir();
    c.b.semRede = false;
    await c.todos();
    assert.deepEqual([c.a.estado.valorMensal, c.b.estado.valorMensal, c.b.estado.ciclosAnteriores[0].saldoFinal], [3400, 3400, 2400]);
  }
});

test('conserto que para no meio, e outro aparelho traz mais um gasto atrasado antes de ele voltar: nada se perde nem conta duas vezes', async () => {
  for (const vez of [1, 2]) {
    for (const chegou of [false, true]) {
      const c = await dois(ciclo([tx(1, 100)]));
      const x = await c.abrir(); // um terceiro aparelho
      x.estado = structuredClone(c.a.estado); await x.sinc.abrir(); await x.fazer(s => s); await x.conferir();
      c.b.semRede = x.semRede = true;
      await c.b.fazer(lancar(tx(2, 500))); await x.fazer(lancar(tx(3, 40)));
      await c.a.fazer(encerrar); await c.a.fazer(s => iniciar(s, 1000));
      c.b.semRede = false;
      let n = 0;
      c.b.aoGravar = (nome, tabela) => {
        if (tabela !== 'ciclos' || nome !== 'atualizar' || ++n !== vez) return;
        if (chegou) c.b.perder = 'cai';
        else { c.b.semRede = true; throw semRede(); }
      };
      await c.b.conferir();
      c.b.aoGravar = null;
      x.semRede = false;
      await x.conferir();
      c.b.semRede = false;
      await c.todos(); await x.conferir();
      for (const ap of [c.a, c.b, x]) assert.deepEqual([ap.estado.valorMensal, ap.estado.ciclosAnteriores[0].saldoFinal], [3360, 2360], `${vez} ${chegou}`);
    }
  }
});

test('C10: o ciclo foi apagado em outro aparelho: uma explicação e uma ação para todos', async () => {
  const c = await dois(ciclo([tx(1, 100)]));
  c.b.semRede = true;
  for (const n of [2, 3, 4, 5]) await c.b.fazer(lancar(tx(n, n)));
  c.banco.tabelas.lancamentos.clear(); c.banco.tabelas.ciclos.clear(); // "Recomeçar do zero" em A
  c.b.semRede = false;
  await c.b.conferir();
  const s = c.b.sinc.situacao();
  assert.equal(s.semCiclo.length, 4);
  assert.equal(avisoDeEnvio(s).texto, 'O ciclo foi apagado em outro aparelho. Toque para ver.');
  const t = textoDoBloqueio(s.bloqueada, { dinheiro: v => `R$ ${v}`, dia: d => d }, s);
  assert.equal(t.titulo, 'O ciclo foi apagado');
  assert.match(t.motivo, /^O ciclo em que você estava foi apagado em outro aparelho\. Estes 4 lançamentos/);
  assert.equal(t.item, '“t2” (R$ 2), “t3” (R$ 3), “t4” (R$ 4) e mais 1');
  assert.equal(t.botao, 'Tirar os 4 deste aparelho');

  const troca = await c.b.sinc.descartarBloqueada(s.bloqueada);
  c.b.estado = c.b.sinc.registrarMudanca(troca.depois);
  await c.b.conferir();
  assert.deepEqual([c.b.sinc.situacao().pendentes, c.b.estado.configurado, c.linhas()], [0, false, []]);
});

test('C10: uma recusa por outro motivo continua tratando um item por vez', async () => {
  const c = await dois(ciclo());
  c.banco.falha = ({ metodo, tabela }) => metodo === 'salvar' && tabela === 'lancamentos' && Object.assign(new Error('x'), { code: '23514', status: 400 });
  await c.b.fazer(lancar(tx(2, 2)));
  await c.b.fazer(lancar(tx(3, 3)));
  const s = c.b.sinc.situacao();
  assert.equal(s.semCiclo, null);
  assert.equal(textoDoBloqueio(s.bloqueada, { dinheiro: v => `R$ ${v}`, dia: d => d }, s).botao, 'Descartar este lançamento');
});

const MIN = 60000;
test('C3: em uso confere em menos de um minuto; parado, a cada cinco; com falhas, espaça até dez', () => {
  const faixa = opcoes => [0, 1].map(sorteio => esperaDaConferencia({ sorteio, ...opcoes }) / 1000);
  assert.deepEqual(faixa({}), [36, 54]);
  assert.deepEqual(faixa({ semUso: 5 * MIN }), [240, 360]);
  assert.deepEqual(faixa({ falhas: 1 }), [72, 108]);
  assert.deepEqual(faixa({ falhas: 30 }), [480, 720]);
});

test('C3: confere enquanto está à vista, para escondido, espaça ao falhar e confere na volta de quem ficou parado', async () => {
  let agora = 0, visivel = true, erro = null, relogio = null, vezes = 0;
  const c = conferirDeTemposEmTempos({
    conferir: async () => { vezes++; return erro; }, podeConferir: () => visivel, agora: () => agora, sorteio: 0.5,
    esperar: (fn, ms) => { relogio = { fn, ms }; return relogio; }, cancelar: r => { if (r === relogio) relogio = null; },
  });
  const vencer = async () => { const r = relogio; relogio = null; agora += r.ms; await r.fn(); };
  assert.equal(relogio.ms, 45000);
  await vencer();
  assert.deepEqual([vezes, relogio.ms], [1, 45000]);
  erro = new Error('x');
  await vencer(); await vencer();
  assert.equal(relogio.ms, 180000);
  visivel = false; c.avaliar();
  assert.equal(relogio, null);
  visivel = true; erro = null; c.avaliar();
  await vencer();
  agora += 6 * MIN; c.avaliar();
  assert.equal(relogio.ms, 300000);
  const antes = vezes;
  c.usou(); await parar();
  assert.deepEqual([vezes, relogio.ms], [antes + 1, 45000]);
  c.usou();
  assert.equal(vezes, antes + 1);
  c.parar();
  assert.equal(relogio, null);
});

// ─── No App ───
const { SCRIPT } = createRequire(import.meta.url)('./extrair.js');
const trecho = (de, ate) => { const i = SCRIPT.indexOf(de); assert.ok(i >= 0, de); return SCRIPT.slice(i, SCRIPT.indexOf(ate, i)); };

test('C3: antes de editar confere a conta, sem esperar pela rede lenta nem agir em outra tela', async () => {
  const rodar = async ({ ha = 20000, sincronizar = async () => {}, bloqueada = null, onLine = true } = {}) => {
    const feito = { conferiu: 0, agiu: 0, avisos: [] };
    const ctx = vm.createContext({
      sinc: { situacao: () => ({ bloqueada }), conferidaHa: () => ha }, navigator: { onLine }, setTimeout, TELAS: { config: 'config', fechamento: 'fechamento' },
      telaRef: { current: 'historico' }, conferindoRef: { current: false }, acoesDaContaRef: { current: { agir: () => { feito.agiu++; } } },
      showSnackbar: m => feito.avisos.push(m), sincronizar: () => { feito.conferiu++; return sincronizar(ctx); },
    });
    const inicio = Date.now();
    await vm.runInContext(`${trecho('async function comContaConferida(', 'async function sincronizar(')}Promise.all([comContaConferida(a => a.agir()), comContaConferida(a => a.agir())])`, ctx);
    return { ...feito, ms: Date.now() - inicio };
  };
  const normal = await rodar();
  assert.deepEqual([normal.conferiu, normal.agiu], [1, 1]); // o toque duplo vale uma vez
  const lenta = await rodar({ sincronizar: () => new Promise(() => {}) });
  assert.equal(lenta.agiu, 1);
  assert.ok(lenta.ms < 1500, `${lenta.ms} ms`);
  for (const sem of [{ ha: 5000 }, { onLine: false }, { bloqueada: {} }]) assert.equal((await rodar(sem)).conferiu, 0);
  const encerrou = await rodar({ sincronizar: async ctx => { ctx.telaRef.current = 'config'; } });
  assert.deepEqual([encerrou.agiu, encerrou.avisos], [0, ['O ciclo já foi encerrado em outro aparelho.']]);
  const saiu = await rodar({ sincronizar: async ctx => { ctx.telaRef.current = 'gasto'; } });
  assert.deepEqual([saiu.agiu, saiu.avisos], [0, []]);
});

test('C8: sem ciclo, as boas-vindas e a configuração dizem de quem é a conta e deixam sair, em cada formato', () => {
  assert.match(trecho('const contaSemCiclo =', ';\n'), /onSair && !state\.configurado && !prevStateRef\.current\s+\? <ContaAtual [^>]*onSair=\{pedirSaida\}/);
  assert.ok(SCRIPT.includes('<OnboardingScreen onComecar={handleOnboardingVisto} conta={contaSemCiclo(true)} />'));
  assert.match(SCRIPT, /<TelaConfig [^\n]*conta=\{comCasa && [^\n]*\{contaSemCiclo\(\)\}<\/> : contaSemCiclo\(\)\}/);
  for (const nome of ['OnboardingScreen', 'TelaConfig']) {
    const corpo = trecho(`\nfunction ${nome}(`, '\n}\n');
    assert.equal(corpo.split('{conta}').length - 1, 2, `${nome}: uma vez na coluna única e uma em duas partes`);
  }
});

// ─── Conferência leve, de tempos em tempos ──────────────────────────────────
const comArquivo = () => ciclo([tx(1, 10)], { ciclosAnteriores: [{ id: id(800), dataInicio: '2026-11-20T03:00:00.000Z', dataFim: '2026-11-30T15:00:00.000Z',
  diasDoMes: 10, valorMensal: 100, totalGastos: 40, totalEntradas: 0, saldoFinal: 60, transacoes: [tx(80, 40, '2026-11-25')] }] });
const leituras = (banco, desde) => banco.chamadas.slice(desde).filter(c => /listar/.test(c.metodo ?? c[0])).map(c => (c.metodo ?? c[0]) + ' ' + (c.tabela ?? c[1])).sort();
const leve = async ap => {
  const r = await ap.sinc.sincronizarAgora({ leve: true });
  if (r.estado && ap.sinc.podeSubstituir(ap.estado)) ap.estado = ap.sinc.registrarMudanca(r.estado);
  await parar();
};

test('conferência leve: sem novidade, lê só os ciclos, o perfil e os lançamentos do ciclo aberto', async () => {
  const c = await dois(comArquivo());
  const desde = c.banco.chamadas.length;
  await leve(c.b);
  assert.deepEqual(leituras(c.banco, desde), ['listar ciclos', 'listarCiclo lancamentos']);
  assert.ok(c.b.sinc.conferidaHa() < 5000);
});

test('conferência leve: mostra o que outro aparelho lançou, mudou, excluiu, passou de ciclo, encerrou ou planejou', async () => {
  const mudancas = {
    lancou: lancar(tx(2, 5)), mudou: editar(1, { valor: 11 }), excluiu: excluir(1),
    foiParaOArquivo: s => ({ ...s, transacoes: [], ciclosAnteriores: s.ciclosAnteriores.map(x => ({ ...x, transacoes: [...s.transacoes, ...x.transacoes], totalGastos: 50, saldoFinal: 50 })) }),
    veioDoArquivo: s => ({ ...s, transacoes: [...s.transacoes, ...s.ciclosAnteriores[0].transacoes], ciclosAnteriores: s.ciclosAnteriores.map(x => ({ ...x, transacoes: [], totalGastos: 0, saldoFinal: 100 })) }),
    encerrou: s => encerrar(s), planejou: s => ({ ...s, planejadoCategorias: { lazer: 200 } }),
  };
  for (const [nome, mudar] of Object.entries(mudancas)) {
    const c = await dois(comArquivo());
    await c.a.fazer(mudar);
    await leve(c.b);
    const ver = ap => [ap.estado.configurado, ap.estado.transacoes, ap.estado.ciclosAnteriores, ap.estado.planejadoCategorias ?? {}];
    assert.deepEqual(ver(c.b), ver(c.a), nome);
  }
});

test('conferência leve: não conta como conferida antes de editar, e quem pede a completa no meio dela a recebe', async () => {
  const c = await dois(comArquivo());
  const agora = Date.now;
  try {
    Date.now = () => agora() + 60000;
    await leve(c.b);
    assert.ok(c.b.sinc.conferidaHa() >= 60000);
    const desde = c.banco.chamadas.length;
    await Promise.all([c.b.sinc.sincronizarAgora({ leve: true }), c.b.sinc.sincronizarAgora()]);
    assert.ok(leituras(c.banco, desde).includes('listar lancamentos'));
    assert.ok(c.b.sinc.conferidaHa() < 5000);
  } finally { Date.now = agora; }
});

test('conferência leve: dois ciclos abertos que ainda eram recentes demais para juntar são juntados depois', async () => {
  const c = await dois(ciclo([tx(1, 10)]));
  c.banco.tabelas.ciclos.set(id(700), { ...c.abertos()[0], id: id(700), inicio: '2026-11-20T03:00:00.000Z', criado_em: new Date().toISOString() });
  await c.b.conferir();
  assert.equal(c.abertos().length, 2);
  for (const x of c.abertos()) c.banco.tabelas.ciclos.set(x.id, { ...x, criado_em: '2026-11-20T03:00:00.000Z' });
  await leve(c.b);
  assert.equal(c.abertos().length, 1);
});

test('conferência leve: um lançamento feito no meio dela não some', async () => {
  const c = await dois(ciclo([tx(1, 10)]));
  await c.a.fazer(lancar(tx(2, 5))); // há o que baixar
  let feito = false;
  c.b.aoGravar = async nome => {
    if (nome === 'listar' && !feito) { feito = true; await c.b.fazer(lancar(tx(3, 7))); }
    // Chega à conta depois de lidos os lançamentos e antes do fim da leitura.
    if (nome === 'inserir') await new Promise(r => setTimeout(r, 30));
    if (nome === 'lerPerfil' && feito) await new Promise(r => setTimeout(r, 20));
  };
  await leve(c.b);
  await new Promise(r => setTimeout(r, 60));
  assert.ok(c.b.estado.transacoes.some(t => t.id === id(3)));
  await leve(c.b);
  assert.deepEqual(c.b.estado.transacoes.map(t => t.valor).sort(), [10, 5, 7]);
});

test('recuperar uma cópia num aparelho atrasado: com a conta conferida antes, o que já está nela não duplica', async () => {
  const c = await dois(ciclo([tx(1, 10)]));
  await c.a.fazer(lancar(tx(2, 20)));
  await c.a.conferir();
  const copia = structuredClone(c.a.estado);
  await c.a.fazer(lancar(tx(3, 30))); // depois da cópia: sai, porque a cópia substitui tudo
  await c.a.conferir();
  await c.b.conferir();
  await c.b.fazer(s => prepararRestauracao(copia, s, uid));
  await c.todos();
  assert.deepEqual(c.linhas(), [['t1', 1000], ['t2', 2000]]);
  for (const ap of [c.a, c.b]) assert.deepEqual(ap.estado.transacoes.map(t => t.id).sort(), [id(1), id(2)]);
});
