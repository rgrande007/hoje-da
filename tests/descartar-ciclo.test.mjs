// Gasto lançado depois do fim do ciclo, que passa para o seguinte, e a conta que recusa esse ciclo novo: os totais do
// ciclo encerrado são sempre a soma dos lançamentos que estão nele, no aparelho e na conta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { chaveEstado } from '../src/dados/cache.js';
import { idDoProximo } from '../src/dados/consertar.js';
import { estadoParaLinhas } from '../src/dados/converter.js';
import { descartarPrimeira } from '../src/dados/estadoLocal.js';
import { criarSincronizador } from '../src/dados/sessaoSync.js';
import { apiFalsa, memoria } from './apoio-sync.mjs';

const { carregar, dateFixa } = createRequire(import.meta.url)('./extrair.js');
const app = carregar(['emCentavos', 'calcStats', 'arquivarCiclo', 'preferenciasDe', 'estadoNovoCiclo', 'estadoIniciado', 'comLancamentosDepoisDoFim', 'ultimoDiaDoCiclo', 'somarDias',
  'fmtDateKey', 'diaDoApp', 'hojeDoApp', 'inicioDoCiclo', 'janelaDoCiclo', 'lancamentosDoCiclo'], { Date: dateFixa('2027-02-02T12:00:00-03:00') });
const uid = '00000000-0000-4000-8000-00000000000a';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const recusa = () => Object.assign(new Error('recusada'), { code: '23514', status: 400 });
const parar = () => new Promise(r => setTimeout(r));
const plano = v => JSON.parse(JSON.stringify(v));
const gasto = (n, valor, dia) => ({ id: id(n), tipo: 'gasto', valor, descricao: `t${n}`, categoria: 'outros', data: `${dia}T15:00:00.000Z` });
// Ciclo de 01 a 30/01, com R$ 80 lançados pelo atalho em 02/02.
const antigo = () => ({ configurado: true, cicloId: id(900), valorMensal: 1500, diasDoMes: 30, dataInicio: '2027-01-01T03:00:00.000Z',
  transacoes: [gasto(2, 80, '2027-02-02'), gasto(1, 100, '2027-01-10')], ciclosAnteriores: [] });

async function encerrado() {
  const api = apiFalsa(), arm = memoria();
  await api.salvarPerfil({ nome: 'x' });
  const sinc = criarSincronizador({ api, armazenamento: arm, uid });
  const ap = { api, sinc, estado: null };
  ap.mudar = async novo => {
    novo = plano(novo);
    arm.setItem(chaveEstado(uid), JSON.stringify(novo));
    ap.estado = sinc.registrarMudanca(novo);
    await parar();
  };
  ap.iniciar = () => ap.mudar(app.estadoIniciado(ap.estado, null, { valorMensal: 1500, diasDoMes: 30, dataInicio: '2027-01-31' }));
  ap.conferirConta = async () => {
    const r = await sinc.sincronizarAgora();
    if (r.estado && sinc.podeSubstituir(ap.estado)) ap.estado = sinc.registrarMudanca(r.estado);
    await parar();
  };
  ap.descartar = async () => {
    const troca = await sinc.descartarBloqueada(sinc.situacao().bloqueada);
    ap.estado = sinc.registrarMudanca(troca.depois);
    await ap.conferirConta();
  };
  ap.noAparelho = () => { const c = ap.estado.ciclosAnteriores[0]; return [c.totalGastos, c.saldoFinal, c.transacoes.length]; };
  ap.naConta = () => {
    const c = api.tabelas.ciclos.get(id(900));
    return [c.total_gastos_centavos / 100, c.saldo_final_centavos / 100, [...api.tabelas.lancamentos.values()].filter(l => l.ciclo_id === id(900)).length];
  };
  ap.confere = (...esperado) => assert.deepEqual([ap.noAparelho(), ap.naConta()], [esperado, esperado]);
  await ap.mudar(antigo());
  await ap.mudar(app.estadoNovoCiclo(ap.estado, { carregarSaldo: false }));
  ap.confere(180, 1320, 2);
  return ap;
}
const recusarNovo = c => c.metodo === 'salvar' && c.tabela === 'ciclos' && c.ids.some(i => i !== id(900)) ? recusa() : null;

test('descartar o ciclo novo devolve o gasto ao encerrado, com os totais; iniciar de novo o leva outra vez', async () => {
  const ap = await encerrado();
  for (let vez = 1; vez <= 3; vez++) {
    ap.api.falha = recusarNovo;
    await ap.iniciar();
    // A mudança do ciclo encerrado já chegou à conta quando o novo é recusado.
    assert.deepEqual(ap.naConta().slice(0, 2), [100, 1400]);
    assert.ok(ap.sinc.situacao().bloqueada);
    if (vez === 2) ap.api.falha = null; // a conta volta a aceitar antes de a pessoa descartar
    await ap.descartar();
    ap.confere(180, 1320, 2);
    assert.equal(ap.sinc.situacao().pendentes, 0);
  }
  ap.api.falha = null;
  await ap.iniciar();
  ap.confere(100, 1400, 1);
  assert.deepEqual(ap.estado.transacoes.map(t => t.valor), [80]);
});

