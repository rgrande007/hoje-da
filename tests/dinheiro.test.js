'use strict';
// Números que a equipe do dinheiro achou errados em volta da conta central (dez/2026).
process.env.TZ = 'America/Sao_Paulo';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SCRIPT, carregar, dateFixa } = require('./extrair');

const NOMES = ['T', 'fmt', 'fmtDate', 'diaCurto', 'fmtDateKey', 'diaDoApp', 'hojeDoApp', 'inicioDoCiclo', 'fmtDateLabel', 'temHoraReal', 'contar', 'emCentavos', 'GRUPOS', 'CATS', 'CATS_NOVAS', 'getCat', 'janelaDoCiclo', 'lancamentosDoCiclo',
  'calcStats', 'temPrevisao', 'projecaoMargem', 'usoDoCiclo', 'contaDoDia', 'partesDoUso', 'pedacosDoUso', 'grupoDaCategoria', 'contaDoPlanejado', 'gastosPorCategoria', 'gastosPorGrupo', 'porcentagem', 'porcentagensDosGrupos', 'categoriasDoFechamento', 'porcentagensDoFechamento', 'porcentagensDaLista',
  'contaDoFechamento', 'semanaDoCiclo', 'somarDias', 'diasEntre', 'ultimoDiaDoCiclo', 'gastosDoArquivado', 'cicloAnteriorResumido', 'gastosPorDia', 'pontosDoAcumulado', 'desenhoDoCiclo', 'passouDaCota', 'resumoDoDia', 'preferenciasDe', 'arquivarCiclo', 'estadoNovoCiclo', 'estadoIniciado',
  'comLancamentosDepoisDoFim', 'quantosFicamFora', 'periodoDoAtalho', 'textoDoDiaDoCiclo', 'textoDosDiasRestantes', 'fimDoCiclo', 'escalaDaSemana', 'eixoDosDias'];
const app = agora => carregar(NOMES, agora && { Date: dateFixa(agora) });
const plano = v => JSON.parse(JSON.stringify(v));
const componente = nome => { const i = SCRIPT.indexOf(`\nfunction ${nome}(`); assert.ok(i >= 0, nome); return SCRIPT.slice(i, SCRIPT.indexOf('\n}\n', i)); };
let n = 0;
const tx = (tipo, valor, dia, resto = {}) => ({ id: `t${++n}`, tipo, valor, descricao: '', data: `${dia}T15:00:00.000Z`, ...resto });
const gasto = (valor, dia, categoria = 'lazer') => tx('gasto', valor, dia, { categoria });
const ciclo = (transacoes, x = {}) => ({ configurado: true, valorMensal: 1500, diasDoMes: 30, dataInicio: '2027-01-01T03:00:00.000Z', transacoes, ciclosAnteriores: [], ...x });

// ── As duas previsões da Análise ──
test('a margem prevista para o último dia é a previsão do fim do ciclo, ao centavo', () => {
  const { calcStats, projecaoMargem } = app('2027-01-23T12:00:00-03:00');
  const s = calcStats(ciclo([gasto(734.84, '2027-01-10')], { valorMensal: 1000 }));
  assert.equal(s.diasRestantes, 7);
  assert.equal(s.projecaoDiff, 41.51);
  assert.equal(projecaoMargem(s, 7), 41.51);
  // no meio do caminho, sem o erro de multiplicar valores arredondados
  assert.equal(projecaoMargem(s, 6), Math.round((1000 / 30 * 23 - 734.84 + (1000 / 30 - 734.84 / 23) * 6) * 100) / 100);
});