test('tentar de novo, uma ou duas vezes, sem descartar: os totais ficam os do ciclo encerrado', async () => {
  const ap = await encerrado();
  ap.api.falha = recusarNovo;
  await ap.iniciar();
  for (let vez = 0; vez < 2; vez++) { await ap.conferirConta(); assert.deepEqual(ap.noAparelho(), [100, 1400, 1]); }
  ap.api.falha = null;
  await ap.conferirConta();
  ap.confere(100, 1400, 1);
});

test('dois ciclos recusados seguidos: descartar o primeiro acerta os encerrados, e o gasto fica no ciclo em que está', async () => {
  const lancar = (ap, ...ts) => ap.mudar({ ...ap.estado, transacoes: [...ts, ...ap.estado.transacoes] });
  for (const aceita of [true, false]) {
    const ap = await encerrado();
    ap.api.falha = recusarNovo;
    await ap.mudar(app.estadoIniciado(ap.estado, null, { valorMensal: 1500, diasDoMes: 1, dataInicio: '2027-01-31' }));
    await lancar(ap, gasto(3, 7, '2027-01-31'));
    await ap.mudar(app.estadoNovoCiclo(ap.estado, { carregarSaldo: false }));
    await ap.mudar(app.estadoIniciado(ap.estado, null, { valorMensal: 900, diasDoMes: 30, dataInicio: '2027-02-02' }));
    await lancar(ap, gasto(4, 5, '2027-02-02'));
    assert.deepEqual(ap.estado.transacoes.map(t => t.valor), [5, 80]);
    if (aceita) ap.api.falha = null;
    await ap.descartar();
    assert.deepEqual([ap.estado.valorMensal, ap.estado.transacoes.map(t => t.valor).sort(), ap.noAparelho()], [900, [5, 80], [100, 1400, 1]]);
    if (!aceita) { await ap.descartar(); ap.confere(180, 1320, 2); continue; } // o segundo também sai: o gasto volta ao encerrado
    await ap.conferirConta();
    ap.confere(100, 1400, 1);
    assert.deepEqual(ap.estado.transacoes.map(t => t.valor).sort(), [5, 80]);
  }
});

test('descartar um ciclo soma de novo todos os encerrados de que ele veio', () => {
  const b = idDoProximo(uid, id(901), true), c = idDoProximo(uid, b, false);
  const ciclo = (cid, dia, encerrado_em, valores) => ({ id: cid, dataInicio: `2027-01-${dia}T03:00:00.000Z`, dataFim: encerrado_em, diasDoMes: 10, valorMensal: 1000, ...valores });
  const estado = { configurado: true, cicloId: c, valorMensal: 500, diasDoMes: 10, dataInicio: '2027-01-21T03:00:00.000Z', transacoes: [], ciclosAnteriores: [
    { ...ciclo(id(901), '01', '2027-01-10T15:00:00.000Z', { totalGastos: 0, totalEntradas: 0, saldoFinal: 1000 }), transacoes: [gasto(1, 40, '2027-01-05')] },
    { ...ciclo(b, '11', '2027-01-20T15:00:00.000Z', { totalGastos: 0, totalEntradas: 0, saldoFinal: 1000 }), transacoes: [gasto(2, 60, '2027-01-15')] },
  ] };
  const linha = estadoParaLinhas(estado).ciclos.find(x => x.id === c);
  const { estado: depois, ops } = descartarPrimeira(estado, [{ tipo: 'salvar', tabela: 'ciclos', linha, antes: null, em: '2027-01-21T03:00:00.000Z' }], false, uid);
  assert.deepEqual(depois.ciclosAnteriores.map(c => [c.totalGastos, c.saldoFinal]), [[40, 960], [60, 940]]);
  assert.deepEqual(ops.map(o => o.linha.id), [id(901), b]);
});

test('sem internet ao descartar, a correção dos totais espera na fila', async () => {
  const ap = await encerrado();
  ap.api.falha = recusarNovo;
  await ap.iniciar();
  ap.api.falha = () => new TypeError('Failed to fetch');
  await ap.descartar();
  assert.deepEqual([ap.noAparelho(), ap.sinc.situacao().pendentes], [[180, 1320, 2], 1]);
  ap.api.falha = null;
  await ap.conferirConta();
  ap.confere(180, 1320, 2);
});

test('totais que uma versão anterior deixou errados se acertam ao iniciar o ciclo', () => {
  const pronto = app.estadoNovoCiclo(antigo(), { carregarSaldo: false });
  Object.assign(pronto.ciclosAnteriores[0], { totalGastos: 100, saldoFinal: 1400 });
  const [c] = app.estadoIniciado(pronto, null, { valorMensal: 1500, diasDoMes: 30, dataInicio: '2027-01-31' }).ciclosAnteriores;
  assert.deepEqual([c.totalGastos, c.totalEntradas, c.saldoFinal], [100, 0, 1400]);
});