// ── Porcentagens ──
test('fechamento: as categorias somam 100, e um grupo de uma categoria só tem a porcentagem dela', () => {
  const { porcentagensDoFechamento, categoriasDoFechamento, gastosPorCategoria, gastosPorGrupo, porcentagensDosGrupos } = app();
  assert.equal(typeof porcentagensDoFechamento, 'function');
  const numero = t => t === '<1%' ? 1 : parseInt(t, 10);
  const conferir = transacoes => {
    const grupos = gastosPorGrupo(transacoes, {}).filter(g => g.total > 0);
    const itens = categoriasDoFechamento(gastosPorCategoria(transacoes));
    const lista = plano(porcentagensDoFechamento(itens, grupos)), partes = porcentagensDosGrupos(grupos.map(g => g.total));
    grupos.forEach((g, i) => {
      const j = g.categorias.length === 1 ? itens.findIndex(c => c.id === g.categorias[0].id) : -1;
      if (j >= 0) assert.equal(lista[j], partes[i]);
    });
    return lista;
  };
  // 35,5 + 25,5 + 22,5 + 11,5 + 5 arredondava para 101
  assert.equal(conferir([gasto(355, '2027-01-02', 'alimentacao'), gasto(255, '2027-01-02', 'lazer'), gasto(225, '2027-01-02', 'transporte'), gasto(115, '2027-01-02', 'comer_fora'), gasto(50, '2027-01-02', 'saude')]).reduce((s, t) => s + numero(t), 0), 100);
  const ids = app().CATS.map(c => c.id);
  let semente = 7;
  const sorteio = max => (semente = semente * 48271 % 2147483647) % max;
  for (let i = 0; i < 3000; i++) {
    const lista = conferir(Array.from({ length: 1 + sorteio(12) }, () => gasto((2000 + sorteio(30000)) / 100, '2027-01-02', ids[sorteio(ids.length)])));
    assert.equal(lista.reduce((s, t) => s + numero(t), 0), 100, lista.join());
  }
  assert.deepEqual(conferir([gasto(1, '2027-01-02', 'lazer'), gasto(999, '2027-01-02', 'transporte')]).sort(), ['99%', '<1%']);
  assert.ok(componente('CartaoDosGrupos').includes('porcentagensDaLista(categorias, quantas, grupos)'));
  assert.ok(componente('TelaAnalise').includes('sozinhaNoGrupo.get(c.id) ?? porcentagem(c.total, totalCat)'));
});

test('fechamento: mais ou menos categorias à vista não mudam a porcentagem das quatro maiores', () => {
  const { gastosPorCategoria, gastosPorGrupo, categoriasDoFechamento, porcentagensDoFechamento, porcentagensDaLista, CATS } = app();
  let semente = 5, somamCem = 0, total = 0;
  const sorteio = max => (semente = semente * 48271 % 2147483647) % max, numero = t => parseInt(t, 10) || 1;
  for (let i = 0; i < 1500; i++) {
    const txs = Array.from({ length: 1 + sorteio(24) }, () => gasto((500 + sorteio(30000)) / 100, '2027-01-02', CATS[sorteio(CATS.length)].id));
    const cats = gastosPorCategoria(txs), grupos = gastosPorGrupo(txs, {}).filter(g => g.total > 0), quatro = porcentagensDoFechamento(categoriasDoFechamento(cats), grupos);
    for (const quantas of [3, 4, 5, 6, 7]) {
      const lista = porcentagensDaLista(cats, quantas, grupos), visiveis = categoriasDoFechamento(cats, quantas);
      assert.equal(lista.length, visiveis.length);
      assert.deepEqual(lista.slice(0, Math.min(4, quantas, lista.length)), quatro.slice(0, Math.min(4, quantas, lista.length)));
      assert.ok(lista.every(t => /^(<1|[1-9]\d*)%$/.test(t)), lista.join());
      total++; somamCem += lista.reduce((s, t) => s + numero(t), 0) === 100;
    }
  }
  assert.ok(somamCem / total > 0.97, `${somamCem} de ${total}`);
});

test('"100% do que você tinha" só quando foi tudo', () => {
  const { usoDoCiclo } = app();
  assert.deepEqual([[1499, 1500], [1500, 1500], [1501, 1500], [1500, 1500 + 1e-10]].map(([g, v]) => usoDoCiclo(g, v).pct), [99, 100, 101, 100]);
});

// ── "Uso do dia" ──
// O que os pés da barra dizem que resta (ou o excedente, negativo) é sempre o "Disponível hoje".
const resultadoDaBarra = u => Math.round((u.base + u.accBufferStart - u.divida - u.gastosHoje) * 100) / 100;
test('"Uso do dia" parte da mesma conta de "Como chegamos aqui" e nunca promete mais que o disponível', () => {
  const { calcStats, partesDoUso, pedacosDoUso } = app('2027-01-11T12:00:00-03:00');
  assert.equal(typeof partesDoUso, 'function');
  const barra = (antes, hoje, entrada = 0) => {
    const s = calcStats(ciclo([gasto(antes, '2027-01-05'), gasto(hoje, '2027-01-11'), ...(entrada ? [tx('extra', entrada, '2027-01-11')] : [])]));
    const u = plano(partesDoUso(s, hoje, entrada));
    assert.equal(resultadoDaBarra(u), s.disponivelHoje);
    const resta = Math.max(0, u.base - u.gastosHoje) + Math.max(0, u.accBufferStart - Math.max(0, u.gastosHoje - u.base));
    assert.equal(Math.round(resta * 100) / 100, Math.max(0, s.disponivelHoje)); // o que os pés da barra dizem que resta
    const p = pedacosDoUso(u); // os pedaços desenhados fecham na mesma conta
    assert.equal(Math.round((p.margemLivre + p.restante - p.excedente) * 100) / 100, s.disponivelHoje);
    assert.ok(Object.values(p).every(v => v >= 0));
    return u;
  };
  // dívida maior que a cota: não resta nada, e o excedente é o "Saiu do plano" do painel (-160)
  assert.deepEqual(barra(700, 10), { cota: 50, base: 0, accBufferStart: 0, divida: 150, gastosHoje: 10, comEntrada: false });
  // dívida menor que a cota: resta só o que sobra dela (5, não 45)
  assert.deepEqual(barra(540, 5), { cota: 50, base: 10, accBufferStart: 0, divida: 0, gastosHoje: 5, comEntrada: false });
  // a entrada de hoje não é margem: 20 nos dois lugares, e ela conta no que resta de hoje
  assert.deepEqual(barra(480, 0, 100), { cota: 50, base: 150, accBufferStart: 20, divida: 0, gastosHoje: 0, comEntrada: true });
  // sem dívida nem entrada, como sempre foi
  assert.deepEqual(barra(480, 60), { cota: 50, base: 50, accBufferStart: 20, divida: 0, gastosHoje: 60, comEntrada: false });
});

test('a barra e o painel usam essa conta, sem outra ao lado', () => {
  const barra = componente('UsoDoDiaBar'), painel = componente('TelaPainel');
  assert.ok(barra.includes('= pedacosDoUso({ base, accBufferStart, gastosHoje, divida });'));
  assert.ok(painel.includes('<UsoDoDiaBar {...partesDoUso(stats, gastosHoje, entradasHoje)} />') && !painel.includes('accBufferStart'));
});

// ── Fuso ── O começo do ciclo é um dia, não um instante.
const noFuso = (tz, fn) => { const antes = process.env.TZ; process.env.TZ = tz; try { return fn(); } finally { process.env.TZ = antes; } };
test('o ciclo criado em Brasília tem os mesmos dias e o mesmo dinheiro em outro fuso', () => {
  const ver = () => {
    const { calcStats, janelaDoCiclo, fmtDateKey, gastosPorDia, ultimoDiaDoCiclo, inicioDoCiclo } = app('2027-01-10T14:00:00-03:00');
    assert.equal(typeof inicioDoCiclo, 'function');
    const c = ciclo([gasto(340, '2027-01-05')]), s = calcStats(c);
    return plano([s.diaAtual, s.disponivelHoje, fmtDateKey(janelaDoCiclo(c).inicioDate), ultimoDiaDoCiclo(c), gastosPorDia(c, s).gastos[4]]);
  };
  const certo = [10, 160, '2027-01-01', '2027-01-30', 340];
  for (const tz of ['America/Sao_Paulo', 'America/Manaus', 'America/Rio_Branco', 'America/New_York', 'America/Los_Angeles', 'America/Noronha', 'Europe/Lisbon']) assert.deepEqual(noFuso(tz, ver), certo, tz);
});

test('em Brasília nenhum começo já guardado muda de dia, e o que o app grava continua igual', () => {
  const { inicioDoCiclo, fmtDateKey, estadoIniciado } = app('2027-01-10T14:00:00-03:00');
  for (let h = 0; h < 48; h++) for (const resto of ['00:00.000', '00:00.001', '37:12.345']) {
    const iso = new Date(Date.UTC(2027, 0, 1, h)).toISOString().slice(0, 14) + resto + 'Z';
    assert.equal(fmtDateKey(inicioDoCiclo(iso)), fmtDateKey(iso), iso);
  }
  assert.equal(estadoIniciado({}, null, { valorMensal: 1, diasDoMes: 30, dataInicio: '2027-01-01' }).dataInicio, '2027-01-01T03:00:00.000Z');
  // criado ou editado em outro fuso do Brasil: o dia escolhido, lá e em Brasília
  for (const tz of ['America/Manaus', 'America/Rio_Branco']) {
    const iso = noFuso(tz, () => app().estadoIniciado({}, null, { valorMensal: 1, diasDoMes: 30, dataInicio: '2027-01-01' }).dataInicio);
    for (const onde of [tz, 'America/Sao_Paulo']) assert.equal(noFuso(onde, () => fmtDateKey(inicioDoCiclo(iso))), '2027-01-01', `${tz} em ${onde}`);
  }
  // fora de `inicioDoCiclo`, ninguém lê o começo como instante
  assert.ok(!/(?:fmtDateKey|diaCurto)\((?:new Date\()?(?:c\.|state\.)?dataInicio\b/.test(SCRIPT) && !SCRIPT.includes('new Date(state.dataInicio)'));
});

// ── Gasto depois do fim do ciclo ──
// Ciclo de 01 a 30/01; R$ 80 lançados em 02/02, antes de iniciar o próximo (31/01 a 01/03) no dia 02/02.
const depoisDoFim = (carregarSaldo, inicio = '2027-01-31', mais = []) => {
  const a = app('2027-02-02T12:00:00-03:00');
  const antigo = ciclo([gasto(80, '2027-02-02'), ...mais, gasto(1000, '2027-01-10')]);
  const pronto = a.estadoNovoCiclo(antigo, { carregarSaldo });
  const novo = plano(a.estadoIniciado(pronto, null, { valorMensal: 1500 + pronto.saldoAnterior, diasDoMes: 30, dataInicio: inicio }));
  return { a, novo, arquivado: novo.ciclosAnteriores[0], stats: a.calcStats(novo) };
};
test('gasto depois do fim do ciclo entra no próximo quando ele começa do zero, e conta uma vez', () => {
  const { novo, arquivado, stats } = depoisDoFim(false, '2027-01-31', [tx('extra', 20.1, '2027-01-31'), tx('extra', 5, '2027-01-30')]);
  assert.deepEqual(novo.transacoes.map(t => t.valor), [80, 20.1]);
  assert.equal(stats.disponivelHoje, 90.1); // 3 × 50 + 20,10 − 80
  assert.deepEqual(arquivado.transacoes.map(t => t.valor), [5, 1000]);
  assert.deepEqual([arquivado.totalGastos, arquivado.totalEntradas, arquivado.saldoFinal], [1000, 5, 505]);
});

test('com o saldo levado o gasto já está nele: fica no arquivo, e conta uma vez', () => {
  const { novo, arquivado, stats } = depoisDoFim(true);
  assert.deepEqual([novo.transacoes.length, novo.valorMensal, arquivado.transacoes.length, arquivado.saldoFinal], [0, 1920, 2, 420]);
  assert.equal(stats.totalGastos, 0);
});

test('fora do próximo ciclo, no encerramento antes do fim e na edição, nenhum lançamento muda de lugar', () => {
  // o próximo começa em 03/02, depois do gasto
  assert.deepEqual([depoisDoFim(false, '2027-02-03')].map(r => [r.novo.transacoes.length, r.arquivado.saldoFinal]), [[0, 420]]);
  const a = app('2027-01-12T12:00:00-03:00');
  const pronto = a.estadoNovoCiclo(ciclo([gasto(30, '2027-01-12')]), { carregarSaldo: false });
  const novo = a.estadoIniciado(pronto, null, { valorMensal: 1500, diasDoMes: 30, dataInicio: '2027-01-12' });
  assert.deepEqual([novo.transacoes.length, novo.ciclosAnteriores[0].saldoFinal], [0, 1470]);
  const editado = a.estadoIniciado({ ...novo, saldoAnterior: 0 }, novo, { valorMensal: 1600, diasDoMes: 30, dataInicio: '2027-01-12' });
  assert.equal(editado.ciclosAnteriores, novo.ciclosAnteriores);
});

test('na conta, o lançamento muda de ciclo com o mesmo id e nada é apagado', async () => {
  const { calcularOperacoes } = await import('../src/dados/fila.js');
  const { garantirIds } = await import('../src/dados/converter.js');
  const a = app('2027-02-02T12:00:00-03:00');
  const pronto = garantirIds(a.estadoNovoCiclo(garantirIds(ciclo([gasto(80, '2027-02-02'), gasto(1000, '2027-01-10')])), { carregarSaldo: false }));
  const novo = garantirIds(a.estadoIniciado(pronto, null, { valorMensal: 1500, diasDoMes: 30, dataInicio: '2027-01-31' }));
  const ops = calcularOperacoes(pronto, novo);
  assert.deepEqual(ops.map(o => [o.tipo, o.tabela, o.linha.id]).sort(), [
    ['salvar', 'ciclos', novo.cicloId], ['salvar', 'ciclos', pronto.ciclosAnteriores[0].id], ['salvar', 'lancamentos', novo.transacoes[0].id]].sort());
  assert.equal(ops.at(-1).linha.ciclo_id, novo.cicloId); // depois do ciclo dele
});

// ── Ciclo que ainda não começou ── ("Próx. mês" no dia 28/12: de 01 a 31/01, R$ 1.550,00)
test('antes de começar, o ciclo não dá cota nem margem, e o que é lançado fica fora dele', () => {
  const futuro = ciclo([gasto(30, '2026-12-28'), tx('extra', 10, '2026-12-28')], { valorMensal: 1550, diasDoMes: 31 });
  const { calcStats, textoDoDiaDoCiclo, textoDosDiasRestantes, temPrevisao, gastosPorDia, partesDoUso, periodoDoAtalho } = app('2026-12-28T12:00:00-03:00');
  assert.deepEqual(plano(periodoDoAtalho('proximoMes', '2026-12-28')), { inicio: '2027-01-01', fim: '2027-01-31' });
  const s = calcStats(futuro);
  assert.deepEqual([s.diasParaComecar, s.diaAtual, s.diasRestantes, s.disponivelHoje, s.valorDiarioBase, s.totalGastos, s.metaRecuperacaoDiaria, s.cicloEncerrado], [4, 0, 31, 0, 50, 0, null, false]);
  assert.equal(textoDoDiaDoCiclo(s, 31), 'Ainda não começou');
  assert.equal(textoDosDiasRestantes(s), 'Começa em 4 dias');
  assert.equal(textoDosDiasRestantes(app('2026-12-31T23:59:00-03:00').calcStats(futuro)), 'Começa amanhã');
  assert.equal(temPrevisao(s), false);
  assert.deepEqual(plano(gastosPorDia(futuro, s).gastos), []);
  assert.ok(partesDoUso(s, 0, 0).accBufferStart === 0);
  // no primeiro dia, a cota de um dia e nenhuma margem
  const um = app('2027-01-01T00:00:01-03:00').calcStats(futuro);
  assert.deepEqual([um.diasParaComecar, um.diaAtual, um.disponivelHoje], [0, 1, 50]);
  assert.equal(textoDoDiaDoCiclo(um, 31), 'Dia 1 de 31');
});

test('antes de começar, as telas dizem quando começa e não mostram o que depende de um dia', () => {
  const painel = componente('TelaPainel'), analise = componente('TelaAnalise');
  assert.ok(painel.includes('const semDia = encerrado || naoComecou;'));
  for (const t of ["naoComecou ? 'O ciclo começa em' : encerrado", '{!semDia && (\n          <div', '{contaAberta && !semDia && (', 'const lancados = lancamentosDoCiclo(state).filter(', "const semGrafico = naoComecou || (encerrado && !(stats.totalGastos > 0))", "semGrafico ? ['resumo', 'lista']", "const comGrafico = formato !== 'celular' && !naoComecou;", '{comGrafico && <GraficoDoCiclo ']) assert.ok(painel.includes(t), t);
  assert.ok(analise.includes('const proximosDias = !encerrado && !naoComecou && ') && analise.includes('const porDia = !naoComecou && totalCat > 0 && <GraficoPorDia '));
  assert.equal(SCRIPT.split('Dia {stats.diaAtual} de').length, 1); // só por textoDoDiaDoCiclo
  assert.ok(componente('TelaEntrada').includes('minValue={minDate && minDate <= todayStr ? minDate : undefined}')); // hoje continua permitido
});

// ── O dia que vira com o app aberto ──
test('o dia do app é um só, e só muda quando a data muda', () => {
  const vm = require('node:vm');
  const de = SCRIPT.indexOf('let diaDoApp = null;');
  assert.ok(de >= 0, 'sem o dia do app');
  const trecho = SCRIPT.slice(de, SCRIPT.indexOf('// fim do dia do app', de));
  let agora = new Date('2027-01-10T23:58:00-03:00').getTime();
  class Relogio extends Date { constructor(...a) { super(...(a.length ? a : [agora])); } static now() { return agora; } }
  const ouvintes = {}, timers = new Map(), dias = [];
  let limpar, prox = 0;
  const alvo = { addEventListener: (e, f) => { ouvintes[e] = f; }, removeEventListener: e => { delete ouvintes[e]; } };
  const documento = { hidden: false, ...alvo };
  const ctx = vm.createContext({ Date: Relogio, Math, document: documento, window: alvo, clearTimeout: id => timers.delete(id), setTimeout: (f, ms) => { timers.set(++prox, { f, ms }); return prox; },
    React: { useState: ini => [ini(), d => dias.push(d)], useEffect: f => { limpar = f(); } },
    fmtDateKey: app().fmtDateKey });
  vm.runInContext(trecho, ctx);
  const hoje = () => vm.runInContext('fmtDateKey(hojeDoApp())', ctx);
  const tocar = () => { const [[id, { f }]] = timers; timers.delete(id); f(); };
  assert.equal(vm.runInContext('useDiaDoApp()', ctx), '2027-01-10');
  // um relógio só, no máximo de 5 em 5 minutos, e que acorda logo depois da meia-noite
  assert.deepEqual([...timers.values()].map(t => t.ms), [121000]);
  agora += 60000; tocar(); // adiantado: confere a data e espera de novo
  assert.deepEqual([hoje(), dias, [...timers.values()].map(t => t.ms)], ['2027-01-10', [], [61000]]);
  agora += 61000; // passou da meia-noite: até conferir, a tela inteira ainda é do dia 10
  assert.equal(hoje(), '2027-01-10');
  tocar();
  assert.deepEqual([hoje(), dias, [...timers.values()].map(t => t.ms)], ['2027-01-11', ['2027-01-11'], [300000]]);
  // escondido, nenhum relógio; na volta, a data é conferida, mesmo dias depois
  documento.hidden = true; ouvintes.visibilitychange();
  assert.equal(timers.size, 0);
  agora += 3 * 86400000; documento.hidden = false; ouvintes.visibilitychange();
  assert.deepEqual([hoje(), dias.length, timers.size], ['2027-01-14', 2, 1]);
  for (const evento of ['focus', 'pageshow', 'pointerdown', 'keydown']) { agora += 86400000; ouvintes[evento](); assert.equal(dias.length, hoje().slice(-2) - 12, evento); }
  assert.equal(timers.size, 1);
  limpar();
  assert.deepEqual([timers.size, Object.keys(ouvintes), hoje()], [0, [], '2027-01-18']);
});

test('todo "hoje" que aparece na tela vem do dia do app, e as contas guardadas mudam com ele', () => {
  assert.ok(componente('App').includes('useDiaDoApp();'));
  for (const nome of ['TelaPainel', 'TelaHistorico', 'TelaAnalise', 'TelaConfig', 'TelaEntrada', 'TelaFechamentoCiclo', 'LinhasDaConta', 'fmtDateLabel', 'janelaDoCiclo', 'resumoDoDia', 'GraficoPorDia', 'GraficoDoCiclo', 'WeeklyMiniChart'])
    assert.ok(!componente(nome).includes('new Date()'), nome);
  // uma conta com "hoje" dentro não pode depender só do estado
  for (const nome of ['TelaPainel', 'TelaAnalise', 'TelaFechamentoCiclo']) {
    assert.ok(componente(nome).includes('React.useMemo(() => calcStats(state), [state, hojeKey])'), nome);
    assert.doesNotMatch(componente(nome), /useMemo\(\(\) => [^\n]*(?:calcStats|lancamentosDoCiclo)\([^\n]*, \[state\]\)/, nome);
  }
});

test('nenhuma tela esconde uma função da conta com uma variável do mesmo nome', () => {
  // `const x = <Barra {...x(stats)} />` compila, passa nos testes das funções e derruba a tela
  const funcoes = [...SCRIPT.matchAll(/^function ([a-z]\w*)\(/gm)].map(m => m[1]);
  const erros = funcoes.filter(f => new RegExp(`^ +const ${f} = [^\\n]*(?:\\.{3}|[^.\\w])${f}\\(`, 'm').test(SCRIPT));
  assert.deepEqual(erros, []);
});
