'use strict';
// Testes de regressão dos bugs da auditoria de nov/2026.
// Rodam o código REAL do app (src/tokens.js, src/base.jsx e src/main.jsx, via tests/extrair.js).
// Executar: npm test
process.env.TZ = 'America/Sao_Paulo';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SCRIPT, carregar, criarLocalStorage, dateFixa } = require('./extrair');

const NOMES = ['T', 'SK', 'SK_LEGACY', 'fmt', 'fmtDateKey', 'diaDoApp', 'hojeDoApp', 'inicioDoCiclo', 'textoDoDiaDoCiclo', 'comLancamentosDepoisDoFim', 'pedacosDoUso', 'novoId', 'parseValorBR', 'dataLancamentoISO', 'dataEditadaISO',
  'temHoraReal', 'podeIniciarCiclo', 'DIAS_ENTRE_BACKUPS', 'deveLembrarBackup', 'sanitizeState', 'lerSalvo', 'loadState', 'lerCopiaAntiga', 'saveState', 'arquivarCiclo', 'calcStats', 'projecaoMargem', 'usoDoCiclo', 'contaDoDia', 'textosDaConta', 'comAlfa', 'TEMPO_AVISO_COM_ACAO',
  'DO_MES_DA_CASA', 'DA_CASA', 'ABAS_COM_AREA', 'abaAoAbrir', 'aplicarEdicao', 'exclusaoComDesfazer', 'podeTrocarEstado', 'preferenciasDe', 'GRUPOS', 'emCentavos', 'grupoDaCategoria', 'planoDoEstado', 'totalDoPlano', 'mudancasDoPlano', 'aplicarPlano', 'contaDoPlanejado', 'textoDoPlanejado', 'gastosPorGrupo', 'porcentagensDosGrupos', 'planejadoDigitado', 'LIMITE_DO_PLANEJADO', 'cedoParaComparar', 'avisoDoPlanejado', 'planejadoDoCiclo', 'planejadoAVista', 'estadoNovoCiclo', 'estadoIniciado', 'estadoAoCancelar', 'mesmoCiclo', 'estadoRestaurado', 'saidaDoFormulario', 'ORDEM_DE_FECHAR', 'destinoDoVoltar', 'podeRecarregar', 'aposVoltar', 'niveisAbertos', 'ajusteDoHistorico', 'passosDaPessoa',
  'DO_MES_DA_CASA', 'DA_CASA', 'ABAS_COM_AREA', 'aplicarTecla', 'focoDoElemento', 'teclaDoValor', 'COR_DE_TEXTO', 'textoCor', 'corDoDinheiro', 'corDoSaldo', 'comSinal', 'semMais', 'ETIQUETAS', 'tamanhoDoNumeroGrande', 'parteQueCabe', 'trocarParte', 'cantosDaParte', 'parcelasDoResultado', 'maioresGastos', 'rotulosAoLado', 'decidirLayout', 'TELAS_EM_COLUNAS', 'TELAS_EM_DUAS_PARTES', 'emDuasPartes', 'larguraDoConteudo', 'avatarDaPessoa', 'escalaDaSemana', 'pontosDoAcumulado', 'desenhoDoCiclo', 'temPrevisao', 'colunaDoDia', 'TOPO_DO_PAINEL', 'linhasDoPainel', 'larguraDaGrade', 'valorDigitado', 'valorDeTexto', 'valorColado', 'entrouDeUmaVez', 'CATS', 'getCat', 'gastosPorCategoria', 'gastosPorDia', 'eixoDosDias', 'rotulosDasLinhas', 'janelaDoCiclo', 'lancamentosDoCiclo', 'porcentagem', 'diaNoPonto', 'lugarDoValor', 'getPlanRhythmStatus', 'fimDoCiclo', 'textosDoFechamento',
  'somarDias', 'diasEntre', 'ultimoDiaDoCiclo', 'periodoSugerido', 'periodoDoAtalho', 'quantosFicamFora', 'duracaoDoCiclo', 'contaDoFechamento', 'conclusaoDosGrupos', 'conclusaoDosDias', 'planejadoDoFechamento', 'conclusaoDoPlanejado', 'linhasNaColuna', 'destaquesDoFechamento', 'cicloAnteriorResumido', 'verboDoResultado', 'temGastoForaDosDias', 'notaDosDiasQueFaltam', 'categoriasDoFechamento', 'semGastoNoCiclo',
  'textoDosDiasFora', 'valorSugerido', 'gastosDoArquivado', 'getStatusDiario', 'fraseDoDia', 'avisoDeSucesso', 'linhaDaVolta', 'semAcento', 'combinaComBusca', 'somaDaLista', 'contar', 'textoDaSoma', 'semanaDoCiclo', 'valoresAcimaDaBarra', 'larguraDaDescricao', 'descricaoNaTabelaLarga', 'parteDaBarra', 'diaCurto', 'passouDaCota', 'resumoDoDia', 'textoDoResumo', 'resumoCurto', 'textoDosDiasRestantes',
  'ORDEM_PADRAO', 'colunasDoPainel', 'ordemDoPainel', 'trocarCartoes', 'moverCartao', 'poucosNoPainel', 'linhasComPoucos', 'painelComPoucos', 'painelAntesDoComeco', 'empilhaNaAnalise', 'trocarComPoucos', 'moverComPoucos',
  'CATS_NOVAS', 'CATS_DA_CASA', 'PRIMEIRAS_CATS'];

function app(opts) {
  const a = carregar(NOMES, opts);
  return a;
}

function exige(fn, nome) {
  assert.equal(typeof fn, 'function', `função ${nome} não existe no index.html`);
}

// ─── Bug 1: valor do ciclo digitado com ponto ficava 100× maior ─────────────
test('parseValorBR entende ponto como decimal quando não há vírgula', () => {
  const { parseValorBR } = app();
  exige(parseValorBR, 'parseValorBR');
  assert.equal(parseValorBR('1500.00'), 1500);
  assert.equal(parseValorBR('2500.5'), 2500.5);
  assert.equal(parseValorBR('99.9'), 99.9);
});

test('parseValorBR entende o formato brasileiro com milhar e vírgula', () => {
  const { parseValorBR } = app();
  exige(parseValorBR, 'parseValorBR');
  assert.equal(parseValorBR('1.500'), 1500);
  assert.equal(parseValorBR('1.234.567'), 1234567);
  assert.equal(parseValorBR('1.500,00'), 1500);
  assert.equal(parseValorBR('1500,00'), 1500);
  assert.equal(parseValorBR('12,5'), 12.5);
  assert.equal(parseValorBR('R$ 1.234,56'), 1234.56);
});

test('parseValorBR devolve 0 para texto vazio ou inválido', () => {
  const { parseValorBR } = app();
  exige(parseValorBR, 'parseValorBR');
  assert.equal(parseValorBR(''), 0);
  assert.equal(parseValorBR(','), 0);
  assert.equal(parseValorBR('abc'), 0);
});

test('TelaConfig usa parseValorBR ao digitar e ao sair do campo', () => {
  const corpo = SCRIPT.slice(SCRIPT.indexOf('function TelaConfig('), SCRIPT.indexOf('function SpendingGauge('));
  assert.ok(/function handleBlur\(\)[^}]*parseValorBR\(/.test(corpo), 'handleBlur não usa parseValorBR');
  assert.ok(/function handleChange\(e\)[^}]*parseValorBR\(/.test(corpo), 'handleChange não usa parseValorBR');
});

// ─── Bug 2: todo lançamento era salvo às 12:00 ──────────────────────────────
test('lançamento de hoje guarda o horário real', () => {
  const { dataLancamentoISO } = app();
  exige(dataLancamentoISO, 'dataLancamentoISO');
  const agora = new Date('2026-11-12T08:47:00-03:00');
  assert.equal(dataLancamentoISO('2026-11-12', agora), agora.toISOString());
});

test('lançamento retroativo fica ao meio-dia do dia escolhido', () => {
  const { dataLancamentoISO } = app();
  exige(dataLancamentoISO, 'dataLancamentoISO');
  const agora = new Date('2026-11-12T22:10:00-03:00');
  assert.equal(dataLancamentoISO('2026-11-10', agora), new Date('2026-11-10T12:00:00-03:00').toISOString());
});

test('editar sem trocar a data mantém o horário original', () => {
  const { dataEditadaISO } = app();
  exige(dataEditadaISO, 'dataEditadaISO');
  const original = new Date('2026-11-12T22:10:00-03:00').toISOString(); // em UTC já é dia 13
  const agora = new Date('2026-11-13T09:00:00-03:00');
  assert.equal(dataEditadaISO(original, '2026-11-12', agora), original);
});

test('editar trocando a data move o lançamento para o novo dia', () => {
  const { dataEditadaISO } = app();
  exige(dataEditadaISO, 'dataEditadaISO');
  const original = new Date('2026-11-12T22:10:00-03:00').toISOString();
  const agora = new Date('2026-11-13T09:00:00-03:00');
  assert.equal(dataEditadaISO(original, '2026-11-11', agora), new Date('2026-11-11T12:00:00-03:00').toISOString());
});

test('temHoraReal esconde o "12:00" de lançamentos sem horário', () => {
  const { temHoraReal } = app();
  exige(temHoraReal, 'temHoraReal');
  assert.equal(temHoraReal(new Date('2026-11-10T12:00:00-03:00').toISOString()), false);
  assert.equal(temHoraReal(new Date('2026-11-10T08:47:13-03:00').toISOString()), true);
});

// ─── Bugs 2 e 3: datas "de hoje" tiradas do UTC ─────────────────────────────
// toISOString().split('T')[0] devolve a data em UTC: depois das 21h no Brasil já é "amanhã".
// Isso fazia o lembrete das 21h tocar só em dias alternados e a edição abrir no dia errado.
test('nenhuma data local é tirada de toISOString().split("T")', () => {
  const achados = SCRIPT.split('\n').filter(l => /\.split\('T'\)\[0\]/.test(l)).map(l => l.trim());
  assert.deepEqual(achados, []);
});

// ─── Bug 4: dívida maior que o novo ciclo criava ciclo negativo ─────────────
test('não deixa iniciar ciclo quando a dívida é maior que o valor', () => {
  const { podeIniciarCiclo } = app();
  exige(podeIniciarCiclo, 'podeIniciarCiclo');
  assert.equal(podeIniciarCiclo(500, -800, 30), false);
  assert.equal(podeIniciarCiclo(800, -800, 30), false);
});

test('deixa iniciar ciclo com valor positivo, com ou sem saldo anterior', () => {
  const { podeIniciarCiclo } = app();
  exige(podeIniciarCiclo, 'podeIniciarCiclo');
  assert.equal(podeIniciarCiclo(1000, -800, 30), true);
  assert.equal(podeIniciarCiclo(500, 0, 30), true);
  assert.equal(podeIniciarCiclo(500, 200, 30), true);
  assert.equal(podeIniciarCiclo(0, 300, 30), false);
});

// ─── Proteção de dados ──────────────────────────────────────────────────────
test('sanitizeState corrige um backup malformado', () => {
  const { sanitizeState } = app();
  exige(sanitizeState, 'sanitizeState');
  const s = sanitizeState({
    configurado: true, valorMensal: '-300', diasDoMes: 0, dataInicio: '2026-11-01T03:00:00.000Z',
    transacoes: [
      { id: 'a', tipo: 'gasto', valor: '50', data: '2026-11-02T15:00:00.000Z' },
      { id: 'b', tipo: 'gasto', valor: 0, data: '2026-11-02T15:00:00.000Z' },
      { id: 'c', tipo: 'gasto', valor: 10 },
      { id: 'd', valor: 10, data: '2026-11-02T15:00:00.000Z' },
      null,
    ],
    ciclosAnteriores: 'quebrado',
  });
  assert.deepEqual(s.transacoes.map(t => [t.id, t.valor]), [['a', 50]]);
  assert.equal(s.valorMensal, 0);
  assert.equal(s.diasDoMes, 1);
  assert.ok(Array.isArray(s.ciclosAnteriores));
  assert.equal(s.ciclosAnteriores.length, 0);
});

test('sanitizeState limpa os lançamentos dos ciclos arquivados', () => {
  const { sanitizeState } = app();
  exige(sanitizeState, 'sanitizeState');
  const s = sanitizeState({
    transacoes: [],
    ciclosAnteriores: [{ valorMensal: 100, diasDoMes: 10, transacoes: [{ id: 'x', tipo: 'gasto', valor: '7', data: '2026-10-02T15:00:00.000Z' }, { id: 'y' }] }, null],
  });
  assert.equal(s.ciclosAnteriores.length, 1);
  assert.deepEqual(s.ciclosAnteriores[0].transacoes.map(t => t.valor), [7]);
});

test('sanitizeState dá um id a lançamento sem id (senão excluir um apagaria todos)', () => {
  const { sanitizeState } = app();
  exige(sanitizeState, 'sanitizeState');
  const s = sanitizeState({ transacoes: [
    { tipo: 'gasto', valor: 5, data: '2026-11-02T15:00:00.000Z' },
    { tipo: 'gasto', valor: 6, data: '2026-11-02T15:00:00.000Z' },
  ] });
  const ids = s.transacoes.map(t => t.id);
  assert.ok(ids.every(id => typeof id === 'string' && id.length > 0), 'lançamento ficou sem id');
  assert.notEqual(ids[0], ids[1]);
});

test('sanitizeState transforma descrição que não é texto (quebrava a tela)', () => {
  const { sanitizeState } = app();
  exige(sanitizeState, 'sanitizeState');
  const base = { tipo: 'gasto', valor: 5, data: '2026-11-02T15:00:00.000Z' };
  const s = sanitizeState({ transacoes: [
    { ...base, id: 'a', descricao: { quebrado: true } },
    { ...base, id: 'b', descricao: 123 },
    { ...base, id: 'c', descricao: 'Mercado' },
    { ...base, id: 'd' },
  ] });
  assert.deepEqual(s.transacoes.map(t => t.descricao), ['', '123', 'Mercado', '']);
});

test('sanitizeState recusa o que não é um objeto de estado', () => {
  const { sanitizeState } = app();
  exige(sanitizeState, 'sanitizeState');
  assert.equal(sanitizeState(null), null);
  assert.equal(sanitizeState('texto'), null);
  assert.equal(sanitizeState([1, 2]), null);
});

test('importar backup passa pelo sanitizeState', () => {
  const corpo = SCRIPT.slice(SCRIPT.indexOf('function handleImportFile('), SCRIPT.indexOf('function handleConfirmarImport('));
  assert.ok(corpo.includes('dadosDaCopia(json, sanitizeState)'), 'handleImportFile não usa sanitizeState'); // dadosDaCopia: tests/copiaCasa.test.mjs
});

test('loadState continua limpando os dados salvos', () => {
  const ls = criarLocalStorage({ orcamento_diario_v6: JSON.stringify({ configurado: true, valorMensal: 3000, diasDoMes: 30, dataInicio: '2026-11-01T03:00:00.000Z', transacoes: [{ id: 'a', tipo: 'gasto', valor: '25', data: '2026-11-02T15:00:00.000Z' }, { id: 'z' }] }) });
  const { loadState } = app({ localStorage: ls });
  const s = loadState();
  assert.deepEqual(s.transacoes.map(t => t.valor), [25]);
  assert.equal(s.valorMensal, 3000);
});

test('arquivar ciclo não descarta ciclos antigos', () => {
  const { arquivarCiclo } = app();
  exige(arquivarCiclo, 'arquivarCiclo');
  const doze = Array.from({ length: 12 }, (_, i) => ({ n: i }));
  const r = arquivarCiclo(doze, { n: 12 });
  assert.equal(r.length, 13);
  assert.deepEqual(r[0], { n: 0 });
  assert.deepEqual(r[12], { n: 12 });
});

test('a tela de erro não apaga os dados sem confirmação', () => {
  const corpo = SCRIPT.slice(SCRIPT.indexOf('class ErrorBoundary'), SCRIPT.indexOf('function TabBar('));
  assert.ok(!/onClick=\{\(\) => \{ try \{ localStorage\.clear\(\)/.test(corpo), 'botão apaga tudo direto');
  assert.ok(/confirm\(/.test(corpo), 'sem confirmação antes de apagar');
});

// ─── Lembrete de backup (a cada 7 dias) ─────────────────────────────────────
const DIA = 86400000;
const AGORA = new Date('2026-11-20T10:00:00-03:00');
const haDias = n => new Date(AGORA.getTime() - n * DIA).toISOString();
const tx = dias => ({ id: 'x' + dias, tipo: 'gasto', valor: 10, data: haDias(dias) });

test('lembrete de backup não aparece sem nenhum lançamento', () => {
  const { deveLembrarBackup } = app();
  exige(deveLembrarBackup, 'deveLembrarBackup');
  assert.equal(deveLembrarBackup({ transacoes: [], ciclosAnteriores: [] }, {}, AGORA), false);
});

test('sem backup, lembra 7 dias depois do primeiro lançamento', () => {
  const { deveLembrarBackup } = app();
  exige(deveLembrarBackup, 'deveLembrarBackup');
  assert.equal(deveLembrarBackup({ transacoes: [tx(3), tx(1)] }, {}, AGORA), false);
  assert.equal(deveLembrarBackup({ transacoes: [tx(8), tx(1)] }, {}, AGORA), true);
});

test('com backup, lembra 7 dias depois do último backup', () => {
  const { deveLembrarBackup } = app();
  exige(deveLembrarBackup, 'deveLembrarBackup');
  const estado = { transacoes: [tx(30)] };
  assert.equal(deveLembrarBackup(estado, { ultimo: haDias(2) }, AGORA), false);
  assert.equal(deveLembrarBackup(estado, { ultimo: haDias(7) }, AGORA), true);
});

test('"agora não" adia o lembrete', () => {
  const { deveLembrarBackup } = app();
  exige(deveLembrarBackup, 'deveLembrarBackup');
  const estado = { transacoes: [tx(30)] };
  const amanha = new Date(AGORA.getTime() + DIA).toISOString();
  assert.equal(deveLembrarBackup(estado, { adiadoAte: amanha }, AGORA), false);
  assert.equal(deveLembrarBackup(estado, { adiadoAte: haDias(1) }, AGORA), true);
});

test('lançamentos de ciclos anteriores contam para o lembrete', () => {
  const { deveLembrarBackup } = app();
  exige(deveLembrarBackup, 'deveLembrarBackup');
  const estado = { transacoes: [], ciclosAnteriores: [{ transacoes: [tx(20)] }] };
  assert.equal(deveLembrarBackup(estado, {}, AGORA), true);
});

test('com sessão o lembrete de backup nunca aparece', () => {
  const { deveLembrarBackup } = app();
  const estado = { transacoes: [tx(30)] };
  assert.equal(deveLembrarBackup(estado, {}, AGORA, true), false);
  assert.equal(deveLembrarBackup(estado, {}, AGORA, false), true);
  assert.ok(SCRIPT.includes('lembrarBackup={deveLembrarBackup(state, backupInfo, new Date(), Boolean(sinc))}'), 'o painel não informa a sessão');
});

// ─── Contagem de dias no horário de verão (fora do Brasil) ──────────────────
test('dia do ciclo não atrasa na virada do horário de verão', () => {
  process.env.TZ = 'America/New_York'; // 08/03/2026: o dia tem 23h
  try {
    const DateNY = dateFixa('2026-03-09T10:00:00-04:00');
    const { calcStats } = app({ Date: DateNY });
    const s = calcStats({ valorMensal: 3000, diasDoMes: 30, dataInicio: new Date(2026, 2, 8).toISOString(), transacoes: [] });
    assert.equal(s.diaAtual, 2);
  } finally {
    process.env.TZ = 'America/Sao_Paulo';
  }
});

// ─── Decisões de UX de nov/2026 (brand book: BRAND/) ────────────────────────
const corpoDe = (inicio, fim) => SCRIPT.slice(SCRIPT.indexOf(inicio), SCRIPT.indexOf(fim));
const funcaoDe = (nome, fim) => corpoDe(SCRIPT.includes(`async function ${nome}(`) ? `async function ${nome}(` : `function ${nome}(`, fim);
// Linhas de código (ignora comentários), para checar só textos e estilos de verdade
const linhasDeCodigo = () => SCRIPT.split(/\r?\n/).map(l => l.replace(/\{\/\*.*?\*\/\}/g, '').replace(/\/\/.*$/, '')).filter(l => l.trim());

test('rótulos em caixa normal, como no brand book (sem textTransform uppercase)', () => {
  const achados = linhasDeCodigo().filter(l => l.includes("textTransform: 'uppercase'")).length;
  assert.equal(achados, 0, `${achados} rótulo(s) ainda em caixa alta`);
});

test('links e botões sem seta "→" no fim do texto', () => {
  const achados = linhasDeCodigo().filter(l => l.includes('→')).map(l => l.trim().slice(0, 80));
  assert.deepEqual(achados, []);
});

test('painel sem o slogan diário', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(!painel.includes('Clareza. Controle. Liberdade.'), 'slogan ainda aparece no painel');
});

test('"Editar ciclo" fica no menu de opções', () => {
  const app = corpoDe('function App(', 'ReactDOM.createRoot');
  assert.ok(app.includes("label: 'Editar ciclo'"), 'menu sem "Editar ciclo"');
});

test('régua de ritmo saiu do painel e foi para a análise', () => {
  assert.ok(!corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('<SpendingGauge'), 'régua ainda no painel');
  assert.ok(corpoDe('function TelaAnalise(', 'function DialogReiniciar(').includes('<SpendingGauge'), 'régua não está na análise');
});

test('na barra "Uso do dia" a margem é amarela, listrada na parte usada, e só o excedente é vinho', () => {
  const barra = corpoDe('function UsoDoDiaBar(', 'function LembreteBackup(');
  for (const t of ['[margemLivre, { background: T.margem,', '[margemUsada, { background: T.margemUsada,', '[usado, { background: T.marca },', '[restante, { background: T.card, boxShadow: T.contornoDaBarra },', '[excedente, { background: T.vinho },']) assert.ok(barra.includes(t), t);
  assert.doesNotMatch(barra, /T\.(green|yellow|red)\b/);
});

test('projeção da margem daqui a N dias segue o ritmo atual', () => {
  const { projecaoMargem } = app();
  exige(projecaoMargem, 'projecaoMargem');
  const stats = { disponivelHoje: 715.9, valorDiarioBase: 100, mediaGastoPorDia: 62.19 };
  assert.equal(projecaoMargem(stats, 7), 980.57);
  assert.equal(projecaoMargem(stats, 0), 715.9);
  assert.equal(projecaoMargem({ disponivelHoje: -50, valorDiarioBase: 100, mediaGastoPorDia: 130 }, 5), -200);
});

// ─── Login: cache separado por pessoa ───────────────────────────────────────
const estadoCom = valorMensal => ({ configurado: true, valorMensal, diasDoMes: 30, dataInicio: '2026-12-01T03:00:00.000Z', transacoes: [] });

test('loadState e saveState aceitam a chave e mantêm SK como padrão', () => {
  const ls = criarLocalStorage();
  const { SK, loadState, saveState } = app({ localStorage: ls });
  exige(saveState, 'saveState');
  assert.equal(saveState(estadoCom(100)), true);
  assert.equal(saveState(estadoCom(200), 'hd_estado_a'), true);
  assert.deepEqual(Object.keys(ls._dados), [SK, 'hd_estado_a']);
  assert.equal(loadState().valorMensal, 100);
  assert.equal(loadState('hd_estado_a').valorMensal, 200);
});

test('salvar com a chave de A não altera a chave de B nem a antiga', () => {
  const antes = { orcamento_diario_v6: JSON.stringify(estadoCom(1)), hd_estado_b: JSON.stringify(estadoCom(2)) };
  const ls = criarLocalStorage(antes);
  const { saveState } = app({ localStorage: ls });
  exige(saveState, 'saveState');
  saveState(estadoCom(3), 'hd_estado_a');
  assert.equal(ls.getItem('orcamento_diario_v6'), antes.orcamento_diario_v6);
  assert.equal(ls.getItem('hd_estado_b'), antes.hd_estado_b);
});

test('pessoa sem cache não recebe os dados antigos do aparelho, que ficam como estão', () => {
  const antes = { orcamento_diario_v5: JSON.stringify(estadoCom(1)), orcamento_diario_v6: JSON.stringify(estadoCom(2)) };
  const ls = criarLocalStorage(antes);
  assert.equal(app({ localStorage: ls }).loadState('hd_estado_a'), null);
  assert.deepEqual(ls._dados, antes);
});

test('App e a tela de erro só usam a chave recebida', () => {
  assert.ok(SCRIPT.includes('function PortaoDeSessao('), 'portão de sessão não existe');
  const corpo = corpoDe('function baixarBackupDeEmergencia(', 'function TabBar(') + corpoDe('function App(', 'function PortaoDeSessao(');
  assert.ok(!/\b(loadState\((?!chave\))|saveState\((?!\w+, chave\)))/.test(corpo), 'leitura ou gravação sem a chave');
  assert.ok(!/localStorage\.\w+\(SK\b/.test(corpo), 'acesso direto à chave antiga');
});

test('TelaLogin tem o texto "Entrar com Google" e "Seu acesso ainda não foi liberado."', () => {
  const tela = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'telas', 'TelaLogin.jsx'), 'utf8');
  assert.ok(tela.includes('Entrar com Google'));
  assert.ok(tela.includes('Seu acesso ainda não foi liberado.'));
  assert.ok(tela.includes('Sem internet. Tente de novo.'));
  assert.ok(!/textTransform: 'uppercase'|→/.test(tela), 'rótulo fora do padrão');
});

// ─── Trazer os dados do aparelho e modo de uso ──────────────────────────────
const lerTela = nome => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'telas', nome), 'utf8');

test('TelaModoUso tem as duas opções, e nada sobre uma atualização por vir', () => {
  const tela = lerTela('TelaModoUso.jsx');
  for (const texto of ['Como você vai usar?', 'Só eu', 'Com outra pessoa', '<ContaAtual ', "'so_eu'", "'com_outra_pessoa'"]) {
    assert.ok(tela.includes(texto), texto);
  }
  assert.ok(!/textTransform: 'uppercase'|→/.test(tela), 'rótulo fora do padrão');
});

test('o rodapé com a conta e "Sair" é o mesmo nas telas de trazer os dados e de modo de uso', () => {
  const rodape = lerTela('TelaLogin.jsx').split('export function ContaAtual(')[1]?.split('\n}')[0] || '';
  assert.ok(rodape.includes('Entrou como {email') && rodape.includes('>Sair</button>'));
  for (const nome of ['TelaModoUso.jsx', 'TelaTrazerDados.jsx']) assert.ok(!lerTela(nome).includes('Entrou como'), nome);
});

test('TelaTrazerDados pergunta de quem são os dados antes de mostrar quantidade, data ou valor', () => {
  const tela = lerTela('TelaTrazerDados.jsx');
  const pergunta = tela.split('if (confirmar && !saoMeus) {')[1]?.split('\n  }\n')[0] || '';
  for (const texto of ['titulo="Estes dados são seus?"', '>Sim, são meus</Botao>', '>Não são meus</Botao>', '<ContaAtual ']) assert.ok(pergunta.includes(texto), texto);
  assert.ok(!/[Rr]esumo|periodo|encerraAtual|contaTemDados/.test(pergunta));
  assert.ok(SCRIPT.includes('confirmar={oferta.confirmar}'));
});

test('TelaTrazerDados promete que a cópia do aparelho continua guardada', () => {
  const tela = lerTela('TelaTrazerDados.jsx');
  for (const texto of ['titulo="Dados neste aparelho"', 'Trazer para minha conta', 'Começar sem eles', 'A cópia deste aparelho continua guardada.',
    'Sua conta já tem dados. Os deste aparelho serão somados.', 'O saldo que já estava na sua conta foi mantido.',
    '<ContaAtual ', 'Traga só se estes dados forem seus.', 'Dá para trazer depois, nas opções.', 'O ciclo atual deste aparelho entra como encerrado.',
    'Terminar depois', 'Parte dos dados já está na sua conta. Termine de trazer para continuar.', 'Parte dos dados já está na sua conta. Os valores podem estar incompletos.',
    'Desistir de trazer', 'O que já entrou na sua conta fica lá. O resto não será trazido.']) {
    assert.ok(tela.includes(texto), texto);
  }
  assert.ok(!/textTransform: 'uppercase'|→/.test(tela), 'rótulo fora do padrão');
});

test('nenhum código remove ou regrava orcamento_diario_v6 no caminho logado', () => {
  const { readdirSync, readFileSync } = require('node:fs');
  const { join } = require('node:path');
  for (const pasta of ['dados', 'telas']) {
    const dir = join(__dirname, '..', 'src', pasta);
    for (const arquivo of readdirSync(dir)) {
      const codigo = readFileSync(join(dir, arquivo), 'utf8').replace(/\/\/[^\n]*/g, '');
      assert.ok(!/orcamento_diario/.test(codigo), `${pasta}/${arquivo} mexe na chave antiga`);
    }
  }
  // No portão a cópia antiga só é lida, e por lerCopiaAntiga (loadState migraria a v5, gravando).
  const portao = SCRIPT.slice(SCRIPT.indexOf('function PortaoDeSessao('), SCRIPT.indexOf('ReactDOM.createRoot('));
  assert.ok(portao.includes('lerCopiaAntiga'));
  assert.ok(!/\bSK\b|SK_LEGACY|loadState\(\)/.test(portao));

  const { lerCopiaAntiga } = app();
  exige(lerCopiaAntiga, 'lerCopiaAntiga');
  for (const chave of ['orcamento_diario_v6', 'orcamento_diario_v5']) {
    const antes = { [chave]: JSON.stringify({ ...estadoCom(7), transacoes: [{ tipo: 'gasto', valor: '10', data: '2026-12-02T15:00:00.000Z' }, { valor: -1 }] }) };
    const ls = criarLocalStorage(antes);
    const copia = app({ localStorage: ls }).lerCopiaAntiga();
    assert.equal(copia.valorMensal, 7);
    assert.equal(copia.transacoes.length, 1); // passou pela mesma limpeza do app
    assert.deepEqual(ls._dados, antes, chave);
  }
  assert.equal(app({ localStorage: criarLocalStorage() }).lerCopiaAntiga(), null);
  assert.equal(app({ localStorage: criarLocalStorage({ orcamento_diario_v6: '{' }) }).lerCopiaAntiga(), null);
});

test('"Trazer dados deste aparelho" e "Modo de uso" só entram no menu quando o portão os oferece', () => {
  const corpo = corpoDe('function App(', 'function PortaoDeSessao(');
  assert.ok(/onModoDeUso \? \[\{ label: 'Modo de uso'/.test(corpo));
  assert.ok(/onTrazerDados \? \[\{ label: 'Trazer dados deste aparelho'/.test(corpo));
  // O lembrete no painel depende só de haver uma importação pela metade.
  assert.ok(SCRIPT.includes('onTerminarDeTrazer={oferta?.interrompida ? '));
  assert.ok(SCRIPT.includes('{onTerminarDeTrazer && <LembreteDeTrazer'));
  // Todo caminho que encerra ou apaga o ciclo passa pela mesma recusa.
  for (const f of ['pedirNovoCiclo', 'openRecomecarDialog', 'handleNovoMes', 'handleRecomecarDoZero']) {
    assert.match(corpo, new RegExp(`function ${f}\\([^\\n]*\\n    if \\(faltaTerminarDeTrazer\\(\\)\\)`), f);
  }
  assert.equal(corpo.split('setShowNovoMes(true)').length, 2, 'há outro caminho para o novo ciclo');
  for (const f of ['handleImportarDados', 'handleConfirmarImport']) {
    assert.match(corpo, new RegExp(`function ${f}\\([^\\n]*\\n    if \\(faltaTerminarDeTrazer\\(avisoImportarBackup\\)\\)`), f);
  }
  // Sem as variáveis do Supabase o App é montado sem nenhum dos dois.
  assert.ok(SCRIPT.includes('<ErrorBoundary chave={SK}><App /></ErrorBoundary>'));
});

// ─── Sincronização com o banco ──────────────────────────────────────────────
test('sanitizeState mantém o id do ciclo atual e dos arquivados', () => {
  const { sanitizeState } = app();
  const s = sanitizeState({ ...estadoCom(100), cicloId: 'c1', ciclosAnteriores: [{ id: 'c0', transacoes: [] }] });
  assert.equal(s.cicloId, 'c1');
  assert.equal(s.ciclosAnteriores[0].id, 'c0');
});

// Objetos criados no contexto isolado têm outro protótipo: compara o conteúdo.
const plano = v => JSON.parse(JSON.stringify(v));
const cicloAtual = () => ({ ...estadoCom(1000), cicloId: 'c1', transacoes: [{ id: 't1', tipo: 'gasto', valor: 100, data: '2026-12-02T15:00:00.000Z' }], ciclosAnteriores: [{ id: 'c0', transacoes: [] }] });
const CONFIG = { valorMensal: 2000, diasDoMes: 15, dataInicio: '2026-12-10' };

test('novo ciclo: o arquivado leva o id do ciclo, e o próximo começa sem id', () => {
  const { estadoNovoCiclo } = app();
  exige(estadoNovoCiclo, 'estadoNovoCiclo');
  const n = plano(estadoNovoCiclo(cicloAtual(), { carregarSaldo: true }));
  assert.deepEqual(n.ciclosAnteriores.map(c => c.id), ['c0', 'c1']);
  assert.deepEqual([n.configurado, n.cicloId, n.transacoes.length, n.saldoAnterior], [false, undefined, 0, 900]);
  const fechado = n.ciclosAnteriores[1];
  assert.deepEqual([fechado.transacoes.length, fechado.totalGastos, fechado.saldoFinal, fechado.valorMensal], [1, 100, 900, 1000]);
  assert.equal(plano(estadoNovoCiclo(cicloAtual(), { carregarSaldo: false })).saldoAnterior, 0);
  const { cicloId, ...semId } = cicloAtual();
  assert.ok(!('id' in plano(estadoNovoCiclo(semId, {})).ciclosAnteriores[1]));
});

test('editar o ciclo mantém o id e os lançamentos; um ciclo novo não herda nada do anterior', () => {
  const { estadoIniciado, estadoNovoCiclo } = app();
  exige(estadoIniciado, 'estadoIniciado');
  const atual = cicloAtual();
  const editado = plano(estadoIniciado(atual, atual, CONFIG));
  assert.deepEqual([editado.cicloId, editado.transacoes.length, editado.valorMensal, editado.diasDoMes], ['c1', 1, 2000, 15]);
  assert.equal(editado.dataInicio, '2026-12-10T03:00:00.000Z');
  const novo = plano(estadoIniciado(estadoNovoCiclo(atual, {}), null, CONFIG));
  assert.deepEqual([novo.configurado, novo.cicloId, novo.transacoes.length], [true, undefined, 0]);
  assert.deepEqual(novo.ciclosAnteriores.map(c => c.id), ['c0', 'c1']);
});

test('cancelar o novo ciclo devolve o ciclo com o mesmo id e sem o arquivado', () => {
  const { estadoNovoCiclo, estadoAoCancelar } = app();
  exige(estadoAoCancelar, 'estadoAoCancelar');
  const atual = cicloAtual();
  const volta = estadoAoCancelar(estadoNovoCiclo(atual, {}), atual);
  assert.equal(volta.cicloId, 'c1');
  assert.deepEqual(plano(volta), cicloAtual());
  assert.equal(estadoAoCancelar(atual, null), atual);
});

test('cancelar o novo ciclo reabre o ciclo como ele está agora, e não como a tela estava antes', () => {
  const { estadoNovoCiclo, estadoAoCancelar } = app();
  const atual = cicloAtual(), encerrado = estadoNovoCiclo(atual, { carregarSaldo: true });
  const deOutraAba = { id: 't-outra', tipo: 'gasto', valor: 77, categoria: 'outros', descricao: '', data: '2026-12-12T12:00:00-03:00' };
  const mudar = fn => ({ ...encerrado, ciclosAnteriores: encerrado.ciclosAnteriores.map(c => c.id === 'c1' ? { ...c, ...fn(c) } : c) });
  const volta = estadoAoCancelar(mudar(c => ({ transacoes: [deOutraAba, ...c.transacoes], valorMensal: 1234 })), atual);
  assert.deepEqual(plano(volta), { ...cicloAtual(), transacoes: [deOutraAba, ...cicloAtual().transacoes], valorMensal: 1234 });
  assert.deepEqual(plano(estadoAoCancelar(mudar(() => ({ transacoes: [] })), atual).transacoes), [], 'o que outra aba apagou não volta');
  const apagado = { ...encerrado, ciclosAnteriores: [] };
  assert.equal(estadoAoCancelar(apagado, atual), apagado, 'o ciclo apagado em outra aba não volta');
  const { cicloId, ...semId } = atual; // sem login não há id
  assert.equal(estadoAoCancelar(estadoNovoCiclo(semId, {}), semId), semId);
  assert.equal(estadoAoCancelar(atual, atual), atual); // sair de "Editar ciclo"
});

test('iniciar com o próximo ciclo já iniciado em outra aba mostra esse ciclo, e não o apaga nem inicia outro', () => {
  const vm = require('node:vm');
  const parado = { configurado: false, saldoAnterior: 10, transacoes: [], ciclosAnteriores: [{ id: 'c1' }] };
  const iniciar = (agora, editando = false) => {
    const feito = { gravou: [], estados: [], telas: [], avisos: [] };
    const ctx = vm.createContext({
      TELAS: { config: 'config' }, state: parado, telaDoCiclo: 'painel', sinc: { comAFila: s => agora ?? s }, estadoIniciado: s => ({ de: s }),
      bloqueadoSemInternet: () => false, contaNaoConferida: () => false, haptic() {}, persistir: e => { feito.gravou.push(e); return true; },
      prevStateRef: { current: { configurado: true } }, isNovoCicloRef: { current: !editando },
      setState: v => feito.estados.push(v), setTela: v => feito.telas.push(v), showSnackbar: m => feito.avisos.push(m),
    });
    vm.runInContext(`${corpoDe('function handleIniciar(', 'function handleEntrada(')}\nhandleIniciar({});`, ctx);
    return { ...feito, refs: [ctx.prevStateRef.current, ctx.isNovoCicloRef.current] };
  };
  const outro = { ...parado, configurado: true, cicloId: 'c2' };
  const r = iniciar(outro);
  assert.deepEqual([r.gravou, r.estados, r.telas, r.refs, r.avisos.length], [[], [outro], ['painel'], [null, false], 1]);
  const mudou = { ...parado, saldoAnterior: 3 }; // o valor digitado foi somado a outro saldo: a pessoa confere antes
  const m = iniciar(mudou);
  assert.deepEqual([m.gravou, m.estados, m.telas, m.refs[1], m.avisos.length], [[], [mudou], [], true, 1]);
  const mais = { ...parado, ciclosAnteriores: [{ id: 'c1', transacoes: [1] }] };
  assert.deepEqual([iniciar(mais).gravou[0].de, iniciar(null).gravou[0].de], [mais, parado]);
});

test('editar o ciclo que outra aba encerrou não grava, mostra o de agora e diz que não salvou', () => {
  const vm = require('node:vm');
  const { mesmoCiclo } = app();
  const aberto = { configurado: true, cicloId: 'c1', transacoes: [], ciclosAnteriores: [] };
  const salvar = agora => {
    const feito = { gravou: [], estados: [], telas: [], avisos: [] };
    const ctx = vm.createContext({
      TELAS: { config: 'config' }, state: aberto, telaDoCiclo: 'historico', sinc: { comAFila: s => agora ?? s }, mesmoCiclo, estadoIniciado: (s, emEdicao) => ({ de: s, emEdicao }),
      bloqueadoSemInternet: () => false, contaNaoConferida: () => false, haptic() {}, persistir: e => { feito.gravou.push(e); return true; },
      prevStateRef: { current: aberto }, isNovoCicloRef: { current: false },
      setState: v => feito.estados.push(v), setTela: v => feito.telas.push(v), showSnackbar: m => feito.avisos.push(m),
    });
    vm.runInContext(`${corpoDe('function handleIniciar(', 'function handleEntrada(')}\nhandleIniciar({});`, ctx);
    return { ...feito, volta: ctx.prevStateRef.current };
  };
  const encerrado = { configurado: false, saldoAnterior: 5, transacoes: [], ciclosAnteriores: [{ id: 'c1' }] }, seguinte = { ...encerrado, configurado: true, cicloId: 'c2' };
  for (const [agora, tela] of [[encerrado, 'config'], [seguinte, 'historico']]) {
    const r = salvar(agora);
    assert.deepEqual([r.gravou, r.estados, r.telas, r.volta, r.avisos.length], [[], [agora], [tela], null, 1]);
    assert.match(r.avisos[0], /não foram salvas/);
  }
  // O mesmo ciclo, com um lançamento da outra aba: a edição parte dele, e o lançamento não some.
  const comOutro = { ...aberto, transacoes: [1] }, r = salvar(comOutro);
  assert.deepEqual([r.gravou, r.avisos], [[{ de: comOutro, emEdicao: comOutro }], []]);
});

test('encerrar parte do que outra aba já lançou; se ela trocou o ciclo, nada é encerrado', () => {
  const vm = require('node:vm');
  const { estadoNovoCiclo, mesmoCiclo } = app();
  exige(mesmoCiclo, 'mesmoCiclo');
  const atual = cicloAtual();
  const encerrar = agora => {
    const feito = { gravou: [], estados: [], telas: [], janela: [] };
    const ctx = vm.createContext({
      TELAS: { config: 'config' }, state: atual, sinc: { comAFila: s => agora ?? s, jaBaixou: () => true }, estadoNovoCiclo, mesmoCiclo,
      faltaTerminarDeTrazer: () => false, contaNaoConferida: () => false, haptic() {}, persistir: e => { feito.gravou.push(e); return true; },
      prevStateRef: { current: null }, isNovoCicloRef: { current: false }, trocaAdiadaRef: { current: false }, baixadoRef: { current: null },
      setState: v => feito.estados.push(v), setShowNovoMes: v => feito.janela.push(v), setTela: v => feito.telas.push(v),
    });
    vm.runInContext(`${corpoDe('function handleNovoMes(', 'function confirmarNovoMes(')}\nhandleNovoMes({ carregarSaldo: true });`, ctx);
    return { ...feito, anterior: ctx.prevStateRef.current, baixado: ctx.baixadoRef.current };
  };
  const comMais = { ...atual, transacoes: [{ id: 'z', tipo: 'gasto', valor: 77, categoria: 'outros', descricao: '', data: atual.dataInicio }, ...atual.transacoes] };
  const r = encerrar(comMais);
  assert.deepEqual(r.gravou[0].ciclosAnteriores.at(-1).transacoes.map(t => t.id), comMais.transacoes.map(t => t.id));
  assert.equal(r.gravou[0].saldoAnterior, estadoNovoCiclo(comMais, { carregarSaldo: true }).saldoAnterior);
  assert.deepEqual([r.anterior, r.telas], [comMais, ['config']]);
  // a tela passa a mostrar o ciclo de agora; quem fecha a janela e avisa é o efeito de sempre (saiuDoCicloVisto)
  for (const outro of [{ ...atual, cicloId: 'c2', transacoes: [] }, { ...estadoNovoCiclo(atual, {}) }]) {
    const n = encerrar(outro);
    assert.deepEqual([n.gravou, n.estados, n.telas, n.anterior, n.baixado], [[], [outro], [], null, outro]);
  }
  assert.deepEqual(encerrar(null).telas, ['config']);
});

test('restaurar backup com sessão passa pelo preparo; sem sessão entra como está', () => {
  const { estadoRestaurado } = app();
  exige(estadoRestaurado, 'estadoRestaurado');
  const backup = cicloAtual();
  assert.deepEqual(plano(estadoRestaurado(backup, b => ({ ...b, preparado: true }))), { ...backup, preparado: true });
  assert.equal(estadoRestaurado(backup, null), backup);
});

test('salvar edição diz se o lançamento ainda existe, e só muda ele', () => {
  const { aplicarEdicao } = app();
  exige(aplicarEdicao, 'aplicarEdicao');
  const campos = { valor: 5, descricao: 'x', categoria: 'outros', dataLancamento: '' };
  const r = plano(aplicarEdicao(cicloAtual(), 't1', campos));
  assert.equal(r.achou, true);
  assert.deepEqual(r.estado.transacoes, [{ id: 't1', tipo: 'gasto', valor: 5, descricao: 'x', categoria: 'outros', data: '2026-12-02T15:00:00.000Z' }]);
  const atual = cicloAtual();
  const nada = aplicarEdicao(atual, 'apagado', campos);
  assert.equal(nada.achou, false);
  assert.equal(nada.estado, atual);
  const corpo = corpoDe('function handleSalvarEdicao(', 'function handleExcluir(');
  assert.ok(corpo.indexOf('.achou') < corpo.indexOf('✅ Lançamento atualizado'), 'avisa sucesso sem conferir');
});

test('estado baixado espera enquanto há formulário aberto ou ciclo sendo trocado', () => {
  const { podeTrocarEstado } = app();
  exige(podeTrocarEstado, 'podeTrocarEstado');
  for (const tela of ['editar', 'gasto', 'extra']) assert.equal(podeTrocarEstado(tela, null), false, tela);
  for (const tela of ['painel', 'historico', 'analise', 'config']) {
    assert.equal(podeTrocarEstado(tela, null), true, tela);
    assert.equal(podeTrocarEstado(tela, cicloAtual()), false, tela);
  }
});

test('editar e apagar checam a conexão antes de alterar', () => {
  assert.ok(SCRIPT.includes('Sem internet. Editar e apagar voltam quando a conexão voltar.'));
  for (const [ini, fim, altera] of [
    ['function handleEditar(', 'function handleSalvarEdicao(', 'setTela('],
    ['function handleSalvarEdicao(', 'function handleExcluir(', 'update('],
    ['function handleExcluir(', 'function handleNovoMes(', 'update('],
    ['function handleIniciar(', 'function handleEntrada(', 'persistir('],
    ['function handleEditarCiclo(', 'function handleVoltarParaOnboarding(', 'setTela('],
    ['function handleConfirmarImport(', 'function handleRecomecarDoZero(', 'persistir('],
    ['function handleRecomecarDoZero(', 'const renderTela', 'persistir('],
  ]) {
    const corpo = corpoDe(ini, fim);
    const checa = corpo.indexOf('bloqueadoSemInternet()');
    assert.ok(checa >= 0 && checa < corpo.indexOf(altera), `${ini} altera sem checar a conexão`);
  }
  assert.ok(!corpoDe('function handleEntrada(', 'const [editReturnTela').includes('bloqueadoSemInternet'), 'lançar precisa funcionar sem internet');
});

test('estado baixado do banco só substitui o local com a fila vazia', () => {
  // As regras são testadas em sessaoSync.test.mjs e em podeTrocarEstado; aqui, que o App as usa.
  const corpo = corpoDe('async function sincronizar(', 'function update(');
  assert.ok(/setState\(prev => sinc\.podeSubstituir\(prev\) \? estado : prev\)/.test(corpo));
  const confere = corpo.indexOf('podeTrocarEstado(naMudanca ? null : telaRef.current, prevStateRef.current)');
  assert.ok(confere > 0 && confere < corpo.indexOf('setState('));
});

test('sem sessão, nada da sincronização roda', () => {
  const corpo = corpoDe('function App(', 'function PortaoDeSessao(');
  for (const chamada of ['sinc.registrarMudanca(', 'sinc.assinar(']) {
    const i = corpo.indexOf(chamada);
    assert.ok(i > 0 && corpo.slice(0, i).slice(-160).includes('if (!sinc) return;'), `${chamada} sem a checagem`);
  }
  assert.ok(/onSair \? \[\{ label: 'Sair'/.test(corpo), '"Sair" sem depender da sessão');
});

test('desfazer exclusão funciona mesmo rodando depois, e duas vezes não duplica', () => {
  const { exclusaoComDesfazer } = app();
  exige(exclusaoComDesfazer, 'exclusaoComDesfazer');
  const antes = { ...cicloAtual(), transacoes: [{ id: 't2', data: '2026-12-03T15:00:00.000Z' }, ...cicloAtual().transacoes] };
  const { excluir, desfazer } = exclusaoComDesfazer(antes, 't2');
  const sem = excluir(antes);
  assert.deepEqual(plano(sem.transacoes.map(t => t.id)), ['t1']);
  const volta = desfazer(sem);
  assert.deepEqual(plano(volta.transacoes.map(t => t.id)), ['t2', 't1']);
  assert.equal(desfazer(volta), volta);
  assert.equal(exclusaoComDesfazer(antes, 'outro').desfazer(antes), antes);
  assert.ok(!corpoDe('function handleExcluir(', 'function handleNovoMes(').includes('Ref.current.'), 'a exclusão voltou a depender de uma referência');
});

test('restaurar e recomeçar com sessão avisam que o que está na conta também muda', () => {
  const i = SCRIPT.indexOf('Recuperar esta cópia?');
  assert.ok(/\{sinc \? '[^']*na sua conta[^']*todos os aparelhos/.test(SCRIPT.slice(i, i + 700)));
  assert.ok(SCRIPT.includes("{sinc ? ', neste aparelho e na sua conta' : ''}"));
});

test('os textos dizem "na sua conta", nunca "online"', () => {
  const { readdirSync, readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const fontes = [SCRIPT, ...['dados', 'telas'].flatMap(pasta => {
    const dir = join(__dirname, '..', 'src', pasta);
    return readdirSync(dir).map(nome => readFileSync(join(dir, nome), 'utf8'));
  })];
  for (const fonte of fontes) {
    const codigo = fonte.replace(/(^|\s)\/\/[^\n]*/g, '$1');
    // O que sobra de "online" é código: o evento do navegador e o campo do portão.
    const texto = codigo.replace(/'online'|\bonline(:| = true| !== false|\)| \})/g, '');
    const [achado] = texto.match(/[^\n]{0,60}\bonline\b[^\n]{0,30}/) || [];
    assert.equal(achado, undefined);
  }
});

// Roda uma função do App isolada, com tudo o que ela usa vindo de `contexto`.
function rodar(nome, fim, contexto, ...args) {
  const vm = require('node:vm');
  const feito = [];
  const anotar = nome => (...a) => { feito.push([nome, ...a]); };
  const base = Object.fromEntries(['haptic', 'persistir', 'setState', 'setTela', 'setImportPending', 'showSnackbar', 'handleCancelarNovoMes'].map(n => [n, anotar(n)]));
  const ctx = vm.createContext({
    ...base, sinc: null, comCasa: false, casaVista: false, CASA_LIGADA: true, telaDoCiclo: 'painel', TELAS: { config: 'config', painel: 'painel' }, state: 'estado', bloqueadoSemInternet: () => false, contaNaoConferida: () => false,
    faltaTerminarDeTrazer: () => false, avisoImportarBackup: null, trocaAdiadaRef: { current: false }, isNovoCicloRef: { current: false },
    prevStateRef: { current: null }, estadoIniciado: () => 'novo', estadoRestaurado: () => 'restaurado', ...contexto,
  });
  vm.runInContext(funcaoDe(nome, fim), ctx);
  ctx.args = args;
  const volta = vm.runInContext(`${nome}(...args)`, ctx);
  return { get feito() { return feito.map(f => f[0]); }, get avisos() { return feito.filter(f => f[0] === 'showSnackbar').map(f => f[1]); }, ctx, volta };
}

test('editar o ciclo: não grava com a conta por conferir; com um download esperando, grava', () => {
  const editando = () => ({ prevStateRef: { current: { configurado: true } } });
  const iniciar = contexto => rodar('handleIniciar', 'function handleEntrada(', contexto, CONFIG);
  assert.ok(iniciar(editando()).feito.includes('persistir'));
  assert.ok(!iniciar({ ...editando(), contaNaoConferida: () => true }).feito.includes('persistir'));

  // Outro aparelho encerrou o ciclo, por exemplo: o envio não o reabre (ver aparelhos.test.mjs), e o download entra depois.
  const esperando = iniciar({ ...editando(), trocaAdiadaRef: { current: true } });
  assert.ok(esperando.feito.includes('persistir'));
  assert.equal(esperando.ctx.trocaAdiadaRef.current, true); // é o que faz o download entrar ao sair da tela

  // Configurar o próximo ciclo não é edição: segue, e a conta é conferida depois.
  assert.ok(iniciar({ isNovoCicloRef: { current: true }, ...editando(), trocaAdiadaRef: { current: true } }).feito.includes('persistir'));

  const abrir = contexto => rodar('handleEditarCiclo', 'function handleVoltarParaOnboarding(', contexto).feito;
  assert.deepEqual(abrir({}), ['setTela']);
  assert.deepEqual(abrir({ contaNaoConferida: () => true }), []);
});

test('restaurar backup: espera a conta ser conferida, e com sessão prepara os ids pelo estado atual', async () => {
  const restaurar = async contexto => {
    const copiaNaTelaRef = { current: 'backup' };
    const r = rodar('handleConfirmarImport', 'function handleRecomecarDoZero(', { importPending: 'backup', sinc: { uid: 'u' }, sincronizar: async () => null, setTimeout, setConferindoCopia() {},
      recuperandoRef: { current: false }, copiaNaTelaRef, estadoRef: { current: 'estado' }, ...contexto });
    await r.volta;
    return r;
  };
  assert.ok((await restaurar({})).feito.includes('persistir'));
  assert.deepEqual((await restaurar({ contaNaoConferida: () => true })).feito, ['setImportPending']);

  // O que outro aparelho já pôs na conta é baixado antes, e é esse o estado usado. Sem resposta, nada é recuperado.
  const estadoRef = { current: 'atrasado' };
  let visto;
  await restaurar({ estadoRef, sincronizar: async () => { estadoRef.current = 'em dia'; }, estadoRestaurado: (b, p, estado) => { visto = estado; return b; } });
  assert.equal(visto, 'em dia');
  for (const sincronizar of [async () => ({ code: 'x' }), async () => { throw new Error('rede'); }]) {
    const falhou = await restaurar({ sincronizar });
    assert.ok(!falhou.feito.includes('persistir') && !falhou.feito.includes('setImportPending'));
    assert.match(falhou.avisos[0], /Nada foi recuperado\. Tente de novo\.$/);
  }
  // Desistir durante a espera vale; um segundo toque não começa outra
  const copiaNaTelaRef = { current: 'backup' };
  assert.deepEqual((await restaurar({ copiaNaTelaRef, sincronizar: async () => { copiaNaTelaRef.current = null; } })).feito, []);
  assert.deepEqual((await restaurar({ recuperandoRef: { current: true } })).feito, []);

  let usado;
  const prepararRestauracao = (...a) => { usado = a; return 'preparado'; };
  const estadoRestaurado = (backup, preparar) => preparar ? preparar(backup) : backup;
  await restaurar({ prepararRestauracao, estadoRestaurado });
  assert.deepEqual(usado, ['backup', 'estado', 'u']);
  usado = null;
  await restaurar({ prepararRestauracao, estadoRestaurado, sinc: undefined });
  assert.equal(usado, null);
});

test('com sessão e internet, o App não mostra a configuração antes de um download', () => {
  const corpo = corpoDe('function App(', 'function PortaoDeSessao(');
  const espera = corpo.indexOf('if (faltaConta) return <TelaEspera');
  assert.ok(/const faltaConta = Boolean\(sinc\) && !prevStateRef\.current && faltaBaixar\(state, sinc\.jaBaixou\(\)\) && navigator\.onLine !== false/.test(corpo));
  assert.ok(espera > 0 && espera < corpo.lastIndexOf('{appContent}'), 'a espera vem depois do app');
  // Encerrar ou apagar o ciclo leva à configuração: só depois do download.
  for (const [ini, fim] of [['function handleNovoMes(', 'function handleCancelarNovoMes('], ['function handleRecomecarDoZero(', 'const renderTela']]) {
    const f = corpoDe(ini, fim);
    assert.ok(f.includes('contaNaoConferida()') && f.indexOf('contaNaoConferida()') < f.indexOf('persistir('), ini);
  }
});

test('conta ainda não conferida: o app confere na hora, e um item recusado abre a janela dele', () => {
  const f = corpoDe('function contaNaoConferida(', 'function update(');
  assert.ok(/situacao\(\)\.bloqueada[\s\S]*setShowRecusa\([\s\S]*sincronizar\(\)/.test(f));
  assert.ok(/if \(refazer\) sincronizar\(\);/.test(SCRIPT));
});

test('"Sair" confirma antes se há alterações por enviar, no menu e nas telas de trazer os dados e de modo de uso', () => {
  const saida = corpoDe('function useSaida(', 'function JanelaSair(');
  assert.ok(saida.includes('sinc?.situacao().pendentes') && saida.includes('contarFilaDaCasa(localStorage, uid)') && saida.includes('else sair(casa.ids);'));
  for (const [ini, fim] of [['function App(', 'function TrazerDados('], ['function TrazerDados(', 'function ModoDeUso('], ['function ModoDeUso(', 'function PortaoDeSessao(']]) {
    const f = corpoDe(ini, fim);
    assert.ok(f.includes('useSaida(sinc, onSair, uid)') && f.includes('{janelaSair}'), ini);
    assert.ok(!/onClick=\{onSair\}|onSair=\{onSair\}/.test(f), ini);
  }
});

test('a conexão voltar durante a configuração do próximo ciclo não fecha o app', () => {
  const portao = SCRIPT.slice(SCRIPT.indexOf('function PortaoDeSessao('));
  assert.ok(/const faltaDados = \(\) => [^\n]*!trocandoCicloRef\.current && faltaBaixar\(/.test(portao));
  assert.ok(portao.includes('trocandoCicloRef={trocandoCicloRef}'));
});

test('service worker não intercepta o Supabase', () => {
  const codigo = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'sw.js'), 'utf8');
  const ouvintes = {};
  const self = { addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; }, location: new URL('https://app.exemplo.test/sw.js') };
  const caches = { open: () => new Promise(() => {}) };
  require('node:vm').runInNewContext(codigo, { self, caches, location: self.location, URL });
  const interceptou = (url, method = 'GET') => {
    let respondeu = false;
    ouvintes.fetch({ request: { url, method }, respondWith: () => { respondeu = true; } });
    return respondeu;
  };
  for (const caminho of ['/rest/v1/lancamentos?select=*', '/auth/v1/user', '/auth/v1/token?grant_type=pkce']) {
    assert.equal(interceptou('https://projeto.supabase.co' + caminho), false, caminho);
  }
  assert.equal(interceptou('https://app.exemplo.test/index.html'), true); // o teste enxerga o que é interceptado
});

// ─── Tarefa 1: porcentagem real no fechamento e título "Editar ciclo" ───────
test('fechamento: a porcentagem é a real, só a barra para em 100%', () => {
  const { usoDoCiclo } = app();
  exige(usoDoCiclo, 'usoDoCiclo');
  assert.deepEqual(plano(usoDoCiclo(1692.9, 1500)), { pct: 113, barra: 1 });
  assert.deepEqual(plano(usoDoCiclo(750, 1500)), { pct: 50, barra: 0.5 });
  assert.deepEqual(plano(usoDoCiclo(0, 1500)), { pct: 0, barra: 0 });
  assert.deepEqual(plano(usoDoCiclo(100, 0)), { pct: 100, barra: 1 }); // sem valor planejado: como hoje
  const { contaDoFechamento } = app();
  const uso = (totalGastos, totalEntradas = 0) => contaDoFechamento({ valorMensal: 1500 }, { totalGastos, totalEntradas, saldoTotalRestante: 1500 + totalEntradas - totalGastos }).pct;
  assert.deepEqual([uso(1692.9), uso(750), uso(0), uso(900, 300)], [113, 50, 0, 50]);
  const cartao = componente('CartaoDosGrupos');
  assert.ok(cartao.includes('{conta.pct}% do que você tinha') && !cartao.includes('Math.round('));
});

test('editar o ciclo: o título diz "Editar ciclo"', () => {
  assert.match(corpoDe('function TelaConfig(', 'function SpendingGauge('), /initialConfig \? 'Editar ciclo' : 'Defina o valor do ciclo'/);
});

// ─── Tarefa 2: cor de categoria com transparência válida ────────────────────
test('comAlfa: hexadecimal recebe o alfa colado; oklch recebe o alfa dentro dos parênteses', () => {
  const { comAlfa } = app();
  exige(comAlfa, 'comAlfa');
  assert.equal(comAlfa('#667085', '15'), '#66708515');
  assert.equal(comAlfa('oklch(0.66 0.16 48)', '15'), 'oklch(0.66 0.16 48 / 0.08)');
  assert.equal(comAlfa('oklch(0.66 0.16 48)', '28'), 'oklch(0.66 0.16 48 / 0.16)');
  assert.equal(comAlfa('oklch(0.56 0.18 252)', '20'), 'oklch(0.56 0.18 252 / 0.13)');
  assert.equal(comAlfa('red', '15'), 'red'); // formato desconhecido: opaca, nunca CSS inválido
});

test('cor de categoria só recebe transparência por comAlfa', () => {
  const { comAlfa } = app();
  const cores = [...SCRIPT.matchAll(/cor: '(oklch\([^']+\))'/g)].map(m => m[1]);
  assert.equal(cores.length, 14);
  for (const c of cores) assert.match(comAlfa(c, '15'), /^oklch\([^)/]+ \/ 0\.08\)$/);
  assert.doesNotMatch(SCRIPT, /\$\{c\.cor\}[0-9A-Fa-f]{2}/);
  assert.doesNotMatch(SCRIPT, /\bcor \+ '[0-9A-Fa-f]{2}'/);
});

// ── Task 3: foco visível, nomes e marcos (A31, A09) ─────────────────────────
test('A31: nenhum campo desliga o contorno de foco', () => {
  assert.ok(!SCRIPT.includes("outline: 'none'"));
  // Só o título que o app focaliza ao abrir a tela fica sem ele; `:focus-visible` continua para o resto.
  const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'estilos.css'), 'utf8');
  assert.match(css, /^:focus-visible \{ outline: 3px solid/m);
  assert.deepEqual(css.match(/^.*\{ outline: none; \}$/gm), ['[data-casa] h1[tabindex="-1"]:focus-visible { outline: none; }', '.campo .campo-interno:focus-visible { outline: none; }']);
});

test('A09: setas de voltar, campos e navegação têm nome', () => {
  const tem = (inicio, fim, trecho) => assert.ok(corpoDe(inicio, fim).includes(trecho), `${inicio} sem ${trecho}`);
  assert.ok(componente('TituloNoPapel').includes('aria-label="Voltar"') && componente('ScreenHeader').includes('<TituloNoPapel titulo={title} tituloRef={tituloRef} onVoltar={onBack} junto={junto} noLugar={noLugar} />'));
  assert.equal(componente('TelaConfig').split('tituloRef={tituloRef} onVoltar={onCancelar && handleBack} />').length, 3); // nos dois formatos; sem para onde voltar, sem seta
  tem('function TelaFechamentoCiclo(', 'function CalculationBreakdownSheet(', "<TituloNoPapel titulo={encerrado ? 'Ciclo encerrado' : 'Encerrar o ciclo'} onVoltar={onVoltar}"); // o botão e o h1 são dele
  tem('function MoneyInput(', 'function NativeDatePicker(', 'role="group" aria-label={gasto ? \'Valor do gasto\' : \'Valor da entrada\'}');
  tem('function TelaConfig(', 'function SpendingGauge(', 'aria-label="Valor do ciclo"');
  tem('function TelaEntrada(', 'function TelaHistorico(', "aria-label={isGasto ? 'Descrição do gasto' : 'Descrição da entrada'}");
  tem('function TelaHistorico(', 'function TelaAnalise(', 'aria-label="Buscar lançamentos"');
});

test('A09: marcos e títulos de verdade', () => {
  const cabecalho = componente('ScreenHeader');
  assert.match(cabecalho, /<header[\s>]/);
  assert.match(componente('TituloNoPapel'), /<h1[\s>]/);
  assert.equal(componente('TelaConfig').split('<TituloNoPapel ').length, 3); // o h1 é dele
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('<main ref={scrollRef}'));
  assert.match(corpoDe('function OnboardingScreen(', 'const SK_NOTIF'), /<h1[^>]*>Quanto ainda dá hoje\?<\/h1>/);
  for (const t of ['Esta semana', 'Resumo do ciclo', 'Últimos lançamentos', 'Próximos dias']) {
    assert.match(SCRIPT, new RegExp(`<h2[^>]*>${t}</h2>`), t);
  }
  assert.match(componente('GraficoPorDia'), /<h2[^>]*>\{conclusao \?\? 'Gasto por dia'\}<\/h2>/);
});

// ── Task 4: "Como chegamos aqui?" com o número do painel (A05) ──────────────
const linhasDe = conta => plano(conta).linhas.map(l => [l.id, l.rotulo, l.valor]);

test('contaDoDia: as linhas somam o disponível do painel', () => {
  const { contaDoDia } = app();
  exige(contaDoDia, 'contaDoDia');
  const a = contaDoDia({ disponivelHoje: 198.2, valorDiarioBase: 50 }, 18.9, 0); // o caso da auditoria
  assert.equal(a.total, 198.2);
  assert.deepEqual(linhasDe(a), [['folga', 'Margem dos dias anteriores', 167.1], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
  // a entrada de hoje tem linha própria e não infla a folga
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 298.2, valorDiarioBase: 50 }, 18.9, 100)),
    [['folga', 'Margem dos dias anteriores', 167.1], ['entradas', 'Entradas de hoje', 100], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
  // primeiro dia: não mostra folga de R$ 0,00
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 31.1, valorDiarioBase: 50 }, 18.9)), [['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
  // sem gasto: a linha do gasto fica, zerada
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 50, valorDiarioBase: 50 })), [['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', 0]]);
});

test('contaDoDia: dias anteriores no negativo entram na conta', () => {
  const { contaDoDia } = app();
  const c = contaDoDia({ disponivelHoje: -79.3, valorDiarioBase: 50 }, 96.4);
  assert.equal(c.total, -79.3);
  assert.deepEqual(linhasDe(c), [['folga', 'Saiu do plano nos dias anteriores', -32.9], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -96.4]]);
});

test('contaDoDia fecha com calcStats quando a cota é dízima', () => {
  const { calcStats, contaDoDia } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  const stats = calcStats({ valorMensal: 1000, diasDoMes: 30, dataInicio: '2026-12-29T12:00:00-03:00',
    transacoes: [{ id: 'a', tipo: 'gasto', valor: 10, data: '2026-12-30T10:00:00-03:00' }] });
  const c = contaDoDia(stats, 10, 0);
  assert.equal(c.total, stats.disponivelHoje);
  assert.equal(c.total, 56.67);
  assert.deepEqual(plano(c).linhas.map(l => [l.id, l.valor]), [['folga', 33.34], ['cota', 33.33], ['gasto', -10]]);
});

test('a folha usa contaDoDia e os nomes do painel', () => {
  const folha = corpoDe('function CalculationBreakdownSheet(', 'function UsoDoDiaBar(');
  assert.ok(folha.includes('contaDoDia(stats, gastosHoje, entradasHoje)'));
  assert.ok(folha.includes('textosDaConta(conta, stats.valorDiarioBase, gastosHoje)'));
  for (const t of ['Ainda dá hoje', 'Ainda sobra no plano', 'usedPlanBuffer', 'Quanto foi usado da folga', 'folga restante']) assert.ok(!folha.includes(t), t);
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('entradasHoje'));
});

const somaEmCentavos = conta => plano(conta).linhas.reduce((s, l) => s + Math.round(l.valor * 100), 0);

test('contaDoDia: um centavo de arredondamento vai para a cota, não vira folga', () => {
  const { calcStats, contaDoDia } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  const stats = calcStats({ valorMensal: 1985.06, diasDoMes: 28, dataInicio: '2026-12-30T12:00:00-03:00',
    transacoes: [{ id: 'a', tipo: 'gasto', valor: 35.43, data: '2026-12-30T10:00:00-03:00' }] });
  const real = contaDoDia(stats, 35.43);
  assert.deepEqual(plano(real).linhas.map(l => l.id), ['cota', 'gasto']);
  assert.equal(real.total, stats.disponivelHoje);
  assert.equal(somaEmCentavos(real), Math.round(real.total * 100));

  for (const [disponivelHoje, cota] of [[31.11, 50.01], [31.09, 49.99]]) {
    const c = contaDoDia({ disponivelHoje, valorDiarioBase: 50 }, 18.9);
    assert.deepEqual(linhasDe(c), [['cota', 'Cota de hoje', cota], ['gasto', 'Gasto de hoje', -18.9]]);
    assert.equal(somaEmCentavos(c), Math.round(disponivelHoje * 100));
  }
  // com entrada de hoje, a conta também fecha
  const e = contaDoDia({ disponivelHoje: 131.11, valorDiarioBase: 50 }, 18.9, 100);
  assert.deepEqual(plano(e).linhas.map(l => [l.id, l.valor]), [['entradas', 100], ['cota', 50.01], ['gasto', -18.9]]);
  // dois centavos já são folga de verdade
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 31.12, valorDiarioBase: 50 }, 18.9)),
    [['folga', 'Margem dos dias anteriores', 0.02], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 31.08, valorDiarioBase: 50 }, 18.9))[0],
    ['folga', 'Saiu do plano nos dias anteriores', -0.02]);
});

test('textosDaConta: título, subtítulo e nota não dizem o que as linhas não mostram', () => {
  const { contaDoDia, textosDaConta } = app();
  exige(textosDaConta, 'textosDaConta');
  const NEGATIVO = 'Você gastou mais do que tinha disponível hoje';
  const CONTA    = 'É o resultado da conta abaixo';
  const DA_FOLGA = 'É o que sobra da margem dos dias anteriores';
  const COM_COTA = 'É a margem dos dias anteriores mais o que sobra da cota de hoje';
  const SO_COTA  = 'É o que ainda sobra da sua cota de hoje';
  const COM = 'Você gastou mais do que o valor de hoje, então usamos sua margem acumulada para manter o plano equilibrado.';
  const SEM = 'Você gastou mais do que o valor de hoje e não havia margem acumulada para cobrir a diferença.';
  const casos = [
    // [o que é, disponível, cota, gasto, entradas, linhas, subtítulo, nota]
    ['dentro da cota, sem folga',                31.1,  50,    18.9,  0,   'cota gasto',                SO_COTA,  null],
    ['gasto igual à cota',                       0,     50,    50,    0,   'cota gasto',                SO_COTA,  null],
    ['dentro da cota, com folga',                198.2, 50,    18.9,  0,   'folga cota gasto',          COM_COTA, null],
    ['acima da cota, coberto pela folga',        20,    50,    60,    0,   'folga cota gasto',          DA_FOLGA, COM],
    ['com entrada, dentro da cota',              298.2, 50,    18.9,  100, 'folga entradas cota gasto', CONTA,    null],
    ['com entrada e folga, acima da cota',       120,   50,    60,    100, 'folga entradas cota gasto', CONTA,    COM],
    ['com entrada e sem folga, acima da cota',   90,    50,    60,    100, 'entradas cota gasto',       CONTA,    null],
    ['dias anteriores no negativo, total ≥ 0',   10,    50,    20,    0,   'folga cota gasto',          CONTA,    null],
    ['um centavo acima, folga arredondada',      0,     33.33, 33.34, 0,   'cota gasto',                CONTA,    null],
    ['negativo, a folga não bastou',             -61.8, 50,    141.8, 0,   'folga cota gasto',          NEGATIVO, null],
    ['negativo, sem folga',                      -10,   50,    60,    0,   'cota gasto',                NEGATIVO, SEM],
    ['negativo, com entrada',                    -10,   50,    160,   100, 'entradas cota gasto',       NEGATIVO, null],
    ['negativo desde os dias anteriores',        -79.3, 50,    96.4,  0,   'folga cota gasto',          NEGATIVO, null],
    ['negativo, gasto dentro da cota',           -20,   50,    10,    0,   'folga cota gasto',          NEGATIVO, null],
  ];
  for (const [caso, disponivelHoje, valorDiarioBase, gasto, entradas, linhas, subtitulo, nota] of casos) {
    const conta = contaDoDia({ disponivelHoje, valorDiarioBase }, gasto, entradas);
    assert.equal(plano(conta).linhas.map(l => l.id).join(' '), linhas, caso);
    assert.deepEqual(plano(textosDaConta(conta, valorDiarioBase, gasto)),
      { titulo: disponivelHoje < 0 ? 'Saiu do plano' : 'Disponível hoje', subtitulo, nota }, caso);
  }
});

// ─── A30: aviso inferior anunciado, com mais tempo e sem cobrir janela ──────
test('A30: aviso com ação dura de 6 a 8 segundos, é anunciado e tem área de toque', () => {
  const { TEMPO_AVISO_COM_ACAO } = app();
  assert.ok(TEMPO_AVISO_COM_ACAO >= 6000 && TEMPO_AVISO_COM_ACAO <= 8000);
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('duration = action ? TEMPO_AVISO_COM_ACAO : 4000'));
  const aviso = componente('Snackbar');
  assert.ok(aviso.includes('role="status"'));
  assert.ok(aviso.includes('minWidth: 44, minHeight: 44'));
});

test('A30: abrir uma janela fecha o aviso que já estava na tela', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes('const algoAberto = Object.values(aberto).some(Boolean)'));
  assert.match(noApp, /React\.useEffect\(\(\) => \{ if \(algoAberto\) fecharAviso\(\); \}, \[algoAberto\]\);/);
  for (const chave of ['recusa', 'sairDaConta', 'terminar', 'restaurar', 'recomecar', 'novoCiclo', 'lembretes', 'menu']) {
    assert.match(noApp, new RegExp(`\\b${chave}: `), chave);
  }
});

test('A30: a região anunciada fica sempre na tela; só o texto muda', () => {
  // uma região que nasce junto com o texto não é anunciada por vários leitores de tela
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.doesNotMatch(noApp, /&&\s*\(\s*(?:\/\*[^\n]*\*\/)?\s*<Snackbar/);
  assert.match(noApp, /<Snackbar\s+message=\{showRecusa \? undefined : snackbar\?\.message\}/);
  const aviso = componente('Snackbar');
  assert.ok(!aviso.includes('return null'));
  assert.match(aviso, /return \(\s*<div [^<]*>\s*<span role="status"/);
  assert.equal(aviso.split('role="status"').length, 2);
});

// ─── A06, A07: sair do lançamento com a pergunta à vista, também na edição ──
test('saidaDoFormulario: quando perguntar antes de sair', () => {
  const { saidaDoFormulario: s } = app();
  exige(s, 'saidaDoFormulario');
  const base = { valor: 45.9, descricao: 'Mercado', categoria: 'alimentacao', data: '2026-12-30' };
  const vazio = { ...base, valor: 0, descricao: '' };
  // lançamento novo
  assert.equal(s({ editando: false, inicial: vazio, atual: vazio }), 'sair');
  assert.equal(s({ editando: false, inicial: vazio, atual: base }), 'perguntar');
  assert.equal(s({ editando: false, inicial: vazio, atual: { ...vazio, descricao: 'Mercado' } }), 'sair');
  // edição
  assert.equal(s({ editando: true, inicial: base, atual: { ...base } }), 'sair');
  assert.equal(s({ editando: true, inicial: base, atual: { ...base, descricao: 'Mercado ' } }), 'sair');
  assert.equal(s({ editando: true, inicial: base, atual: { ...base, valor: 45.900000001 } }), 'sair');
  for (const troca of [{ valor: 46 }, { valor: 0 }, { descricao: 'Feira' }, { categoria: 'lazer' }, { data: '2026-12-29' }]) {
    assert.equal(s({ editando: true, inicial: base, atual: { ...base, ...troca } }), 'perguntar', JSON.stringify(troca));
  }
  // pergunta já na tela, ou lançamento já salvo: voltar de novo não faz nada
  assert.equal(s({ editando: false, inicial: vazio, atual: base, perguntando: true }), 'esperar');
  assert.equal(s({ editando: true, inicial: base, atual: { ...base, valor: 46 }, perguntando: true }), 'esperar');
  assert.equal(s({ editando: false, inicial: vazio, atual: base, salvo: true }), 'esperar');
});

test('A06: a pergunta de saída fica presa ao cabeçalho e é anunciada', () => {
  assert.ok(componente('ScreenHeader').includes('{abaixo}'));
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes('const pergunta = confirmSaida && ('));
  assert.ok(tela.includes('abaixo={pergunta}'));
  assert.ok(tela.includes('role="alert"'));
  assert.ok(tela.includes('saidaDoFormulario({'));
  assert.ok(tela.includes("isEdit ? 'Descartar as alterações?' : 'Sair sem salvar?'"));
  assert.ok(!tela.includes('if (!isEdit && valor > 0 && !confirmSaida)'));
});

// ─── A04: teclado físico no valor do lançamento ─────────────────────────────
test('aplicarTecla: dígitos entram em centavos, Backspace apaga, o limite é de 7 dígitos', () => {
  const { aplicarTecla } = app();
  exige(aplicarTecla, 'aplicarTecla');
  const digitar = (raw, teclas) => [...teclas].reduce((r, k) => aplicarTecla(r, k).raw, raw);
  assert.equal(digitar('', '4590'), '4590'); // R$ 45,90
  assert.deepEqual(plano(aplicarTecla('4590', '⌫')), { raw: '459', limite: false });
  assert.deepEqual(plano(aplicarTecla('', '⌫')), { raw: '', limite: false });
  assert.deepEqual(plano(aplicarTecla('4590', 'C')), { raw: '', limite: false });
  assert.deepEqual(plano(aplicarTecla('9999999', '1')), { raw: '9999999', limite: true });
  assert.deepEqual(plano(aplicarTecla('12', ',')), { raw: '12', limite: false });
});

test('focoDoElemento: campo, botão ou livre', () => {
  const { focoDoElemento: f } = app();
  exige(f, 'focoDoElemento');
  assert.equal(f(null), 'livre');
  assert.equal(f({ tagName: 'BODY', tabIndex: -1 }), 'livre');
  assert.equal(f({ tagName: 'BUTTON', tabIndex: 0 }), 'botao');
  assert.equal(f({ tagName: 'DIV', tabIndex: 0 }), 'botao'); // o seletor de data
  assert.equal(f({ tagName: 'INPUT', type: 'checkbox', tabIndex: 0 }), 'botao');
  for (const type of ['text', 'date', 'time', 'search']) assert.equal(f({ tagName: 'INPUT', type, tabIndex: 0 }), 'campo', type);
  assert.equal(f({ tagName: 'TEXTAREA', tabIndex: 0 }), 'campo');
  assert.equal(f({ tagName: 'SELECT', tabIndex: 0 }), 'campo');
  assert.equal(f({ tagName: 'DIV', tabIndex: -1, isContentEditable: true }), 'campo');
});

test('teclaDoValor: o que cada tecla faz conforme o foco', () => {
  const { teclaDoValor } = app();
  exige(teclaDoValor, 'teclaDoValor');
  const t = (key, foco = 'livre', extra = {}) => teclaDoValor({ key, ...extra }, foco);
  assert.equal(t('7'), '7');
  assert.equal(t('0', 'botao'), '0');
  assert.equal(t('7', 'campo'), null);
  assert.equal(t('Backspace'), '⌫');
  assert.equal(t('Backspace', 'botao'), '⌫');
  assert.equal(t('Backspace', 'campo'), null);
  assert.equal(t('Enter'), 'confirmar');
  assert.equal(t('Enter', 'botao'), null);
  assert.equal(t('Enter', 'campo'), null);
  assert.equal(t('Enter', 'livre', { repeat: true }), null);
  for (const foco of ['livre', 'botao', 'campo']) assert.equal(t('Escape', foco), 'voltar', foco);
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) assert.equal(t('7', 'livre', { [mod]: true }), null, mod);
  for (const key of [',', '.', 'a', ' ', 'Tab', 'ArrowLeft']) assert.equal(t(key), null, key);
});

test('A04: o campo de valor ouve o teclado e confirma uma vez só', () => {
  const campo = corpoDe('function MoneyInput(', 'function NativeDatePicker(');
  assert.ok(campo.includes('teclaDoValor(e, focoDoElemento(document.activeElement))'));
  assert.ok(campo.includes(`document.querySelector('[aria-modal="true"]')`));
  assert.ok(campo.includes("window.addEventListener('keydown'"));
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes('onConfirmar={salvar} onVoltar={handleBack}'));
  assert.match(tela, /function salvar\(\) \{\s*if \(saved \|\| !valor \|\| valor <= 0\) return;/);
});

test('A04: tecla sem função para chamar segue o caminho normal do navegador', () => {
  const campo = corpoDe('function MoneyInput(', 'function NativeDatePicker(');
  assert.match(campo, /if \(!acao\) return;\s*e\.preventDefault\(\);/);
});

test('A04: Enter na descrição salva uma vez e não aciona o botão da janela que abrir', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes("onKeyDown={e => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); salvar(); } }}"));
});

test('A04: o valor chega à tela junto com o dígito, antes de um Enter logo em seguida', () => {
  const campo = corpoDe('function MoneyInput(', 'function NativeDatePicker(');
  assert.match(campo, /React\.useLayoutEffect\(\(\) => \{\s*onChangeRef\.current\(/);
});

// ─── A10: voltar do navegador ───────────────────────────────────────────────
test('destinoDoVoltar: fecha o que está por cima, depois volta uma tela, e no painel sai', () => {
  const { destinoDoVoltar } = app();
  exige(destinoDoVoltar, 'destinoDoVoltar');
  const d = ctx => plano(destinoDoVoltar({ tela: 'painel', ...ctx }));
  assert.deepEqual(d({}), { acao: 'sair' });
  for (const tela of ['historico', 'analise', 'fechamento']) assert.deepEqual(d({ tela }), { acao: 'tela', tela: 'painel' }, tela);
  for (const tela of ['gasto', 'extra', 'editar']) assert.deepEqual(d({ tela }), { acao: 'formulario' }, tela);
  assert.deepEqual(d({ aberto: { menu: true } }), { acao: 'fechar', alvo: 'menu' });
  assert.deepEqual(d({ aberto: { conta: true } }), { acao: 'fechar', alvo: 'conta' });
  assert.deepEqual(d({ aberto: { menu: true, novoCiclo: true } }), { acao: 'fechar', alvo: 'novoCiclo' });
  assert.deepEqual(d({ tela: 'gasto', aberto: { restaurar: true, recusa: true } }), { acao: 'fechar', alvo: 'recusa' });
  assert.deepEqual(d({ tela: 'config', cicloEmTroca: true }), { acao: 'cancelarCiclo' });
  assert.deepEqual(d({ tela: 'historico', configurado: false, cicloEmTroca: true }), { acao: 'cancelarCiclo' });
  assert.deepEqual(d({ tela: 'config', configurado: false }), { acao: 'sair' });
  assert.deepEqual(d({ tela: 'casa' }), { acao: 'tela', tela: 'painel' });
  assert.deepEqual(d({ tela: 'casa', configurado: false }), { acao: 'tela', tela: 'config' }); // sem ciclo não há painel
  for (const alvo of ['conviteCasa', 'ajustesCasa', 'contaCasa', 'comecarCasa']) assert.deepEqual(d({ tela: 'casa', aberto: { [alvo]: true } }), { acao: 'fechar', alvo });
  // as telas de um mês da Casa voltam para a aba de onde a pessoa veio, com ou sem ciclo
  for (const tela of ['casaMes', 'casaContas', 'casaRepetem']) {
    assert.deepEqual(d({ tela }), { acao: 'tela', tela: 'casa' }, tela);
    assert.deepEqual(d({ tela, origemDoMes: 'analise', area: 'casa', configurado: false }), { acao: 'tela', tela: 'analise' }, tela);
  }
  for (const tela of ['historico', 'analise']) {
    assert.deepEqual(d({ tela, area: 'casa', configurado: false }), { acao: 'tela', tela: 'casa' }, tela);
    assert.deepEqual(d({ tela, area: 'casa' }), { acao: 'tela', tela: 'painel' }, tela);
  }
  assert.deepEqual(d({ tela: 'editar', telaDaEdicao: 'historico', area: 'casa', configurado: false }), { acao: 'formulario' });
  for (const configurado of [true, false]) assert.deepEqual(d({ tela: 'historico', area: 'casa', vindoDoMes: true, configurado }), { acao: 'tela', tela: 'casaMes' }); // "Ver lançamentos"
  assert.deepEqual(d({ tela: 'historico', area: 'meu', vindoDoMes: true }), { acao: 'tela', tela: 'painel' });
  for (const [aberto, alvo] of [[{ planejarCasa: true }, 'planejarCasa'], [{ janelaDaCasa: true }, 'janelaDaCasa'], [{ janelaDaCasa: true, passoDaCasa: true }, 'passoDaCasa'], [{ janelaDaCasa: true, listaDaCasa: true }, 'janelaDaCasa']])
    assert.deepEqual(d({ tela: 'casaContas', aberto }), { acao: 'fechar', alvo });
  assert.deepEqual(d({ tela: 'config' }), { acao: 'tela', tela: 'painel' });
  assert.deepEqual(d({ tutorial: true }), { acao: 'fechar', alvo: 'tutorial' });
  assert.deepEqual(d({ tutorial: true, configurado: false }), { acao: 'sair' });
});

test('niveisAbertos: uma entrada de histórico por tela ou janela até o painel', () => {
  const { niveisAbertos } = app();
  exige(niveisAbertos, 'niveisAbertos');
  const casos = [
    [{ tela: 'painel' }, 0],
    [{ tela: 'historico' }, 1], [{ tela: 'analise' }, 1], [{ tela: 'fechamento' }, 1],
    [{ tela: 'gasto' }, 1], [{ tela: 'extra' }, 1],
    [{ tela: 'editar', telaDaEdicao: 'painel' }, 1],
    [{ tela: 'editar', telaDaEdicao: 'historico' }, 2],
    [{ tela: 'config' }, 1],
    [{ tela: 'config', cicloEmTroca: true }, 1],
    [{ tela: 'config', configurado: false, cicloEmTroca: true }, 1],
    [{ tela: 'config', configurado: false }, 0],
    [{ tela: 'painel', tutorial: true }, 1],
    [{ tela: 'casa' }, 1], [{ tela: 'casa', configurado: false }, 1], [{ tela: 'casa', aberto: { conviteCasa: true } }, 2], [{ tela: 'gasto', telaDaEdicao: 'casa' }, 2],
    [{ tela: 'casaMes' }, 2], [{ tela: 'casaMes', configurado: false }, 2], [{ tela: 'casaContas', origemDoMes: 'historico', area: 'casa' }, 2], [{ tela: 'casaContas', origemDoMes: 'historico', area: 'casa', configurado: false }, 3],
    [{ tela: 'casaContas', aberto: { janelaDaCasa: true, passoDaCasa: true, listaDaCasa: true } }, 5], [{ tela: 'analise', area: 'casa', configurado: false }, 2],
    [{ tela: 'config', tutorial: true, configurado: false }, 0],
    [{ tela: 'painel', aberto: { menu: true } }, 1],
    [{ tela: 'painel', aberto: { menu: true, novoCiclo: true } }, 2],
    [{ tela: 'fechamento', aberto: { novoCiclo: true } }, 2],
    [{ tela: 'editar', telaDaEdicao: 'historico', aberto: { recusa: true } }, 3],
  ];
  for (const [ctx, n] of casos) assert.equal(niveisAbertos(ctx), n, JSON.stringify(ctx));
});

test('niveisAbertos: cada passo de voltar desce exatamente um nível, em cada tela e com cada janela', () => {
  const { niveisAbertos, aposVoltar, destinoDoVoltar, ORDEM_DE_FECHAR } = app();
  exige(aposVoltar, 'aposVoltar');
  const telas = [
    ...['painel', 'historico', 'analise', 'fechamento', 'gasto', 'extra', 'config'].map(tela => ({ tela })),
    { tela: 'editar', telaDaEdicao: 'painel' }, { tela: 'editar', telaDaEdicao: 'historico' },
    { tela: 'fechamento', telaDoFechamento: 'historico' }, { tela: 'fechamento', telaDoFechamento: 'analise' },
    ...['casa', 'historico', 'analise'].flatMap(origemDoMes => ['historico', 'editar'].map(tela => ({ tela, telaDaEdicao: 'historico', area: 'casa', origemDoMes, vindoDoMes: true }))),
    { tela: 'config', cicloEmTroca: true }, { tela: 'config', configurado: false, cicloEmTroca: true },
    { tela: 'config', configurado: false }, { tela: 'painel', tutorial: true }, { tela: 'casa' }, { tela: 'casa', configurado: false },
    ...['casaMes', 'casaContas', 'casaRepetem'].flatMap(tela => ['casa', 'historico', 'analise'].flatMap(origemDoMes => [true, false].map(configurado => ({ tela, origemDoMes, area: 'casa', configurado })))),
    ...['historico', 'analise'].map(tela => ({ tela, area: 'casa', configurado: false })), { tela: 'editar', telaDaEdicao: 'historico', area: 'casa', configurado: false },
  ];
  const janelas = [{}, ...plano(ORDEM_DE_FECHAR).map(nome => ({ [nome]: true })),
    { menu: true, novoCiclo: true }, Object.fromEntries(plano(ORDEM_DE_FECHAR).map(nome => [nome, true]))];
  for (const base of telas) for (const aberto of janelas) {
    const rotulo = JSON.stringify({ ...base, aberto });
    let ctx = { ...base, aberto };
    let n = niveisAbertos(ctx);
    assert.equal(n, niveisAbertos(base) + Object.keys(aberto).length, rotulo);
    for (; n > 0; n--) {
      assert.notEqual(destinoDoVoltar(ctx).acao, 'sair', rotulo);
      ctx = aposVoltar(ctx);
      assert.equal(niveisAbertos(ctx), n - 1, rotulo);
    }
    assert.equal(destinoDoVoltar(ctx).acao, 'sair', rotulo);
  }
});

test('ajusteDoHistorico: quantas entradas acrescentar ou retirar', () => {
  const { ajusteDoHistorico } = app();
  exige(ajusteDoHistorico, 'ajusteDoHistorico');
  const casos = [
    [0, 0, { empurrar: [], retirar: 0 }], [2, 2, { empurrar: [], retirar: 0 }],
    [0, 1, { empurrar: [1], retirar: 0 }], [1, 2, { empurrar: [2], retirar: 0 }], [0, 2, { empurrar: [1, 2], retirar: 0 }],
    [1, 0, { empurrar: [], retirar: 1 }], [3, 1, { empurrar: [], retirar: 2 }],
  ];
  for (const [tem, precisa, esperado] of casos) assert.deepEqual(plano(ajusteDoHistorico(tem, precisa)), esperado, `${tem} → ${precisa}`);
});

test('passosDaPessoa: quantos passos o movimento do histórico deve a quem apertou voltar', () => {
  const { passosDaPessoa } = app();
  exige(passosDaPessoa, 'passosDaPessoa');
  const casos = [
    // [o que houve, antes, alvo do go() do app, agora, passos]
    ['voltar',                                       1, null, 0, 1],
    ['voltar que pulou uma entrada',                 2, null, 0, 2],
    ['avançar',                                      0, null, 1, 0],
    ['sem mudar de nível',                           1, null, 1, 0],
    ['o app chegou onde queria',                     2, 1,    1, 0],
    ['o app retirou duas entradas',                  2, 0,    0, 0],
    ['o app e a pessoa juntos: um passo é dela',     2, 1,    0, 1],
    ['o app e dois voltar da pessoa',                3, 2,    0, 2],
    ['parou antes do alvo: o app ainda tem o que retirar', 3, 1, 2, 0],
  ];
  for (const [caso, antes, alvo, agora, passos] of casos) assert.equal(passosDaPessoa({ antes, alvo, agora }), passos, caso);
});

test('aposVoltar leva aonde os handlers de verdade levam', () => {
  const vm = require('node:vm');
  const { aposVoltar, estadoAoCancelar } = app();
  const anterior = { configurado: true, valorMensal: 900 };
  const feito = {};
  const ctx = vm.createContext({
    TELAS: { painel: 'painel', historico: 'historico', config: 'config' }, estadoAoCancelar,
    state: { configurado: false }, telaDoCiclo: 'painel', prevStateRef: { current: anterior }, persistir() {},
    setState: v => { feito.state = v; }, setTela: v => { feito.tela = v; },
  });
  vm.runInContext(corpoDe('function handleCancelarNovoMes(', 'function handleEditarCiclo(') + '\nhandleCancelarNovoMes();', ctx);
  const previsto = aposVoltar({ tela: 'config', configurado: false, cicloEmTroca: true });
  assert.deepEqual([previsto.tela, previsto.configurado, previsto.cicloEmTroca],
    [feito.tela, feito.state.configurado, Boolean(ctx.prevStateRef.current)]);

  // a edição volta para editReturnTela, e é essa tela que o App informa
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  const edicao = noApp.split('\n').find(l => l.includes('case TELAS.editar:'));
  const [, destino] = edicao.match(/onVoltar=\{\(tipo\) => \{.*setTela\(([\w.]+)\); \}\}/);
  const [, informada] = noApp.match(/telaDaEdicao: ([\w.]+)/);
  assert.equal(destino, informada);
  for (const tela of ['painel', 'historico']) assert.equal(aposVoltar({ tela: 'editar', telaDaEdicao: tela }).tela, tela);
});

test('A10: o App liga o voltar do navegador à função que decide', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ["window.addEventListener('popstate'", "history.pushState({ hd: 'voltar', nivel }, '')", "history.state?.hd === 'voltar'",
    'destinoDoVoltar(', 'niveisAbertos(', 'ajusteDoHistorico(', 'passosDaPessoa(', 'conta: contaAberta', 'setPops(']) assert.ok(noApp.includes(t), t);
  // as entradas só entram depois de limpar /?action=
  assert.ok(noApp.indexOf("history.replaceState(null, '', '/')") < noApp.indexOf('history.pushState('));
  assert.equal((noApp.match(/voltarRef=\{voltarDoFormularioRef\}/g) || []).length, 4);
  assert.ok(!corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('setShowBreakdown'));
});

test('A10: cada janela do App tem lugar na ordem de fechar e sabe como fechar', () => {
  const { ORDEM_DE_FECHAR } = app();
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  const chaves = (de, ate) => [...noApp.slice(noApp.indexOf(de), noApp.indexOf(ate)).matchAll(/^ {4,8}(\w+):/gm)].map(m => m[1]).sort();
  for (const nome of ['conviteCasa', 'ajustesCasa', 'contaCasa', 'comecarCasa', 'planejarCasa', 'passoDaCasa', 'janelaDaCasa', 'listaDaCasa']) assert.ok(ORDEM_DE_FECHAR.includes(nome), nome);
  assert.deepEqual(chaves('const aberto = {', 'const algoAberto'), plano(ORDEM_DE_FECHAR).sort());
  assert.deepEqual(chaves('const fechar = {', '}[destino.alvo]'), [...plano(ORDEM_DE_FECHAR), 'tutorial'].sort());
});

test('versão nova: só recarrega no painel ou nas boas-vindas, sem nenhuma janela, pergunta ou tela da Casa', () => {
  const { podeRecarregar, ORDEM_DE_FECHAR, DA_CASA } = app();
  const parado = { tela: 'painel', tutorial: false, configurado: true, aberto: {}, modos: {}, aviso: null, cicloEmTroca: null };
  assert.equal(podeRecarregar(parado), true);
  assert.equal(podeRecarregar({ ...parado, configurado: false, tutorial: true }), true);
  for (const nome of plano(ORDEM_DE_FECHAR)) for (const grupo of ['aberto', 'modos']) assert.equal(podeRecarregar({ ...parado, [grupo]: { [nome]: true } }), false, nome);
  for (const tela of [...plano(DA_CASA), 'gasto', 'extra', 'editar', 'config', 'historico', 'analise', 'fechamento']) assert.equal(podeRecarregar({ ...parado, tela }), false, tela);
  for (const falta of [{ configurado: false }, { aviso: {} }, { cicloEmTroca: {} }]) assert.equal(podeRecarregar({ ...parado, ...falta }), false);

  const noApp = corpoDe('function App(', 'function TrazerDados(');
  // Logo depois de abrir, sem toque nenhum, as abas também podem: recarregar volta para elas, e não há nada escolhido nem digitado.
  for (const tela of ['casa', 'historico', 'analise']) for (const configurado of [true, false]) assert.equal(podeRecarregar({ ...parado, tela, configurado, intacto: true }), true, tela);
  for (const tela of ['casaMes', 'casaContas', 'casaRepetem', 'gasto', 'extra', 'editar', 'config', 'fechamento']) assert.equal(podeRecarregar({ ...parado, tela, intacto: true }), false, tela);
  for (const falta of [{ modos: { listaDaCasa: true } }, { aviso: {} }, { cicloEmTroca: {} }]) assert.equal(podeRecarregar({ ...parado, tela: 'casa', intacto: true, ...falta }), false);
  assert.match(noApp, /paradoRef\.current = intacto => podeRecarregar\(\{[^}]* aberto, modos, aviso: snackbar,[^}]* intacto \}/);
  assert.match(noApp, /quandoPuder\(intacto => paradoRef\.current\(intacto\) && !escolhendoArquivoRef\.current && !copiandoRef\.current && !sinc\?\.porEnviar\(\) && !casaAgoraRef\.current\?\.porEnviar\(\)\), \[\]\);/);
  // Peça da Casa fora de uma tela dela: só atrás de `aberto.x` ou `modos.x` (o teste acima prende os dois a ORDEM_DE_FECHAR).
  const fs = require('node:fs'), path = require('node:path'), pasta = path.join(__dirname, '..', 'src', 'casa');
  const pecas = fs.readdirSync(pasta).filter(f => f.endsWith('.jsx')).flatMap(f => [...fs.readFileSync(path.join(pasta, f), 'utf8').matchAll(/^export function ([A-Z]\w+)/gm)].map(m => m[1]));
  const telas = noApp.indexOf('const renderTela'), fimDasTelas = noApp.indexOf('\n  };\n', telas);
  let vistas = 0;
  for (const { index, 1: nome } of noApp.matchAll(/<([A-Z]\w+)/g)) {
    if (!pecas.includes(nome) || ['AltoDaAba', 'TelaLancar'].includes(nome)) continue; // o alto das abas não abre nada; o formulário só existe nas telas 'gasto' e 'editar'
    vistas++;
    if (index > telas && index < fimDasTelas) { assert.notEqual(noApp.slice(0, index).match(/case TELAS\.\w+/g).pop(), 'case TELAS.painel', nome); continue; }
    assert.match(noApp.slice(noApp.lastIndexOf('\n', index), index), /(aberto|modos)\.\w+ &&/, `${nome} abre sem contar em paradoRef`);
  }
  assert.ok(vistas >= 10, String(vistas));
  // O convite: no login segura a troca de versão (o endereço já foi limpo), e a tela dele não a pede.
  assert.match(corpoDe('function PortaoDeSessao(', 'aplicarMovimento(movimentoLigado())'), /tela === 'login' && !falhouAoVoltar && !convite \? versaoNova\.quandoPuder/);
  assert.equal(SCRIPT.split('.quandoPuder(').length, 3);
});

test('A10: sair da página com um valor por salvar pede confirmação, e só nesse caso', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.match(tela, /const porSalvar = confirmSaida \|\| saidaDoFormulario\(\{[^}]*salvo: saved \}\) === 'perguntar';/);
  assert.ok(tela.includes('useSegurarSaida(porSalvar);'));
  assert.match(componente('useSegurarSaida'), /if \(!porSalvar\) return;[\s\S]*?addEventListener\('beforeunload', segurar\);\s*return \(\) => window\.removeEventListener\('beforeunload', segurar\);\s*\}, \[porSalvar\]\);/);
  assert.equal(SCRIPT.split("addEventListener('beforeunload'").length - 1, 1);
});

// ── Revisão final: zero negativo ────────────────────────────────────────────
test('fmt: valor que arredonda para zero aparece sem o sinal de menos', () => {
  const { fmt, calcStats } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  const f = v => fmt(v).replace(/\s/g, ' ');
  // cota em dízima, segundo dia, gasto igual ao que havia: o disponível é -0
  const stats = calcStats({ valorMensal: 1000, diasDoMes: 30, dataInicio: '2026-12-29T12:00:00-03:00',
    transacoes: [{ id: 'a', tipo: 'gasto', valor: 66.67, data: '2026-12-30T10:00:00-03:00' }] });
  assert.ok(Object.is(stats.disponivelHoje, -0));
  assert.equal(f(stats.disponivelHoje), 'R$ 0,00');
  for (const v of [0, -0, 0.004, -0.004, -0.0049, -1e-9]) assert.equal(f(v), 'R$ 0,00', String(v));
  for (const [v, texto] of [[0.01, 'R$ 0,01'], [-0.01, '-R$ 0,01'], [0.005, 'R$ 0,01'], [-0.005, '-R$ 0,01'], [-0.006, '-R$ 0,01'],
    [-0.125, '-R$ 0,13'], [1234.5, 'R$ 1.234,50'], [-1234.5, '-R$ 1.234,50']]) assert.equal(f(v), texto, String(v));
});

// ── Visual novo, Task 1: paleta, escala e contraste ─────────────────────────
const ler = (...partes) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', ...partes), 'utf8');
const FONTES = () => [SCRIPT, ...['TelaLogin.jsx', 'TelaModoUso.jsx', 'TelaTrazerDados.jsx'].map(lerTela)];
const componente = nome => {
  const inicio = SCRIPT.indexOf(`function ${nome}(`);
  assert.ok(inicio >= 0, `${nome} não existe`);
  const fim = SCRIPT.slice(inicio + 1).search(/\n(function|const|class) /);
  return SCRIPT.slice(inicio, fim < 0 ? undefined : inicio + 1 + fim);
};
const canal = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
const luminancia = hex => [1, 3, 5].map(i => canal(hex, i) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((soma, v, i) => soma + v * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x); return (claro + 0.05) / (escuro + 0.05); };
const sobrepor = (cima, alfa, baixo) => '#' + [1, 3, 5].map(i => Math.round(canal(cima, i) * alfa + canal(baixo, i) * (1 - alfa)).toString(16).padStart(2, '0')).join('');
const paradas = gradiente => gradiente.match(/#[0-9A-Fa-f]{6}/g);
const NA_COR = T => [...paradas(T.gradFolha).flatMap(p => [p, sobrepor('#FFAABE', 0.12, p)]), ...paradas(T.gradFalta)]; // atrás do número principal, com e sem o rosado do canto
function medidasSoltas(trecho) {
  const achados = [...trecho.matchAll(/fontSize\s*[:=]\s*\{?\s*['"]?\d+|borderRadius:\s*\d+|boxShadow:\s*['"`](?!0 0 0 |none)[^'"`]*|\bT\.(?:r\d+|shadow)\b/g)].map(m => m[0]);
  for (const m of trecho.matchAll(/\b(?:padding|margin|gap)\w*:\s*(-?\d+\b|'[^']*')/g)) {
    const numeros = m[1].startsWith("'") ? [...m[1].matchAll(/(\d+(?:\.\d+)?)px/g)].map(x => Number(x[1])) : [Math.abs(Number(m[1]))];
    if (numeros.some(n => n >= 4 && n % 4 !== 0)) achados.push(m[0]);
  }
  return achados;
}
const CORES_LIVRES = ['#FFF', '#FFFFFF', 'RGBA(255,255,255', 'RGBA(15,23,42', '#34A853', '#4285F4', '#EA4335', '#FBBC05']; // branco, tinta de sombra e o "G" do Google
const coresSoltas = trecho => [...trecho.matchAll(/(?<![&\w])#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3})\b|rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/g)]
  .map(m => m[0].replace(/\s/g, '').toUpperCase()).filter(c => !CORES_LIVRES.includes(c));
const foraDaEscala = trecho => [...medidasSoltas(trecho), ...coresSoltas(trecho)];

test('auxiliares: medidasSoltas e coresSoltas acham o que está fora da escala', () => {
  const limpo = "fontSize: T.fTexto, borderRadius: T.rM, boxShadow: T.sombra, padding: '12px 16px', gap: 8, marginTop: 2, color: '#FFF', x: 'rgba(15, 23, 42, 0.07)', y: '&#8217;' <text fontSize={T.fPeq}> boxShadow: `0 0 0 2px ${T.card}, ${T.sombra}`";
  const sujo = "fontSize: 13, borderRadius: 14, boxShadow: '0 2px 6px rgba(15,23,42,0.2)', padding: '10px 16px', gap: 6, marginTop: 18, <text fontSize=\"10\"> borderRadius: T.r14";
  assert.deepEqual(foraDaEscala(limpo), []);
  assert.equal(medidasSoltas(sujo).length, 8);
  assert.deepEqual(coresSoltas("'#2F6FED' 'rgba(0,0,0,0.5)' '#abc' '#FFFFFF80'"), ['#2F6FED', 'RGBA(0,0,0', '#ABC', '#FFFFFF80']);
});

test('paleta suave: os valores aprovados', () => {
  const { T } = app();
  const esperado = { bg: '#F5F0EF', bgAlt: '#F1EBEC', bgSuave: '#FBF8F8', card: '#FFFFFF', sep: '#EAE3E2', borda: '#DDD2D2', text: '#1E2247', textSec: '#5F5B70', textTer: '#5F5B70', campo: '#8D8799',
    marca: '#5464CE', marcaTexto: '#4250B4', marcaClara: '#EEF0FF', marcaMedia: '#838CE0', tinta: '#29327B', noPlano: '#4250B4', acento: '#D36C73', avisoFundo: '#1E2247', green: '#509F74', yellow: '#DFB965', red: '#D36C73', lancar: '#D09A1C', lancarTexto: '#241800',
    greenLight: '#E6F4EC', greenText: '#1F7A4D', yellowLight: '#FFEBD3', yellowText: '#8A4A00', redLight: '#FDECEF', redText: '#C23B4B', vinho: '#A61E2E', margem: '#FFE6A0', margemTexto: '#3F3100', margemBorda: '#A47E12' };
  for (const [nome, valor] of Object.entries(esperado)) assert.equal(T[nome], valor, nome);
  assert.equal(T.ceu, '#C3C6F6');
  assert.deepEqual(paradas(T.gradFolha), ['#3757CC', '#5A5AD4', '#814DC8']);
  assert.deepEqual(paradas(T.gradFalta), ['#7A1B45', '#A3234A', '#B5415A']);
  assert.match(T.brilhoTopo, /rgba\(255,150,140,0\.18\)/);
  assert.deepEqual([T.rP, T.rM, T.rG, T.rPilula, T.fNav, T.fPeq, T.fTexto, T.fForte, T.fTitulo, T.fTela, T.fNumero, T.toque], [12, 16, 20, 999, 13, 14, 16, 16, 18, 24, 48, 44]);
  assert.deepEqual([T.nDia, T.nDiaLargo, T.nFechamento, T.nPrevisao, T.nPrevisaoLargo, T.nPainel, T.nValor, T.nJanela, T.nTotal, T.nCabecalho, T.nLista], [80, 96, 80, 72, 60, 144, 56, 52, 44, 36, 24]);
  assert.deepEqual(Object.keys(T).filter(k => /^blue|^shadow$/.test(k)), []);
});

test('paleta: o azul antigo saiu de todo lugar', () => {
  const tudo = [...FONTES(), ler('src', 'estilos.css'), ler('index.html'), ler('vite.config.js')].join('\n');
  for (const cor of ['#2F6FED', '#163B75', '#2560D6', '#EEF4FF', '#EFF6FF', '#2563EB', '#4284F5', '#7BAEFF', '#1E4FA0', '#0A1628', '#3D7FF5', '#2362DB', '#3B5EA6', '#60A5FA', '#F4F8FF', '#F0F6FF']) {
    assert.ok(!tudo.toLowerCase().includes(cor.toLowerCase()), cor);
  }
  for (const rgb of ['47,111,237', '96,165,250', '123,174,255', '22,59,117', '10,22,40']) assert.ok(!tudo.replace(/\s/g, '').includes(`rgba(${rgb}`), rgb);
  assert.doesNotMatch(tudo, /T\.blue|T\.shadow\b/);
  assert.doesNotMatch(tudo, /\$\{T\.(grad|brilho)\w+\}[0-9A-Fa-f]{2}\b/);
});

test('contraste: todo texto mede 4,5:1 ou mais sobre o fundo em que aparece', () => {
  const { T, ETIQUETAS } = app();
  const BRANCO = '#FFFFFF';
  const pares = [];
  for (const fundo of [T.card, T.bg, T.bgAlt, T.bgSuave, T.marcaClara]) for (const texto of [T.text, T.textSec, T.textTer, T.marcaTexto, T.noPlano, T.tinta]) pares.push([texto, fundo]);
  for (const [texto, claro] of [[T.greenText, T.greenLight], [T.yellowText, T.yellowLight], [T.redText, T.redLight]]) for (const fundo of [T.card, T.bg, T.bgSuave, claro]) pares.push([texto, fundo]);
  for (const parada of NA_COR(T)) pares.push([BRANCO, parada]);
  for (const parada of paradas(T.gradFolha)) pares.push([BRANCO, sobrepor('#FF968C', 0.18, parada)]); // sob o brilho, nas telas de entrada
  // texto direto sobre o fundo da página, onde cada mancha é mais forte
  for (const fundo of [T.ceu, sobrepor('#708AFC', 0.66, T.bg), sobrepor('#768EFA', 0.62, T.bg), sobrepor('#BA84F4', 0.56, T.bg)]) for (const texto of [T.text, T.linkNoFundo, T.secNoFundo]) pares.push([texto, fundo]);
  pares.push([T.lancarTexto, T.lancar], [T.margemTexto, T.margem], [T.vinho, T.card], [T.vinho, T.redLight], [T.text, T.redLight], [T.text, T.greenLight]);
  for (const { fundo, texto } of Object.values(ETIQUETAS)) pares.push([texto, fundo]);
  for (const fundo of [T.marcaTexto, T.greenText, T.redText, T.vinho, T.tinta, T.avisoFundo]) pares.push([BRANCO, fundo]);
  pares.push([T.margem, T.avisoFundo]);
  for (const [texto, fundo] of pares) assert.ok(contraste(texto, fundo) >= 4.5, `${texto} sobre ${fundo}: ${contraste(texto, fundo).toFixed(2)}`);
});

test('contraste: o que é desenho mede 3:1 ou mais sobre a folha', () => {
  const { T } = app();
  for (const cor of [T.marca, T.marcaTexto, T.marcaMedia, T.acento, T.vinho, T.campo, T.margemBorda, T.greenText]) assert.ok(contraste(cor, T.card) >= 3, `${cor}: ${contraste(cor, T.card).toFixed(2)}`);
});

test('dinheiro: a cor e o sinal saem de um lugar só, e zero não tem nenhum dos dois', () => {
  const { T, corDoDinheiro, corDoSaldo, comSinal, semMais } = app();
  assert.deepEqual([50, -18.5, 0, 0.004, -0.004].map(corDoDinheiro), [T.greenText, T.redText, T.text, T.text, T.text]);
  assert.deepEqual([87.5, -12, 0, -0.004].map(corDoSaldo), [T.greenText, T.vinho, T.text, T.text]);
  const limpo = v => v.replace(/\s/g, ' ');
  assert.deepEqual([50, -18.5, 0, -0.004].map(v => limpo(comSinal(v))), ['+R$ 50,00', '−R$ 18,50', 'R$ 0,00', 'R$ 0,00']); // sem espaço depois do sinal
  assert.deepEqual([87.5, -12, 0].map(v => limpo(semMais(v))), ['R$ 87,50', '−R$ 12,00', 'R$ 0,00']);
});

test('conta do dia: cota e margem na cor do texto; entrada verde, gasto e o que passou em vermelho', () => {
  const linhas = componente('LinhasDaConta');
  assert.ok(linhas.includes("id === 'entradas' || id === 'gasto' || valor < 0 ? corDoDinheiro(valor) : T.text"));
  assert.ok(linhas.includes('corDoSaldo(total)') && linhas.includes('comSinal(linha.valor)'));
});

test('etiqueta de estado: cor, ícone e palavra, com um ícone para cada estado', () => {
  const { T, ETIQUETAS } = app();
  assert.deepEqual([T.green, T.noPlano, T.yellow, T.red].map(c => ETIQUETAS[c].icone), ['ok', 'noAlvo', 'alerta', 'cima']);
  assert.deepEqual(plano(ETIQUETAS.passou), { fundo: T.vinho, texto: '#FFFFFF', icone: 'fechar' });
  for (const { icone } of Object.values(ETIQUETAS)) assert.match(SCRIPT, new RegExp(`\\n  ${icone}: <`), icone);
  assert.match(componente('EtiquetaDeEstado'), /<Icone nome=[\s\S]*\{children\}/);
});

test('tamanhoDoNumeroGrande: o máximo do desenho, e o valor longo diminui até caber', () => {
  const { tamanhoDoNumeroGrande, T } = app();
  const casos = [[87.5, T.nDia, 318, 80], [-12, T.nDia, 318, 80], [87.5, T.nDiaLargo, 360, 96], [123456.78, T.nDia, 248, 57], [-123456.78, T.nDia, 248, 55], [0, T.nDia, 318, 80]];
  for (const [valor, maximo, largura, tamanho] of casos) assert.equal(tamanhoDoNumeroGrande(valor, maximo, largura), tamanho, `${valor} em ${largura}`);
});

test('letra: a reserva tem as medidas da Sofia Sans, e o papel é uma imagem pequena e pronta', () => {
  const css = ler('src', 'estilos.css'), html = ler('index.html');
  assert.equal((css.match(/@font-face \{[^}]*size-adjust[^}]*ascent-override[^}]*\}/g) || []).length, 3);
  assert.ok(html.includes('family=Sofia+Sans+Condensed:wght@800&family=Sofia+Sans:wght@400..800&display=swap'));
  assert.ok(require('node:fs').statSync(require('node:path').join(__dirname, '..', 'public', 'papel.webp')).size < 8000);
  assert.ok(ler('sw.js').includes("'/papel.webp'"), 'guardado para o modo offline');
  assert.doesNotMatch(SCRIPT + css, /feTurbulence|backdrop-filter/);
});

test('textoCor: cada preenchimento tem o seu tom de texto', () => {
  const { T, textoCor } = app();
  assert.deepEqual([T.green, T.red, T.yellow, T.marca].map(textoCor), [T.greenText, T.redText, T.yellowText, T.marcaTexto]);
  assert.equal(textoCor(T.text), T.text);
});

test('a casca veste as cores dos tokens', () => {
  const { T } = app();
  assert.ok(ler('index.html').includes(`<meta name="theme-color" content="${T.ceu}" />`));
  const vite = ler('vite.config.js');
  assert.ok(vite.includes(`theme_color: '${T.ceu}'`) && vite.includes(`background_color: '${T.ceu}'`));
  const css = ler('src', 'estilos.css');
  assert.ok(css.includes(`:focus-visible { outline: 3px solid ${T.marca};`));
  assert.ok(css.includes(`--alto: linear-gradient(180deg, ${T.ceu} 0,`) && T.fundo.startsWith('var(--alto),') && T.fundoCheio.startsWith('var(--alto),'), 'no celular a tela começa na cor da barra do sistema');
  const valores = Object.values(T).map(v => String(v).toUpperCase());
  for (const [cor] of css.matchAll(/#[0-9A-Fa-f]{6}\b/g)) assert.ok(valores.includes(cor.toUpperCase()), `${cor} não é token`);
});

test('fechamento do ciclo: o resultado fica no alto de cor, vinho quando faltou, com uma palavra que diz o mesmo', () => {
  const { T } = app();
  const tela = componente('TelaFechamentoCiclo');
  assert.ok(tela.includes('<CabecalhoDaFolha ') && !tela.includes('FaixaDoTopo')); // branco sobre o gradiente, só no cabeçalho da folha
  assert.doesNotMatch(tela, /#(fff|FFFFFF)\b/i);
  assert.match(tela, /\{verbo && [\s\S]*?<NumeroGrande valor=\{Math\.abs\(economizado\)\} cor="inherit" maximo=\{T\.nFechamento\}/);
  assert.match(tela, /<CabecalhoDaFolha [^>]*falta=/);
  for (const cor of NA_COR(T)) assert.ok(contraste('#FFFFFF', cor) >= 4.5, cor);
  assert.ok(contraste(T.margemTexto, T.margem) >= 4.5); // o destino, na faixa do pé
});

// ── Visual novo, Task 2: ícones ─────────────────────────────────────────────
test('ícones: uma família só, em traço', () => {
  assert.doesNotMatch(SCRIPT, /\bIco[A-Z]\w*/, 'sobrou ícone antigo');
  const nomes = [...corpoDe('const ICONES = {', 'function Icone(').matchAll(/^  (\w+):/gm)].map(m => m[1]);
  for (const nome of ['engrenagem', 'esq', 'mais', 'menos', 'pessoa', 'relogio', 'grafico', 'lapis', 'lixo', 'ok', 'fechar', 'busca']) assert.ok(nomes.includes(nome), nome);
  for (const m of SCRIPT.matchAll(/<Icone[^>]*\bnome="(\w+)"/g)) assert.ok(nomes.includes(m[1]), `ícone sem desenho: ${m[1]}`);
  for (const m of SCRIPT.matchAll(/\bicone: '(\w+)'/g)) assert.ok(nomes.includes(m[1]), `ícone sem desenho: ${m[1]}`);
  for (const t of ['viewBox="0 0 24 24"', 'strokeLinecap="round"', 'aria-hidden="true"']) assert.ok(componente('Icone').includes(t), t);
});

// ── Visual novo, Task 3: formatos, casca e trilho ───────────────────────────
test('decidirLayout: o formato sai da largura; a altura só diz se a tela é baixa', () => {
  const { decidirLayout } = app();
  exige(decidirLayout, 'decidirLayout');
  const casos = [[320, 568, 'celular', false], [390, 844, 'celular', false], [767, 1024, 'celular', false], [390, 500, 'celular', true],
    [768, 1024, 'trilho', false], [844, 390, 'trilho', true], [1199, 800, 'trilho', false],
    [1200, 800, 'largo', false], [1366, 768, 'largo', false], [1440, 900, 'largo', false], [1920, 1080, 'largo', false], [1366, 559, 'largo', true], [1366, 560, 'largo', false]];
  for (const [largura, altura, formato, baixo] of casos) assert.deepEqual(plano(decidirLayout(largura, altura)), { formato, baixo }, `${largura}×${altura}`);
  assert.deepEqual(plano(decidirLayout()), { formato: 'celular', baixo: false });
});

test('larguraDoConteudo: coluna de 560 enquanto a tela não tem colunas', () => {
  const { larguraDoConteudo } = app();
  for (const [formato, tela] of [['celular', 'painel'], ['largo', 'config'], ['celular', 'fechamento'], ['largo', 'gasto']]) assert.equal(larguraDoConteudo(formato, tela), 560, `${formato} ${tela}`);
  for (const tela of ['painel', 'fechamento']) assert.equal(larguraDoConteudo('trilho', tela), null, tela);
});

test('casca: sem moldura de celular, com trilho ao lado e barra embaixo', () => {
  assert.doesNotMatch(SCRIPT, /android-frame|AndroidDevice|useIsMobile/);
  assert.ok(!require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'src', 'android-frame.jsx')));
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ['const layout = useLayout();', '<Trilho ', '<TabBar ', 'larguraDoConteudo(layout.formato, ', 'state.configurado && !calcStats(state).cicloEncerrado', 'onLancar={lancarAqui}']) assert.ok(noApp.includes(t), t);
  for (const nome of ['TabBar', 'Trilho']) {
    for (const t of ['<nav aria-label="Navegação principal"', "aria-current={active ? 'page' : undefined}", 'abasDe(comCasa).map(']) assert.ok(componente(nome).includes(t), `${nome}: ${t}`);
  }
  assert.ok(componente('Trilho').includes('{onLancar && ('));
  assert.ok(!ler('vite.config.js').includes('orientation'));
  const css = ler('src', 'estilos.css');
  assert.doesNotMatch(css, /^body \{[^}]*align-items/m);
  assert.ok(!css.includes('max-width: 500px') && !css.includes('min-width: 501px'));
  assert.doesNotMatch(css, /^::-webkit-scrollbar/m);
  assert.match(css, /@media \(max-width: 767px\) \{\s*::-webkit-scrollbar \{ width: 0; height: 0; \}/);
  for (const trecho of [componente('TabBar'), componente('Trilho'), componente('Snackbar')]) assert.deepEqual(foraDaEscala(trecho), []);
});

// ── Visual novo, Task 4: Janela única ───────────────────────────────────────
test('Janela: uma só, sobre <dialog>, e ninguém mais desenha sobreposição', () => {
  const janela = componente('Janela');
  for (const t of ['<dialog', 'className={', 'aria-modal="true"', '.showModal()', 'onCancel={', 'e.preventDefault()', "addEventListener('close'", '.close()', '[data-foco-inicial]', 'aria-label="Fechar"', 'useLayout()', '{abaixo}', '{rodape}', '{children}']) assert.ok(janela.includes(t), t);
  assert.equal((SCRIPT.match(/<dialog/g) || []).length, 1);
  assert.ok(!SCRIPT.includes('role="dialog"'), 'sobrou sobreposição escrita à mão');
  assert.ok(!SCRIPT.includes('useEsc'));
  for (const nome of ['CalculationBreakdownSheet', 'DialogReiniciar', 'DialogNotificacoes', 'JanelaRecusa', 'JanelaTerminarDeTrazer', 'JanelaSair']) assert.ok(componente(nome).includes('<Janela'), nome);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok((noApp.match(/<Janela[\s>]/g) || []).length >= 3, 'menu, recomeçar e restaurar');
  const css = ler('src', 'estilos.css');
  for (const t of ['dialog.janela {', 'dialog.janela::backdrop { background: rgba(30,26,48,0.52); }', 'dialog.janela-leve::backdrop { background: rgba(30,26,48,0.24); }']) assert.ok(css.includes(t), t);
  for (const nome of ['Janela', 'CalculationBreakdownSheet', 'DialogReiniciar', 'DialogNotificacoes', 'JanelaRecusa', 'JanelaTerminarDeTrazer', 'JanelaSair']) assert.deepEqual(foraDaEscala(componente(nome)), [], nome);
});

test('o aviso de baixo é fechado num lugar só', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(corpoDe('function handleExcluir(', 'function handleNovoMes(').includes('fecharAviso()'));
  assert.equal((noApp.match(/clearTimeout\(snackTimerRef\.current\)/g) || []).length, 2); // ao mostrar e em fecharAviso
});

test('Janela: um Esc que o navegador não deixa segurar pede para fechar uma vez só', () => {
  // esse Esc dispara `cancel` (não cancelável) e depois `close`; só o segundo chama onFechar
  assert.match(componente('Janela'), /onCancel=\{e => \{ e\.preventDefault\(\); if \(e\.cancelable\) onFechar\(\); \}\}/);
});

test('aviso que nasce com uma janela aberta aparece dentro dela', () => {
  // fora do <dialog> ele ficaria atrás do véu, sem toque e sem ser anunciado
  assert.match(componente('Janela'), /<Snackbar \{\.\.\.React\.useContext\(AvisoAtual\)\} \/>/);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes('<AvisoAtual.Provider value={{ message: showRecusa ? undefined : snackbar?.message, action: snackbar?.action, onAction: snackbar?.onAction }}>'));
  assert.ok(noApp.includes('atrasDeJanela={algoAberto || modos.planejarCasa || (modos.janelaDaCasa && !contaNaTela)}'));
});

// ── Visual novo, Task 5: foto e "Conta e ajustes" ───────────────────────────
test('avatarDaPessoa: foto, inicial ou engrenagem', () => {
  const { avatarDaPessoa } = app();
  exige(avatarDaPessoa, 'avatarDaPessoa');
  const pessoa = { nome: 'Pessoa Exemplo', foto_url: 'https://exemplo.test/foto.png', email: 'pessoa@exemplo.test' };
  const casos = [
    [null, false, { tipo: 'engrenagem' }],
    [pessoa, false, { tipo: 'foto', url: 'https://exemplo.test/foto.png', inicial: 'P' }],
    [pessoa, true, { tipo: 'inicial', inicial: 'P' }],                                    // a foto não carregou
    [{ ...pessoa, foto_url: null }, false, { tipo: 'inicial', inicial: 'P' }],
    [{ ...pessoa, foto_url: 'http://exemplo.test/foto.png' }, false, { tipo: 'inicial', inicial: 'P' }],
    [{ ...pessoa, foto_url: 'javascript:alert(1)' }, false, { tipo: 'inicial', inicial: 'P' }],
    [{ nome: '  ', foto_url: null, email: 'zeta@exemplo.test' }, false, { tipo: 'inicial', inicial: 'Z' }],
    [{ nome: ' ótima pessoa', foto_url: null, email: null }, false, { tipo: 'inicial', inicial: 'Ó' }],
    [{ nome: null, foto_url: null, email: null }, false, { tipo: 'inicial', inicial: '?' }],
    [{}, false, { tipo: 'inicial', inicial: '?' }],
  ];
  for (const [p, falhou, esperado] of casos) assert.deepEqual(plano(avatarDaPessoa(p, falhou)), esperado, JSON.stringify(p));
});

test('foto: a conta chega ao App e abre "Conta e ajustes"', () => {
  assert.match(SCRIPT, /import \{[^}]*\bdadosDaConta\b[^}]*\} from '\.\/dados\/api\.js';/);
  assert.ok(corpoDe('function PortaoDeSessao(', 'ReactDOM.createRoot').includes('pessoa={usuario && { ...dadosDaConta(usuario), email: usuario.email }}'));
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ["titulo={pessoa ? 'Conta e ajustes' : 'Ajustes'}", 'variante="lado"', 'pessoa={pessoa}']) assert.ok(noApp.includes(t), t);
  assert.doesNotMatch(noApp, /\bico: /, 'item do menu ainda com emoji');
  for (const [rotulo, icone] of [['Editar ciclo', 'lapis'], ['Novo ciclo', 'repetir'], ['Lembretes diários', 'sino'], ['Guardar uma cópia', 'baixar'], ['Recuperar uma cópia', 'subir'], ['Trazer dados deste aparelho', 'pasta'], ['Modo de uso', 'pessoas'], ['Como funciona?', 'ajuda'], ['Recomeçar do zero', 'lixo'], ['Sair', 'sair']]) {
    assert.ok(noApp.split('\n').find(l => l.includes(`label: '${rotulo}'`)).includes(`icone: '${icone}'`), rotulo);
  }
  for (const t of ['avatarDaPessoa(pessoa, falhou)', 'referrerPolicy="no-referrer"', 'onError={', 'alt=""']) assert.ok(componente('Avatar').includes(t), t);
  assert.ok(componente('BotaoDaConta').includes("aria-label={pessoa ? 'Conta e ajustes' : 'Ajustes'}"));
  assert.ok(componente('Trilho').includes('<BotaoDaConta'));
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('{botaoDaConta}'));
  assert.ok(!SCRIPT.includes('aria-label="Abrir opções"'));
  for (const nome of ['Avatar', 'BotaoDaConta']) assert.deepEqual(foraDaEscala(componente(nome)), [], nome);
});

test('Janela baixa: altura do conteúdo, e o painel inteiro rola quando quase não há altura', () => {
  const janela = componente('Janela');
  assert.ok(!janela.includes("height: baixo ? '100%'"), 'janela curta esticada até a altura toda');
  for (const t of ["maxHeight: baixo ? '100%' : '92%'", "maxHeight: baixo ? '100%' : 'calc(100% - 48px)'", 'const rolaInteira = altura < 360;', "overflowY: rolaInteira ? 'auto' : 'hidden'", "rolaInteira ? { flexShrink: 0 }"]) assert.ok(janela.includes(t), t);
});

test('menu: o foco inicial é o primeiro item', () => {
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('data-foco-inicial={i === 0 || undefined}'));
});

test('Janela: sem o botão que a abriu, o foco vai para o botão da conta', () => {
  assert.ok(componente('Janela').includes("if (!quemAbriu.isConnected) emprestarFoco(document.querySelector('[data-botao-da-conta]'));"));
  assert.ok(componente('BotaoDaConta').includes('data-botao-da-conta'));
});

// ── Visual novo, Task 6: Hoje no celular ────────────────────────────────────
test('Hoje no celular: título no papel, folha com cabeçalho e gráfico na família da marca', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  for (const t of ['<header ', "{formato === 'celular' ? 'Hoje Dá' : 'Hoje'}</h1>", '{botaoDaConta}', 'numero={hoje.getDate()}', '<CabecalhoDaFolha inteira={', '<NumeroGrande valor={margemAteHoje}', '<FaixaDaFolha>']) assert.ok(painel.includes(t), t);
  assert.ok(!SCRIPT.includes('FaixaDoTopo'), 'o título de toda tela fica no papel');
  assert.equal((SCRIPT.match(/onboardingVisto \? T\.fundo : T\.fundoCheio/g) || []).length, 1, 'o fundo é da casca, num lugar só');
  const semana = componente('WeeklyMiniChart');
  for (const t of ['T.marcaMedia', 'T.marcaTexto', ', acima da cota']) assert.ok(semana.includes(t), t);
  assert.ok(componente('BarraDoDia').includes('T.acento'));
  assert.doesNotMatch(semana, /T\.(green|yellow|red)/);
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('<BotaoDaConta pessoa={pessoa} onAbrir={() => setShowMenu(true)} />'));
  for (const trecho of [semana, corpoDe('function UsoDoDiaBar(', 'function TelaEntrada(')]) assert.deepEqual(foraDaEscala(trecho), []);
});

test('escalaDaSemana: o gráfico cabe na altura e a cota continua legível', () => {
  const { escalaDaSemana } = app();
  exige(escalaDaSemana, 'escalaDaSemana');
  const casos = [ // [valores, cota, linha da cota, alturas], com 108 de altura
    [[0, 25, 50], 50, 72, [0, 36, 72]],        // ninguém passou
    [[50, 75], 50, 72, [72, 108]],             // passou pouco: mesma régua em cima e embaixo
    [[50, 100], 50, 54, [54, 108]],            // o dobro da cota: a régua encolhe por igual
    [[25, 50, 700], 50, 36, [18, 36, 108]],    // muito acima: só o pedaço acima da cota é comprimido
    [[0, 0], 50, 72, [0, 0]],
    [[0, 30, 60], 0, 0, [0, 54, 108]],         // sem cota
  ];
  for (const [valores, cota, linha, alturas] of casos) {
    const r = escalaDaSemana(valores, cota, 108);
    assert.deepEqual([r.linha, ...r.alturas].map(Math.round), [linha, ...alturas], `${valores} com cota ${cota}`);
  }
});

test('Hoje no celular: o anel de foco de um aviso-botão fica dentro do cartão branco', () => {
  const { T } = app();
  // por fora ele cairia no fundo da página, onde a cor do anel não chega a 3:1
  assert.ok(contraste(T.marca, sobrepor('#708AFC', 0.66, T.bg)) < 3);
  assert.ok(contraste(T.marca, T.card) >= 3);
  assert.match(SCRIPT, /const BOTAO_DE_CARTAO = \{[^}]*outlineOffset: -4\b/);
  assert.equal((corpoDe('function AvisoDeEnvio(', 'function TelaEntrada(').match(/style=\{BOTAO_DE_CARTAO\}/g) || []).length, 1); // só o de envio: o ciclo encerrado tem um botão só, o do cartão do dia
});

test('Hoje no celular: frase e links em `fTexto`, "Recebi" em verde e até cinco movimentos', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.match(SCRIPT, /const LINK_DE_CARTAO = \{[^}]*fontSize: T\.fTexto/);
  assert.match(painel, /fontSize: T\.fTexto[^}]*\}\}>\s*Como chegamos aqui\?/);
  assert.match(painel, /<NumeroQueAbre onAbrir=\{!computador && !semDia \? onAbrirConta : null\}/); // o número também abre a conta; no computador ela já está aberta
  assert.match(painel, /fontSize: T\.fTexto[^}]*\}\}>\s*\{frase\}/);
  assert.match(painel, /background: T\.greenLight, color: T\.greenText/);
  assert.ok(painel.includes('.slice(0, 5)'));
});

test('frase do dia: aparece quando algo pede atenção ou há o que contar; senão, a etiqueta e a faixa bastam', () => {
  const { calcStats, getStatusDiario, fraseDoDia } = app({ Date: dateFixa('2026-12-31T14:00:00-03:00') });
  exige(fraseDoDia, 'fraseDoDia');
  const frase = (inicio, dias, gastos) => { // cota de R$ 50,00
    const stats = calcStats({ configurado: true, valorMensal: 50 * dias, diasDoMes: dias, dataInicio: `${inicio}T12:00:00-03:00`,
      transacoes: gastos.map(([dia, valor], i) => ({ id: `g${i}`, tipo: 'gasto', valor, data: `2026-12-${dia}T10:00:00-03:00` })) });
    const gastosHoje = gastos.filter(([dia]) => dia === 31).reduce((s, [, v]) => s + v, 0);
    const status = getStatusDiario(stats, { gastosHoje, ratioMargem: stats.disponivelHoje / stats.valorDiarioBase });
    return [status.pill, fraseDoDia(stats, status, gastosHoje)];
  };
  assert.deepEqual(plano(frase('2026-12-20', 30, [[25, 487.5], [31, 75]])), ['No plano', 'Passou da cota de hoje, mas o plano ainda está de pé.']); // margem de 62,50: ainda sobra, mas hoje passou
  assert.deepEqual(plano(frase('2026-12-20', 30, [[31, 75]])), ['Com folga', 'Hoje pesou mais. Mas a margem dos outros dias cobre bem.']);
  assert.deepEqual(plano(frase('2026-12-20', 30, [[25, 510], [31, 50]])), ['No plano', null]); // igual à cota não passou
  assert.deepEqual(plano(frase('2026-12-20', 30, [[31, 20]])), ['Com folga', null]);
  assert.match(frase('2026-12-20', 30, [[25, 545], [31, 50]])[1], /apertado/);
  assert.equal(frase('2026-12-20', 30, [[25, 700]])[1], 'Os próximos dias são a chance de equilibrar.'); // "Saiu do plano" já está escrito sobre o número
  assert.match(frase('2026-12-31', 30, [[31, 12]])[1], /^Primeiro dia/);
  assert.match(frase('2026-12-02', 30, [[25, 1450]])[1], /^Último dia/);
  assert.match(frase('2026-12-01', 30, [[25, 100]])[1], /^Ciclo encerrado/);
});

test('folha do dia: o número negativo tem um nome só, a frase e a faixa não somam no vazio, e a barra é dita por extenso', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("{naoComecou ? 'O ciclo começa em' : encerrado ? 'Saldo do ciclo' : textosDoDia.titulo}")); // o mesmo da soma (`textosDaConta`)
  assert.ok(painel.includes('const comFaixa = !semDia && !semLancamentos && deAntes > 0'));
  const barra = corpoDe('function UsoDoDiaBar(', 'function TelaPainel(');
  assert.match(barra, /role="img" aria-label=\{!partes\.length \? 'Não resta nada para hoje\.' : `Na barra: \$\{partes\.map/);
  for (const parte of ["[margemLivre, 'margem']", "[margemUsada, 'margem usada']", "[usado, comEntrada ? 'cota + entradas' : 'cota usada']", "[restante, 'restante de hoje']", "[excedente, 'excedente']"]) assert.ok(barra.includes(parte), 'cada parte da barra tem nome e valor: ' + parte);
  assert.ok(barra.includes('flex: `${valor} 1 auto`'), 'e o nome cresce com ela, para ficar embaixo');
});

test('cabeçalho da folha e número grande cabem com a letra aumentada', () => {
  const cabecalho = componente('CabecalhoDaFolha');
  assert.ok(cabecalho.includes('minHeight: 60') && cabecalho.includes("flexWrap: 'wrap'"));
  assert.doesNotMatch(cabecalho, /[^nN]height: 60/);
  const numero = componente('NumeroGrande');
  for (const t of ['parteQueCabe(caixa.clientWidth', 'numero.offsetWidth', 'new ResizeObserver(medir)', 'olheiro.disconnect()']) assert.ok(numero.includes(t), t);
  assert.doesNotMatch(numero, /useState/, 'a medida não pede outro desenho: não há como repetir sem fim');
});

test('últimos lançamentos: categoria e data numa linha só, e quem encurta é a categoria', () => {
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes("<span style={{ ...umaLinha, maxWidth: '100%' }}>{categoria}</span><span style={{ flexShrink: 0, whiteSpace: 'pre' }}> · {quando}</span>"));
});

test('Hoje no celular: sem alfa colado, sem texto apagado e alvos de 44', () => {
  const { T, textoCor } = app();
  for (const trecho of [componente('WeeklyMiniChart'), componente('CartaoDeAviso'), componente('BotaoDeAviso'), componente('PerguntaDeSaida'), corpoDe('function UsoDoDiaBar(', 'function TelaEntrada(')]) {
    assert.doesNotMatch(trecho, /\$\{[^}]*(?:[cC]or|[cC]olor|T\.\w+)\}[0-9A-Fa-f]{2}\b/);
    assert.doesNotMatch(trecho, /[cC]ol?or \+ '/);
    assert.doesNotMatch(trecho, /opacity:/);
  }
  for (const cor of [T.red, T.yellow, T.marca]) assert.ok(contraste('#FFFFFF', textoCor(cor)) >= 4.5, cor);
  assert.match(SCRIPT, /const LINK_DE_CARTAO = \{\s*minHeight: T\.toque, minWidth: T\.toque/);
  for (const rotulo of ['Como chegamos aqui?', 'Ver análise', 'Ver tudo']) {
    const antes = SCRIPT.slice(0, SCRIPT.search(new RegExp(`>\\s*${rotulo.replace('?', '\\?')}\\s*</button>`)));
    assert.match(antes.slice(antes.lastIndexOf('<button')), /minHeight: T\.toque|style=\{LINK_DE_CARTAO\}/, rotulo);
  }
});

// ── Visual novo, Task 7: Hoje no computador ─────────────────────────────────
test('pontosDoAcumulado: planejado, gasto e a distância de hoje', () => {
  const state = { configurado: true, valorMensal: 1500, diasDoMes: 30, dataInicio: '2026-12-27T12:00:00-03:00', transacoes: [
    { id: 'a', tipo: 'gasto', valor: 20, data: '2026-12-27T10:00:00-03:00' },
    { id: 'b', tipo: 'extra', valor: 60, data: '2026-12-28T09:00:00-03:00' },
    { id: 'c', tipo: 'gasto', valor: 12.9, data: '2026-12-29T23:30:00-03:00' }, // tarde da noite: ainda é o dia 3
    { id: 'd', tipo: 'gasto', valor: 18.9, data: '2026-12-30T08:00:00-03:00' },
    { id: 'e', tipo: 'gasto', valor: 999, data: '2026-12-20T08:00:00-03:00' },  // antes do ciclo: fora
  ] };
  const { calcStats, pontosDoAcumulado } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  exige(pontosDoAcumulado, 'pontosDoAcumulado');
  const stats = calcStats(state);
  const p = plano(pontosDoAcumulado(state, stats));
  assert.deepEqual([p.dias, p.hoje, p.planejado.length, p.teto], [30, 4, 31, 1560]);
  assert.deepEqual(p.planejado.slice(0, 6), [0, 50, 160, 210, 260, 310]);
  assert.equal(p.planejado[30], 1560);
  assert.deepEqual(p.gasto, [0, 20, 20, 32.9, 51.8]);
  assert.equal(Math.round((p.planejado[p.hoje] - p.gasto[p.hoje]) * 100) / 100, stats.disponivelHoje); // 208,20: o número do cartão
  assert.deepEqual(p.projecao, { dia: 30, valor: 388.5 });

  const depois = app({ Date: dateFixa('2027-02-10T12:00:00-03:00') }); // ciclo encerrado
  const fim = plano(depois.pontosDoAcumulado(state, depois.calcStats(state)));
  assert.deepEqual([fim.hoje, fim.gasto.length, fim.projecao.valor], [30, 31, fim.gasto[30]]);

  const quebrado = { ...state, diasDoMes: 30.4 }, statsQuebrado = calcStats(quebrado); // dias com fração: arredonda, como o sanitizeState
  const q = plano(pontosDoAcumulado(quebrado, statsQuebrado));
  assert.deepEqual([q.dias, q.planejado.length, Math.round((q.planejado[q.hoje] - q.gasto[q.hoje]) * 100) / 100], [30, 31, statsQuebrado.disponivelHoje]);
});

test('Hoje no computador: colunas, conta aberta e gráfico novo', () => {
  const { larguraDoConteudo } = app();
  assert.deepEqual([larguraDoConteudo('largo', 'painel'), larguraDoConteudo('trilho', 'painel'), larguraDoConteudo('celular', 'painel')], [1768, null, 560]);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  for (const t of ["{formato === 'celular' ? 'Hoje Dá' : 'Hoje'}</h1>", "const comGrafico = formato !== 'celular' && !naoComecou;", '{comGrafico && <GraficoDoCiclo ', '<LinhasDaConta ', 'useLayout()', "larguraDoConteudo(formato, 'painel')"]) assert.ok(painel.includes(t), t);
  const grafico = componente('GraficoDoCiclo');
  for (const t of ['pontosDoAcumulado(state, stats)', 'role="img"', 'aria-label="Gasto acumulado no ciclo comparado com o planejado"', 'Gasto real', 'Planejado', 'No ritmo atual']) assert.ok(grafico.includes(t), t);
  assert.doesNotMatch(grafico, /T\.(green|yellow|red)/);
  assert.ok(corpoDe('function CalculationBreakdownSheet(', 'function UsoDoDiaBar(').includes('function LinhasDaConta('));
  assert.ok(componente('CalculationBreakdownSheet').includes('<LinhasDaConta '));
  for (const trecho of [grafico, componente('LinhasDaConta'), painel]) assert.deepEqual(foraDaEscala(trecho), []);
});

test('Hoje no computador: dez movimentos ou os que couberem, editar e apagar em cada um, e o celular com cinco', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  for (const t of ["(formato === 'celular' ? recentes.slice(0, 5) : recentes.slice(0, linhas)).map(", 'nome="lapis"', 'nome="lixo"', 'aria-label={`Editar ${']) assert.ok(painel.includes(t), t);
  // os avisos que põem o número em dúvida vêm antes do cartão do dia em qualquer formato
  assert.equal((painel.match(/\{avisosDoNumero\}\{cartaoDoDia\}/g) || []).length, 2);
});

test('Hoje no computador: a primeira coluna acompanha a janela, e o número acompanha a coluna', () => {
  const { colunaDoDia } = app();
  exige(colunaDoDia, 'colunaDoDia');
  assert.deepEqual([1200, 1280, 1366, 1440, 1920].map(l => Math.round(colunaDoDia('largo', l))), [340, 356, 383, 400, 400]);
  assert.deepEqual([768, 1199].map(l => colunaDoDia('trilho', l)), [299.5, 515]);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  for (const t of ["'clamp(340px, 32%, 400px) minmax(0, 1fr) min((100% - 48px - clamp(340px, 32%, 400px)) / 2, 520px)'", 'colunaDoDia(formato, largura)']) assert.ok(painel.includes(t), t);
});

test('previsão: a frase do resumo e o gráfico usam a mesma condição', () => {
  const { calcStats, pontosDoAcumulado, desenhoDoCiclo, temPrevisao } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  exige(temPrevisao, 'temPrevisao');
  const casos = [ // [início, gasto, tem previsão]
    ['2026-12-30', 150, false], ['2026-12-29', 150, false], ['2026-12-28', 150, true], ['2026-12-20', 0, false], ['2026-12-20', 40, true]];
  for (const [inicio, valor, tem] of casos) {
    const state = { valorMensal: 1500, diasDoMes: 30, dataInicio: `${inicio}T12:00:00-03:00`, transacoes: valor ? [{ id: 'a', tipo: 'gasto', valor, data: '2026-12-30T10:00:00-03:00' }] : [] };
    const stats = calcStats(state), d = plano(desenhoDoCiclo(pontosDoAcumulado(state, stats), stats, 380));
    assert.deepEqual([temPrevisao(stats), d.projetada.length > 0, d.rotulos.some(r => r.id === 'fim')], [tem, tem, tem], `${inicio} ${valor}`);
    if (!tem) assert.equal(d.yPlanejado, 18); // uma previsão que não aparece também não achata o desenho
  }
  // definida uma vez só: ninguém refaz a conta por fora
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('const temProjecao = temPrevisao(stats);'));
  assert.equal((SCRIPT.match(/diaAtual >= 3 && stats\.totalGastos > 0/g) || []).length, 1);
});

test('desenhoDoCiclo: rótulos sem encostar em outro rótulo, em linha ou na borda', () => {
  const agora = '2026-12-30T12:00:00-03:00';
  const { calcStats, pontosDoAcumulado, desenhoDoCiclo } = app({ Date: dateFixa(agora) });
  exige(desenhoDoCiclo, 'desenhoDoCiclo');
  const atras = n => new Date(new Date(agora).getTime() - n * 86400000).toISOString();
  const casos = [];
  for (const [valorMensal, diasDoMes] of [[1500, 30], [1000000, 30], [350, 7], [2000, 45], [90, 1]])
    for (const passados of [0, 2, 5, 11, 28, 29, 44, 50])
      for (const uso of [0, 0.3, 0.95, 1.05, 2, 12])
        for (const entrada of [0, valorMensal / 4])
          for (const largura of [258, 335, 483]) casos.push({ valorMensal, diasDoMes, passados, uso, entrada, largura });
  for (const c of casos) {
    const dia = Math.min(c.passados + 1, c.diasDoMes), cota = c.valorMensal / c.diasDoMes;
    const transacoes = Array.from({ length: dia }, (_, i) => ({ id: `g${i}`, tipo: 'gasto', valor: cota * c.uso, data: atras(c.passados - i) }));
    if (c.entrada) transacoes.push({ id: 'e', tipo: 'extra', valor: c.entrada, data: atras(Math.floor(c.passados / 2)) });
    const state = { valorMensal: c.valorMensal, diasDoMes: c.diasDoMes, dataInicio: atras(c.passados), transacoes };
    const stats = calcStats(state);
    const d = plano(desenhoDoCiclo(pontosDoAcumulado(state, stats), stats, c.largura));
    const nome = JSON.stringify(c);
    const caixas = [...d.rotulos, ...d.eixo].map(r => ({ ...r, x1: r.x + r.w, y0: r.y - 10 * d.u, y1: r.y + 3 * d.u }));
    for (const [i, a] of caixas.entries()) {
      assert.ok(a.x >= 5.9 && a.x1 <= 450.1 && a.y0 >= 17.9 - 16 * d.u, `${a.id} sai do desenho ${nome}`);
      for (const b of caixas.slice(i + 1)) assert.ok(a.x1 <= b.x || b.x1 <= a.x || a.y1 <= b.y0 || b.y1 <= a.y0, `${a.id} sobre ${b.id} ${nome}`);
    }
    for (const r of caixas.slice(0, d.rotulos.length)) for (const linha of [d.planejada, d.real, d.projetada]) for (const [px, py] of linha)
      assert.ok(!(px > r.x && px < r.x1 && py > r.y0 && py < r.y1), `${r.id} sobre uma linha ${nome}`);
    assert.ok(d.rotulos.some(r => r.id === 'distancia'), `sem a distância ${nome}`);
    assert.equal(d.eixo.some(r => r.id === 'hoje'), !stats.cicloEncerrado, nome);
    if (stats.cicloEncerrado) assert.ok(d.projetada.length === 0 && !d.rotulos.some(r => r.id === 'fim' || /hoje/i.test(r.valor + r.depois)), nome);
  }
});

test('desenhoDoCiclo: a distância em hoje é o número do cartão, e a entrada é um degrau', () => {
  const { calcStats, pontosDoAcumulado, desenhoDoCiclo, fmt } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  const desenhar = gasto => {
    const state = { valorMensal: 1500, diasDoMes: 30, dataInicio: '2026-12-19T12:00:00-03:00', transacoes: [
      { id: 'a', tipo: 'gasto', valor: gasto, data: '2026-12-20T12:00:00-03:00' }, { id: 'b', tipo: 'extra', valor: 60, data: '2026-12-27T12:00:00-03:00' }] };
    const stats = calcStats(state);
    return { stats, d: plano(desenhoDoCiclo(pontosDoAcumulado(state, stats), stats, 456)) };
  };
  const texto = (d, id) => { const r = d.rotulos.find(x => x.id === id); return r && r.antes + r.valor + r.depois; };
  const dentro = desenhar(588.6), fora = desenhar(900);
  assert.equal(texto(dentro.d, 'distancia'), `${fmt(dentro.stats.disponivelHoje)} abaixo do planejado`);
  assert.equal(texto(fora.d, 'distancia'), `${fmt(240)} acima do planejado`);
  // sem diferença, nem "R$ 0,00 abaixo"; um centavo já é diferença
  const disponivel = dentro.stats.disponivelHoje + 588.6;
  assert.equal(texto(desenhar(disponivel).d, 'distancia'), 'igual ao planejado');
  assert.equal(texto(desenhar(disponivel - 0.01).d, 'distancia'), `${fmt(0.01)} abaixo do planejado`);
  assert.equal(texto(desenhar(disponivel + 0.01).d, 'distancia'), `${fmt(0.01)} acima do planejado`);
  assert.equal(texto(dentro.d, 'fim'), `sobra ${fmt(dentro.stats.projecaoDiff)}`);
  assert.equal(texto(fora.d, 'fim'), `falta ${fmt(-fora.stats.projecaoDiff)}`);
  assert.equal(texto(dentro.d, 'planejado'), `Planejado + entradas: ${fmt(1560).replace(/,00$/, '')}`);
  const degraus = dentro.d.planejada.filter(([x], i, p) => i > 0 && p[i - 1][0] === x);
  assert.equal(degraus.length, 1);
});

// ── Visual novo, Task 8: lançar e editar no celular ─────────────────────────
test('Enter depois de escolher a categoria confirma o lançamento', () => {
  const { focoDoElemento, teclaDoValor } = app();
  assert.equal(focoDoElemento({ tagName: 'BUTTON', tabIndex: 0, dataset: { escolha: '' } }), 'escolha');
  assert.equal(focoDoElemento({ tagName: 'BUTTON', tabIndex: 0, dataset: {} }), 'botao');
  assert.equal(focoDoElemento({ tagName: 'BUTTON', tabIndex: 0 }), 'botao');
  // só a escolha já marcada: numa outra, alcançada com Tab, o Enter precisa marcá-la
  const categoria = marcada => ({ tagName: 'BUTTON', tabIndex: 0, dataset: { escolha: 'true' }, getAttribute: n => n === 'aria-pressed' ? marcada : null });
  assert.equal(focoDoElemento(categoria('true')), 'escolha');
  assert.equal(focoDoElemento(categoria('false')), 'botao');
  assert.equal(teclaDoValor({ key: 'Enter' }, 'escolha'), 'confirmar');
  assert.equal(teclaDoValor({ key: 'Enter', repeat: true }, 'escolha'), null);
  assert.equal(teclaDoValor({ key: '7' }, 'escolha'), '7');
  assert.equal(teclaDoValor({ key: 'Backspace' }, 'escolha'), '⌫');
  assert.equal(teclaDoValor({ key: 'Enter' }, 'botao'), null); // seta de voltar e teclas desenhadas continuam com o Enter delas
});

test('lançar no celular: três categorias por linha, maçã e títulos sem emoji', () => {
  assert.ok(SCRIPT.includes("{ id: 'alimentacao', label: 'Alimentação', emoji: '🍎'") && SCRIPT.split('🍽').length === 2 && SCRIPT.includes("label: 'Comer fora',  emoji: '🍽️'"));
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const t of ["isGasto ? 'Editar gasto' : 'Editar entrada'", "isGasto ? 'Quanto você gastou?' : 'Quanto entrou?'", 'data-escolha', 'aria-pressed={', "gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'", 'T.marcaTexto']) assert.ok(tela.includes(t), t);
  assert.doesNotMatch(SCRIPT, /\$\{c\.cor\}[0-9A-Fa-f]{2}/);
  assert.ok(tela.includes('sel ? `2px solid ${T.marcaTexto}` : `1px solid ${T.borda}`') && tela.includes('background: sel ? T.marcaClara : T.card')); // a escolhida, como em todo o app
  for (const trecho of [tela, componente('MoneyInput'), componente('NativeDatePicker')]) {
    assert.deepEqual(foraDaEscala(trecho), []);
    assert.doesNotMatch(trecho, /\$\{[\w.]+\}[0-9A-Fa-f]{2}\b/); // nenhum alfa colado
  }
});

test('aviso no formulário: por cima do título, ao lado do botão de sair, nunca sobre o valor digitado', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes("const noFormulario = ['gasto', 'extra', 'editar'].includes(telaMostrada);"));
  assert.ok(noApp.includes('{...(noFormulario && { topo: 8, aoLadoDaSeta: true })}')); // o valor fica logo abaixo do cabeçalho
  assert.ok(componente('Snackbar').includes("...(aoLadoDaSeta && { left: 48, right: 16, width: 'auto', margin: 0 })")); // a seta de voltar continua livre
  assert.match(corpoDe('function TelaEntrada(', 'function TelaHistorico('), /<Janela titulo=\{titulo\} avisoNoTitulo /);
  assert.ok(componente('Janela').includes('order: avisoNoTitulo ? -1 : 1, flexShrink: 0, height: 0, padding: `0 ${respiro + (avisoNoTitulo ? T.toque + 12 : 0)}px 0 ${respiro}px`')); // e o X
  assert.ok(noApp.includes('distancia={comBarra ? ALTURA_DA_BARRA + 16 : 24}'));
  assert.match(componente('Snackbar'), /position: 'absolute', \.\.\.\(topo === undefined \? \{ bottom: `calc\(\$\{distancia\}px \+ env\(safe-area-inset-bottom\)\)` \} : \{ top: topo \}\)/);
});

test('"Confirmar" fica preso ao pé do formulário, menos em tela baixa', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes('const { baixo } = useLayout();'));
  assert.match(tela, /<div className="pe" style=\{\{ padding: '12px 16px calc\(16px \+ env\(safe-area-inset-bottom\)\)', background: T\.card, borderTop: `1px solid \$\{T\.borda\}`, \.\.\.\(!baixo && \{ position: 'sticky', bottom: 0, zIndex: 1 \}\) \}\}>/);
  // o foco do teclado não para atrás do cabeçalho nem da barra
  assert.match(ler('src', 'estilos.css'), /\.campos > :not\(\.pe\) :is\(button, input, \[role="button"\]\) \{ scroll-margin: 168px 0 108px; \}/);
});

test('aviso dentro de uma janela: no alto do painel, logo abaixo do título', () => {
  const janela = componente('Janela');
  const [titulo, aviso, faixa, meio, painel] = ['aria-label="Fechar"', '<Snackbar', '{abaixo}', '{children}</div>', '</dialog>'].map(t => janela.indexOf(t));
  assert.ok(titulo > 0 && titulo < aviso && aviso < faixa && faixa < meio && meio < painel);
  // sem `distancia` quem o contém decide o lugar: a Janela o põe por cima, sem altura (Task 13)
  assert.match(componente('Snackbar'), /\.\.\.\(distancia === undefined \? \{ marginBottom: 8 \} : \{\s*position: 'absolute'/);
});

// ── Visual novo, Task 9: lançar e editar no computador ──────────────────────
test('campo de valor do computador: digitar vale em centavos, como no teclado desenhado, e colar vale em reais', () => {
  const { valorDigitado, valorColado, aplicarTecla } = app();
  exige(valorDigitado, 'valorDigitado'); exige(valorColado, 'valorColado');
  const digitar = [ // [texto do campo depois da tecla, raw de antes, raw esperado, limite]
    ['4', '', '4', false], ['0,045', '4', '45', false], ['0,459', '45', '459', false], ['4,590', '459', '4590', false],
    ['45,9', '4590', '459', false],             // apagou um
    ['', '4', '', false], ['0,0', '4', '', false],
    ['12,5a', '125', '125', false],             // letra não entra
    ['12.345,678', '1234567', '1234567', true], // oitavo dígito: fica como estava
  ];
  for (const [texto, antes, raw, limite] of digitar) assert.deepEqual(plano(valorDigitado(texto, antes)), { raw, limite }, texto);
  assert.equal(valorDigitado('4,590', '459').raw, [...'4590'].reduce((raw, t) => aplicarTecla(raw, t).raw, ''));
  for (const [texto, raw] of [['12,50', '1250'], ['1.234,56', '123456'], ['R$ 45,90', '4590'], ['45,00', '4500'], ['R$ 45', '4500'], ['1.500', '150000'], ['45', '4500'], ['1500', '150000'], ['1 500', '150000'], ['1\u00a0500,50', '150050'], ['4590', '459000'], [' 1400\n', '140000'], ['0,07', '7'], ['99.999,99', '9999999']]) {
    assert.deepEqual(plano(valorColado(texto, '')), { raw, limite: false }, texto);
  }
  assert.deepEqual(plano(valorColado('123.456,78', '7')), { raw: '7', limite: true });
  for (const texto of ['abc', '', '0', '-']) assert.deepEqual(plano(valorColado(texto, '7')), { raw: '7', limite: false }, `"${texto}"`);
});

test('lançar no computador: Janela sobre a tela de onde saiu, sem perder o que foi digitado', () => {
  const { aposVoltar, niveisAbertos } = app();
  for (const tela of ['gasto', 'extra', 'editar']) for (const origem of ['painel', 'historico', 'analise']) assert.equal(aposVoltar({ tela, telaDaEdicao: origem }).tela, origem, `${tela} de ${origem}`);
  assert.equal(aposVoltar({ tela: 'gasto' }).tela, 'painel');
  assert.deepEqual([niveisAbertos({ tela: 'gasto', telaDaEdicao: 'historico' }), niveisAbertos({ tela: 'extra', telaDaEdicao: 'painel' })], [2, 1]);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes('const [editReturnTela, setEditReturnTela] = React.useState(TELAS.painel);'));
  assert.match(noApp, /function abrirLancamento\(tipo\) \{\s*setEditReturnTela\(/);
  assert.doesNotMatch(noApp, /setTela\(TELAS\.(gasto|extra)\)/);
  for (const caso of ['case TELAS.gasto:', 'case TELAS.extra:', 'case TELAS.editar:']) {
    const [, destino] = noApp.split('\n').find(l => l.includes(caso)).match(/onVoltar=\{\(tipo\) => \{.*setTela\(([\w.]+)\); \}\}/);
    assert.equal(destino, noApp.match(/telaDaEdicao: ([\w.]+)/)[1], caso);
  }
  for (const t of ['key="lancamento"', "const lancar = state.configurado && !calcStats(state).cicloEncerrado ? () => abrirLancamento('gasto') : undefined;"]) assert.ok(noApp.includes(t), t);
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const t of ['const pergunta = confirmSaida && (', '<Janela', 'onFechar={handleBack}', '<CampoDeValor', 'gridTemplateColumns: `repeat(${isGasto ? 6 : 5}, minmax(0, 1fr))`', '>Cancelar</button>']) assert.ok(tela.includes(t), t);
  assert.equal(tela.split('abaixo={pergunta}').length - 1, 2);
  const campo = componente('CampoDeValor');
  for (const t of ['className="campo"', 'className="campo-interno"', 'data-foco-inicial', 'inputMode="decimal"', "aria-label={gasto ? 'Valor do gasto' : 'Valor da entrada'}", 'valorDigitado(', 'valorColado(', 'onPaste={']) assert.ok(campo.includes(t), t);
  const css = ler('src', 'estilos.css');
  for (const t of ['.campo:focus-within { outline: 3px solid #5464CE; outline-offset: 2px; }', '.campo .campo-interno:focus-visible { outline: none; }']) assert.ok(css.includes(t), t);
  // A outra exceção é o título que recebe o foco por código: não é um controle, e o Tab não para nele.
  assert.ok(css.includes('[data-casa] h1[tabindex="-1"]:focus-visible { outline: none; }'));
  assert.equal(css.split('outline: none').length - 1, 2, 'o contorno só é desligado dentro de .campo e no título');
  assert.deepEqual(foraDaEscala(campo), []);
});

test('formulário em janela: o aviso é o da janela', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes("const fundo = noFormulario ? (layout.formato === 'celular' ? null : editReturnTela) : editandoCiclo ? (layout.formato === 'celular' ? null : telaDoCiclo) : telaMostrada;"));
  assert.ok(noApp.includes('const formEmJanela = noFormulario && fundo !== null;'));
  assert.ok(noApp.includes('{...(formEmJanela && { atrasDeJanela: true })}'));
  assert.equal((noApp.match(/emJanela=\{formEmJanela\}/g) || []).length, 4); // os formulários: o App decide o formato
});

test('Esc numa janela que se recusa a fechar: passa sempre pelo dono, e o foco volta ao valor', () => {
  // o Chrome não deixa segurar dois Esc seguidos pelo `cancel`: a janela piscaria, fechando e reabrindo
  assert.ok(componente('Janela').includes("if (e.key !== 'Escape' || e.defaultPrevented || e.nativeEvent.isComposing) return;"));
  assert.match(componente('Janela'), /isComposing\) return;\s*e\.preventDefault\(\);\s*if \(!e\.repeat\) onFechar\(\);/);
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.match(tela, /onClick=\{continuar\}[^\n]*>Continuar<\/button>/);
  assert.match(tela, /function continuar\(\) \{\s*setConfirmSaida\(false\);\s*\(formRef\.current\?\.querySelector\('\[data-foco-inicial\]'\) \?\? tituloRef\.current\)\?\.focus\(\);/);
  assert.match(ler('src', 'estilos.css'), /dialog\.janela :is\(button, input, \[role="button"\]\) \{ scroll-margin: 8px 0; \}/);
});

test('campo de valor: texto solto, ditado ou sugerido é lido como o colado, em reais; valor importado acima do limite pode ser apagado', () => {
  const { valorDigitado, entrouDeUmaVez } = app();
  exige(entrouDeUmaVez, 'entrouDeUmaVez');
  for (const evento of [{ inputType: 'insertFromDrop', data: '45' }, { inputType: 'insertFromDrop', data: null }, { inputType: 'insertFromPaste', data: '4' }, { inputType: 'insertText', data: '45' }, { inputType: 'insertReplacementText', data: null }]) assert.equal(entrouDeUmaVez(evento), true, JSON.stringify(evento));
  for (const evento of [{ inputType: 'insertText', data: '5' }, { inputType: 'insertText', data: null }, { inputType: 'deleteContentBackward', data: null }, {}]) assert.equal(Boolean(entrouDeUmaVez(evento)), false, JSON.stringify(evento));
  assert.deepEqual(plano(valorDigitado('1.234.567,8', '123456789')), { raw: '12345678', limite: false });
  assert.deepEqual(plano(valorDigitado('12.345.678,90', '123456789')), { raw: '123456789', limite: true });
  assert.ok(componente('CampoDeValor').includes('entrouDeUmaVez(nativeEvent) ? valorColado(nativeEvent.data ?? target.value, raw) : valorDigitado(target.value, raw)'));
});

test('salvar: o aviso de sucesso espera o formulário fechar', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.match(noApp, /function avisarSalvo\(\.\.\.aviso\) \{\s*avisoAoFecharRef\.current = aviso;\s*\}/);
  assert.ok(noApp.includes('avisarSalvo(msg, null, null, 3000);') && noApp.includes("avisarSalvo('✅ Lançamento atualizado');"));
  assert.match(noApp, /if \(noFormulario \|\| !avisoAoFecharRef\.current\) return;[\s\S]*?showSnackbar\(\.\.\.aviso\);\s*\}, \[noFormulario\]\);/);
});

test('aparelho que se recusa a gravar: só o aviso da falha, nada entra no app e o formulário fica como está', () => {
  const vm = require('node:vm');
  const { aplicarEdicao, fmt } = app();
  const antes = { transacoes: [{ id: 'a', tipo: 'gasto', valor: 10, descricao: '', categoria: 'pets', data: '2026-12-30T12:00:00-03:00' }] };
  const campos = { valor: 45.9, descricao: 'Feira', categoria: 'outros', dataLancamento: '2026-12-30' };
  const rodar = (chamada, grava) => {
    const feito = { avisos: [], estado: antes };
    const ctx = vm.createContext({
      state: antes, chave: 'k', editandoItem: { id: 'a' }, aplicarEdicao, fmt, novoId: () => 'novo', dataLancamentoISO: d => d, campos,
      sinc: null, saveState: () => grava, haptic() {}, bloqueadoSemInternet: () => false,
      setState: v => { feito.estado = typeof v === 'function' ? v(feito.estado) : v; },
      showSnackbar: m => feito.avisos.push(m), avisarSalvo: m => feito.avisos.push(m),
    });
    const codigo = [['function update(', 'function showSnackbar('], ['function handleEntrada(', 'const [editReturnTela'], ['function handleSalvarEdicao(', 'function handleExcluir(']].map(([de, ate]) => corpoDe(de, ate)).join('\n');
    feito.volta = vm.runInContext(`${codigo}\n${chamada};`, ctx);
    return feito;
  };
  for (const chamada of ["handleEntrada('gasto', campos)", "handleEntrada('extra', campos)", 'handleSalvarEdicao(campos)']) {
    const falhou = rodar(chamada, false);
    assert.equal(falhou.volta, false, chamada); // false: o formulário não diz "Pronto, anotado" nem fecha
    assert.equal(falhou.estado, antes, chamada); // tentar de novo não duplica
    assert.equal(falhou.avisos.length, 1, chamada);
    assert.match(falhou.avisos[0], /Não foi possível salvar/);
    const deu = rodar(chamada, true);
    assert.notEqual(deu.volta, false, chamada);
    assert.ok(deu.estado.transacoes.some(x => x.valor === 45.9), chamada);
    assert.equal(deu.avisos.length, 1, chamada);
    assert.match(deu.avisos[0], /^✅/);
  }
  // com o armazenamento bloqueado, guardar a última categoria também falha: vem depois, e não pode interromper
  assert.match(corpoDe('function TelaEntrada(', 'function TelaHistorico('), /=== false\) return;\s*haptic\('success'\);\s*try \{ localStorage\.setItem\(isGasto \? SK_LAST_CAT : SK_LAST_INCOME_CAT, atual\.categoria\); \} catch \{\}\s*setSaved\(true\);/);
});

// ── Visual novo, Task 10: Histórico ─────────────────────────────────────────
test('Histórico: aba com foto no celular, tabela no computador', () => {
  const { larguraDoConteudo } = app();
  assert.deepEqual([larguraDoConteudo('largo', 'historico'), larguraDoConteudo('trilho', 'historico'), larguraDoConteudo('celular', 'historico')], [1768, null, 560]);
  const tela = corpoDe('function TelaHistorico(', 'function TelaAnalise(');
  for (const t of ['<TituloNoPapel titulo="Histórico"', '!computador && botaoDaConta', '<CabecalhoDaFolha titulo=', 'background: T.picoteDaLista', 'aria-label="Buscar lançamentos"', '<table', '<th scope="col"', 'role="region" aria-label="Ciclos anteriores"', "larguraDoConteudo(formato, 'historico')"]) assert.ok(tela.includes(t), t);
  for (const coluna of ['Data', 'Descrição', 'Categoria', 'Valor', 'Ações']) assert.match(tela, new RegExp(`<th scope="col"[^>]*>${coluna}</th>`), coluna);
  assert.ok(!tela.includes('title="Movimentos"'));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').split('\n').find(l => l.includes('return <TelaHistorico ')).includes('botaoDaConta={botaoDaConta}'));
  assert.deepEqual(foraDaEscala(tela), []);
});

test('Histórico: cada linha diz o que é e se está aberta, e apagar não perde o foco', () => {
  const tela = corpoDe('function TelaHistorico(', 'function TelaAnalise(');
  for (const t of ['aria-expanded={aberto}', 'aria-pressed={', 'aria-label={`Editar ${nome}`}', 'aria-label={`Excluir ${nome}`}']) assert.ok(tela.includes(t), t);
  assert.equal((tela.match(/data-lancamento=\{t\.id\}/g) || []).length, 2, 'celular e computador');
  assert.equal((tela.match(/onClick=\{\(\) => apagar\(t\)\}/g) || []).length, 2, 'celular e computador');
  assert.ok(!tela.includes('role="button"'));
  assert.ok(tela.includes('<table aria-label="Lançamentos do ciclo"'));
  // na tabela o foco vai para a linha, e não para um botão: um Enter segurado não abre nem apaga nada
  assert.ok(tela.includes('<tr key={t.id} data-lancamento={t.id} tabIndex={-1}>'));

  const vm = require('node:vm');
  const rodar = ({ apagado, sobram, focado = null, resposta }) => {
    const body = {};
    const feito = { foco: null, efeito: null };
    const alvo = nome => ({ dataset: { lancamento: nome }, focus: () => { feito.foco = nome; } });
    const lista = ['1', '2', '3'].map(id => ({ id }));
    const ctx = vm.createContext({
      emOrdem: lista, t: lista.find(x => x.id === apagado), haptic() {}, setExpandido() {}, setConfirmandoId() {},
      focarRef: { current: null }, vazioRef: { current: alvo('vazio') }, acoesRef: { current: { onExcluir: () => resposta } },
      telaRef: { current: { querySelectorAll: () => sobram.map(alvo) } }, document: { body, activeElement: focado || body },
      React: { useEffect: (fn, deps) => { assert.equal(deps, undefined); feito.efeito = fn; } },
    });
    vm.runInContext(`${corpoDe('function apagar(', 'const doLancamento')}\napagar(t);`, ctx);
    feito.efeito();
    const primeiro = feito.foco;
    feito.foco = null;
    feito.efeito();
    assert.equal(feito.foco, null, 'o foco só é levado uma vez');
    return primeiro;
  };
  assert.equal(rodar({ apagado: '2', sobram: ['1', '3'] }), '3'); // a de baixo
  assert.equal(rodar({ apagado: '3', sobram: ['1', '2'] }), '2'); // a última: a de cima
  assert.equal(rodar({ apagado: '2', sobram: [] }), 'vazio');
  assert.equal(rodar({ apagado: '2', sobram: ['1', '2', '3'] }), '2'); // recusado: a própria linha
  assert.equal(rodar({ apagado: '2', sobram: ['1', '3'], focado: {} }), null); // o foco já está em outro lugar
  assert.equal(rodar({ apagado: '2', sobram: ['1', '2', '3'], resposta: false }), null); // clique repetido
});

test('excluir e desfazer: com a gravação recusada só o aviso da falha, e clique duplo apaga um só', () => {
  const vm = require('node:vm');
  const { exclusaoComDesfazer } = app();
  const lanc = (id, dia) => ({ id, tipo: 'gasto', valor: 10, descricao: '', categoria: 'pets', data: `2026-12-${dia}T12:00:00-03:00` });
  const antes = { transacoes: [lanc('b', 30), lanc('a', 29)] };
  const montar = grava => {
    const feito = { avisos: [], estado: antes, grava, fechou: 0, agora: 0 };
    const ctx = vm.createContext({
      state: antes, estadoRef: { get current() { return feito.estado; } }, chave: 'k', exclusaoComDesfazer,
      excluiuEmRef: { current: -Infinity }, performance: { now: () => feito.agora },
      sinc: null, saveState: () => feito.grava, haptic() {}, bloqueadoSemInternet: () => false, fecharAviso: () => { feito.fechou++; },
      setState: v => { feito.estado = typeof v === 'function' ? v(feito.estado) : v; },
      showSnackbar: (m, acao, aoTocar) => { feito.avisos.push(m); feito.desfazer = aoTocar; },
    });
    const codigo = [['function update(', 'function showSnackbar('], ['function handleExcluir(', 'function handleNovoMes(']].map(([de, ate]) => corpoDe(de, ate)).join('\n');
    feito.excluir = id => { ctx.state = feito.estado; return vm.runInContext(`${codigo}\nhandleExcluir('${id}');`, ctx); }; // cada desenho do App tem o seu
    feito.excluir('a');
    return feito;
  };
  const ids = feito => plano(feito.estado.transacoes.map(t => t.id));
  const recusou = montar(false);
  assert.equal(recusou.estado, antes);
  assert.equal(recusou.avisos.length, 1);
  assert.match(recusou.avisos[0], /Não foi possível salvar/);

  const feito = montar(true);
  assert.deepEqual([ids(feito), feito.avisos], [['b'], ['Lançamento excluído']]);
  const { desfazer } = feito;
  feito.estado = { ...feito.estado, transacoes: [lanc('c', 30), ...feito.estado.transacoes] }; // lançado depois de excluir
  feito.grava = false;
  desfazer();
  assert.deepEqual(ids(feito), ['c', 'b']);
  assert.equal(feito.avisos.length, 2);
  assert.match(feito.avisos[1], /Não foi possível salvar/);
  assert.equal(feito.fechou, 0, 'o aviso da falha foi fechado');
  feito.grava = true;
  desfazer();
  assert.deepEqual(ids(feito), ['c', 'b', 'a']);
  assert.equal(feito.fechou, 1);

  // clique duplo: a linha de baixo sobe para debaixo do mouse, e o segundo clique não pode apagá-la
  const duplo = montar(true);
  duplo.agora = 499;
  assert.equal(duplo.excluir('b'), false);
  assert.deepEqual([ids(duplo), duplo.avisos], [['b'], ['Lançamento excluído']]);
  duplo.desfazer(); // logo depois de excluir, nunca é barrado
  assert.deepEqual(ids(duplo), ['b', 'a']);
  duplo.agora = 1000;
  assert.notEqual(duplo.excluir('b'), false);
  assert.deepEqual(ids(duplo), ['a']);
  // uma exclusão recusada não conta
  const depoisDaRecusa = montar(false);
  depoisDaRecusa.grava = true;
  depoisDaRecusa.agora = 10;
  depoisDaRecusa.excluir('a');
  assert.deepEqual(ids(depoisDaRecusa), ['b']);
});

test('painel: cada lixeira diz o que apaga', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('aria-label={`Excluir ${nome}`}') && !painel.includes('"Excluir lançamento"'));
});

// ── Visual novo, Task 11: Análise ───────────────────────────────────────────
test('Análise: aba com foto no celular, duas colunas no computador', () => {
  const { larguraDoConteudo } = app();
  assert.deepEqual([larguraDoConteudo('largo', 'analise'), larguraDoConteudo('trilho', 'analise'), larguraDoConteudo('celular', 'analise')], [1768, null, 560]);
  const tela = corpoDe('function TelaAnalise(', 'function DialogReiniciar(');
  for (const t of ['<TituloNoPapel titulo="Análise" direita={botaoDaConta} />', '<SpendingGauge', 'projecaoMargem(', '<NumeroGrande valor={stats.projecaoDiff} comMais', "larguraDoConteudo(formato, 'analise')", 'Dias anteriores', 'Acima da cota']) assert.ok(tela.includes(t), t);
  for (const titulo of ['Como está meu ritmo\\?', 'Para onde foi', 'Próximos dias']) assert.match(tela + componente('SpendingGauge'), new RegExp(`<h2[^>]*>${titulo}</h2>`), titulo);
  assert.ok(!tela.includes('title="Análise do ciclo"'));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').split('\n').find(l => l.includes('return <TelaAnalise ')).includes('botaoDaConta={botaoDaConta}'));
  for (const trecho of [tela, componente('SpendingGauge')]) assert.deepEqual(foraDaEscala(trecho), []);
});

test('Análise: gráficos só na família da marca, com texto para quem não os vê', () => {
  const grafico = componente('GraficoPorDia');
  for (const t of ['T.marcaMedia', 'T.acento', 'role="img"', 'aria-label={`Gasto por dia']) assert.ok(grafico.includes(t), t);
  assert.doesNotMatch(grafico, /T\.(green|yellow|red)/);
  const tela = componente('TelaAnalise');
  assert.ok(tela.includes('aria-expanded={aberta}'));
  assert.doesNotMatch(tela, /background: c\.cor/); // a barra da categoria é da marca, igual em todas
});

test('Análise: o número da previsão diz se sobra ou falta com o sinal, não só com a cor', () => {
  const { comSinal } = app();
  assert.match(comSinal(197.5), /^\+R\$/);
  assert.match(comSinal(-38), /^−R\$/);
  assert.ok(componente('TelaAnalise').includes('<NumeroGrande valor={stats.projecaoDiff} comMais'));
});

test('"há dados para prever" é uma condição só', () => {
  assert.doesNotMatch(SCRIPT, /diaAtual < 3/);
  for (const nome of ['getPlanRhythmStatus', 'TelaAnalise']) assert.ok(componente(nome).includes('temPrevisao(stats)'), nome);
  for (const nome of ['SpendingGauge', 'TelaAnalise', 'GraficoPorDia']) assert.doesNotMatch(componente(nome), /\$\{[\w.]*(?:cor|Color)\}[0-9A-F]{2}|\.color \+ '/i, nome); // alfa colado
});

test('gastosPorCategoria: categoria que não existe mais conta em Outros, e nada some da soma', () => {
  const { gastosPorCategoria } = app();
  exige(gastosPorCategoria, 'gastosPorCategoria');
  const g = (valor, categoria, dia, tipo = 'gasto') => ({ id: `${categoria}${dia}`, tipo, valor, categoria, data: `2026-12-${dia}T12:00:00-03:00` });
  const lista = gastosPorCategoria([g(10, 'pets', 10), g(30, 'antiga', 11), g(5, 'outros', 12), g(20, 'pets', 13), g(99, 'salario', 13, 'extra')]);
  assert.deepEqual(plano(lista.map(c => [c.id, c.total, c.lancamentos.map(t => t.id)])), [['outros', 35, ['outros12', 'antiga11']], ['pets', 30, ['pets13', 'pets10']]]);
  assert.equal(gastosPorCategoria([]).length, 0);
});

test('eixoDosDias: os nomes não se encostam, e hoje sempre aparece', () => {
  const { eixoDosDias } = app();
  exige(eixoDosDias, 'eixoDosDias');
  const textos = (...a) => plano(eixoDosDias(...a).map(r => r.texto));
  assert.deepEqual(textos(30, 12, false, 316), ['Dia 1', '5', 'Hoje', '15', '20', '25', 'Dia 30']);
  assert.deepEqual(textos(7, 3, false, 316), ['Dia 1', '2', 'Hoje', '4', '5', '6', 'Dia 7']);
  assert.deepEqual(textos(30, 1, false, 316)[0], 'Hoje');
  assert.ok(!textos(30, 30, true, 316).includes('Hoje'));
  assert.deepEqual(textos(1, 1, false, 316), ['Hoje']);
  for (const largura of [246, 266, 316, 716]) for (const dias of [1, 2, 7, 15, 28, 30, 45, 90, 365]) for (let hoje = 1; hoje <= dias; hoje++) {
    const eixo = eixoDosDias(dias, hoje, false, largura);
    assert.ok(eixo.some(r => r.texto === 'Hoje'));
    eixo.forEach((r, i) => {
      assert.ok(r.x >= 0 && r.x + r.w <= largura + 0.01, `${largura} ${dias} ${hoje} ${r.texto}`);
      if (i) assert.ok(r.x >= eixo[i - 1].x + eixo[i - 1].w, `${largura} ${dias} ${hoje}: ${eixo[i - 1].texto} e ${r.texto}`);
    });
  }
});

test('rotulosDasLinhas: cota e média não se encostam nem cobrem barra quando há lugar', () => {
  const { rotulosDasLinhas, escalaDaSemana } = app();
  exige(rotulosDasLinhas, 'rotulosDasLinhas');
  const ALTO = 15;
  const montar = (gastos, dias, largura, altura = 140, cota = 50) => {
    const media = gastos.reduce((s, v) => s + v, 0) / gastos.length;
    const { linha, alturas } = escalaDaSemana([...gastos, media], cota, altura);
    const yMedia = alturas.pop();
    const linhas = [{ id: 'cota', texto: 'Cota R$ 50', y: linha }, { id: 'media', texto: 'Média R$ 49,05', y: yMedia }];
    return { alturas, linhas, passo: largura / dias, r: rotulosDasLinhas(linhas, { alturas, linha, dias, largura, altura }) };
  };
  const cobre = ({ alturas, passo }, c) => alturas.some((h, i) => i * passo < c.x + c.w && (i + 1) * passo > c.x && h > c.y);
  const casos = [
    [Array(12).fill(49), 30], [Array(12).fill(50), 30], [Array(12).fill(52), 30], [Array(12).fill(60), 30], [Array(12).fill(20), 30],
    [[60, 40, 42, 55, 96, 30, 45, 47, 41, 80, 48, 22], 30], [[700, ...Array(11).fill(10)], 30], [Array(30).fill(75), 30], [[80], 30], [Array(45).fill(48), 45], [[10, 90, 90], 7],
  ];
  for (const largura of [246, 316, 716]) for (const [gastos, dias] of casos) {
    const caso = montar(gastos, dias, largura), [a, b] = caso.r, nome = `${largura} ${dias} ${gastos.length}x${gastos[0]}`;
    assert.equal(caso.r.length, 2, nome);
    assert.ok(a.y + ALTO <= b.y || b.y + ALTO <= a.y || a.x + a.w <= b.x || b.x + b.w <= a.x, `${nome}: um sobre o outro`);
    for (const c of caso.r) {
      assert.ok(c.x >= 0 && c.x + c.w <= largura + 0.01 && c.y >= 0 && c.y <= 145, `${nome}: ${c.id} fora`);
      assert.ok(!cobre(caso, c), `${nome}: ${c.id} cobre barra`);
      assert.ok(!caso.linhas.some(l => l.y > c.y && l.y < c.y + ALTO), `${nome}: linha cruza ${c.id}`);
    }
    const yDe = id => caso.linhas.find(l => l.id === id).y, naMesmaColuna = a.x < b.x + b.w && b.x < a.x + a.w;
    if (naMesmaColuna) assert.ok((a.y - b.y) * (yDe(a.id) - yDe(b.id)) >= 0, `${nome}: ordem trocada`);
  }
  // um em cima do outro: na mesma ordem das linhas, com a média abaixo e acima da cota
  for (const [gastos, deCima] of [[[60, 40, 42, 55, 96, 30, 45, 47, 41, 70, 40, 22], 'cota'], [[60, 40, 42, 55, 96, 30, 45, 47, 41, 80, 48, 22], 'media']]) {
    const { r } = montar(gastos, 30, 316), cima = r.find(x => x.id === deCima), baixo = r.find(x => x.id !== deCima);
    assert.ok(Math.round(cima.x + cima.w) === 316 && Math.round(baixo.x + baixo.w) === 316 && cima.y >= baixo.y + ALTO, deCima);
  }
});

test('gastosPorDia: um valor por dia até hoje, e nada de fora do ciclo', () => {
  const { gastosPorDia, calcStats } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  exige(gastosPorDia, 'gastosPorDia');
  const g = (valor, dia, tipo = 'gasto') => ({ tipo, valor, data: `2026-12-${dia}T12:00:00-03:00` });
  const ver = (inicio, diasDoMes, transacoes) => { const s = { valorMensal: 300, diasDoMes, dataInicio: `2026-12-${inicio}T00:00:00-03:00`, transacoes }; return plano(gastosPorDia(s, calcStats(s))); };
  assert.deepEqual(ver(27, 30, [g(10.1, 27), g(20.2, 29), g(0.1, 29), g(5, 30), g(50, 28, 'extra'), g(7, 26)]), { dias: 30, hoje: 4, gastos: [10.1, 0, 20.3, 5] });
  assert.deepEqual(ver(20, 3, [g(10, 20), g(4, 22), g(90, 25)]), { dias: 3, hoje: 3, gastos: [10, 0, 4] }); // ciclo encerrado
});

test('Análise: as categorias somam o mesmo que o ciclo, mesmo com o início mudado para depois', () => {
  const { lancamentosDoCiclo, gastosPorCategoria, calcStats } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  exige(lancamentosDoCiclo, 'lancamentosDoCiclo');
  const g = (id, valor, data, tipo = 'gasto') => ({ id, tipo, valor, categoria: 'pets', data });
  const transacoes = [
    g('antes', 100, '2026-12-19T23:59:00-03:00'), g('primeiro', 10.1, '2026-12-20T00:00:00-03:00'), g('meio', 20.2, '2026-12-25T12:00:00-03:00'),
    g('hoje', 5, '2026-12-30T23:50:00-03:00'), g('amanhã', 70, '2026-12-31T00:01:00-03:00'), g('extra', 40, '2026-12-25T12:00:00-03:00', 'extra'), g('sem data', 9, 'x'), null,
  ];
  for (const [dataInicio, ids] of [['2026-12-20T00:00:00-03:00', ['hoje', 'meio', 'primeiro']], ['2026-12-25T00:00:00-03:00', ['hoje', 'meio']], ['', ['hoje']]]) {
    const s = { valorMensal: 300, diasDoMes: 30, dataInicio, transacoes };
    const lista = gastosPorCategoria(lancamentosDoCiclo(s));
    assert.deepEqual(plano(lista.flatMap(c => c.lancamentos.map(t => t.id))), ids);
    assert.equal(Math.round(lista.reduce((soma, c) => soma + c.total, 0) * 100) / 100, calcStats(s).totalGastos);
  }
  assert.ok(componente('TelaAnalise').includes('const doCiclo = React.useMemo(() => lancamentosDoCiclo(state), [state, hojeKey]);') && componente('TelaAnalise').includes('gastosPorCategoria(doCiclo)'));
  assert.ok(componente('calcStats').includes('lancamentosDoCiclo(state)'), 'a condição é uma só');
});

test('Análise: a categoria sozinha no grupo repete a porcentagem dele, e a barra é a parte dela no total', () => {
  const { porcentagem } = app();
  exige(porcentagem, 'porcentagem');
  assert.deepEqual([porcentagem(46, 100), porcentagem(100, 100), porcentagem(0.4, 100), porcentagem(0.5, 100), porcentagem(0.01, 9999)], ['46%', '100%', '<1%', '1%', '<1%']);
  const tela = componente('TelaAnalise');
  assert.ok(tela.includes('...parteDaBarra(c.total / totalCat)') && tela.includes('{sozinhaNoGrupo.get(c.id) ?? porcentagem(c.total, totalCat)}'));
  assert.ok(!tela.includes('categorias[0]'));
});

test('Análise: planejado + entradas − gasto é o resultado mostrado, com o sinal de cada parte', () => {
  const { parcelasDoResultado, calcStats, fimDoCiclo } = app({ Date: dateFixa('2026-12-31T15:00:00-03:00') });
  exige(parcelasDoResultado, 'parcelasDoResultado');
  const estado = (inicio, dias, gastos, entradas) => ({ valorMensal: 1500, diasDoMes: dias, dataInicio: `${inicio}T12:00:00-03:00`, transacoes: [
    ...gastos.map((valor, i) => ({ id: 'g' + i, tipo: 'gasto', valor, categoria: 'comida', data: `${inicio}T15:00:00-03:00` })),
    ...entradas.map((valor, i) => ({ id: 'e' + i, tipo: 'extra', valor, categoria: 'outros', data: `${inicio}T15:00:00-03:00` }))] });
  for (const [inicio, dias] of [['2026-12-20', 30], ['2026-12-02', 30], ['2026-12-01', 30], ['2026-12-20', 7]]) for (const gastos of [[33.33], [900.07, 1100.1], []]) for (const entradas of [[], [80.01]]) {
    const e = estado(inicio, dias, gastos, entradas), stats = calcStats(e), partes = parcelasDoResultado(e, stats);
    assert.deepEqual(partes.map(p => p[0]).includes('Entradas'), entradas.length > 0);
    assert.ok(partes.at(-1)[1] <= 0, 'gasto é negativo');
    if (fimDoCiclo(stats)) assert.equal(partes.reduce((s, p) => s + Math.round(p[1] * 100), 0), Math.round(stats.projecaoDiff * 100), `${inicio} ${dias}`);
    assert.equal(partes.at(-1)[0], stats.cicloEncerrado ? 'Gasto' : fimDoCiclo(stats) && stats.diasRestantes > 0 ? 'Gasto previsto' : 'Gasto até hoje');
  }
});

test('Análise: maiores gastos são três, sem entradas, e só com cinco gastos ou mais', () => {
  const { maioresGastos } = app();
  exige(maioresGastos, 'maioresGastos');
  const t = (id, valor, dia, tipo = 'gasto') => ({ id, valor, tipo, data: `2026-12-${dia}T15:00:00-03:00` });
  const quatro = [t('a', 10, '20'), t('b', 30, '21'), t('c', 30, '22'), t('d', 5, '23')];
  assert.equal(maioresGastos([...quatro, t('x', 900, '24', 'extra')]).length, 0);
  const lista = [...quatro, t('e', 12, '24'), t('x', 900, '24', 'extra')], antes = lista.map(x => x.id).join();
  assert.deepEqual(plano(maioresGastos(lista).map(x => x.id)), ['c', 'b', 'e']); // no empate, o mais novo
  assert.equal(lista.map(x => x.id).join(), antes, 'não mexe na lista');
});

test('Gasto por dia: "Cota" e "Média" ao lado das barras nunca se encostam nem cruzam a linha da outra', () => {
  const { rotulosAoLado } = app();
  exige(rotulosAoLado, 'rotulosAoLado');
  for (let cota = 30; cota < 200; cota += 7) for (let d = -30; d <= 60; d++) {
    const media = cota + d, r = rotulosAoLado(cota, media);
    assert.equal(r.juntas, Math.abs(d) < 4);
    assert.ok(Math.abs(r.cota - r.media) >= 18, `cota ${cota}, média ${media}`);
    if (d) assert.equal(r.media > r.cota, media > cota, 'o maior em cima');
    if (!r.juntas) for (const [y, linha] of [[r.cota, media], [r.media, cota]]) assert.ok(linha <= y || linha >= y + 18, `linha por cima do nome: ${cota}, ${media}`);
  }
});

test('Gasto por dia: o toque escolhe o dia mais perto, e dia que falta não mostra nada', () => {
  const { diaNoPonto } = app();
  exige(diaNoPonto, 'diaNoPonto');
  assert.deepEqual([-5, 0, 9.9, 10, 119, 120, 299, 400].map(x => diaNoPonto(x, 300, 30, 12)), [1, 1, 1, 2, 12, null, null, null]);
  assert.deepEqual([0, 299, 300, 400].map(x => diaNoPonto(x, 300, 30, 30)), [1, 30, 30, 30]);
  assert.equal(diaNoPonto(10, 0, 30, 12), null);
  const grafico = componente('GraficoPorDia');
  // uma parada só do Tab, com as setas do próprio controle; o leitor de tela ouve o dia e o valor
  assert.equal((grafico.match(/type="range"/g) || []).length, 1);
  assert.doesNotMatch(grafico, /tabIndex/);
  for (const t of ['min={1}', 'max={hoje}', 'aria-label="Ver o gasto de cada dia"', 'aria-valuetext={', "touchAction: 'pan-y pinch-zoom'", 'onPointerMove', 'onPointerCancel', 'onFocus', 'onBlur']) assert.ok(grafico.includes(t), t);
  assert.ok(grafico.indexOf('type="range"') > grafico.indexOf('</div>', grafico.indexOf('role="img"')), 'dentro da imagem o leitor de tela não acharia o controle');
});

test('balão do dia: dentro da tela, e nunca sobre o gráfico, onde ficam a barra, "Cota" e "Média"', () => {
  const { lugarDoValor } = app();
  exige(lugarDoValor, 'lugarDoValor');
  const telas = { celular: [0, 390, 0, 780], pequeno: [0, 320, 0, 504], tablet: [80, 768, 0, 1024], computador: [80, 1440, 0, 900], alto: [80, 1920, 0, 1080] };
  for (const [nome, [esq, dir, cima, baixo]] of Object.entries(telas)) for (const alto of [132, 184, 324]) for (let topo = -40; topo < baixo - 40; topo += 20) for (const h of [60, 190]) {
    const tela = { esq, dir, topo: cima, pe: baixo }, w = 256, pe = topo + alto;
    for (const centro of [esq + 30, (esq + dir) / 2, dir - 30]) {
      const r = lugarDoValor({ centro, w, h, topo, pe, tela }), caso = `${nome} gráfico ${topo}-${pe} balão ${h}`;
      assert.ok(r.x >= esq + 8 && r.x + w <= dir - 8 && r.y >= cima + 8 && r.y + h <= baixo - 8, `${caso}: fora da tela`);
      if (r.cabe) assert.ok(r.y + h <= topo - 8 || r.y >= pe + 8, `${caso}: sobre o gráfico`);
      else assert.ok(topo - cima < h + 16 && baixo - pe < h + 16, `${caso}: havia lugar`);
    }
  }
  // com lugar, em cima e no meio da barra
  assert.deepEqual(plano(lugarDoValor({ centro: 700, w: 256, h: 100, topo: 400, pe: 560, tela: { esq: 80, dir: 1440, topo: 0, pe: 900 } })), { x: 572, y: 292, cabe: true });
  const balao = componente('BalaoDoDia');
  for (const t of ['createPortal(', "position: 'fixed'", "pointerEvents: 'none'", 'aria-hidden="true"', 'lugarDoValor({', 'r.y + 15 - altura']) assert.ok((balao + componente('GraficoPorDia')).includes(t), t);
});

test('Análise: ciclo encerrado fala no passado, e o último dia não promete tempo', () => {
  const { fimDoCiclo, getPlanRhythmStatus } = app();
  exige(fimDoCiclo, 'fimDoCiclo');
  const s = (projecaoDiff, media, x = {}) => ({ diaAtual: 12, diasRestantes: 18, cicloEncerrado: false, totalGastos: media * 12, valorDiarioBase: 50, mediaGastoPorDia: media, projecaoDiff, ...x });
  const ultimo = { diaAtual: 30, diasRestantes: 0 }, encerrado = { ...ultimo, cicloEncerrado: true };
  assert.deepEqual(plano(fimDoCiclo(s(10, 40))), { rotulo: 'No ritmo atual, o ciclo termina com' });
  assert.equal(fimDoCiclo(s(-10, 60, ultimo)).rotulo, 'Hoje é o último dia, e o ciclo está com');
  const futuro = /vai |deve|atual|continu|Ainda|está |próxim|pode/i;
  for (const [diff, media] of [[900, 20], [100, 48], [-150, 55], [-900, 80], [50, 55]]) {
    const fim = fimDoCiclo(s(diff, media, encerrado)), frase = getPlanRhythmStatus(s(diff, media, encerrado)).frase;
    assert.equal(fim.rotulo, 'O ciclo terminou com');
    for (const t of [fim.frase, frase]) assert.doesNotMatch(t, futuro);
    assert.match(fim.frase, diff < 0 ? /saiu do plano/ : /dentro do plano/);
    for (const t of [fimDoCiclo(s(diff, media, ultimo)).frase, getPlanRhythmStatus(s(diff, media, ultimo)).frase]) assert.doesNotMatch(t, /Ainda dá tempo|continuar|deve |passou/);
  }
  // no último dia o resultado já é conhecido, mesmo sem gasto ou num ciclo de um ou dois dias
  for (const x of [encerrado, ultimo]) assert.ok(fimDoCiclo(s(1500, 0, x)), 'sem gasto');
  assert.equal(fimDoCiclo(s(1500, 0)), null);
  assert.equal(fimDoCiclo(s(10, 40, { diaAtual: 2 })), null);
  const tela = componente('TelaAnalise');
  assert.match(tela, /const proximosDias = !encerrado && !naoComecou && temDados && diasParaProjetar > 0 && \(/);
  assert.ok(componente('SpendingGauge').includes('Como foi meu ritmo?'));
  const grafico = componente('GraficoPorDia');
  assert.doesNotMatch(grafico, /'Média do ciclo'|'Média atual'|'Cota por dia'/); // já estão escritas sobre as linhas
  assert.ok(grafico.includes("...(cicloEncerrado || hoje > 1 ? [['Dias anteriores'"));
});

test('número grande: trocar o tamanho refaz a caixa antes de medir, e o mesmo tamanho não faz nada', () => {
  const { trocarParte } = app();
  exige(trocarParte, 'trocarParte');
  const passos = [], valores = { '--parte': '' };
  const caixa = {
    style: { getPropertyValue: k => valores[k], setProperty: (k, v) => { valores[k] = String(v); passos.push(`${k} ${v}`); }, get display() { return valores.display ?? 'flex'; }, set display(v) { valores.display = v; passos.push(v); } },
    get offsetWidth() { passos.push('mede'); return 0; },
  };
  trocarParte(caixa, 0.8);
  assert.deepEqual(passos, ['--parte 0.8', 'none', 'mede', 'flex']);
  trocarParte(caixa, 0.8);
  assert.equal(passos.length, 4);
  assert.match(componente('NumeroGrande'), /trocarParte\(caixa, parte\)/);
});

test('número grande: com letra ampliada só diminui, em no máximo quatro passos, e o resultado é sempre o mesmo', () => {
  const { parteQueCabe, tamanhoDoNumeroGrande, fmt } = app();
  exige(parteQueCabe, 'parteQueCabe');
  // larguras que não acompanham a letra: arredondadas para cima, para baixo e com o salto que derrubou o app (0,91 mede 250; 0,90, 247)
  const letras = [w => w, w => Math.ceil(w), w => Math.floor(w), w => Math.round(w / 3) * 3 + 2, w => Math.round(w * 1.015)];
  for (const valor of [0, -0.07, 38, -605, 1509.5, -12345.67, 999999.99]) for (let livre = 195; livre <= 1920; livre++) for (const zoom of [1, 1.15, 1.3, 1.5, 1.75, 2]) {
    const inteira = tamanhoDoNumeroGrande(valor, 120, livre) * zoom * 0.52 * (fmt(Math.abs(valor)).length + 1);
    for (const letra of letras) {
      const passos = [], medir = p => { passos.push(p); return letra(inteira * p); };
      const parte = parteQueCabe(livre, medir), onde = `${valor} em ${livre}, letra ${zoom}`;
      assert.ok(passos.length <= 4, onde);
      assert.ok(passos.every((p, i) => i === 0 || p < passos[i - 1]), onde + ': só diminui');
      assert.ok(parte > 0 && parte <= 1 && letra(inteira * parte) <= livre + 4, `${onde}: cabe`);
      assert.equal(parteQueCabe(livre, p => letra(inteira * p)), parte);
    }
  }
  assert.equal(parteQueCabe(250, p => p === 1 ? 274 : p > 0.905 ? 255 : 247), 0.89);
  assert.equal(parteQueCabe(0, () => 300), 1, 'fora da tela não há o que medir');
  assert.equal(parteQueCabe(250, () => 300) < 1, true, 'mesmo sem nunca caber, termina');
});

// ── Correções da revisão da parte 2 ─────────────────────────────────────────
test('Histórico: ciclo anterior diz se sobrou ou faltou, e sem lançamento o período continua à vista', () => {
  const tela = componente('TelaHistorico');
  assert.ok(tela.includes("{verboDoResultado(c.saldoFinal || 0).toLowerCase() || 'sem sobra'}"));
  assert.ok(tela.includes('{periodo}<div style={{ padding: 20 }}>{aviso(') && tela.includes('const periodo = <CabecalhoDaFolha'));
  assert.ok(tela.includes("nome={aberto ? 'cima' : 'baixo'}"), 'no celular, a linha mostra que abre');
});

test('lançar: depois de salvo, a linha do planejado não soma o gasto outra vez', () => {
  assert.ok(componente('TelaEntrada').includes('if (!saved) planejadoRef.current = isGasto && avisoDoPlanejado('));
});

test('fechamento: o pé só fica preso enquanto é baixo', () => {
  const pe = componente('PeDoFechamento');
  assert.ok(pe.includes('offsetHeight > altura / 3') && pe.includes('...(!alto && {'));
});

// ── Visual novo, Task 12: ciclo, boas-vindas, erro e telas de entrada ───────
test('ciclo, boas-vindas e erro no visual novo', () => {
  const config = corpoDe('function TelaConfig(', 'function SpendingGauge(');
  for (const t of ['className="campo valor-do-ciclo"', 'className="campo-interno"', 'aria-label="Valor do ciclo"', 'estiloDoBotao']) assert.ok(config.includes(t), t);
  const fechamento = corpoDe('function TelaFechamentoCiclo(', 'function CalculationBreakdownSheet(');
  assert.doesNotMatch(fechamento, /T\.(green|red|yellow)Text|corSaldo\(|textoCor\(T\.(green|red|yellow)\)/); // a cor do dinheiro só por `corDoSaldo` e `corDoDinheiro`
  const erro = corpoDe('class ErrorBoundary', 'function TabBar(');
  assert.match(erro, /<h1[^>]*>\{bloqueado \? 'O navegador não deixa o app guardar dados' : 'Algo não funcionou'\}<\/h1>/);
  // recarregar, guardar uma cópia e, só se o erro voltou, apagar, que pergunta antes
  const ordem = ["'Recarregar'}</button>", '>Guardar uma cópia</button>', 'jaRecarregou && <button', 'window.confirm(', '>Apagar dados e recomeçar</button>'].map(t => erro.indexOf(t));
  assert.ok(ordem.every((n, i) => n > (ordem[i - 1] ?? 0)), String(ordem));
  const casca = corpoDe('function App(', 'function TrazerDados(');
  assert.doesNotMatch(casca, /gradFolha|gradFalta|Brilho/); // o gradiente é dos cabeçalhos das folhas
  const telas = ['TelaLogin.jsx', 'TelaModoUso.jsx', 'TelaTrazerDados.jsx'].map(lerTela);
  for (const trecho of [config, fechamento, corpoDe('function OnboardingScreen(', 'const SK_NOTIF'), erro, ...telas]) assert.deepEqual(foraDaEscala(trecho), []);
});

test('boas-vindas e fechamento: um botão principal só, e só a tela rola', () => {
  const fechamento = componente('TelaFechamentoCiclo'), boasVindas = componente('OnboardingScreen');
  // no fechamento o botão saiu do gradiente: fica no pé claro, e é o único cheio da tela
  assert.ok(fechamento.includes('onNovoMes={onNovoMes}') && componente('PeDoFechamento').includes('<button onClick={onNovoMes}') && /background: T\.marcaTexto/.test(componente('PeDoFechamento')));
  assert.equal(boasVindas.split('<BotaoDeJanela principal onClick={onComecar}>').length, 2);
  assert.equal(boasVindas.split('<BotaoDeJanela').length, 2);
  // o gradiente é do <main>, que cobre a janela toda; uma rolagem dentro da outra deixava 130 px para ler no celular deitado
  for (const tela of [fechamento, boasVindas]) assert.doesNotMatch(tela, /gradFolha|overflowY|overflow: 'hidden', fontFamily/);
  const { T } = app();
  assert.ok(contraste(T.marcaTexto, '#FFFFFF') >= 4.5);
  // com saldo zero não há verbo: nada sobrou nem faltou
  assert.equal(app().verboDoResultado(0), '');
  assert.ok(fechamento.includes('{verbo && '));
});

test('nas telas do ciclo e de entrada, transparência só por comAlfa', () => {
  for (const fonte of FONTES()) assert.doesNotMatch(fonte, /\$\{T\.\w+\}[0-9A-Fa-f]{2}\b/);
});

test('aparelho que se recusa a gravar: iniciar, editar, encerrar, cancelar, restaurar e apagar não mudam nada além do aviso', () => {
  const vm = require('node:vm');
  const ciclo = { configurado: true, valorMensal: 1500, transacoes: [{ id: 'a' }], ciclosAnteriores: [{ id: 'c' }] };
  const vazio = { configurado: false, valorMensal: 0, transacoes: [], ciclosAnteriores: [{ id: 'c' }, { id: 'atual' }] };
  // [chamada, até onde vai a função, estado na tela, ciclo anterior guardado, vem de "Novo ciclo", estado novo, tela depois]
  const casos = [
    ['handleIniciar({})', 'function handleEntrada(', vazio, ciclo, true, 'iniciado', 'painel'],
    ['handleIniciar({})', 'function handleEntrada(', ciclo, ciclo, false, 'iniciado', 'painel'],
    ['handleNovoMes({ carregarSaldo: true })', 'function handleCancelarNovoMes(', ciclo, null, false, 'encerrado', 'config'],
    ['handleCancelarNovoMes()', 'function handleEditarCiclo(', vazio, ciclo, true, ciclo, 'painel'],
    ['handleConfirmarImport()', 'function handleRecomecarDoZero(', ciclo, null, false, 'restaurado', undefined],
    ['handleRecomecarDoZero()', 'const renderTela', ciclo, null, false, { configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [], planejadoCategorias: {}, gruposCategorias: {} }, 'config'],
  ];
  const rodarCaso = ([chamada, fim, estado, anterior, novoCiclo], grava) => {
    const feito = { avisos: [], mudou: [], vibrou: [], removidas: [] };
    const muda = nome => v => { feito.mudou.push(nome); feito[nome] = v; };
    const ctx = vm.createContext({
      TELAS: { config: 'config', painel: 'painel' }, chave: 'k', state: estado, sinc: null, saveState: () => grava, showSnackbar: m => feito.avisos.push(m), haptic: h => feito.vibrou.push(h),
      bloqueadoSemInternet: () => false, contaNaoConferida: () => false, faltaTerminarDeTrazer: () => false, avisoImportarBackup: null, sinc: null, comCasa: false, casaVista: false, CASA_LIGADA: true, importPending: 'backup',
      telaDoCiclo: 'painel', estadoRef: { current: estado }, copiaNaTelaRef: { current: 'backup' }, trocaAdiadaRef: { current: false }, isNovoCicloRef: { current: novoCiclo }, prevStateRef: { current: anterior }, localStorage: { removeItem: k => feito.removidas.push(k) },
      estadoIniciado: () => 'iniciado', estadoNovoCiclo: () => 'encerrado', estadoRestaurado: () => 'restaurado', estadoAoCancelar: (s, a) => a ?? s,
      ...Object.fromEntries(['setState', 'setTela', 'setShowNovoMes', 'setImportPending', 'setShowConfirmRecomecar', 'setOnboardingVisto'].map(n => [n, muda(n)])),
    });
    vm.runInContext(`${corpoDe('function falhaAoGravar(', 'function showSnackbar(')}\n${funcaoDe(chamada.split('(')[0], fim)}\n${chamada};`, ctx);
    return { ...feito, refs: [ctx.prevStateRef.current, ctx.isNovoCicloRef.current, ctx.trocaAdiadaRef.current] };
  };
  for (const caso of casos) {
    const [chamada, , , anterior, novoCiclo, novo, tela] = caso;
    const falhou = rodarCaso(caso, false);
    assert.deepEqual([falhou.mudou, falhou.vibrou, falhou.removidas], [[], [], []], chamada); // a tela, a janela e o que foi digitado ficam
    assert.deepEqual(falhou.refs, [anterior, novoCiclo, false], chamada); // tentar de novo e voltar continuam valendo
    assert.equal(falhou.avisos.length, 1, chamada);
    assert.match(falhou.avisos[0], /Não foi possível salvar/);
    const deu = rodarCaso(caso, true);
    assert.deepEqual([plano(deu.setState), deu.setTela], [plano(novo), tela], chamada);
    assert.ok(!deu.avisos.some(a => /Não foi possível/.test(a)), chamada);
  }
  // voltar da edição não gravou nada: não há o que o aparelho recusar, e a pessoa não fica presa na tela
  const daEdicao = rodarCaso(['handleCancelarNovoMes()', 'function handleEditarCiclo(', ciclo, ciclo, false], false);
  assert.deepEqual([daEdicao.avisos, daEdicao.setTela], [[], 'painel']);
  // gravou na segunda tentativa: o aviso da primeira não segue para a tela seguinte
  assert.ok(SCRIPT.includes('if (snackbar?.message === falhaAoGravar()) fecharAviso(); }, [tela]);') && corpoDe('function persistir(', 'function showSnackbar(').includes('showSnackbar(falhaAoGravar(), '));
  // na configuração o aviso fica no alto, abaixo da barra: embaixo cobriria "Salvar alterações"
  assert.match(SCRIPT, /\{\.\.\.\(telaMostrada === TELAS\.config && \{ topo: 76 \}\)\}/);
});

test('boas-vindas ficam na coluna de 560 até caber em duas partes, em qualquer aba; o fechamento usa a janela como as abas', () => {
  // "Como funciona?" abre por cima da aba em que a pessoa está, e a aba continua sendo a dela
  const { larguraDoConteudo } = app();
  const [, conta] = SCRIPT.match(/margin: '0 auto', maxWidth: (.+?) \}\}>\s*\{!onboardingVisto \?/);
  const de = new Function('onboardingVisto', 'larguraDoConteudo', 'layout', 'fundo', 'telaMostrada', `return ${conta};`);
  const largura = (visto, formato, px, tela) => de(visto, larguraDoConteudo, { formato, largura: px }, null, tela);
  for (const [formato, px] of [['celular', 390], ['trilho', 768], ['trilho', 1023], ['trilho', 1024], ['largo', 1200], ['largo', 1920]]) {
    for (const tela of ['painel', 'historico', 'analise']) {
      assert.equal(largura(false, formato, px, tela), px < 1024 ? 560 : 'none', `boas-vindas ${px} ${tela}`);
      assert.equal(largura(true, formato, px, tela), formato === 'celular' ? 560 : 'none', `${px} ${tela}`);
    }
    assert.equal(largura(true, formato, px, 'fechamento'), formato === 'celular' ? 560 : 'none', `fechamento ${px}`);
    assert.equal(largura(true, formato, px, 'config'), px < 1024 ? 560 : 'none', `config ${px}`);
  }
});

test('fechamento com entradas: a conta fecha com o resultado, e o uso é medido contra o planejado mais as entradas', () => {
  const { calcStats, usoDoCiclo, contaDoFechamento } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  exige(contaDoFechamento, 'contaDoFechamento');
  const s = (gasto, entrada, valorMensal = 1500) => ({ valorMensal, diasDoMes: 30, dataInicio: '2026-11-20T00:00:00-03:00', transacoes: [
    { id: 'g', tipo: 'gasto', valor: gasto, categoria: 'pets', data: '2026-11-25T12:00:00-03:00' },
    ...(entrada ? [{ id: 'e', tipo: 'extra', valor: entrada, categoria: 'outros', data: '2026-11-26T12:00:00-03:00' }] : []),
    { id: 'antigo', tipo: 'extra', valor: 999, categoria: 'outros', data: '2026-10-01T12:00:00-03:00' }] }); // antes do início: não conta
  const conta = estado => plano(contaDoFechamento(estado, calcStats(estado)));
  assert.deepEqual(conta(s(1700, 300)), { planejado: 1500, entradas: 300, gasto: 1700, resultado: 100, pct: 94 });
  assert.deepEqual(conta(s(1700)), { planejado: 1500, entradas: 0, gasto: 1700, resultado: -200, pct: usoDoCiclo(1700, 1500).pct }); // sem entradas nada muda
  const cent = v => Math.round(v * 100);
  for (const estado of [s(1700, 300), s(1700), s(0.1, 0.2, 0.3), s(2100, 300), s(10.005, 0, 20.014)]) {
    const c = conta(estado), stats = calcStats(estado);
    assert.equal(cent(c.planejado) + cent(c.entradas) - cent(c.gasto), cent(c.resultado));
    assert.equal(cent(c.resultado), cent(stats.saldoTotalRestante));
  }
  const tela = corpoDe('function parcelasDoFechamento(', 'function conclusaoDosGrupos(');
  for (const nome of ['TelaFechamentoCiclo', 'TelaPainel']) assert.ok(componente(nome).includes('parcelasDoFechamento('), `${nome}: as mesmas linhas`);
  for (const t of ["['Planejado', fmt(conta.planejado), T.text]", "conta.entradas > 0 ? [['Entradas', comSinal(conta.entradas), corDoDinheiro(conta.entradas)]] : []", "['Gastos', comSinal(-conta.gasto), corDoDinheiro(-conta.gasto)]"]) assert.ok(tela.includes(t), t);
});

test('fechamento com resultado zero não fala em economia nem sugere guardar R$ 0,00', () => {
  const { textosDoFechamento } = app();
  exige(textosDoFechamento, 'textosDoFechamento');
  const zero = Object.values(textosDoFechamento(0)).join(' ');
  assert.ok(!/economizad|saldo positivo|reserva|R\$/.test(zero), zero);
  assert.match(zero, /Sem sobra e sem falta/);
  assert.equal(textosDoFechamento(10).verbo, 'Sobraram');
  assert.match(textosDoFechamento(10).destino, /soma R\$\s10,00 ao próximo ciclo ou começa do zero/); // o valor entra na cota, não fica guardado
  assert.equal(textosDoFechamento(-10).titulo, 'Você saiu do plano');
  assert.equal(textosDoFechamento(-10).verbo, 'Faltaram');
  assert.match(textosDoFechamento(-10).destino, /10,00 do próximo ciclo ou começa do zero/);
});

test('fechamento: "Onde o dinheiro foi" usa os totais da Análise, e a barra é a parte do gasto todo', () => {
  const tela = componente('CartaoDosGrupos');
  assert.ok(tela.includes('const doCiclo = lancamentosDoCiclo(state);') && tela.includes('gastosPorCategoria(doCiclo)') && tela.includes('gastosPorGrupo(doCiclo, state)'));
  assert.ok(tela.includes('g.total / totalCat * 100') && tela.includes('{dasCategorias[i]}'));
  assert.match(tela, /totalCat = categorias\.reduce\(/); // de todas, não só das que aparecem
  assert.ok(tela.includes('const maiores = categoriasDoFechamento(categorias, quantas);') && tela.includes('{maiores.map((c, i) => ('));
});

test('aparelho que se recusa a gravar não prende a pessoa nas boas-vindas', () => {
  const vm = require('node:vm');
  const feito = [];
  const ctx = vm.createContext({ haptic() {}, chave: 'k', loadState: () => null, TELAS: { config: 'config', casa: 'casa' }, DA_CASA: ['casa'], area: 'meu', tela: 'painel', localStorage: { setItem() { throw new Error('cheio'); } },
    setOnboardingVisto: v => feito.push(v), setTela: v => feito.push(v) });
  vm.runInContext(corpoDe('function handleOnboardingVisto(', 'function handleIniciar(') + '\nhandleOnboardingVisto();', ctx);
  assert.deepEqual(feito, [true, 'config']);
});

// ── Visual novo, Task 13: conferência final ───────────────────────────────
test('escala e paleta: nada solto em todo o app', () => {
  const semTokens = SCRIPT.replace(corpoDe('const T = {', 'const COR_DE_TEXTO'), '');
  for (const [nome, fonte] of [['main.jsx', semTokens], ...['TelaLogin.jsx', 'TelaModoUso.jsx', 'TelaTrazerDados.jsx'].map(n => [n, lerTela(n)])]) assert.deepEqual(foraDaEscala(fonte), [], nome);
  assert.equal((SCRIPT.match(/(linear|radial)-gradient\(/g) || []).length, 10, 'gradiente só nos tokens: o fundo e o da entrada, os dois da folha, o brilho, o picote da lista e as listras da margem usada');
  const usadoFora = (token, ...trechos) => trechos.reduce((resto, trecho) => resto.replace(trecho, ''), semTokens).includes(token);
  assert.ok(!usadoFora('T.lancar,', componente('Trilho'), componente('TabBar')), 'mostarda só no botão de lançar');
  for (const token of ['T.gradFolha', 'T.gradFalta']) assert.ok(!usadoFora(token, componente('CabecalhoDaFolha')), 'a cor forte só atrás do número principal');
  const { T } = app();
  assert.deepEqual(Object.keys(T).filter(k => /^r\d+$/.test(k)), []);
});

test('transparência só por comAlfa, com qualquer nome de variável', () => {
  // dois dígitos hexadecimais logo depois de uma cor: `${statusColor}38`, cor + '20', seg.color + '55'
  const colado = /\$\{[^{}]*(?:\bT\.\w+|[Cc]or|[Cc]olor)\}[0-9A-Fa-f]{2}\b|(?:\bT\.\w+|\w*(?:[Cc]or|[Cc]olor))\s*\+\s*['"`][0-9A-Fa-f]{2}['"`]/;
  for (const ruim of ['${T.red}22', '${c.cor}1F', '${statusColor}38', '${balloonColor}55', "cor + '20'", "seg.color + '55'", 'T.marca + "33"']) assert.match(ruim, colado, ruim);
  for (const bom of ["comAlfa(cor, '20')", 'cor + alfaHex', "'2px solid ' + c.cor", '${T.rP}px']) assert.doesNotMatch(bom, colado, bom);
  for (const fonte of FONTES()) assert.doesNotMatch(fonte, colado);
});

test('contar: um no singular', () => {
  const { contar } = app();
  exige(contar, 'contar');
  assert.deepEqual([0, 1, 2].map(n => contar(n, 'ciclo anterior', 'ciclos anteriores')), ['0 ciclos anteriores', '1 ciclo anterior', '2 ciclos anteriores']);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ["contar((importPending.transacoes || []).length, 'lançamento', 'lançamentos')", "contar((importPending.ciclosAnteriores || []).length, 'ciclo anterior', 'ciclos anteriores')"]) assert.ok(noApp.includes(t), t);
});

test('Janela aberta pelo teclado: o foco vai para um controle, nunca para o painel inteiro', () => {
  const janela = componente('Janela');
  assert.ok(janela.includes("(dialog.querySelector('[data-foco-inicial]:not(:disabled)') || fecharRef.current).focus();"));
  assert.match(janela, /<button ref=\{fecharRef\} onClick=\{onFechar\} aria-label="Fechar"/);
  assert.match(componente('DialogNotificacoes'), /<button\s+data-foco-inicial onClick=\{handleToggle\} role="switch"/); // bloqueado, fica com o X
});

test('aviso dentro da janela: não ocupa altura, então nenhum botão muda de lugar, e vem depois da pergunta', () => {
  const janela = componente('Janela');
  assert.match(janela, /<div style=\{\{ position: 'sticky', top: 8, zIndex: 1, order: avisoNoTitulo \? -1 : 1, flexShrink: 0, height: 0, padding: [^}]*\}[^}]*\}[^}]*\}\}>\s*<Snackbar/);
  // o que rola e o rodapé vêm depois do aviso também na ordem do desenho; a faixa `abaixo` fica antes
  assert.equal((janela.match(/order: (avisoNoTitulo \? -1 : )?1\b/g) || []).length, 3);
  // no menu há botões logo abaixo do título: o aviso que viria por conta própria espera ele fechar
  assert.match(corpoDe('function App(', 'function TrazerDados('), /if \(!sinc \|\| snackbar \|\| showMenu\) return;[\s\S]*?\}, \[ignorados, snackbar, showMenu\]\);/);
});

test('cabeçalho preso: sem fresta em cima quando a rolagem para entre dois pixels', () => {
  assert.match(SCRIPT, /const CABECALHO_PRESO = \{ position: 'sticky', top: -1, [^}]*padding: '1px /);
  for (const nome of ['ScreenHeader', 'TelaConfig']) assert.ok(componente(nome).includes('<header style={CABECALHO_PRESO}>'), nome);
});

test('último dia e ciclo encerrado: o resumo do painel diz o mesmo que a Análise', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('const resultado = stats.diasRestantes === 0 ? fimDoCiclo(stats) : null;'));
  assert.match(painel, /\{resultado\s*\? <>\{resultado\.frase\} Saldo do ciclo: /);
  // o saldo escrito ali é o que sobrou de fato, com ou sem gasto
  const { calcStats, fimDoCiclo } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  for (const [inicio, gasto] of [['2026-12-01', 0], ['2026-12-01', 200], ['2026-12-01', 1700], ['2026-11-10', 0], ['2026-11-10', 1700]]) {
    const stats = calcStats({ valorMensal: 1500, diasDoMes: 30, dataInicio: `${inicio}T00:00:00-03:00`, transacoes: gasto ? [{ id: 'a', tipo: 'gasto', valor: gasto, data: `${inicio}T10:00:00-03:00` }] : [] });
    assert.equal(stats.diasRestantes, 0);
    assert.equal(Math.round(stats.projecaoDiff * 100), Math.round(stats.saldoTotalRestante * 100));
    assert.ok(fimDoCiclo(stats).frase);
  }
});

test('pontosDoAcumulado: os lançamentos do ciclo são escolhidos num lugar só', () => {
  const corpo = corpoDe('function pontosDoAcumulado(', '// Linhas e rótulos do gráfico');
  for (const t of ['janelaDoCiclo(state)', 'of lancamentosDoCiclo(state)']) assert.ok(corpo.includes(t), t);
  assert.doesNotMatch(corpo, /isNaN|hojeDate/);
});

test('painel: ao apagar, o foco vai para a linha vizinha; sem linhas, para o aviso de lista vazia', () => {
  const vm = require('node:vm');
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('<div key={t.id} data-lancamento={t.id} tabIndex={-1}') && painel.includes('ref={vazioRef} tabIndex={-1}'));
  const codigo = painel.slice(painel.indexOf('function apagarDaLista('), painel.indexOf('// Os blocos da tela.'));
  const rodar = ({ apagado, sobram, resposta, focado = null }) => {
    const body = {}, feito = {};
    const alvo = nome => ({ dataset: { lancamento: nome }, focus: () => { feito.foco = nome; } });
    const ctx = vm.createContext({ recentes: ['1', '2', '3'].map(id => ({ id })), haptic() {}, onExcluir: () => resposta, focarRef: { current: null }, vazioRef: { current: alvo('vazio') },
      telaRef: { current: { querySelectorAll: () => sobram.map(alvo) } }, document: { body, activeElement: focado || body }, React: { useEffect: fn => { feito.efeito = fn; } } });
    vm.runInContext(`${codigo}\napagarDaLista(recentes.find(t => t.id === '${apagado}'));`, ctx);
    feito.efeito();
    return feito.foco;
  };
  assert.equal(rodar({ apagado: '2', sobram: ['1', '3'] }), '3');
  assert.equal(rodar({ apagado: '3', sobram: ['1', '2'] }), '2');
  assert.equal(rodar({ apagado: '2', sobram: [] }), 'vazio');
  assert.equal(rodar({ apagado: '2', sobram: ['1', '2', '3'] }), '2'); // recusado
  assert.equal(rodar({ apagado: '2', sobram: ['1', '3'], focado: {} }), undefined);
  assert.equal(rodar({ apagado: '2', sobram: ['1', '2', '3'], resposta: false }), undefined); // clique repetido
});

test('"Desfazer": o botão some com o aviso, e o foco vai para o lançamento que voltou', () => {
  const vm = require('node:vm');
  assert.match(corpoDe('function handleExcluir(', 'function handleNovoMes('), /update\(desfazer\);\s*fecharAviso\(\);\s*return id;/);
  const aviso = componente('Snackbar');
  assert.ok(aviso.includes('onClick={() => { tocouRef.current = { id: onAction() }; }}'));
  const [codigo] = aviso.match(/React\.useEffect\([\s\S]*?\n  \}\);/) || [];
  assert.ok(codigo);
  const rodar = ({ tocou, linhas = [], focado }) => {
    const body = {}, feito = {};
    const alvo = nome => ({ dataset: { lancamento: nome }, focus: () => { feito.foco = nome; } });
    vm.runInNewContext(codigo, { tocouRef: { current: tocou }, React: { useEffect: fn => fn() },
      document: { body, activeElement: focado || body, querySelectorAll: () => linhas.map(alvo), querySelector: s => s === '[aria-current="page"]' ? alvo('aba') : null } });
    return feito.foco;
  };
  assert.equal(rodar({ tocou: { id: 'b' }, linhas: ['a', 'b'] }), 'b');
  assert.equal(rodar({ tocou: { id: 'z' }, linhas: ['a', 'b'] }), 'aba'); // fora da lista (filtro, outra tela)
  assert.equal(rodar({ tocou: { id: undefined }, linhas: ['a'] }), 'aba'); // recusado
  assert.equal(rodar({ tocou: null, linhas: ['a'] }), undefined); // o aviso saiu sozinho
  assert.equal(rodar({ tocou: { id: 'a' }, linhas: ['a'], focado: {} }), undefined);
});

test('janela de lançamento: Enter e números valem com o foco em qualquer lugar dela, sem salvar duas vezes', () => {
  const vm = require('node:vm');
  const { teclaDoValor, focoDoElemento } = app();
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes('onTecla={teclaNaJanela}'));
  assert.ok(componente('Janela').includes('onTecla?.(e)'));
  const codigo = tela.slice(tela.indexOf('function teclaNaJanela('), tela.indexOf('// fim de teclaNaJanela'));
  const el = x => ({ tagName: 'DIV', tabIndex: -1, dataset: {}, getAttribute: () => null, ...x });
  const painel = el({}), botao = el({ tagName: 'BUTTON', tabIndex: 0 }), campo = el({ tagName: 'INPUT', type: 'text', tabIndex: 0 });
  const escolha = marcada => el({ tagName: 'BUTTON', tabIndex: 0, dataset: { escolha: '' }, getAttribute: () => String(marcada) });
  const rodar = (key, target, x = {}) => {
    const feito = { salvou: 0, foco: 0, segurou: 0, cursor: null };
    const valor = { value: '12,34', focus: () => { feito.foco++; }, setSelectionRange: (a, b) => { feito.cursor = [a, b]; } };
    vm.runInNewContext(`${codigo}\nteclaNaJanela(e);`, { teclaDoValor, focoDoElemento, salvar: () => { feito.salvou++; }, formRef: { current: { querySelector: () => valor } },
      e: { key, target, preventDefault: () => { feito.segurou++; }, ...x } });
    return [feito.salvou, feito.foco, feito.segurou, plano(feito.cursor)];
  };
  const nada = [0, 0, 0, null], confirma = [1, 0, 1, null], digita = [0, 1, 0, [5, 5]]; // o caractere entra pelo próprio campo
  assert.deepEqual(rodar('Enter', painel), confirma);
  assert.deepEqual(rodar('Enter', escolha(true)), confirma);
  assert.deepEqual(rodar('Enter', escolha(false)), nada); // marca a categoria
  assert.deepEqual(rodar('Enter', botao), nada); // "Cancelar" cancela
  assert.deepEqual(rodar('Enter', campo), nada); // o campo já confirma por conta própria
  assert.deepEqual(rodar('Enter', painel, { repeat: true }), nada);
  assert.deepEqual(rodar('Enter', painel, { defaultPrevented: true }), nada);
  for (const onde of [painel, escolha(true), escolha(false), botao]) for (const k of ['7', 'Backspace']) assert.deepEqual(rodar(k, onde), digita, k);
  for (const k of ['a', ' ', 'Tab']) assert.deepEqual(rodar(k, escolha(true)), nada, k);
  assert.deepEqual(rodar('7', campo), nada);
  assert.deepEqual(rodar('7', painel, { ctrlKey: true }), nada);
});

test('áreas seguras: o alto, o trilho e o lado direito respeitam o recorte da tela', () => {
  assert.doesNotMatch(ler('src', 'estilos.css'), /body \{[^}]*safe-area/); // somava à altura cheia da casca e deixava uma faixa clara
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  // sem faixa nem gradiente até a borda, o alto veste a cor da barra do sistema, que é a do primeiro pixel do fundo
  assert.ok(noApp.includes("background: T.ceu, borderTop: `env(safe-area-inset-top) solid ${T.ceu}`"));
  assert.ok(noApp.includes("...(!onboardingVisto && { paddingBottom: 'env(safe-area-inset-bottom)' })"));
  assert.ok(noApp.includes("paddingRight: comTrilho ? 'env(safe-area-inset-right)' : 0"));
  assert.match(componente('Trilho'), /borderTop: `env\(safe-area-inset-top\) solid \$\{T\.card\}`/);
  assert.match(componente('Trilho'), /calc\(\$\{baixo \? 8 : 12\}px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(componente('Janela'), /bottom: 'calc\(16px \+ env\(safe-area-inset-bottom\)\)'/);
});

test('lançar: aparelho que recusa a leitura das últimas categorias não derruba o formulário', () => {
  const vm = require('node:vm');
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const t of ['lerPreferencia(SK_LAST_CAT)', 'lerPreferencia(SK_LAST_INCOME_CAT)']) assert.ok(tela.includes(t), t);
  assert.ok(!tela.includes('localStorage.getItem'));
  const codigo = SCRIPT.match(/\nfunction lerPreferencia\([\s\S]*?\n\}/)?.[0];
  assert.ok(codigo);
  assert.equal(vm.runInNewContext(`${codigo}\nlerPreferencia('x')`, { localStorage: { getItem() { throw new Error('bloqueado'); } } }), null);
  assert.equal(vm.runInNewContext(`${codigo}\nlerPreferencia('x')`, { localStorage: { getItem: k => k + '1' } }), 'x1');
});

test('acabamento: uma linha de foco no campo de valor, e "Conta e ajustes" deixa o trilho claro', () => {
  for (const nome of ['CampoDeValor', 'TelaConfig']) assert.match(componente(nome), /border: `2px solid \$\{T\.marca(Texto)?\}`[^\n]*outlineOffset: -2/, nome); // o contorno cobre a borda
  assert.match(ler('src', 'estilos.css'), /dialog\.janela-leve::backdrop \{ clip-path: inset\(0 0 0 calc\(80px \+ env\(safe-area-inset-left\)\)\); \}/);
  assert.ok(componente('Janela').includes('{lado && !baixo && '));
});

test('troca de tela: se o foco sumiu com a anterior, vai para a aba atual; ao abrir o app, não', () => {
  const vm = require('node:vm');
  const [, codigo] = corpoDe('function App(', 'function TrazerDados(').match(/(const jaAbriuRef = [\s\S]*?\n  \}, \[telaMostrada, onboardingVisto, paginaDaCasa\]\);)/) || [];
  assert.ok(codigo);
  const rodar = ({ jaAbriu, focado }) => {
    const body = {}, feito = {};
    vm.runInNewContext(codigo, { telaMostrada: 'painel', onboardingVisto: true, paginaDaCasa: null, React: { useRef: () => ({ current: jaAbriu }), useEffect: fn => fn() },
      document: { body, activeElement: focado || body, querySelector: s => s === '[aria-current="page"]' ? { focus: () => { feito.foco = 'aba'; } } : null } });
    return feito.foco;
  };
  assert.equal(rodar({ jaAbriu: true }), 'aba');
  assert.equal(rodar({ jaAbriu: false }), undefined);
  assert.equal(rodar({ jaAbriu: true, focado: {} }), undefined);
});

test('"Desfazer" com uma janela aberta: o foco fica nela, e no formulário do celular vai para a seta de voltar', () => {
  const vm = require('node:vm');
  const [codigo] = componente('Snackbar').match(/React\.useEffect\([\s\S]*?\n  \}\);/) || [];
  const rodar = achados => {
    const body = {}, feito = {};
    const alvo = nome => ({ focus: () => { feito.foco = nome; }, querySelector: s => achados[s] ? alvo(achados[s]) : null });
    vm.runInNewContext(codigo, { tocouRef: { current: { id: 'a' } }, React: { useEffect: fn => fn() },
      document: { body, activeElement: body, querySelector: s => achados[s] ? alvo(achados[s]) : null,
        querySelectorAll: () => [{ dataset: { lancamento: 'a' }, focus: () => { feito.foco = 'linha'; } }] } });
    return feito.foco;
  };
  const campo = '[data-foco-inicial]:not(:disabled)', x = '[aria-label="Fechar"]';
  assert.equal(rodar({ 'dialog[open]': 'janela', [campo]: 'campo', [x]: 'x' }), 'campo'); // a linha está atrás da janela
  assert.equal(rodar({ 'dialog[open]': 'janela', [x]: 'x' }), 'x');
  assert.equal(rodar({}), 'linha');
  assert.ok(codigo.includes(`document.querySelector('[aria-current="page"]') || document.querySelector('header button')`));
});

test('Análise: a largura do valor da previsão sai da mesma conta da grade', () => {
  const tela = componente('TelaAnalise');
  assert.ok(tela.includes('const grade = larguraDaGrade(largura);') && tela.includes('const esquerda = (grade - 24) * 0.4'));
  assert.ok(!/largura - 152/.test(tela));
});

// ── Auditoria, Task 14: ciclo e números que dizem a verdade ─────────────────
test('contas de dias: fim de mês, fevereiro e ano bissexto', () => {
  const { somarDias, diasEntre } = app();
  exige(somarDias, 'somarDias');
  exige(diasEntre, 'diasEntre');
  for (const [dia, n, chega] of [['2026-12-31', 1, '2027-01-01'], ['2026-12-31', 29, '2027-01-29'], ['2027-01-31', 29, '2027-03-01'], ['2028-01-31', 29, '2028-02-29'], ['2027-03-01', -1, '2027-02-28'], ['2026-12-10', 0, '2026-12-10']]) {
    assert.equal(somarDias(dia, n), chega, `${dia} + ${n}`);
    assert.equal(diasEntre(dia, chega), n);
  }
  assert.equal(somarDias('2018-11-03', 1), '2018-11-04'); // começo do horário de verão: a meia-noite não existe
  assert.equal(diasEntre('2018-11-03', '2018-11-05'), 2);
});

test('último dia de um ciclo: o planejado ou, encerrado antes, o do encerramento', () => {
  const { ultimoDiaDoCiclo } = app();
  exige(ultimoDiaDoCiclo, 'ultimoDiaDoCiclo');
  const c = (diasDoMes, dataFim, dataInicio = '2026-12-01T03:00:00.000Z') => ultimoDiaDoCiclo({ dataInicio, diasDoMes, dataFim });
  assert.equal(c(30, '2027-01-04T15:00:00.000Z'), '2026-12-30'); // encerrado dias depois do fim
  assert.equal(c(30, '2026-12-12T15:00:00.000Z'), '2026-12-12'); // encerrado antes do fim
  assert.equal(c(30, '2026-12-13T01:30:00.000Z'), '2026-12-12'); // 22:30 do dia 12 em Brasília
  assert.equal(c(30, undefined), '2026-12-30');
  assert.equal(c(undefined, 'não é data'), '2026-12-01');
  assert.equal(c(30, '2026-12-12T15:00:00.000Z', null), null);
});

test('período sugerido: 30 dias no primeiro ciclo; depois, a duração do anterior e os dias que ficaram no meio', () => {
  const { periodoSugerido, somarDias } = app();
  exige(periodoSugerido, 'periodoSugerido');
  for (const hoje of ['2026-12-31', '2027-01-31', '2027-02-28', '2026-12-10']) assert.deepEqual(plano(periodoSugerido(undefined, hoje)), { inicio: hoje, dias: 30, incluir: 0 });
  const hoje = '2026-12-31';
  // o ciclo anterior terminou há `ha` dias
  const terminou = (ha, diasDoMes = 30) => ({ diasDoMes, dataInicio: somarDias(somarDias(hoje, -ha), 1 - diasDoMes) + 'T03:00:00.000Z', dataFim: '2026-12-31T20:00:00.000Z' });
  for (const [ha, dias, inicio, incluir] of [
    [0, 30, hoje, 0], [1, 30, hoje, 0], [2, 30, '2026-12-30', 2], [5, 30, '2026-12-27', 5], [15, 30, '2026-12-17', 15], [16, 30, hoje, 0], [60, 30, hoje, 0],
    [7, 7, '2026-12-25', 7], [8, 7, hoje, 0], // o ciclo de 7 dias já nasceria encerrado
  ]) assert.deepEqual(plano(periodoSugerido(terminou(ha, dias), hoje)), { inicio, dias, incluir }, `há ${ha} dias, ciclo de ${dias}`);
  assert.deepEqual(plano(periodoSugerido({ diasDoMes: 30, dataInicio: '2026-12-10T03:00:00.000Z', dataFim: '2026-12-28T15:00:00.000Z' }, hoje)), { inicio: '2026-12-29', dias: 30, incluir: 3 }); // encerrado antes do fim
  assert.deepEqual(plano(periodoSugerido({ diasDoMes: 15 }, hoje)), { inicio: hoje, dias: 15, incluir: 0 }); // sem data
  assert.deepEqual(plano(periodoSugerido({}, hoje)), { inicio: hoje, dias: 30, incluir: 0 });
});

test('atalhos do período: na edição o início fica, e só o fim muda', () => {
  const { periodoDoAtalho } = app();
  exige(periodoDoAtalho, 'periodoDoAtalho');
  const novo = (id, hoje) => Object.values(plano(periodoDoAtalho(id, hoje)));
  assert.deepEqual(novo('mes', '2026-12-10'), ['2026-12-10', '2026-12-31']);
  assert.deepEqual(novo('mes', '2027-02-10'), ['2027-02-10', '2027-02-28']);
  assert.deepEqual(novo('proximoMes', '2026-12-31'), ['2027-01-01', '2027-01-31']);
  assert.deepEqual(novo('proximoMes', '2027-01-31'), ['2027-02-01', '2027-02-28']);
  assert.deepEqual(novo('d30', '2026-12-31'), ['2026-12-31', '2027-01-29']);
  for (const [id, fim] of [['mes', '2026-12-31'], ['proximoMes', '2027-01-31'], ['d30', '2027-01-18'], ['d15', '2027-01-03'], ['d7', '2026-12-26']])
    assert.deepEqual(plano(periodoDoAtalho(id, '2026-12-31', '2026-12-20')), { inicio: '2026-12-20', fim }, id);
  // um ciclo que ainda não começou: o fim do mês é o do início dele
  assert.deepEqual(plano(periodoDoAtalho('mes', '2026-12-31', '2027-02-05')), { inicio: '2027-02-05', fim: '2027-02-28' });
});

test('quantos lançamentos ficam fora: a mesma condição dos totais, até depois das 21h', () => {
  const { quantosFicamFora } = app({ Date: dateFixa('2026-12-31T22:30:00-03:00') });
  exige(quantosFicamFora, 'quantosFicamFora');
  const transacoes = [
    { id: 'a', data: '2026-12-20T12:00:00-03:00' }, { id: 'b', data: '2026-12-24T23:50:00-03:00' }, { id: 'c', data: '2026-12-25T00:05:00-03:00' },
    { id: 'd', data: '2026-12-31T22:10:00-03:00' }, { id: 'futuro', data: '2027-01-02T12:00:00-03:00' }];
  const state = { transacoes, dataInicio: '2026-12-20T03:00:00.000Z' };
  assert.deepEqual(['2026-12-20', '2026-12-21', '2026-12-25', '2026-12-31', '2027-01-01'].map(d => quantosFicamFora(state, d)), [1, 2, 3, 4, 5]);
  assert.equal(quantosFicamFora({}, '2026-12-20'), 0);
  assert.equal(state.transacoes.length, 5);
});

test('fechamento: duração em dias, e encerrado antes do fim não ganha elogio de ciclo completo', () => {
  const { calcStats, duracaoDoCiclo, textosDoFechamento } = app({ Date: dateFixa('2026-12-31T22:30:00-03:00') });
  exige(duracaoDoCiclo, 'duracaoDoCiclo');
  const de = (dataInicio, diasDoMes) => plano(duracaoDoCiclo(calcStats({ dataInicio, diasDoMes, valorMensal: 100, transacoes: [] })));
  assert.deepEqual(de('2026-12-20T00:00:00-03:00', 30), { antesDoFim: true, texto: '12 de 30 dias' });
  assert.deepEqual(de('2026-12-02T00:00:00-03:00', 30), { antesDoFim: false, texto: '30 dias' }); // no último dia
  assert.deepEqual(de('2026-11-20T00:00:00-03:00', 30), { antesDoFim: false, texto: '30 dias' });
  assert.deepEqual(de('2026-12-31T00:00:00-03:00', 1), { antesDoFim: false, texto: '1 dia' });
  for (const v of [100, 0, -100]) {
    const t = textosDoFechamento(v, true);
    assert.equal(t.titulo, 'Se você encerrar hoje'); // o ciclo ainda está aberto: nada é dado como terminado
    assert.doesNotMatch(Object.values(t).join(' '), /ficou dentro do plano|terminou o ciclo|Sobraram|Faltaram|encerrado/);
    assert.equal(t.destino, textosDoFechamento(v).destino);
  }
  assert.doesNotMatch(SCRIPT, /economizados/);
  assert.doesNotMatch(SCRIPT, /\b30d\b|diasDoMes\}d/);
});

test('fechamento: quatro categorias e o resto numa linha somam o gasto total', () => {
  const { categoriasDoFechamento } = app();
  exige(categoriasDoFechamento, 'categoriasDoFechamento');
  const lista = [50, 40, 30, 20, 10, 5.5].map((total, i) => ({ id: `c${i}`, label: `C${i}`, total }));
  assert.deepEqual(plano(categoriasDoFechamento(lista)).map(c => [c.label, c.total]), [['C0', 50], ['C1', 40], ['C2', 30], ['C3', 20], ['Outras categorias', 15.5]]);
  assert.equal(categoriasDoFechamento(lista.slice(0, 4)).length, 4);
  assert.deepEqual(plano(categoriasDoFechamento(lista.slice(0, 5))).map(c => c.label), ['C0', 'C1', 'C2', 'C3', 'C4'], 'um resto de uma categoria só tem o nome dela');
  assert.equal(categoriasDoFechamento([]).length, 0);
  for (const quantas of [3, 5, 7]) assert.equal(plano(categoriasDoFechamento(lista, quantas)).reduce((n, c) => n + c.total, 0), lista.reduce((n, c) => n + c.total, 0), `com ${quantas} à vista a soma é a mesma`);
});

test('sem gasto nenhum: só depois da metade do ciclo o texto deixa de pedir mais dias', () => {
  const { semGastoNoCiclo } = app();
  exige(semGastoNoCiclo, 'semGastoNoCiclo');
  const s = (diaAtual, dias, totalGastos = 0) => semGastoNoCiclo({ totalGastos, diaAtual, diasRestantes: dias - diaAtual });
  assert.deepEqual([s(1, 30), s(15, 30), s(16, 30), s(16, 30, 1), s(4, 7), s(3, 7)], [false, false, true, false, true, false]);
  assert.ok(componente('TelaAnalise').includes(" : semGastoNoCiclo(stats) ? 'Nenhum gasto registrado neste ciclo.' : "));
});

test('configuração do ciclo: a cota uma vez, o botão responde sem valor e fica preso ao pé', () => {
  const tela = componente('TelaConfig');
  assert.equal((tela.match(/<NumeroGrande valor=\{valorDiario\} cor="inherit"/g) || []).length, 1); // é medida: não é verde
  assert.equal((tela.match(/<NumeroGrande/g) || []).length, 2); // o outro diz quantos dias, enquanto não há valor
  assert.doesNotMatch(tela, /Resumo do seu plano|>\s*Configuração\s*</);
  assert.doesNotMatch(tela, /aria-disabled/); // o toque leva ao campo: não está desligado
  assert.match(tela, /aria-describedby=\{semValor \? 'falta-o-valor' :/);
  assert.match(tela, /id="falta-o-valor"[^>]*>\s*Digite o valor do ciclo/);
  assert.ok(tela.includes("...(!baixo && { position: 'sticky', bottom: 0,"));
  assert.ok(tela.includes('{!anterior && !temSaldoAnterior && !initialConfig && ('));
  assert.ok(tela.indexOf("contar(ficamFora, 'lançamento fica', 'lançamentos ficam')") < tela.indexOf("'Salvar alterações'"));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('anterior={state.ciclosAnteriores?.at(-1)}'));
});

test('ciclo encerrado no painel: saldo do ciclo, nada sobre hoje e um botão só', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("{naoComecou ? 'O ciclo começa em' : encerrado ? 'Saldo do ciclo' : textosDoDia.titulo}"));
  assert.equal((painel.match(/onClick=\{onFechamento\}/g) || []).length, 1);
  assert.match(painel, /onClick=\{onFechamento\}[^\n]*>Ver resumo do ciclo<\/button>/);
  assert.ok(/\{!semDia && \(\s*<div[^>]*>\s*<UsoDoDiaBar /.test(painel) && painel.includes('{!semDia && (computador ? (\n'));
});

test('Histórico: os totais são os do ciclo, e o que ficou fora aparece marcado', () => {
  const tela = componente('TelaHistorico');
  for (const t of ['<NumeroGrande valor={-stats.totalGastos}', '<Dinheiro valor={stats.totalEntradas}', 'new Set(lancamentosDoCiclo(state))', 'fora: !doCiclo.has(t)', '>Fora do ciclo<']) assert.ok(tela.includes(t), t);
  assert.equal((tela.match(/\{?l\.fora && /g) || []).length >= 2, true, 'celular e computador');
  assert.match(tela, /\[emOrdem, doCiclo, /); // a lista pronta acompanha a marca
});

test('margem toda usada diz "usada", e o planejado com entradas tem outro nome', () => {
  const barra = componente('UsoDoDiaBar');
  assert.ok(barra.includes("[margemLivre, 'margem']") && barra.includes("[margemUsada, 'margem usada']"));
  assert.ok(componente('GraficoDoCiclo').includes("stats.totalEntradas > 0 ? 'Planejado + entradas' : 'Planejado'"));
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes("{stats.totalEntradas > 0 && ' (planejado + entradas)'}"));
});

// ── Auditoria, Task 14, revisão 1 ───────────────────────────────────────────
test('valor sugerido: só vem no campo quando não há saldo levado dentro dele', () => {
  const { valorSugerido } = app();
  exige(valorSugerido, 'valorSugerido');
  const c = (valorMensal, saldoFinal) => ({ valorMensal, saldoFinal });
  for (const [nome, lista, valor, oferta] of [
    ['nunca teve ciclo', undefined, 0, 0], ['nunca teve ciclo', [], 0, 0],
    ['um só', [c(1500, 950)], 1500, 0], ['um só, com dívida', [c(1500, -300)], 1500, 0],
    ['o de antes fechou em zero', [c(1500, 0), c(1500, 200)], 1500, 0], ['zero com resto de conta', [c(1500, 1e-12), c(1500, 200)], 1500, 0],
    ['saldo levado', [c(1500, 950), c(2450, 100)], 0, 2450], ['dívida levada', [c(1500, -300), c(1200, 100)], 0, 1200],
    ['total menor que o saldo, que uma edição explicaria', [c(1500, 950), c(900, 100)], 0, 900],
    ['saldo desconhecido', [c(1500, undefined), c(1500, 0)], 0, 1500], ['saldo nulo', [c(1500, null), c(1500, 0)], 0, 1500],
  ]) assert.deepEqual(plano(valorSugerido(lista)), { valor, oferta }, nome);
});

test('valor sugerido: cinco ciclos seguidos, levando o saldo, a dívida ou nada, não crescem sozinhos', () => {
  const { valorSugerido, estadoNovoCiclo, estadoIniciado } = app({ Date: dateFixa('2026-12-31T12:00:00-03:00') });
  exige(valorSugerido, 'valorSugerido');
  for (const [gasto, carregarSaldo] of [[550, true], [550, false], [1800, true], [1800, false]]) {
    const iniciar = (state, valor) => estadoIniciado(state, null, { valorMensal: valor + (state.saldoAnterior || 0), diasDoMes: 30, dataInicio: '2026-12-31' });
    let state = iniciar({}, 1500);
    for (let i = 1; i <= 5; i++) {
      state.transacoes = [{ id: 'g' + i, tipo: 'gasto', valor: gasto, data: '2026-12-31T10:00:00-03:00' }];
      state = estadoNovoCiclo(state, { carregarSaldo });
      const { valor, oferta } = valorSugerido(state.ciclosAnteriores);
      if (i === 1) assert.deepEqual([valor, oferta], [1500, 0]);
      else assert.deepEqual([valor, oferta], [0, state.ciclosAnteriores.at(-1).valorMensal]);
      state = iniciar(state, valor || 1500); // campo vazio: a pessoa digita o de sempre
    }
    if (!carregarSaldo) assert.deepEqual(plano(state.ciclosAnteriores.map(c => c.valorMensal)), [1500, 1500, 1500, 1500, 1500]);
  }
});

test('configuração: a oferta só preenche o campo, e os avisos do período', () => {
  const tela = componente('TelaConfig');
  assert.ok(tela.includes('do ciclo anterior (pode incluir saldo levado)'));
  assert.match(tela, /function usarOferta\(\) \{\s*haptic\('light'\);\s*setValor\(sugerido\.oferta\);\s*setInputText\([^;]*\);[^\n]*\n\s*\}/);
  assert.ok(tela.indexOf('usarOferta} style') < tela.indexOf('Toque no campo para digitar'));
  assert.ok(tela.indexOf('Este período já terminou. O ciclo vai aparecer como encerrado.') < tela.indexOf("'Salvar alterações'"));
  assert.ok(tela.includes('Boolean(initialConfig) && !fimAntesDoInicio && dataFim < hoje'));
  assert.ok(tela.includes("texto: 'O fim do ciclo está antes do início'"));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('sugerido={valorSugerido(state.ciclosAnteriores)}'));
});

test('"Começar hoje": hoje está dentro, e um ciclo anterior de 1 ou 2 dias não vira sugestão', () => {
  const { textoDosDiasFora, periodoSugerido } = app();
  exige(textoDosDiasFora, 'textoDosDiasFora');
  assert.deepEqual([2, 3, 5, 15].map(textoDosDiasFora), ['Ontem fica fora do ciclo', 'Os 2 dias antes de hoje ficam fora do ciclo', 'Os 4 dias antes de hoje ficam fora do ciclo', 'Os 14 dias antes de hoje ficam fora do ciclo']);
  for (const [diasDoMes, dias] of [[1, 30], [2, 30], [3, 3], [7, 7]]) assert.equal(periodoSugerido({ diasDoMes }, '2026-12-31').dias, dias);
  assert.deepEqual(plano(periodoSugerido({ diasDoMes: 1, dataInicio: '2026-12-26T03:00:00.000Z' }, '2026-12-31')), { inicio: '2026-12-27', dias: 30, incluir: 5 });
});

test('ciclo arquivado: conta só os gastos das datas dele', () => {
  const { gastosDoArquivado } = app();
  exige(gastosDoArquivado, 'gastosDoArquivado');
  const g = (data, tipo = 'gasto') => ({ tipo, data });
  const transacoes = [g('2026-12-09T23:50:00-03:00'), g('2026-12-10T00:05:00-03:00'), g('2026-12-20T12:00:00-03:00', 'extra'), g('2026-12-28T22:30:00-03:00'), g('2026-12-29T12:00:00-03:00')];
  const dataInicio = '2026-12-10T03:00:00.000Z';
  assert.equal(gastosDoArquivado({ transacoes, dataInicio, dataFim: '2026-12-29T01:40:00.000Z' }), 2); // 22:40 do dia 28 em Brasília
  assert.equal(gastosDoArquivado({ transacoes, dataInicio }), 4);
  assert.equal(gastosDoArquivado({ transacoes, dataInicio, dataFim: dataInicio }), 4);
  assert.equal(gastosDoArquivado({}), 0);
});

test('ciclo encerrado em zero: sem sobra e sem falta não é "Apertado"', () => {
  const { getStatusDiario } = app();
  const de = disponivelHoje => { const { pill, nivel } = getStatusDiario({ cicloEncerrado: true, diasRestantes: 0, diaAtual: 30, valorDiarioBase: 50, disponivelHoje }, { ratioMargem: disponivelHoje / 50 }); return [pill, nivel]; };
  for (const zero of [0, -0]) assert.deepEqual(de(zero), ['No plano', 'azul']);
  assert.deepEqual(de(0.01), ['Apertado', 'amarelo']); // com sobra, como sempre
  assert.equal(de(-0.01)[1], 'vermelho');
});

test('ciclo encerrado e sem gasto: nenhum texto promete o que não acontece', () => {
  const { getStatusDiario, fimDoCiclo } = app();
  const enc = { cicloEncerrado: true, diasRestantes: 0, diaAtual: 30, valorDiarioBase: 50 };
  assert.doesNotMatch(getStatusDiario({ ...enc, disponivelHoje: -300 }).frase, /do zero/);
  for (const projecaoDiff of [0, 10]) assert.equal(fimDoCiclo({ ...enc, projecaoDiff }).frase, 'Você terminou o ciclo dentro do plano.');
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes("semGastoNoCiclo(stats) ? 'Nenhum gasto registrado neste ciclo.'"));
  assert.ok(componente('TelaAnalise').includes("semGastoNoCiclo(stats) ? 'A previsão aparece a partir do terceiro dia com gastos.'"));
  assert.doesNotMatch(componente('UsoDoDiaBar'), /'folga acumulada'/);
});

// ── Visual novo, Task 15: lançar e editar ───────────────────────────────────
test('valor digitado nunca guarda fração de centavo', () => {
  const { parseValorBR } = app();
  for (const [texto, valor] of [['2769,001500', 2769], ['12,345', 12.35], ['0,004', 0], ['1500.999', 1501], ['10,1', 10.1], ['1.234,56', 1234.56]]) assert.equal(parseValorBR(texto), valor, texto);
});

test('valor do ciclo: entrar no campo seleciona o que já está lá', () => {
  const tela = componente('TelaConfig');
  assert.ok(tela.includes('React.useEffect(() => { if (isFocused) inputRef.current.select(); }, [isFocused]);'));
  assert.ok(tela.includes('onMouseDown={() => { entrouRef.current = !isFocused; }}')); // só o clique que entra; o seguinte põe o cursor
});

test('lançar no celular: o que foi e o dia ficam ao lado um do outro, sem pílula repetida', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(!tela.includes('Categoria escolhida'));
  for (const t of ["lerPreferencia(SK_LAST_INCOME_CAT) || 'outros_e'", 'curto={!emJanela}', 'minHeight: 60, padding: 0, borderRadius: T.rP', '}, 350);', 'clearTimeout(voltaRef.current)']) assert.ok(tela.includes(t), t);
  assert.doesNotMatch(tela, /Retroativo|'salario'/);
  const teclado = corpoDe('function MoneyInput(', 'function NativeDatePicker(');
  assert.ok(Number(teclado.match(/height: junto \? 44 : (\d+), borderRadius: T\.rP/)[1]) >= 44);
});

test('lançar: a cor e o sinal dizem se o dinheiro sai ou entra, e o leitor de tela ouve a palavra', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const nome of ['MoneyInput', 'CampoDeValor']) assert.match(tela, new RegExp(`<${nome} value=\\{valor\\} gasto=\\{isGasto\\}`), nome);
  const teclado = componente('MoneyInput'), campo = componente('CampoDeValor');
  for (const t of ['const valor = (gasto ? -cents : cents) / 100;', 'comMais', 'cor={cents > 0 ? corDoDinheiro(valor) : T.textSec}', "`${gasto ? 'Gasto' : 'Entrada'} de ${fmt(cents / 100)}`"]) assert.ok(teclado.includes(t), t);
  assert.ok(campo.includes('color: Number(raw) ? corDoDinheiro(gasto ? -1 : 1) : T.textSec') && campo.includes("{Number(raw) ? (gasto ? '−' : '+') : ''}R$"));
  // o campo entrega sempre o valor sem sinal: quem sabe se é gasto é o lançamento
  assert.ok(teclado.includes("onChangeRef.current(parseInt(raw || '0', 10) / 100)") && campo.includes('onChangeRef.current(Number(raw || 0) / 100)'));
});

test('avisoDeSucesso: abrir um lançamento só dispensa o aviso de que deu certo', () => {
  const { avisoDeSucesso } = app();
  exige(avisoDeSucesso, 'avisoDeSucesso');
  for (const [aviso, sai] of [[null, false], [{ message: '✅ Lançamento atualizado', sucesso: true }, true], [{ message: 'Cópia recuperada', sucesso: true }, true], [{ message: '✅ Lançamento atualizado' }, false], [{ message: '⚠️ Não foi possível salvar.' }, false],
    [{ message: 'Lançamento excluído', action: 'Desfazer' }, false], [{ message: '✅ Feito', action: 'Desfazer', sucesso: true }, false], [{ message: 'Sem internet.' }, false]]) assert.equal(avisoDeSucesso(aviso), sai, JSON.stringify(aviso));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('if (noFormulario && avisoDeSucesso(snackbar)) fecharAviso();'));
});

test('linhaDaVolta: a linha editada ou, se foi excluída, a vizinha', () => {
  const { linhaDaVolta } = app();
  exige(linhaDaVolta, 'linhaDaVolta');
  const volta = (id, naTela, existe) => linhaDaVolta({ id, ids: ['1', '2', '3'] }, x => naTela.includes(x), existe);
  assert.equal(volta('2', ['1', '2', '3'], true), '2');
  assert.equal(volta('2', ['1', '3'], false), '3');
  assert.equal(volta('3', ['1', '2'], false), '2');
  assert.equal(volta('2', ['1', '3'], true), null); // mudou de dia e saiu da lista: nada de pular para outro lançamento
  assert.equal(volta('2', [], false), null);
  assert.equal(volta('9', ['1'], false), '1'); // aberto de fora da lista
});

test('excluir dentro da edição: pergunta antes, grava uma vez, e recusado fica no formulário', () => {
  const vm = require('node:vm');
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const t of ['isEdit && onExcluir && !confirmExclusao', 'Excluir este lançamento?', 'autoFocus onClick={desistirDeExcluir}']) assert.ok(tela.includes(t), t);
  assert.equal(tela.split('onClick={onExcluir}').length - 1, 1, 'só o botão da pergunta exclui');
  const rodar = resposta => {
    const feito = { excluiu: [], tela: 'editar', item: { id: 'a' } };
    vm.runInNewContext(`${corpoDe('function handleExcluirNaEdicao(', 'function handleSalvarEdicao(')}\nhandleExcluirNaEdicao();`, {
      editandoItem: feito.item, editReturnTela: 'historico', handleExcluir: id => { feito.excluiu.push(id); return resposta; }, setEditandoItem: v => { feito.item = v; }, setTela: v => { feito.tela = v; } });
    return [feito.excluiu, feito.tela, feito.item];
  };
  assert.deepEqual(rodar(true), [['a'], 'historico', null]);
  for (const recusa of [undefined, false]) assert.deepEqual(rodar(recusa), [['a'], 'editar', { id: 'a' }]);
});

// ── Visual novo, Task 15: Histórico ─────────────────────────────────────────
test('busca do Histórico: sem acento, por categoria e pelo valor', () => {
  const { combinaComBusca } = app();
  exige(combinaComBusca, 'combinaComBusca');
  const farmacia = { descricao: 'Farmácia', categoria: 'Saúde', valor: 62 }, mercado = { descricao: 'Mercado', categoria: 'Alimentação', valor: 1234.5 }, lanche = { descricao: '', categoria: 'Alimentação', valor: 12.7 };
  for (const [item, busca, acha] of [
    [farmacia, 'farmacia', true], [farmacia, 'FARMÁ', true], [farmacia, 'saude', true], [farmacia, '  farmácia ', true], [farmacia, 'mercado', false], [farmacia, '', true],
    [mercado, 'alimentacao', true], [lanche, 'alimentaçao', true],
    [farmacia, '62', true], [farmacia, '62,00', true], [farmacia, 'R$ 62', true], [farmacia, '-62,0', true], [farmacia, '2', false], [farmacia, '62,5', false],
    [mercado, '1.234,50', true], [mercado, '1234,5', true], [mercado, '1.234', true], [mercado, '234', false],
    [lanche, '12.7', true], [lanche, '12,70', true], [lanche, '12.8', false], [farmacia, 'R$', false], [farmacia, ',', false],
  ]) assert.equal(combinaComBusca(item, busca), acha, `${item.descricao || 'lanche'} / "${busca}"`);
  assert.equal(combinaComBusca({ descricao: undefined, categoria: undefined, valor: 5 }, 'x'), false);
});

test('soma do que aparece: gastos e entradas separados, sem erro de centavo', () => {
  const { somaDaLista, textoDaSoma } = app();
  exige(somaDaLista, 'somaDaLista');
  const g = (valor, tipo = 'gasto') => ({ tipo, valor });
  const texto = lista => textoDaSoma(somaDaLista(lista)).replace(/\s/g, ' ');
  assert.deepEqual(plano(somaDaLista([g(0.1), g(0.2), g(60, 'extra')])), { quantos: 3, gastos: 0.3, entradas: 60 });
  assert.equal(texto([g(36), g(62), g(14.5)]), '3 lançamentos · R$ 112,50');
  assert.equal(texto([g(60, 'extra')]), '1 lançamento · R$ 60,00');
  assert.equal(texto([g(40), g(60, 'extra')]), '2 lançamentos · R$ 40,00 em gastos · R$ 60,00 em entradas');
  assert.equal(texto([]), '0 lançamentos · R$ 0,00');
});

test('Histórico: a soma segue a busca, cada dia tem o total dele, e o período do ciclo está à vista', () => {
  const tela = corpoDe('function TelaHistorico(', 'function TelaAnalise(');
  for (const t of ['textoDaSoma(somaDaLista(emOrdem))', 'somaDaLista(items)', 'stats.totalGastos', 'combinaComBusca(', 'textoDoDiaDoCiclo(stats, state.diasDoMes)', 'React.useDeferredValue(busca)', 'React.useMemo(() => computador ? tabela() : listaPorDia()', 'memoria.current = { busca, filtroTipo }']) assert.ok(tela.includes(t), t);
  assert.equal((tela.match(/\{soma\}\{emOrdem\.length/g) || []).length, 2, 'celular e computador');
  assert.ok(componente('TelaAnalise').includes('textoDoDiaDoCiclo(stats, state.diasDoMes)'));
});

// ── Visual novo, Task 15: painel e gráficos ─────────────────────────────────
test('Esta semana: dia fora do ciclo fica vazio, e cada dia sabe se passou, é hoje ou falta', () => {
  const g = (dia, valor, tipo = 'gasto') => ({ tipo, valor, data: `2026-12-${dia}T18:00:00-03:00` });
  const casos = [ // [hoje, início, dias, lançamentos, situações de segunda a domingo, gastos]
    ['2026-12-31', '2026-12-20', 30, [g(27, 9), g(28, 0.1), g(28, 0.2), g(31, 40), g(30, 60, 'extra')], 'passou passou passou hoje falta falta falta', [0.3, 0, 0, 40, 0, 0, 0]],
    ['2026-12-31', '2026-12-30', 30, [g(28, 80), g(30, 25)], 'fora fora passou hoje falta falta falta', [0, 0, 25, 0, 0, 0, 0]], // o de antes do início não conta
    ['2026-12-31', '2026-12-31', 2, [], 'fora fora fora hoje falta fora fora', [0, 0, 0, 0, 0, 0, 0]],
    ['2026-12-31', '2026-12-01', 29, [g(28, 12), g(29, 30), g(30, 50)], 'passou passou fora fora fora fora fora', [12, 30, 0, 0, 0, 0, 0]], // encerrado no meio da semana
    ['2026-12-27', '2026-12-20', 30, [g(21, 5), g(27, 7)], 'passou passou passou passou passou passou hoje', [5, 0, 0, 0, 0, 0, 7]], // domingo
  ];
  for (const [hoje, inicio, diasDoMes, transacoes, situacoes, gastos] of casos) {
    const { semanaDoCiclo } = app({ Date: dateFixa(`${hoje}T21:30:00-03:00`) });
    exige(semanaDoCiclo, 'semanaDoCiclo');
    const semana = plano(semanaDoCiclo({ dataInicio: `${inicio}T00:00:00-03:00`, diasDoMes, transacoes }));
    assert.equal(semana.map(d => d.situacao).join(' '), situacoes, `${hoje}, início ${inicio}`);
    assert.deepEqual(semana.map(d => d.gasto), gastos, `${hoje}, início ${inicio}`);
  }
});

test('valor escrito sobre a barra só acima de 3x a cota, e sem "R$" quando não cabe', () => {
  const { valoresAcimaDaBarra } = app();
  exige(valoresAcimaDaBarra, 'valoresAcimaDaBarra');
  const v = (...a) => plano(valoresAcimaDaBarra(...a)).map(x => x.replace(/\s/g, ' '));
  assert.deepEqual(v([0, 150, 150.01, 320.4], 50, 60), ['', '', 'R$ 150', 'R$ 320']);
  assert.deepEqual(v([320, 1250], 50, 45), ['320', '1.250']);
  assert.deepEqual(v([320], 0, 60), ['']);
});

test('gráficos: sem barra para dia sem gasto ou que falta, legenda só com o que não está escrito, e a semana pelo teclado', () => {
  const semana = componente('WeeklyMiniChart'), porDia = componente('GraficoPorDia');
  for (const g of [semana, porDia]) {
    assert.ok(g.includes('gastos[i] > 0 ? Math.max(alturas[i], 4) : 0'));
    assert.doesNotMatch(g, /fantasma/);
    assert.ok(g.includes('2px dotted ${T.campo}'));
  }
  assert.ok(porDia.includes('<LegendaDoGrafico itens={legenda}'));
  assert.ok(porDia.includes("acima ? [['Acima da cota'"));
  // na semana, cada dia e a cota estão escritos no gráfico; o pedaço rosado e o chão pontilhado, só na legenda, e só quando existem
  assert.ok(semana.includes('{!vazia && legenda.length > 0 && <LegendaDoGrafico itens={legenda} />}'));
  assert.ok(semana.includes("gastos.some(passa) ? [['Acima da cota', { background: T.acento }]]") && semana.includes("dias.some(d => d.situacao === 'falta') ? [['Dias que faltam', { borderTop: `2px dotted ${T.campo}` }]]"));
  assert.ok(semana.includes('{rotuloCota}') && semana.includes("', acima da cota'") && semana.includes('de segunda a domingo'));
  for (const t of ['role="img"', 'type="range"', 'aria-label="Ver o gasto de cada dia da semana"', 'aria-valuetext={porExtenso(falado)}']) assert.ok(semana.includes(t), t);
  const { T } = app();
  assert.ok(contraste(T.campo, T.card) >= 3, 'linhas do gráfico');
});

test('o número do dia é branco no alto de cor, vinho com menos quando falta; o resultado da conta tem a cor do sinal', () => {
  assert.ok(componente('NumeroGrande').includes('cor = corDoSaldo(valor)'));
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.match(painel, /<NumeroGrande valor=\{margemAteHoje\}[^>]*cor="inherit"/);
  assert.match(painel, /<CabecalhoDaFolha [^>]*falta=/);
  assert.match(componente('CalculationBreakdownSheet'), /<NumeroGrande valor=\{total\} (?![^>]*\bcor=)/);
  assert.ok(componente('LinhasDaConta').includes('corDoSaldo(total)'));
});

test('painel: linha que abre para editar, data como no Histórico, ícone de calendário e "Conta" ativa', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('const linhaInteira = !computador || estreito;'));
  assert.equal((painel.match(/nome="lixo"/g) || []).length, 1, 'só ao lado do lápis, no computador');
  assert.ok(painel.indexOf('nome="lixo"') > painel.indexOf('nome="lapis"'));
  assert.ok(painel.includes("fmtDateLabel(t.data) + (temHoraReal(t.data) ? `, ${fmtTime(t.data)}` : '')"));
  assert.match(ler('src', 'dados', 'recursos.js'), /id: 'painel', rotulo: 'Hoje', icone: 'agenda'/);
  assert.ok(SCRIPT.includes('contaAberta={showMenu}'));
  assert.doesNotMatch(componente('Janela'), /width: 36, height: 4/); // a alça sugeria um arrastar que não existe
});

// ── Visual novo, Task 15: palavras ──────────────────────────────────────────
test('palavras da tela: margem, lançamento e cópia', () => {
  const visivel = SCRIPT.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, ''); // sem comentários
  for (const termo of [/transaç(ão|ões)/i, /\bmoviment(o|os|ação|ações)\b(?! (=|que))/, /retroativo/i, /déficit/i, /(?<![\w-])backup\?/i, /em JSON|arquivo JSON/, /folga (acumulada|dos)|(boa|pouca|como) folga/i, /['>"](Exportar|Importar|Restaurar)/]) {
    const achado = visivel.split('\n').filter(l => termo.test(l.replace(/const movimentos? =|\b(sem|tem)?[mM]ovimentos?\}/g, '')));
    assert.deepEqual(achado, [], String(termo));
  }
  assert.ok(SCRIPT.includes("'Com folga'"), 'o estado continua');
  assert.ok(SCRIPT.includes('Uso do dia'));
  const menu = corpoDe("{ label: 'Editar ciclo'", '].map((item, i)');
  assert.ok(menu.indexOf("label: 'Recomeçar do zero'") > menu.indexOf("label: 'Sair'"), 'por último, longe dos outros');
});

// ── Visual novo, Task 16: sobras da auditoria ───────────────────────────────
test('aviso de sucesso: a marca é dada por quem avisa, e vale também para as cópias', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.match(noApp, /function showSnackbar\(message, action, onAction, duration = [^,]+, sucesso = false, aoTerminar = null\)/);
  assert.ok(noApp.includes('setSnackbar({ message, action, onAction, sucesso });'));
  assert.ok(noApp.includes("showSnackbar('Cópia recuperada', null, null, 4000, true);"));
  assert.match(noApp, /showSnackbar\(textoDaCopiaGuardada\(daCasa\), null, null, [^\n]+ : 4000, true\);/);
});

test('editar: voltar com a pergunta de excluir aberta fecha só ela, e as duas perguntas não aparecem juntas', () => {
  const { saidaDoFormulario: s } = app();
  const inicial = { valor: 10, descricao: '', categoria: 'pets', data: '2026-12-30' }, atual = { ...inicial, valor: 12 };
  for (const agora of [inicial, atual]) assert.equal(s({ editando: true, inicial, atual: agora, excluindo: true }), 'desistirDeExcluir');
  assert.equal(s({ editando: true, inicial, atual, excluindo: true, salvo: true }), 'esperar');
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes("else if (destino === 'desistirDeExcluir') desistirDeExcluir();"));
  assert.match(tela, /function perguntarSeExclui\(\w+\) \{[^}]*setConfirmSaida\(false\);[^}]*setConfirmExclusao\(true\);/);
});

test('editar: um toque duplo em "Excluir lançamento" não chega ao "Excluir" da pergunta', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  const [, codigo] = tela.match(/onClickCapture=\{(e => \{[^\n]*\})\}/) || [];
  assert.ok(codigo);
  const passa = instante => { let parou = false; new Function('perguntouEm', 'e', `(${codigo})(e)`)({ current: 1000 }, { timeStamp: instante, stopPropagation() { parou = true; } }); return !parou; };
  assert.deepEqual([1000, 1200, 1499, 1500, 3000].map(passa), [false, false, false, true, true]);
  assert.match(tela, /width: 'fit-content', margin: '0 auto'/); // da largura do texto: a faixa inteira era alvo
});

test('nomes acessíveis: o da data começa pelo que está escrito, e o da linha do painel diz a categoria', () => {
  const data = componente('NativeDatePicker');
  assert.ok(data.includes('aria-label={`${escrito}. ${label}${curto ? `: ${fullDate}` : \'\'}`}'));
  assert.ok(data.includes('const escrito = curto ? emUmaPalavra : emLinha ? emUmaLinha : `${weekday}, ${fullDate}`;'));
  assert.match(corpoDe('function TelaPainel(', 'function TelaEntrada('), /aria-label=\{`Editar \$\{nome\}\$\{nome === categoria \? '' : `, \$\{categoria\}`\}, \$\{isGasto \? 'gasto' : 'entrada'\} de/);
});

test('trilho vazio das barras: visível sobre o cartão, e um tom só', () => {
  const { T } = app();
  assert.ok(contraste(T.trilhoDaBarra, T.card) > contraste(T.bgAlt, T.card) + 0.1);
  assert.ok(componente('TelaAnalise').includes('background: T.trilhoDaBarra'));
  assert.ok(componente('TelaPainel').includes('boxShadow: T.contornoDaBarra')); // no painel o vazio é branco com contorno
  for (const nome of ['UsoDoDiaBar', 'TelaPainel', 'TelaAnalise']) {
    assert.ok(!componente(nome).includes('background: T.bgAlt'), nome);
  }
});

test('Histórico no computador largo: a coluna da descrição segue o texto, e o resto vai para a categoria', () => {
  const { larguraDaDescricao } = app();
  exige(larguraDaDescricao, 'larguraDaDescricao');
  assert.deepEqual([['Pão'], ['x'.repeat(25)], ['x'.repeat(40)], []].map(larguraDaDescricao), [220, 268, 380, 220]);
});

// ── Visual novo, Task 16: movimento ─────────────────────────────────────────
const quadros = nome => { const m = ler('src', 'estilos.css').match(new RegExp(`@keyframes ${nome}\\s*\\{((?:[^{}]*\\{[^{}]*\\})*)`)); assert.ok(m, `@keyframes ${nome}`); return m[1]; };

test('movimento: só transform e opacidade, nas animações e nas transições das barras, da régua e da chave', () => {
  const css = ler('src', 'estilos.css');
  for (const [, nome] of css.matchAll(/@keyframes (\w+)/g)) for (const [, corpo] of quadros(nome).matchAll(/\{([^{}]*)\}/g)) {
    for (const regra of corpo.split(';').filter(r => r.trim())) assert.match(regra.trim(), /^(transform|opacity)\s*:/, `${nome}: ${regra}`);
  }
  for (const m of SCRIPT.matchAll(/transition: ['`]([^'`]*)['`]/g)) assert.doesNotMatch(m[1], /width|height|left|top|all/, m[0]);
  for (const sobra of ['shimmer', 'slideDown', 'screen-back', 'numPop', 'num-pop']) assert.ok(!css.includes(sobra) && !SCRIPT.includes(sobra), sobra);
});

test('barra de progresso: a parte cheia desliza dentro do trilho, sem mudar de tamanho', () => {
  const { parteDaBarra } = app();
  exige(parteDaBarra, 'parteDaBarra');
  assert.deepEqual([0, 0.25, 1].map(p => parteDaBarra(p).transform), ['translateX(-100%)', 'translateX(-75%)', 'translateX(0%)']);
  assert.ok(!('width' in parteDaBarra(0.5)));
  for (const nome of ['TelaPainel', 'TelaAnalise', 'CartaoDoPlanejado']) assert.ok(componente(nome).includes('parteDaBarra('), nome);
  for (const nome of ['WeeklyMiniChart', 'GraficoPorDia']) assert.ok(componente(nome).includes('<BarraDoDia '), nome);
});

test('o número do dia e o do lançamento não se mexem: no limite treme só a moldura', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.doesNotMatch(painel, /flashId|className=\{flash/);
  for (const nome of ['CampoDeValor', 'MoneyInput']) {
    assert.ok(componente(nome).includes('{noLimite && <TremorDaMoldura'), nome);
    assert.doesNotMatch(componente(nome), /shake/, nome);
  }
  assert.match(componente('TremorDaMoldura'), /<span aria-hidden="true" className="shake"[^>]*pointerEvents: 'none'/);
});

test('M1, brilho: camada própria e decorativa, que nunca mostra a borda, e para quando não é olhada', () => {
  const css = ler('src', 'estilos.css'), brilho = lerTela('TelaLogin.jsx').match(/function Brilho\([\s\S]*?\n\}/)?.[0];
  assert.ok(brilho);
  for (const t of ['aria-hidden="true"', "pointerEvents: 'none'", "overflow: 'hidden'", 'zIndex: -1', 'T.brilhoTopo', 'visibilitychange']) assert.ok(brilho.includes(t), t);
  assert.match(css, /\.brilho \{ animation: brilho 16s ease-in-out infinite alternate; \}/);
  assert.equal(quadros('brilho').replace(/\s+/g, ' ').trim(), 'from { transform: translateX(-6%); opacity: 0.75; } to { transform: translateX(6%); opacity: 1; }');
  // a luz passa `sobra` de cada lado; o passo é 6% da largura dela
  const sobra = Number(brilho.match(/inset: '0 -(\d+)%'/)[1]);
  assert.ok(sobra >= (100 + 2 * sobra) * 0.06, `sobra ${sobra}%`);
  assert.match(css, /:root:has\(dialog\[open\]\) \.brilho \{ animation-play-state: paused; \}/);
  // ninguém mais pinta o brilho no fundo, parado
  for (const fonte of FONTES()) assert.doesNotMatch(fonte, /\$\{T\.brilhoTopo\}/);
  for (const nome of ['Moldura']) assert.ok(lerTela('TelaLogin.jsx').split(`export function ${nome}(`)[1].split('\nexport function')[0].includes('<Brilho T={T} />'), nome);
});

test('M2 a M4: param sozinhos em até 5 s, com o repouso igual ao desenho sem movimento', () => {
  const css = ler('src', 'estilos.css');
  const esperado = { 'anel-do-botao': ['anelDoBotao', 1.6, 3], 'anel-do-ponto': ['anelDoPonto', 1.6, 3], flutua: ['flutuar', 1.2, 4] };
  for (const [classe, [nome, s, n]] of Object.entries(esperado)) {
    const m = css.match(new RegExp(`\\.${classe} \\{ animation: ${nome} ([\\d.]+)s [a-z-]+ (\\d+)( alternate)?; \\}`));
    assert.ok(m, classe);
    assert.deepEqual([Number(m[1]), Number(m[2])], [s, n], classe);
    assert.ok(m[1] * m[2] <= 5, classe);
  }
  assert.match(quadros('anelDoBotao'), /from \{ transform: scale\(1\); opacity: 0\.35; \}\s*to \{ transform: scale\(1\.06\); opacity: 0; \}/);
  assert.match(quadros('anelDoPonto'), /from \{ transform: scale\(1\); opacity: 0\.35; \}\s*to \{ transform: scale\(2\.2\); opacity: 0; \}/);
  assert.match(quadros('flutuar'), /to \{ transform: translateY\(-4px\); \}/);
  assert.match(css, /\.anel \{ opacity: 0; \}/); // parado, o anel não existe; `flutua` termina onde começou (número par de trechos)
});

test('animação que termina toca uma vez por abertura do app, e não de novo a cada desenho ou volta à aba', () => {
  const vm = require('node:vm');
  const codigo = corpoDe('const JA_TOCARAM', '// fim de useUmaVez');
  const ctx = vm.createContext({ React: { useState: f => [f()], useEffect: f => f() } });
  vm.runInContext(codigo + '\nglobalThis.uma = useUmaVez;', ctx);
  assert.deepEqual([ctx.uma('a'), ctx.uma('a'), ctx.uma('b'), ctx.uma('b')], [true, false, true, false]);
  for (const nome of ['AnelDoBotao', 'GraficoDoCiclo', 'Flutua']) assert.ok(componente(nome).includes('useUmaVez('), nome);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('{state.transacoes.length === 0 && <AnelDoBotao '));
  assert.match(componente('AnelDoBotao'), /addEventListener\('pointerdown', parar/);
  assert.ok(componente('GraficoDoCiclo').includes('{!encerrado && <circle className={`anel'));
  // comemora só o ciclo completo e positivo; o texto fica parado
  assert.match(componente('TelaFechamentoCiclo'), /trofeu \? <Flutua [^>]*><span [^\n]*>🏆<\/span><\/Flutua> : /);
  assert.ok(componente('TelaFechamentoCiclo').includes('const trofeu = positivo && !antesDoFim;'));
  assert.ok(!componente('Trilho').includes('Anel') && !componente('Trilho').includes('Flutua'));
});

test('chave "Movimento": ligada de início, guardada no aparelho, e aparelho que recusa não quebra nada', () => {
  const vm = require('node:vm');
  const codigo = corpoDe('const SK_MOVIMENTO', '// fim da chave "Movimento"') ;
  const rodar = localStorage => { const raiz = { dataset: {} }; const ctx = vm.createContext({ localStorage, document: { documentElement: raiz }, lerPreferencia: k => { try { return localStorage.getItem(k); } catch { return null; } } });
    vm.runInContext(codigo + '\nglobalThis.f = { movimentoLigado, mudarMovimento, aplicarMovimento };', ctx); return { ...ctx.f, raiz }; };
  const guardado = {}; const bom = rodar({ getItem: k => guardado[k] ?? null, setItem: (k, v) => { guardado[k] = v; } });
  assert.equal(bom.movimentoLigado(), true);
  bom.mudarMovimento(false);
  assert.deepEqual([bom.movimentoLigado(), bom.raiz.dataset.movimento, guardado], [false, 'nao', { hd_movimento: 'nao' }]);
  bom.mudarMovimento(true);
  assert.deepEqual([bom.movimentoLigado(), bom.raiz.dataset.movimento], [true, 'sim']);
  const ruim = rodar({ getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } });
  assert.equal(ruim.movimentoLigado(), true);
  ruim.mudarMovimento(false);
  assert.equal(ruim.raiz.dataset.movimento, 'nao'); // vale até fechar o app
  // vale também no login, antes do App
  assert.ok(SCRIPT.indexOf('aplicarMovimento(movimentoLigado());') < SCRIPT.indexOf('ReactDOM.createRoot(') && SCRIPT.includes('\naplicarMovimento(movimentoLigado());'));
  const css = ler('src', 'estilos.css');
  assert.match(css, /:root\[data-movimento="nao"\] :is\(\.brilho, \.anel, \.flutua, \.assenta\) \{ animation: none; \}/);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ["label: 'Movimento'", "role: 'switch', 'aria-checked': item.ligada"]) assert.ok(noApp.includes(t), t);
  assert.ok(componente('DialogNotificacoes').includes('<DesenhoDaChave ligada={!!cfg.ativo} />') && noApp.includes('<DesenhoDaChave ligada={item.ligada} />'));
  assert.match(componente('DesenhoDaChave'), /transform: ligada \? 'translateX\(24px\)' : 'none'/);
});

test('boas-vindas: uma mensagem e um exemplo com números, no mesmo cartão do painel', () => {
  const tela = corpoDe('function ExemploDoDia(', 'const SK_NOTIF');
  for (const sobra of ['Clareza. Controle. Liberdade.', 'Acesso beta fechado', '>BETA<', 'Sem planilha']) assert.ok(!SCRIPT.includes(sobra), sobra);
  assert.equal(tela.match(/>Beta</g)?.length, 1);
  assert.equal(tela.match(/<h1/g).length, 1);
  assert.doesNotMatch(tela, /<h2|steps/);
  for (const t of ['titulo="Exemplo"', 'Disponível hoje', 'const valor = 1500, dias = 30, sobrouOntem = 20;', '<NumeroGrande valor={valor / dias + sobrouOntem}', '{fmt(sobrouOntem)}</strong> sobraram de ontem', '<UsoDoDiaBar base={valor / dias} accBufferStart={sobrouOntem} gastosHoje={0} />']) assert.ok(tela.includes(t), t);
  assert.ok(tela.includes('R$ 1.500 em 30 dias dão R$ 50 por dia.'));
  assert.equal(1500 / 30, 50);
});

test('editar ciclo no computador: janela sobre a tela de onde a pessoa saiu, com as saídas do lançamento', () => {
  const { aposVoltar, niveisAbertos } = app();
  for (const origem of ['painel', 'historico', 'analise']) assert.equal(aposVoltar({ tela: 'config', cicloEmTroca: true, telaDoCiclo: origem }).tela, origem);
  assert.deepEqual([niveisAbertos({ tela: 'config', cicloEmTroca: true, telaDoCiclo: 'historico' }), niveisAbertos({ tela: 'config', cicloEmTroca: true, telaDoCiclo: 'painel' })], [2, 1]);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  // primeiro ciclo e "Novo ciclo" (nada configurado) continuam na tela cheia
  for (const t of ['const editandoCiclo = telaMostrada === TELAS.config && state.configurado && Boolean(prevStateRef.current);',
    "const cicloEmJanela = editandoCiclo && fundo !== null;", 'const telaDoCiclo = state.configurado ? origemDoCiclo : TELAS.painel;',
    '{...(cicloEmJanela && { atrasDeJanela: true })}', '(voltarDoCicloRef.current || handleCancelarNovoMes)();', '{(noFormulario || editandoCiclo) && <React.Fragment key="lancamento">']) assert.ok(noApp.includes(t), t);
  assert.equal(noApp.match(/telaDoCiclo[,}]? ?/g).length > 2, true);
  for (const [de, ate] of [['function handleIniciar(', 'function handleEntrada('], ['function handleCancelarNovoMes(', 'function handleEditarCiclo(']]) assert.ok(corpoDe(de, ate).includes('setTela(telaDoCiclo);'), de);
  const tela = corpoDe('function TelaConfig(', 'function SpendingGauge(');
  for (const t of ['<Janela titulo="Editar ciclo" onFechar={handleBack} largura={800} abaixo={pergunta}', 'useSegurarSaida(', 'voltarRef.current = initialConfig ? handleBack : null;']) assert.ok(tela.includes(t), t);
  // no celular, um formulário já preenchido não sobe o teclado por cima do período
  assert.ok(tela.includes("if (formato === 'celular' && initValor > 0) { tituloRef.current.focus(); return; }"));
});

test('Análise: o resultado no alto, e a coluna das categorias equilibrada pelas maiores compras', () => {
  const tela = componente('TelaAnalise');
  assert.ok(tela.indexOf('const proximosDias =') < tela.indexOf('const comoTermina = ('));
  assert.ok(tela.includes('{comoTermina}{ritmo}{porDia}{porCategoria}')); // celular
  assert.ok(tela.includes('{comoTermina}{ritmo}{porCategoria}{porDia}')); // trilho
  assert.ok(tela.includes('const poucas = categorias.length < 5;') && tela.includes('const emPe = poucas && temDados;'));
  assert.ok(tela.includes('{porCategoria}{emPe && maioresCompras}') && tela.includes('{porDia}{!emPe && maioresCompras}'));
});

test('Hoje no computador largo: com poucos lançamentos uma dica completa a lista', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("const comDica = juntas && !encerrado && recentes.length < linhas - 1;"));
  assert.ok(painel.includes("(juntas || antes) && { flex: '1 0 auto', maxHeight: 100 }"), 'as linhas repartem a sobra: a lista termina com as outras colunas');
  assert.ok(painel.includes('{comDica && (') && painel.includes('fica como margem para os próximos'));
});

// ── Visual novo, Task 18: sobras ────────────────────────────────────────────
test('texto colado ou ditado: lê o que só tem um sentido e não adivinha o resto', () => {
  const { valorDeTexto, valorColado } = app();
  exige(valorDeTexto, 'valorDeTexto');
  for (const [texto, valor] of [
    ['45', 45], ['1500', 1500], ['1 500', 1500], ['45,90', 45.9], ['1.500', 1500], ['1.234,56', 1234.56], ['R$ 45', 45], // como antes
    ['1,500.00', 1500], ['1,234.56', 1234.56], ['1,234,567', 1234567], ['1.234.567,89', 1234567.89], ['45.90', 45.9], ['1\u00a0500,50', 1500.5], ['0,07', 0.07], [',50', 0.5],
    ['R$ 45,90.', 45.9], ['+R$ 60,00', 60], ['45,90 reais', 45.9], ['45 reais', 45], ['45 reais e 90 centavos', 45.9], ['45 reais e 90', 45.9], ['1.500 reais e 5 centavos', 1500.05], ['90 centavos', 0.9],
    ['45 e 90', 0], ['45 90', 0], ['1,500', 0], ['45,90 e 12', 0], ['3x 45,90', 0], ['1.50.0', 0], ['1500,000.00', 0], ['31/12/2026', 0], ['31.12.2026', 0], ['2 mil', 0], ['1,5 mil', 0], ['2k', 0], ['10%', 0], ['120 centavos', 0], ['abc', 0], ['', 0], ['-', 0], ['0', 0],
    // ditado com números por extenso: o algarismo que sobra não é o valor
    ['mil e 500', 0], ['dois mil e 500', 0], ['dois mil 500', 0], ['quarenta e cinco reais e 90 centavos', 0], ['Total: R$ 45,90', 0], ['mercado 45,90', 0],
    ['-45', 0], ['- R$ 45,00', 0], ['0,045', 0], ['0.500', 0], ['1500,045', 0], ['1.234,567', 0],
  ]) assert.equal(valorDeTexto(texto), valor, JSON.stringify(texto));
  assert.deepEqual(plano(valorColado('1,500.00', '7')), { raw: '150000', limite: false });
  for (const texto of ['45 e 90', '1,500']) assert.deepEqual(plano(valorColado(texto, '7')), { raw: '7', limite: false }, texto);
  // o valor do ciclo segue a mesma regra, e sem um valor certo o campo fica como estava
  const tela = componente('TelaConfig');
  assert.ok(tela.includes('if (entrouDeUmaVez(e.nativeEvent)) return porDeUmaVez(e.target.value);'));
  assert.match(tela, /function porDeUmaVez\(texto\) \{[^\n]*\n\s*const lido = valorDeTexto\(texto\);\s*if \(!lido\) return;/);
});

test('"Editar ciclo" no celular, aberto do Histórico: a busca, o filtro e a rolagem continuam na volta', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes('[telaMostrada, noFormulario && editReturnTela, editandoCiclo && telaDoCiclo].includes(TELAS.historico)'));
  assert.ok(noApp.includes('if (prevStateRef.current) voltaDoCicloRef.current = { tela: abaAtual, rolagem: scrollRef.current.scrollTop };')); // só se a edição abriu mesmo
  assert.ok(noApp.includes('const volta = voltaDaEdicaoRef.current ?? voltaDoCicloRef.current ?? voltaDaCasaRef.current;'));
  assert.ok(noApp.includes('if (!editandoCiclo) voltaDoCicloRef.current = null;')); // não vale para a próxima troca de aba
});

test('Análise encerrada: a mesma ordem de cartões, e nenhuma frase repetida', () => {
  const tela = componente('TelaAnalise');
  assert.ok(!/encerrado \? <>/.test(tela));
  assert.equal(tela.split('registrado neste ciclo').length - 1, 1);
});

// ── Visual novo, Task 18: telas em duas partes ──────────────────────────────
test('configuração do ciclo em duas partes: de um lado o que se preenche, do outro o resultado, com tudo o que a tela já dizia', () => {
  const tela = componente('TelaConfig');
  const [, direita, esquerda] = tela.match(/if \(duas\) return \([\s\S]*?painel=\{<>([\s\S]*?)<\/>\}>([\s\S]*?)<\/EmDuasPartes>/) || [];
  assert.ok(direita);
  // o que se preenche vem antes, também para o Tab e o leitor de tela
  const partes = lerTela('TelaLogin.jsx').split('function EmDuasPartes(')[1];
  assert.ok(partes.indexOf('{children}') < partes.indexOf('{painel}'));
  const emOrdem = (trecho, partes) => { let de = -1; for (const p of partes) { const i = trecho.indexOf(p, de + 1); assert.ok(i > de, p); de = i; } };
  emOrdem(esquerda, ['<TituloNoPapel ', '{avisoDoSaldo}', '{cartaoDoValor}', '{cartaoDoPeriodo}']);
  emOrdem(direita, ['{resultado}', '{avisoDaDivida}', 'O fim do ciclo está antes do início', 'onClick={confirmar}']);
  assert.ok(tela.includes('const temResultado = !dividaMaiorQueValor && !fimAntesDoInicio;') && tela.includes('titulo={doPeriodoAoFim}'), 'sem período certo não há cota; com ele, as datas vêm no cabeçalho');
  // editar é na janela, com a pergunta antes de descartar e os lançamentos que ficam de fora
  assert.ok(tela.includes('const duas = !emJanela && !initialConfig && emDuasPartes(largura);'));
  const { emDuasPartes, larguraDoConteudo } = app();
  assert.deepEqual([390, 768, 1023, 1024, 1366, 1920].map(l => emDuasPartes(l)), [false, false, false, true, true, true]);
  assert.deepEqual([larguraDoConteudo('largo', 'config', 1366), larguraDoConteudo('trilho', 'config', 1000), larguraDoConteudo('largo', 'gasto', 1920)], [null, 560, 560]);
});

test('Hoje no computador largo: a tela inteira, com mais linhas e gráficos mais altos onde há altura', () => {
  const { linhasDoPainel, larguraDaGrade, calcStats, pontosDoAcumulado, desenhoDoCiclo } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  exige(linhasDoPainel, 'linhasDoPainel');
  assert.deepEqual([600, 768, 864, 900, 1080, 1440].map(a => linhasDoPainel(a)), [9, 9, 11, 11, 14, 20]);
  assert.deepEqual([1366, 1440, 1920, 2560].map(l => larguraDaGrade(l)), [1197, 1271, 1751, 1768]); // 36 de cada lado, até o teto
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('minHeight: `min(100dvh - ${TOPO_DO_PAINEL + PE_DO_PAINEL}px, ${tetoDoPainel}px)`')); // mínimo, nunca altura fixa: o que não cabe rola
  assert.equal(painel.match(/cresce=\{juntas\}/g).length, 2);
  // a linha da conta tem teto: 72, ou 96 numa janela alta, onde vem explicada
  assert.ok(componente('LinhasDaConta').includes("flex: '1 0 auto', maxHeight: folgada }") && painel.includes('const altoDaLinha = !alta ? 72 : linhasDaConta < 3 ? 120 : 96;'));
  assert.ok(painel.includes('explicada={alta && juntas && ') && painel.includes('...(juntas && (alta || !curta) && { minHeight:'), 'com qualquer quantidade, as colunas terminam juntas');
  // o fundo não é pintado a cada quadro: no computador rola com as abas, sob a letra (que assim fica nítida); no celular, numa camada parada
  const casca = corpoDe('function App(', 'function TrazerDados('), main = casca.match(/<main ref=\{scrollRef\}[^\n]*/)[0];
  assert.ok(main.includes("className={comTrilho ? 'fundo-que-rola' : undefined}") && main.includes("layout.formato === 'celular' ? { willChange: 'scroll-position' } : { background: "));
  assert.match(casca, /layout\.formato === 'celular' && <div aria-hidden="true" style=\{\{ position: 'absolute', inset: 0, zIndex: -1, [^\n]*background: fundoDaTela \}\} \/>\}\s*<main /);
  assert.match(ler('src', 'estilos.css'), /\.fundo-que-rola \{ background-attachment: local !important; \}/);
  // com altura própria, o gráfico do ciclo guarda as margens em px e não deixa nada fora do desenho
  const state = { valorMensal: 1500, diasDoMes: 30, dataInicio: '2026-12-19T12:00:00-03:00', transacoes: [{ id: 'a', tipo: 'gasto', valor: 720, data: '2026-12-29T10:00:00-03:00' }] };
  const stats = calcStats(state), pontos = pontosDoAcumulado(state, stats);
  for (const [largura, altura] of [[380, 168], [456, 300], [800, 168], [800, 360]]) {
    const d = plano(desenhoDoCiclo(pontos, stats, largura, altura));
    const px = v => Math.round(v / d.u);
    assert.deepEqual([px(d.alto), px(d.topo), px(d.alto - d.chao)], [altura, 18, 26], `${largura}x${altura}`);
    for (const [, y] of [...d.real, ...d.planejada, ...d.projetada]) assert.ok(y >= d.topo - 0.01 && y <= d.chao + 0.01, `${largura}x${altura} ${y}`);
    for (const r of [...d.rotulos, ...d.eixo]) assert.ok(r.y <= d.alto && r.x >= 6 && r.x + r.w <= 450.01, `${largura}x${altura} ${r.id}`);
  }
});

test('Histórico e Análise no computador largo: a tabela ganha a altura, as colunas se dividem e o gráfico não estica', () => {
  const { descricaoNaTabelaLarga, larguraDaDescricao } = app();
  exige(descricaoNaTabelaLarga, 'descricaoNaTabelaLarga');
  assert.equal(descricaoNaTabelaLarga(['Pão'], 1356), 434);
  assert.ok(descricaoNaTabelaLarga(['Pão'], 1356) > larguraDaDescricao(['Pão']));
  for (const livre of [948, 1100, 1356]) for (const nome of ['Pão', 'x'.repeat(60)]) assert.ok(livre - 472 - descricaoNaTabelaLarga([nome], livre) >= 150, `${livre}: a categoria tem lugar`);
  const historico = corpoDe('function TelaHistorico(', 'function TelaAnalise(');
  assert.ok(historico.includes("aoLado ? { display: 'grid', gridTemplateColumns: '340px minmax(0, 1fr)'"));
  assert.ok(historico.includes('larguraDaGrade(largura) >= 1190') && app().larguraDaGrade(1366) >= 1190, 'num notebook de 1366 a tabela já fica ao lado');
  assert.ok(historico.includes('hojeKey, larguraDaColuna]'), 'a tabela acompanha a largura da janela');
  const analise = corpoDe('function TelaAnalise(', 'function DialogReiniciar(');
  assert.ok(analise.includes('minHeight: `min(100dvh - ${TOPO_DO_PAINEL + PE_DO_PAINEL}px, ${cresceAte}px)`'), 'mínima, e só até onde as linhas enchem');
  assert.equal((analise.match(/ref=\{graficoRef\}/g) || []).length, 2); // um por arranjo, nunca os dois na tela
});

test('revisão da Task 18: resultado sem valor, aviso anunciado, altura do gráfico e uma rolagem só', () => {
  const config = componente('TelaConfig');
  assert.ok(config.includes('const previa = temResultado && valor > 0 && (') && config.includes('A sua cota diária aparece aqui'), 'sem valor, nenhum "R$ 0,00" em destaque');
  assert.match(config, /<div role="status">\s*\{fimAntesDoInicio && \(/, 'a região existe antes do aviso');
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes('!editandoCiclo && emDuasPartes(layout.largura) && { topo: 16, naDireita: true }'));
  const analise = componente('TelaAnalise');
  assert.ok(analise.includes('}, [catExpandida, largura, altura]);'), 'a altura acompanha a janela');
  const historico = corpoDe('function TelaHistorico(', 'function TelaAnalise(');
  assert.ok(!historico.includes('overflowY'), 'os ciclos anteriores rolam com a página');
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(!painel.includes('space-between\' }), ...(encerrado'), 'o cartão do dia não espalha os blocos');
});

// ── Visual novo, Task 17: grupos e planejado por categoria ──────────────────
const PLANO_DE_TESTE = { planejadoCategorias: { comer_fora: 150, lazer: 80.5 }, gruposCategorias: { pets: 'desejos' } };

test('sanitizeState limpa o planejado e os grupos, mantém categoria desconhecida e não inventa o campo que falta', () => {
  const { sanitizeState } = app();
  const s = plano(sanitizeState({ ...estadoCom(100), planejadoCategorias: { lazer: 19.999, saude: '30', antiga: 5, a: 0, b: -1, c: 'x', d: null, e: 1e12 }, gruposCategorias: { pets: 'desejos', antiga: 'essencial', lazer: 'futuro' } }));
  assert.deepEqual([s.planejadoCategorias, s.gruposCategorias], [{ lazer: 20, saude: 30, antiga: 5 }, { pets: 'desejos', antiga: 'essencial' }]);
  for (const ruim of [null, [], 'x', 3]) assert.ok(!('planejadoCategorias' in sanitizeState({ ...estadoCom(100), planejadoCategorias: ruim })));
  assert.ok(!('planejadoCategorias' in sanitizeState(estadoCom(100))) && !('gruposCategorias' in sanitizeState(estadoCom(100))));
});

test('o planejado e os grupos seguem no novo ciclo, na edição, no cancelamento e na cópia recuperada', () => {
  const { estadoNovoCiclo, estadoIniciado, estadoAoCancelar, estadoRestaurado } = app();
  const so = e => ({ planejadoCategorias: e.planejadoCategorias, gruposCategorias: e.gruposCategorias });
  const atual = { ...cicloAtual(), ...PLANO_DE_TESTE };
  const encerrado = estadoNovoCiclo(atual, { carregarSaldo: true });
  assert.deepEqual(plano(so(encerrado)), PLANO_DE_TESTE);
  assert.ok(!('planejadoCategorias' in encerrado.ciclosAnteriores[1]));
  assert.deepEqual(plano(so(estadoIniciado(encerrado, null, CONFIG))), PLANO_DE_TESTE);
  assert.deepEqual(plano(so(estadoIniciado(atual, atual, CONFIG))), PLANO_DE_TESTE);
  assert.deepEqual(plano(so(estadoAoCancelar(encerrado, atual))), PLANO_DE_TESTE);
  // a cópia manda no que ela tem, mesmo vazio; de antes do planejado, fica o atual
  assert.deepEqual(plano(so(estadoRestaurado(cicloAtual(), null, atual))), PLANO_DE_TESTE);
  assert.deepEqual(plano(so(estadoRestaurado({ ...cicloAtual(), planejadoCategorias: {}, gruposCategorias: {} }, null, atual))), { planejadoCategorias: {}, gruposCategorias: {} });
  // "Recomeçar do zero" apaga também na conta, e por isso diz que está vazio
  assert.match(corpoDe('function handleRecomecarDoZero(', 'const renderTela'), /planejadoCategorias: \{\}, gruposCategorias: \{\}/);
});

test('planejado e grupos não mudam nenhum número do ciclo, em estados sorteados', () => {
  const { calcStats, projecaoMargem, getStatusDiario, pontosDoAcumulado, estadoNovoCiclo, contaDoDia, textosDoFechamento } = app({ Date: dateFixa('2026-12-20T12:00:00-03:00') });
  let semente = 7;
  const sortear = n => (semente = (semente * 48271) % 2147483647) % n;
  const cats = ['alimentacao', 'comer_fora', 'lazer', 'assinaturas', 'outros', 'antiga', undefined];
  for (let vez = 0; vez < 200; vez++) {
    const state = {
      configurado: true, valorMensal: sortear(500000) / 100, diasDoMes: 1 + sortear(45), dataInicio: `2026-12-${String(1 + sortear(25)).padStart(2, '0')}T03:00:00.000Z`,
      transacoes: Array.from({ length: sortear(30) }, (_, i) => ({ id: 't' + i, tipo: sortear(5) ? 'gasto' : 'extra', valor: (1 + sortear(30000)) / 100, categoria: cats[sortear(cats.length)], descricao: '', data: `2026-12-${String(1 + sortear(28)).padStart(2, '0')}T15:00:00.000Z` })),
      ciclosAnteriores: [],
    };
    const com = { ...state, planejadoCategorias: Object.fromEntries(cats.filter(Boolean).filter(() => sortear(2)).map(c => [c, (1 + sortear(90000)) / 100])), gruposCategorias: { pets: 'desejos', alimentacao: 'desejos' } };
    const numeros = s => {
      const stats = calcStats(s);
      return plano([stats, contaDoDia(stats), projecaoMargem(stats, 7), pontosDoAcumulado(s, stats), getStatusDiario(stats, { gastosHoje: stats.gastosHoje, ratioMargem: 1 }), textosDoFechamento(stats.saldoTotalRestante), estadoNovoCiclo(s, { carregarSaldo: true }).saldoAnterior]);
    };
    assert.deepEqual(numeros(com), numeros(state));
  }
});

test('categorias: as duas novas, "Outros" por último e pelo id, e o grupo de início de cada uma', () => {
  const { CATS, getCat, grupoDaCategoria } = app();
  assert.deepEqual(plano(CATS.map(c => [c.id, c.grupo])), [
    ['alimentacao', 'essencial'], ['comer_fora', 'desejos'], ['transporte', 'essencial'], ['moradia', 'essencial'], ['saude', 'essencial'], ['lazer', 'desejos'],
    ['educacao', 'essencial'], ['vestuario', 'desejos'], ['pets', 'essencial'], ['assinaturas', 'desejos'], ['outros', null],
  ]);
  assert.deepEqual([getCat('antiga').id, getCat(undefined).id, getCat('comer_fora').emoji], ['outros', 'outros', '🍽️']);
  assert.deepEqual(['pets', 'lazer', 'outros', 'antiga'].map(id => grupoDaCategoria(id, { pets: 'desejos', outros: 'desejos', antiga: 'essencial' })), ['desejos', 'desejos', null, null]);
});

test('categorias da Casa: 18 na lista, sete primeiro, as 11 de sempre iguais e o grupo de início das novas', () => {
  const { CATS, CATS_DA_CASA, PRIMEIRAS_CATS, getCat, grupoDaCategoria } = app();
  assert.deepEqual(plano(CATS_DA_CASA.map(c => c.label)), [
    'Mercado', 'Comer fora', 'Transporte', 'Saúde', 'Luz', 'Lazer', 'Assinaturas', 'Aluguel', 'Água', 'Internet', 'Pets', 'Manutenção', 'Faxina',
    'Vestuário', 'Educação', 'Alimentação', 'Moradia', 'Outros',
  ]);
  assert.deepEqual(plano(PRIMEIRAS_CATS), plano(CATS_DA_CASA.slice(0, 7)));
  assert.equal(new Set(CATS_DA_CASA.map(c => c.id)).size, 18);
  for (const c of CATS) assert.ok(CATS_DA_CASA.includes(c), `${c.id}: a mesma categoria nas duas listas`);
  const novas = CATS_DA_CASA.filter(c => !CATS.includes(c));
  assert.equal(new Set(CATS_DA_CASA.map(c => c.emoji)).size, 18, 'um desenho para cada');
  assert.deepEqual(plano(novas.map(c => c.id).sort()), ['agua', 'aluguel', 'faxina', 'internet', 'luz', 'manutencao', 'mercado']);
  for (const c of novas) assert.deepEqual([getCat(c.id).label, grupoDaCategoria(c.id), grupoDaCategoria(c.id, { [c.id]: 'desejos' })], [c.label, 'essencial', 'desejos']);
});

test('de quem costuma ser o gasto: a última escolha vence a sugestão e, na dúvida, é só da pessoa', () => {
  const { CATS_DA_CASA } = app();
  assert.ok(SCRIPT.includes("export { areaSugerida as areaDaCategoria } from './dados/regrasCasa.js';"), 'uma regra só');
  const { areaSugerida: areaDaCategoria } = require('../src/dados/regrasCasa.js');
  assert.deepEqual(plano(CATS_DA_CASA.filter(c => areaDaCategoria(c.id, {}) === 'casa').map(c => c.id).sort()),
    ['agua', 'aluguel', 'faxina', 'internet', 'luz', 'manutencao', 'mercado', 'moradia', 'pets']);
  assert.deepEqual([areaDaCategoria('comer_fora', {}), areaDaCategoria('comer_fora', { comer_fora: 'casa' }), areaDaCategoria('mercado', { mercado: 'meu' })], ['meu', 'casa', 'meu']);
  for (const id of ['antiga', undefined, 'constructor']) assert.equal(areaDaCategoria(id, {}), 'meu', String(id));
  assert.equal(areaDaCategoria('mercado', undefined), 'casa');
  assert.equal(areaDaCategoria('mercado', { mercado: 'outra coisa' }), 'casa'); // o que o aparelho guardou pode estar estragado
});

test('sem a Casa, as listas de categorias continuam só com as 11', () => {
  for (const nome of ['CATS_DA_CASA', 'PRIMEIRAS_CATS', 'areaDaCategoria']) assert.ok(!require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/main.jsx'), 'utf8').includes(nome), nome);
});

test('planejar: só o que a pessoa mudou entra no estado, e o que ela não vê continua', () => {
  const { planoDoEstado, totalDoPlano, mudancasDoPlano, aplicarPlano } = app();
  const state = { ...estadoCom(1500), planejadoCategorias: { comer_fora: 150, saude: 0.1 + 0.2, antiga: 40 }, gruposCategorias: { pets: 'desejos' } };
  const inicial = planoDoEstado(state);
  assert.equal(totalDoPlano(inicial), 150.3); // sem a categoria que o app não conhece
  assert.deepEqual(plano(mudancasDoPlano(inicial, { ...inicial, saude: { ...inicial.saude, valor: 0.3 } })), []);
  const novo = { ...inicial, comer_fora: { valor: 0, grupo: 'essencial' }, lazer: { valor: 80, grupo: 'desejos' }, pets: { valor: 0, grupo: 'essencial' } };
  assert.deepEqual(plano(mudancasDoPlano(inicial, novo)), ['comer_fora', 'lazer', 'pets']);
  // com a janela aberta, outro aparelho planejou a saúde e tirou um grupo
  const chegou = { ...state, planejadoCategorias: { comer_fora: 150, saude: 99, antiga: 40 }, gruposCategorias: {} };
  const r = plano(aplicarPlano(chegou, inicial, novo));
  assert.deepEqual([r.planejadoCategorias, r.gruposCategorias], [{ saude: 99, antiga: 40, lazer: 80 }, { comer_fora: 'essencial' }]);
  assert.deepEqual(plano(aplicarPlano(estadoCom(1), inicial, inicial)).planejadoCategorias, {});
  assert.deepEqual(state.planejadoCategorias.comer_fora, 150);
});

test('janela "Planejar": pergunta antes de perder o que mudou, grava antes de fechar e abre só com a conta conferida', () => {
  const { destinoDoVoltar } = app();
  assert.deepEqual(plano(destinoDoVoltar({ tela: 'analise', aberto: { planejar: true } })), { acao: 'fechar', alvo: 'planejar' });
  const janela = componente('JanelaPlanejar');
  for (const t of ['useSegurarSaida(mudou)', 'if (!mudou) onFechar();', '<PerguntaDeSaida', 'voltarRef.current = fechar', 'onFechar={fechar}', 'do ciclo</span>', 'Dá para salvar assim.']) assert.ok(janela.includes(t), t);
  assert.deepEqual(foraDaEscala(janela + componente('CampoDoPlanejado')), []);
  assert.doesNotMatch(janela, /T\.(green|red|yellow)/);
  const salvar = corpoDe('function handleSalvarPlano(', 'const aberto = {');
  assert.ok(salvar.indexOf('if (!persistir(') < salvar.indexOf('update(') && salvar.indexOf('update(') < salvar.indexOf('fecharPlanejar()'));
  assert.match(corpoDe('function abrirPlanejar(', 'function fecharPlanejar('), /if \(bloqueadoSemInternet\(\) \|\| contaNaoConferida\(\)\) return;/);
  // No menu: "Planejar" para quem usa só; com a Casa, os dois pelo nome, para ninguém achar que só existe o do Meu
  for (const t of ["{ label: comCasa && temCasa ? 'Planejar o meu' : 'Planejar', sub: comCasa && temCasa ? 'Quanto gastar em cada categoria, só nos seus gastos' : 'Quanto gastar em cada categoria'", "...(comCasa && temCasa ? [{ label: 'Planejar a Casa', sub: 'Quanto gastar em cada categoria da casa', icone: 'alvo', action: () => { setShowMenu(false); setShowPlanejarCasa(true); }", "titulo = 'Planejar por categoria'", 'O que você anota fica guardado nesta conta.']) assert.ok(SCRIPT.includes(t), t);
});

test('planejado por categoria: a conta em centavos e o texto, sem julgar', () => {
  const { contaDoPlanejado, textoDoPlanejado } = app();
  const texto = (g, p, fim) => textoDoPlanejado(contaDoPlanejado(g, p), fim).replace(/\u00a0/g, ' ');
  assert.equal(contaDoPlanejado(50, 0), null);
  assert.equal(contaDoPlanejado(50, undefined), null);
  assert.deepEqual([texto(112, 150), texto(162, 150), texto(0.1 + 0.2, 0.3), texto(112, 150, true), texto(162, 150, true), texto(0, 80)],
    ['ainda dá R$ 38,00', 'R$ 12,00 acima', 'planejado todo usado', 'sobraram R$ 38,00', 'R$ 12,00 acima', 'ainda dá R$ 80,00']);
});

test('gastos por grupo: somam o total, com o planejado sem gasto no fim e "Outros" à parte', () => {
  const { gastosPorGrupo } = app();
  const g = (categoria, valor, tipo = 'gasto') => ({ id: categoria + valor, tipo, valor, categoria, data: '2026-12-10T15:00:00.000Z' });
  const lista = [g('alimentacao', 20.1), g('comer_fora', 30.2), g('pets', 5), g('lazer', 50), g('antiga', 7), g('reembolso', 99, 'extra')];
  const r = plano(gastosPorGrupo(lista, { planejadoCategorias: { comer_fora: 150, moradia: 80, antiga: 10 }, gruposCategorias: { pets: 'desejos' } }));
  assert.deepEqual(r.map(x => [x.id, x.total, x.categorias.map(c => [c.id, c.total, c.planejado])]), [
    ['essencial', 20.1, [['alimentacao', 20.1, 0], ['moradia', 0, 80]]],
    ['desejos', 85.2, [['lazer', 50, 0], ['comer_fora', 30.2, 150], ['pets', 5, 0]]],
    [null, 7, [['outros', 7, 0]]],
  ]);
  assert.deepEqual(plano(gastosPorGrupo([], {})), []);
  assert.deepEqual(plano(gastosPorGrupo([g('lazer', 1)])).map(x => x.id), ['desejos']);
});

test('porcentagens dos grupos: somam sempre 100, pelo maior resto, e a parte mínima aparece', () => {
  const { porcentagensDosGrupos } = app();
  for (const [totais, esperado] of [
    [[40.5, 30.5, 29], ['41%', '30%', '29%']],
    [[33.33, 33.33, 33.34], ['33%', '33%', '34%']],
    [[1, 1, 1], ['34%', '33%', '33%']],
    [[12.5, 87.5], ['13%', '87%']],
    [[20.1, 85.2, 7], ['18%', '76%', '6%']],
    [[100], ['100%']],
    [[0, 50, 50], ['0%', '50%', '50%']],
    [[0.01, 9999, 1], ['<1%', '98%', '<1%']],
    [[0.3, 99.7], ['<1%', '99%']],
  ]) {
    const r = plano(porcentagensDosGrupos(totais));
    assert.deepEqual(r, esperado, totais.join('/'));
    assert.equal(r.reduce((s, t) => s + parseInt(t.replace('<', ''), 10), 0), 100, totais.join('/'));
  }
  const tela = componente('TelaAnalise');
  assert.ok(tela.includes('porcentagensDosGrupos('));
  assert.ok(!tela.includes('porcentagem(g.total'));
});

test('Análise: "Outros" não se confunde com Desejos, e a barra do planejado tem a marca do limite', () => {
  const tela = componente('TelaAnalise');
  assert.match(tela, /const semGrupo = \{ background: T\.card, boxShadow: T\.contornoDaBarra \}/);
  assert.equal(tela.split('...(doGrupo[g.id] ?? semGrupo)').length - 1, 2, 'a barra e o quadrado');
  assert.ok(tela.includes('data-limite'), 'a marca do planejado');
  assert.ok(tela.includes('...(conta && { background: T.trilhoDaBarra })'), 'a parte do gasto não tem trilho');
});

test('campo do planejado: acima de R$ 999.999,99 fica o que estava, na tela e na conta', () => {
  const { planejadoDigitado } = app();
  const r = t => plano(planejadoDigitado(t));
  assert.deepEqual([r('150'), r('999999,99'), r('R$ 1.234,5'), r('')], [{ texto: '150', valor: 150 }, { texto: '999999,99', valor: 999999.99 }, { texto: '1.234,5', valor: 1234.5 }, { texto: '', valor: 0 }]);
  for (const t of ['1000000', '9999999', '999999,999', '1.000.000,00']) assert.equal(planejadoDigitado(t), null, t);
  const campo = componente('CampoDoPlanejado');
  assert.ok(!campo.includes('Math.min('));
  assert.ok(campo.includes('lido > LIMITE_DO_PLANEJADO'), 'colar também');
});

test('lançar gasto: o planejado descreve o formulário, e o aviso falado não muda a cada algarismo', () => {
  const tela = componente('TelaEntrada');
  assert.equal(tela.split('aria-describedby={descricaoDoPlanejado}').length - 1, 4, 'categorias e botão, nos dois formatos');
  assert.ok(tela.includes('id="planejado-da-categoria"'));
  const aviso = tela.match(/<span role="status" style=\{SO_PARA_LEITOR\}>\{(.*?)\}<\/span>/);
  assert.ok(aviso, 'aviso para o leitor de tela');
  assert.equal(aviso[1], "planejado?.acima ? `${escolhida.label}: acima do planejado` : ''"); // sem o valor
});

test('"Planejar": abre na hora, confere a conta em seguida e mostra o que chegar', () => {
  const abrir = corpoDe('function abrirPlanejar(', 'function fecharPlanejar(');
  assert.ok(abrir.indexOf('setShowPlanejar(true)') > 0 && abrir.indexOf('setShowPlanejar(true)') < abrir.indexOf('if (sinc) sincronizar();'));
  assert.doesNotMatch(abrir, /await/);
  const janela = componente('JanelaPlanejar');
  assert.ok(janela.includes('const inicial = planoDoEstado(state);'), 'o que a pessoa não mexeu acompanha a conta');
});

test('cedo para comparar: até o quinto dia ou com menos de cinco gastos, só com o ciclo aberto', () => {
  const { cedoParaComparar } = app();
  const n = (q, tipo = 'gasto') => Array.from({ length: q }, () => ({ tipo }));
  const c = (lista, diaAtual, cicloEncerrado = false) => cedoParaComparar(lista, { diaAtual, cicloEncerrado });
  assert.deepEqual([c(n(9), 5), c(n(5), 6), c(n(4), 20), c([...n(4), ...n(3, 'extra')], 20), c(n(1), 30, true)], [true, false, true, true, false]);
});

test('Análise, "Para onde foi": grupos com nome escrito, planejado na família da marca e o botão "Planejar"', () => {
  const tela = componente('TelaAnalise');
  for (const t of ['gastosPorGrupo(doCiclo, state)', '<button onClick={onPlanejar} style={LINK_DE_CARTAO}>Planejar</button>', 'Ainda é cedo para comparar.', 'background: T.acento', '{g.label}']) assert.ok(tela.includes(t), t);
  assert.doesNotMatch(tela, /T\.(green|red|yellow)\b/);
  assert.ok(SCRIPT.includes('onPlanejar={abrirPlanejar}'));
});

test('lançar gasto: a linha do planejado já conta o valor, não conta duas vezes na edição e some fora do ciclo', () => {
  const { avisoDoPlanejado } = app({ Date: dateFixa('2026-12-20T15:00:00.000Z') });
  const g = (id, valor, dia, categoria = 'comer_fora', tipo = 'gasto') => ({ id, tipo, valor, categoria, data: `2026-12-${dia}T15:00:00.000Z` });
  const state = { ...estadoCom(1500), planejadoCategorias: { comer_fora: 150, outros: 20 }, transacoes: [g('a', 100, 10), g('b', 12, 11), g('c', 40, 12, 'lazer'), g('d', 5, 13, 'antiga'), g('e', 70, 14, 'comer_fora', 'extra')] };
  const aviso = novo => { const r = avisoDoPlanejado(state, { categoria: 'comer_fora', valor: 0, data: '2026-12-20T15:00:00.000Z', ...novo }); return r && [r.texto.replace(/\u00a0/g, ' '), r.acima]; };
  assert.deepEqual(aviso({}), ['Comer fora: ainda dá R$ 38,00', false]);
  assert.deepEqual(aviso({ valor: 50 }), ['Comer fora: R$ 12,00 acima do planejado', true]);
  assert.deepEqual(aviso({ valor: 38 }), ['Comer fora: planejado todo usado', false]);
  assert.deepEqual(aviso({ id: 'a', valor: 100 }), ['Comer fora: ainda dá R$ 38,00', false]); // editando sem mudar
  assert.deepEqual(aviso({ id: 'c', valor: 40 }), ['Comer fora: R$ 2,00 acima do planejado', true]); // trocou de categoria
  assert.deepEqual(aviso({ categoria: 'antiga', valor: 1 }), ['Outros: ainda dá R$ 14,00', false]);
  assert.equal(aviso({ categoria: 'lazer' }), null);
  for (const data of ['2026-11-28T15:00:00.000Z', '2026-12-25T15:00:00.000Z']) assert.equal(aviso({ data }), null, data);
  const tela = componente('TelaEntrada');
  assert.equal(tela.split('{cabecaDaCategoria}').length - 1, 2);
  assert.doesNotMatch(tela, /Essencial|Desejos/);
});

// Revisão de uso (jan/2027): "Planejar" era difícil de achar. O bloco fica sempre no resumo, com o mesmo nome em "Hoje" e na aba Casa.
test('Planejado por categoria: sempre à vista no Resumo do ciclo, as mais perto do planejado primeiro', () => {
  const { planejadoDoCiclo, planejadoAVista } = app({ Date: dateFixa('2026-12-20T15:00:00.000Z') });
  exige(planejadoDoCiclo, 'planejadoDoCiclo');
  exige(planejadoAVista, 'planejadoAVista');
  const estado = (gastos, planejadoCategorias, data = '2026-12-10T15:00:00.000Z') => ({ ...estadoCom(1500), planejadoCategorias, transacoes: Object.entries(gastos).map(([categoria, valor]) => ({ id: categoria, tipo: 'gasto', valor, categoria, data })) });
  const aVista = (gastos, plano, limite) => { const r = planejadoAVista(planejadoDoCiclo(estado(gastos, plano)), limite); return [r.linhas.map(c => c.id).join(), r.mais]; };
  assert.deepEqual(aVista({ comer_fora: 10 }, undefined), ['', 0]); // nada planejado: o bloco diz para que serve
  assert.deepEqual(aVista({}, { lazer: 50 }), ['lazer', 0]); // primeiro dia, sem gasto: o planejado já aparece
  assert.deepEqual(aVista({ comer_fora: 90, lazer: 60, pets: 500 }, { comer_fora: 100, lazer: 50, transporte: 80 }), ['lazer,comer_fora,transporte', 0]);
  assert.deepEqual(aVista({ comer_fora: 90 }, { comer_fora: 100, lazer: 50, transporte: 80, pets: 10 }), ['comer_fora,transporte,lazer,pets', 0]); // nunca uma linha só escondida
  assert.deepEqual(aVista({ comer_fora: 90 }, { comer_fora: 100, lazer: 50, transporte: 80, pets: 10, saude: 5 }), ['comer_fora,transporte,lazer', 2]);
  assert.deepEqual(aVista({ comer_fora: 90 }, { comer_fora: 100, lazer: 50 }, 1), ['comer_fora,lazer', 0]);
  assert.deepEqual(aVista({}, { lazer: 0, antiga: 30 }), ['', 0]); // zerado, ou de uma categoria que o app não conhece: fica guardado e não aparece
  const linha = planejadoAVista(planejadoDoCiclo(estado({ comer_fora: 90.5 }, { comer_fora: 100 }))).linhas[0];
  assert.deepEqual([linha.gasto, linha.planejado, linha.conta.resta, linha.conta.acima], [90.5, 100, 9.5, 0]);
  assert.equal(planejadoDoCiclo(estado({ comer_fora: 90 }, { comer_fora: 100 }, '2026-11-20T15:00:00.000Z'))[0].gasto, 0); // fora do ciclo não conta
  // No painel: sempre, menos com o ciclo encerrado; no computador, uma linha só, no lugar da barra que o gráfico já desenha
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes('{onPlanejar && !encerrado && <PlanejadoAVista categorias={planejadoDoCiclo(state)} exemplo="lazer ou transporte" emLinha={formato !== \'celular\'} onPlanejar={onPlanejar} />}'));
  assert.ok(painel.includes('{comGrafico ? <span style={SO_PARA_LEITOR}>{Math.round(pct)}% do ciclo já foi gasto.</span> : ('));
  assert.ok(SCRIPT.includes('onPlanejar={abrirPlanejar} lembrarBackup='));
  // O mesmo bloco e o mesmo nome na aba Casa, com a janela da Casa
  const bloco = componente('PlanejadoAVista');
  for (const t of ['aria-label="Planejado por categoria"', '>Planejado por categoria</h3>', '>Planejar</button>', 'Quer um limite para {exemplo}? Ponha um valor e veja aqui quanto ainda dá.', 'textoDoPlanejado(']) assert.ok(bloco.includes(t), t);
  assert.doesNotMatch(bloco, /reduz|cuidado|aten[çc][ãa]o/i); // descreve, não manda
  const casa = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/casa/MesDaCasa.jsx'), 'utf8');
  assert.ok(casa.includes('{onPlanejar && acontece && <PlanejadoAVista categorias={planejadas} exemplo="mercado ou luz" rotulo="Planejar a Casa"'));
  assert.ok(SCRIPT.includes('onConvidar={abrirConvite} onPlanejar={() => setShowPlanejarCasa(true)}'));
});

// Revisão de uso (jan/2027), ajustes pequenos: o que as pessoas simuladas estranharam, uma linha por caso.
test('revisão de uso: textos e pequenos desvios que faziam as pessoas hesitar', () => {
  const fs = require('node:fs'), path = require('node:path'), casa = nome => fs.readFileSync(path.join(__dirname, '../src/casa', nome), 'utf8');
  // Primeiro ciclo: sem "gastos variáveis", "investimentos" nem "contas fixas", e a cota explicada onde aparece
  const config = componente('TelaConfig');
  for (const t of ['Quanto você pode gastar no dia a dia, até o fim do ciclo.', 'o que você recebe, menos o que já tem destino: aluguel, contas e o que vai guardar.', 'Esse valor, dividido pelos dias do ciclo, vira a sua cota: quanto dá para gastar por dia.']) assert.ok(config.includes(t), t);
  assert.doesNotMatch(config, /gastos variáveis|investimentos|contas fixas|valor planejado/);
  // As boas-vindas rolam com a letra grande: a tela seguinte começa do alto
  assert.ok(SCRIPT.includes('}, [fundo ?? tela, paginaDaCasa, mesAberto, area, onboardingVisto]);'));
  // Novo ciclo: "do zero" é só o do menu, que apaga tudo; aqui o ciclo fica guardado
  const novo = componente('DialogReiniciar');
  for (const t of ["saldoPos ? 'Começar sem esse saldo' : 'Começar sem essa dívida'", 'Este ciclo fica guardado no Histórico, com tudo o que você anotou.']) assert.ok(novo.includes(t), t);
  assert.doesNotMatch(novo, /Começar do zero|será encerrado/);
  // Com a Casa, "Hoje" diz que o número é só da pessoa, sem crescer: na mesma linha do mês
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("{soSeu && <span style={{ whiteSpace: 'nowrap' }}> · ") && painel.includes('<Icone nome="cadeado" tamanho={16} />Só você vê'));
  assert.ok(SCRIPT.includes('<TelaPainel state={state} uid={uid} soSeu={comCasa && temCasa} '));
  // Depois de lançar, o Histórico e a Análise abrem do lado em que o gasto ficou
  assert.ok(casa('TelaLancar.jsx').includes('onSalvou?.(area);'));
  assert.ok(SCRIPT.includes("onSalvou={lado => setAreaDasAbas(lado === 'casa' ? 'casa' : 'meu')}"));
  // Conta da Casa: o caminho para tirar só de um mês não se chama mais "Encerrar"
  assert.ok(casa('Contas.jsx').includes('>Tirar do mês ou encerrar</button>'));
  // Ajustes da Casa levam ao planejado da Casa, sem perder o que estava sendo mudado
  assert.ok(casa('AjustesDaCasa.jsx').includes("onClick={mudou ? () => setSaindo(true) : onPlanejar} style={{ ...LINK_DE_CARTAO, margin: 0 }}>Planejar a Casa</button>"));
});

// ── Visual novo, Task 20: fechamento com uma mensagem só ───────────────────
test('fechamento: o verbo e o título dizem o resultado, sem elogio que os dados não sustentam', () => {
  const { verboDoResultado, textosDoFechamento } = app();
  exige(verboDoResultado, 'verboDoResultado');
  for (const [v, fechado, aberto] of [[120, 'Sobraram', 'Sobram'], [2, 'Sobraram', 'Sobram'], [1.99, 'Sobrou', 'Sobra'], [0.01, 'Sobrou', 'Sobra'], [0.004, '', ''], [0, '', ''], [-0.004, '', ''], [-1.5, 'Faltou', 'Falta'], [-85, 'Faltaram', 'Faltam']])
    assert.deepEqual([verboDoResultado(v), verboDoResultado(v, true)], [fechado, aberto], String(v));
  assert.deepEqual([120, 0, -85].map(v => textosDoFechamento(v).titulo), ['Você ficou dentro do plano', 'Você ficou dentro do plano', 'Você saiu do plano']);
  assert.equal(textosDoFechamento(1500, false, true).titulo, 'Nenhum gasto registrado');
  assert.equal(textosDoFechamento(1500, true, true).titulo, 'Se você encerrar hoje');
  const tela = componente('TelaFechamentoCiclo');
  assert.ok(tela.includes('const positivo = economizado > 0 && !semGasto;')); // sem gasto registrado não há troféu
  assert.ok(tela.includes('{!semGasto && ('), 'sem gasto, nenhum cartão vazio');
});

test('fechamento: a maior parte só quando um grupo passa da metade', () => {
  const { conclusaoDosGrupos } = app();
  exige(conclusaoDosGrupos, 'conclusaoDosGrupos');
  const de = (essencial, desejos, outros = 0) => conclusaoDosGrupos([{ id: 'essencial', label: 'Essencial', total: essencial }, { id: 'desejos', label: 'Desejos', total: desejos }, { id: null, label: 'Outros', total: outros }]);
  assert.deepEqual([de(60, 40), de(40, 60), de(100, 0), de(50, 50), de(40, 35, 25), de(10, 10, 80), de(50.01, 50), de(0, 0)],
    ['A maior parte foi para Essencial', 'A maior parte foi para Desejos', 'Todo o gasto foi para Essencial', null, null, null, 'A maior parte foi para Essencial', null]);
});

test('fechamento: dias dentro da cota só com registro bastante e quando foi a maioria', () => {
  const { conclusaoDosDias } = app();
  exige(conclusaoDosDias, 'conclusaoDosDias');
  assert.equal(conclusaoDosDias([10, 50, 50.01, 0], 50, 5), 'Você ficou dentro da cota em 3 de 4 dias'); // igual à cota está dentro
  assert.equal(conclusaoDosDias([10, 0, 20], 50, 5), 'Você ficou dentro da cota nos 3 dias');
  assert.equal(conclusaoDosDias([60, 0], 50, 5), 'Você ficou dentro da cota em 1 de 2 dias');
  for (const [gastos, cota, n] of [[[10, 0, 20], 50, 4], [[60, 70, 10], 50, 9], [[10], 50, 9], [[0, 0], 0, 9]]) assert.equal(conclusaoDosDias(gastos, cota, n), null);
});

test('fechamento: a conclusão do planejado diz quem passou e quanto', () => {
  const { planejadoDoFechamento, conclusaoDoPlanejado } = app({ Date: dateFixa('2026-12-31T12:00:00-03:00') });
  exige(conclusaoDoPlanejado, 'conclusaoDoPlanejado');
  const de = (gastos, planejadoCategorias) => planejadoDoFechamento({ valorMensal: 1500, diasDoMes: 30, dataInicio: '2026-12-01T00:00:00-03:00', planejadoCategorias,
    transacoes: Object.entries(gastos).map(([categoria, valor], i) => ({ id: 'g' + i, tipo: 'gasto', valor, categoria, data: '2026-12-10T12:00:00-03:00' })) });
  const texto = (...a) => { const [encerrado = true] = a.slice(2); return conclusaoDoPlanejado(de(a[0], a[1]), encerrado).replace(/\u00a0/g, ' '); };
  assert.equal(texto({ comer_fora: 112, lazer: 10 }, { comer_fora: 100, lazer: 50 }), 'Comer fora passou R$ 12,00 do planejado');
  assert.equal(texto({ comer_fora: 112, lazer: 60 }, { comer_fora: 100, lazer: 50 }), '2 categorias passaram do planejado');
  assert.equal(texto({ comer_fora: 100, lazer: 10 }, { comer_fora: 100, lazer: 50 }), 'As 2 categorias ficaram dentro do planejado'); // igual ao planejado está dentro
  assert.equal(texto({ comer_fora: 10 }, { comer_fora: 100 }), 'Comer fora ficou dentro do planejado');
  assert.equal(texto({ comer_fora: 10 }, { comer_fora: 100 }, false), 'Comer fora está dentro do planejado');
  assert.deepEqual(plano(de({ comer_fora: 50, lazer: 60, pets: 5 }, { comer_fora: 100, lazer: 50 })).map(c => c.id), ['lazer', 'comer_fora']); // a mais usada primeiro
  assert.equal(de({ pets: 5 }, undefined).length, 0); // sem planejado, sem cartão
  assert.ok(componente('TelaFechamentoCiclo').includes('const planejado = planejadas.length > 0 && <CartaoDoPlanejado '));
});

test('fechamento: dia mais caro e maior compra só quando há um maior', () => {
  const { destaquesDoFechamento } = app({ Date: dateFixa('2026-12-31T12:00:00-03:00') });
  exige(destaquesDoFechamento, 'destaquesDoFechamento');
  const de = (valores, dias) => { const r = destaquesDoFechamento({ diasDoMes: 30, dataInicio: '2026-12-01T00:00:00-03:00', transacoes: [...valores.map((valor, i) => ({ id: i, tipo: 'gasto', valor, data: '2026-12-10T12:00:00-03:00' })), { id: 'e', tipo: 'extra', valor: 900, data: '2026-12-10T12:00:00-03:00' }] }, dias); return [r.dia && [r.dia.dia, r.dia.gasto], r.compra && r.compra.valor]; };
  assert.deepEqual(plano(de([10, 30, 20], [10, 0, 50])), [[3, 50], 30]); // a entrada não é compra
  assert.deepEqual(plano(de([30, 30], [30, 30])), [null, null]);
  assert.deepEqual(plano(de([30], [30, 0])), [null, null]);
  assert.deepEqual(plano(de([], [])), [null, null]);
});

test('fechamento: o ciclo anterior só aparece com datas e totais que se possam comparar', () => {
  const { cicloAnteriorResumido } = app();
  exige(cicloAnteriorResumido, 'cicloAnteriorResumido');
  const c = { dataInicio: '2026-11-01T00:00:00-03:00', dataFim: '2026-11-10T00:00:00-03:00', diasDoMes: 30, totalGastos: 400, saldoFinal: 100 };
  const r = cicloAnteriorResumido([{ ...c, totalGastos: 1 }, c]); // o último
  assert.equal(r.saldo, 100);
  assert.equal(r.media, 40); // de 1 a 10 de novembro: o último dia conta
  for (const lista of [undefined, [], [{ ...c, dataFim: undefined }], [{ ...c, dataFim: c.dataInicio }], [{ ...c, totalGastos: 0 }], [{ ...c, saldoFinal: undefined }]]) assert.equal(cicloAnteriorResumido(lista), null);
});

test('encerrar antes do fim: o menu mostra o resumo, que não grava nada, e a confirmação é uma só', () => {
  const casca = corpoDe('function App(', 'function TrazerDados(');
  assert.match(casca, /action: \(\) => \{ setShowMenu\(false\); comContaConferida\(a => a\.verFechamento\(\)\); \}/);
  const [, corpo] = casca.match(/function verFechamento\(\) \{([\s\S]*?)\n  \}/) || [];
  assert.ok(corpo);
  assert.match(corpo, /^\s*if \(faltaTerminarDeTrazer\(\)\) return;/);
  assert.doesNotMatch(corpo, /persistir|setState|estadoNovoCiclo|setShowNovoMes/);
  assert.match(casca, /<TelaFechamentoCiclo[^>]*onNovoMes=\{pedirNovoCiclo\}/); // a janela "Novo ciclo", que é quem encerra
  assert.ok(componente('PeDoFechamento').includes("{!encerrado && ' O ciclo continua aberto até você confirmar.'}"));
  assert.doesNotMatch(componente('TelaFechamentoCiclo'), /persistir|estadoNovoCiclo/);
});

test('fechamento: um número grande só, a ação sempre à vista, e o gráfico de dias no painel encerrado', () => {
  const tela = componente('TelaFechamentoCiclo');
  assert.equal(tela.split('<NumeroGrande ').length - 1, 1);
  assert.doesNotMatch(tela, /tamanhoDoNumero\(/);
  for (const nome of ['CartaoDosGrupos', 'CartaoDoPlanejado', 'DetalheDoFechamento', 'PeDoFechamento']) assert.doesNotMatch(componente(nome), /T\.f(Numero|Tela)\b|tamanhoDoNumero|<NumeroGrande/, nome);
  assert.match(componente('PeDoFechamento'), /position: 'sticky', bottom: 0/);
  // branco sobre o topo: passa em qualquer ponto do gradiente
  const { T } = app();
  for (const cor of NA_COR(T)) assert.ok(contraste('#FFFFFF', cor) >= 4.5, cor);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.match(painel, /const semana = encerrado && computador \? stats\.totalGastos > 0 && <GraficoPorDia /);
});

test('fechamento: nada fala em guardar ou em reserva, e o zero diz "Sem sobra e sem falta" junto do resultado', () => {
  const { textosDoFechamento } = app();
  for (const v of [100, 0, -100]) for (const aberto of [false, true]) assert.doesNotMatch(Object.values(textosDoFechamento(v, aberto)).join(' '), /reserva|guard/, String(v));
  assert.equal(textosDoFechamento(0).nota, 'Sem sobra e sem falta');
  assert.equal(textosDoFechamento(0).destino, 'O próximo ciclo começa do zero.');
  assert.ok(!textosDoFechamento(100).nota && !textosDoFechamento(-100).nota);
  assert.ok(componente('TelaFechamentoCiclo').includes('{nota && '));
});

test('fechamento antes do fim: diz que parte da sobra é dos dias que faltam, com o disponível do painel', () => {
  const { notaDosDiasQueFaltam, calcStats } = app({ Date: dateFixa('2026-12-19T12:00:00-03:00') });
  exige(notaDosDiasQueFaltam, 'notaDosDiasQueFaltam');
  const de = (gasto, diasDoMes = 30, valorMensal = 1500) => (notaDosDiasQueFaltam(calcStats({ valorMensal, diasDoMes, dataInicio: '2026-12-01T00:00:00-03:00', transacoes: [{ id: 'g', tipo: 'gasto', valor: gasto, data: '2026-12-10T12:00:00-03:00' }] })) || '').replace(/\u00a0/g, ' ');
  assert.equal(de(663.6), 'Disponível hoje: R$ 286,40. O resto é dos 11 dias que faltam.');
  assert.equal(de(950), 'Esse valor é dos 11 dias que faltam.'); // disponível hoje zerado
  assert.equal(de(1200), 'Esse valor é dos 11 dias que faltam.');
  assert.equal(de(100, 20, 1000), 'Disponível hoje: R$ 850,00. O resto é do dia que falta.');
  for (const sem of [de(1500), de(1600), de(100, 19), de(100, 10)]) assert.equal(sem, ''); // sem sobra, no último dia e encerrado
});

test('fechamento no último dia: o ciclo ainda está aberto, sem troféu nem resultado dado como certo', () => {
  const { calcStats } = app({ Date: dateFixa('2026-12-30T12:00:00-03:00') });
  const stats = calcStats({ valorMensal: 1500, diasDoMes: 30, dataInicio: '2026-12-01T00:00:00-03:00', transacoes: [] });
  assert.deepEqual([stats.cicloEncerrado, stats.diasRestantes], [false, 0]);
  const tela = componente('TelaFechamentoCiclo');
  assert.ok(tela.includes('const antesDoFim = !encerrado;') && tela.includes('const encerrado = stats.cicloEncerrado;'));
});

test('fechamento: gasto fora dos dias do gráfico tira a conclusão dos dias', () => {
  const { temGastoForaDosDias, conclusaoDosDias } = app({ Date: dateFixa('2026-12-31T12:00:00-03:00') });
  exige(temGastoForaDosDias, 'temGastoForaDosDias');
  const de = (data, tipo = 'gasto', valor = 50) => temGastoForaDosDias({ valorMensal: 1500, diasDoMes: 28, dataInicio: '2026-12-01T00:00:00-03:00', transacoes: [{ id: 'a', tipo, valor, data }] }, 28);
  assert.deepEqual([de('2026-12-28T23:30:00-03:00'), de('2026-12-29T00:30:00-03:00'), de('2026-12-30T12:00:00-03:00', 'extra'), de('2026-11-30T12:00:00-03:00')], [false, true, false, false]);
  assert.equal(conclusaoDosDias([10, 0, 20], 50, 5, true), null);
  assert.ok(componente('TelaFechamentoCiclo').includes('conclusaoDosDias(gastosDosDias, stats.valorDiarioBase, quantosGastos, fora)'));
});

test('fechamento: o voltar leva à aba de onde a pessoa veio', () => {
  const { destinoDoVoltar, aposVoltar, niveisAbertos } = app();
  for (const origem of ['painel', 'historico', 'analise']) {
    const ctx = { tela: 'fechamento', telaDoFechamento: origem };
    assert.deepEqual(plano(destinoDoVoltar(ctx)), { acao: 'tela', tela: origem });
    assert.equal(aposVoltar(ctx).tela, origem);
    assert.equal(niveisAbertos(ctx), origem === 'painel' ? 1 : 2);
  }
  const casca = corpoDe('function App(', 'function TrazerDados(');
  assert.match(casca, /const contexto = \{[^\n]*telaDoFechamento \}/);
  assert.match(casca, /function verFechamento\(\) \{[\s\S]*?setTelaDoFechamento\(abaAtual\);/);
  assert.match(casca, /<TelaFechamentoCiclo[^\n]*onVoltar=\{\(\) => setTela\(telaDoFechamento\)\}/);
});

test('fechamento: a mensagem é um título, o foco não fica atrás do pé, e só o computador largo limita a altura', () => {
  const tela = componente('TelaFechamentoCiclo');
  assert.match(tela, /role="heading" aria-level=\{2\}/);
  assert.match(ler('src', 'estilos.css'), /\.tela-do-fechamento > :not\(\.pe\) :is\(button, input\) \{ scroll-margin: 72px 0 168px; \}/);
  assert.ok(tela.includes('tela-do-fechamento') && componente('PeDoFechamento').includes('className="pe"'));
  assert.equal(tela.split('maxHeight: teto,').length, 2); // em duas colunas o planejado vai para outra linha
  assert.match(tela, /: largo \? \{[^\n]*maxHeight/);
  assert.ok(tela.includes('{grupos}{empilha ? planejado : dias}') && tela.includes('{empilha ? dias : planejado}'), 'poucas categorias: o gráfico na largura toda');
  assert.doesNotMatch(SCRIPT, /contorno = false|<BotaoSobreGradiente contorno/);
});

// ── Visual novo, Task 19: valor colado do próprio app e campo do planejado ──
test('colar um gasto como o app mostra lê o valor; outro sinal de menos continua recusado, e marca invisível não conta', () => {
  const { valorDeTexto, valorColado, fmt } = app();
  for (const [texto, valor] of [
    ['-R$ 14,00', 14], ['\u2212R$ 14,00', 14], [`\u2212${fmt(1234.5)}`, 1234.5], ['\u200E-R$\u00a014,00\u200E', 14], ['-\u200ER$ 14,00', 14],
    ['\u200B45,90', 45.9], ['1\u200B500', 1500], ['R$\u200B 45', 45], ['\uFEFF45', 45],
    ['-45', 0], ['-45,00', 0], ['\u221245', 0], ['-R$ 45', 0], ['- R$ 45,00', 0], ['--R$ 14,00', 0], ['+-R$ 14,00', 0], ['\u200B-45', 0], ['-14,00 reais', 0], ['\u200B', 0],
  ]) assert.equal(valorDeTexto(texto), valor, JSON.stringify(texto));
  assert.deepEqual(plano(valorColado('\u2212R$ 14,00', '7')), { raw: '1400', limite: false });
});

test('campo do planejado: com o foco e nada digitado, mostra o valor que chegar; depois, o que a pessoa digitou', () => {
  // Um React de mentira: basta para o estado do campo e o texto que ele mostra
  const vm = require('node:vm');
  const { transformSync } = require('esbuild');
  const { code } = transformSync(componente('CampoDoPlanejado'), { loader: 'jsx', jsx: 'transform', jsxFactory: 'h' });
  const { planejadoDigitado, valorDeTexto, entrouDeUmaVez, T, LIMITE_DO_PLANEJADO } = app();
  const guardado = [];
  let vez = 0;
  const h = (tipo, props, ...filhos) => ({ tipo, props: props || {}, filhos });
  const React = { useRef: v => { const i = vez++; return (guardado[i] ??= { current: v }); }, useEffect() {}, useState: v => { const i = vez++; if (!(i in guardado)) guardado[i] = v; return [guardado[i], n => { guardado[i] = n; }]; } };
  const ctx = vm.createContext({ React, h, T, planejadoDigitado, valorDeTexto, entrouDeUmaVez, LIMITE_DO_PLANEJADO });
  vm.runInContext(code + '\nglobalThis.Campo = CampoDoPlanejado;', ctx);
  const mudou = [];
  const campo = valor => { vez = 0; return ctx.Campo({ nome: 'Lazer', valor, onMudar: v => mudou.push(v) }).filhos.find(f => f.tipo === 'input').props; };
  assert.equal(campo(1500).value, '1.500,00');
  campo(1500).onFocus();
  assert.equal(campo(1500).value, '1500,00');
  assert.equal(campo(80).value, '80,00', 'chegou outro valor da conta');
  assert.equal(campo(0).value, '');
  campo(80).onChange({ target: { value: '9' }, nativeEvent: { inputType: 'insertText', data: '9' } });
  assert.equal(campo(9).value, '9');
  assert.equal(campo(120).value, '9', 'o que a pessoa digita não é trocado');
  campo(120).onBlur();
  assert.equal(campo(120).value, '120,00');
  assert.deepEqual(mudou, [9]);
});

// ── Visual novo, Task 19: detalhes do dia nos gráficos ──────────────────────
const estadoDoDia = (transacoes, extra = {}) => ({ valorMensal: 1500, diasDoMes: 30, dataInicio: '2026-12-20T00:00:00-03:00', transacoes: transacoes.map(([data, valor, descricao = '', tipo = 'gasto', categoria = 'alimentacao'], i) => ({ id: 'g' + i, tipo, valor, categoria, descricao, data: `2026-12-${data}-03:00` })), ...extra });
const semNbsp = o => JSON.parse(JSON.stringify(o).replace(/\u00a0/g, ' '));
const doDia = (transacoes, dia, cota = 50) => {
  const f = app({ Date: dateFixa('2026-12-31T14:30:00-03:00') });
  exige(f.resumoDoDia, 'resumoDoDia');
  const state = estadoDoDia(transacoes);
  const stats = f.calcStats(state), { gastos } = f.gastosPorDia(state, stats);
  const r = f.resumoDoDia(state, { data: new Date(`2026-12-${dia}T00:00:00-03:00`), gasto: gastos[dia - 20] }, cota);
  return { ...semNbsp(r), falado: f.textoDoResumo(r).replace(/\u00a0/g, ' ') };
};

test('resumo do dia: total, distância da cota e as três maiores compras', () => {
  const r = doDia([['29T08:10:07', 12, 'Ônibus'], ['29T09:00:07', 5.5, 'Café'], ['29T12:30:07', 27.9, 'Marmita'], ['29T18:00:07', 3.1], ['29T19:00:07', 24.5, 'Farmácia'], ['29T20:00:07', 60, 'Reembolso', 'extra'], ['30T10:00:07', 9]], 29);
  assert.deepEqual([r.titulo, r.valor, r.comparacao, r.resto, r.ultimo], ['Terça, 29 de dez', 'R$ 73,00', 'R$ 23,00 acima da cota', 2, 'g4']);
  assert.deepEqual(r.itens.map(t => [t.nome, t.valor, t.passou]), [['Marmita', 27.9, false], ['Farmácia', 24.5, true], ['Ônibus', 12, false]]);
  assert.ok(r.itens.every(t => t.emoji));
  assert.equal(r.falado, 'R$ 73,00, R$ 23,00 acima da cota. Marmita, R$ 27,90. Farmácia, R$ 24,50, passou da cota aqui. Ônibus, R$ 12,00. e mais 2');
  // sem descrição, o nome da categoria; no máximo três e nada de "e mais 0"
  const um = doDia([['28T08:00:07', 38]], 28);
  assert.deepEqual([um.valor, um.comparacao, um.itens.length, um.resto, um.itens[0].nome], ['R$ 38,00', 'R$ 12,00 abaixo da cota', 1, 0, app().getCat('alimentacao').label]);
  assert.equal(doDia([['28T08:00:07', 50]], 28).comparacao, 'Igual à cota');
  assert.equal(doDia([['28T08:00:07', 50]], 28, 0).comparacao, '');
});

test('resumo do dia: "Passou da cota aqui" só quando a ordem é conhecida', () => {
  const onde = (tx, dia = 29) => doDia(tx, dia).itens.filter(t => t.passou).map(t => t.nome);
  assert.deepEqual(onde([['29T20:00:07', 30, 'C'], ['29T08:00:07', 30, 'A'], ['29T12:00:07', 1, 'B']]), ['C'], 'pelo horário, não pela ordem da lista');
  assert.deepEqual(onde([['29T08:00:07', 30, 'A'], ['29T12:00:00', 30, 'B']]), [], 'um sem hora real');
  assert.deepEqual(onde([['29T08:00:07', 25, 'A'], ['29T09:00:07', 25, 'B']]), [], 'igual à cota não passou');
  assert.deepEqual(onde([['29T09:00:07', 30, 'A'], ['29T09:00:07', 30, 'B']]), [], 'dois no mesmo instante');
  // a que passou da cota aparece mesmo fora das três maiores, e não conta em "e mais"
  const r = doDia([['29T08:00:07', 16, 'A'], ['29T09:00:07', 17, 'B'], ['29T10:00:07', 16.5, 'C'], ['29T11:00:07', 2, 'D'], ['29T12:00:07', 1, 'E']], 29);
  assert.deepEqual([r.itens.map(t => t.nome), r.itens[3].passou, r.resto], [['B', 'C', 'A', 'D'], true, 1]);
});

test('resumo do dia: hoje não tem resultado, e um dia vazio diz só isso', () => {
  assert.deepEqual((({ titulo, comparacao }) => [titulo, comparacao])(doDia([['31T08:00:07', 20]], 31)), ['Hoje, 31 de dez', 'Ainda dentro da cota']);
  assert.equal(doDia([['31T08:00:07', 50]], 31).comparacao, 'Ainda dentro da cota');
  assert.equal(doDia([['31T08:00:07', 73]], 31).comparacao, 'R$ 23,00 acima da cota até agora');
  assert.equal(doDia([], 31).comparacao, 'Nenhum gasto até agora');
  const vazio = doDia([['29T20:00:07', 60, 'Reembolso', 'extra']], 29);
  assert.deepEqual([vazio.valor, vazio.comparacao, vazio.itens, vazio.ultimo, vazio.falado], ['', 'Nenhum gasto', [], null, 'Nenhum gasto']);
});

test('resumo do dia: o total é o da barra nos dois gráficos, em centavos', () => {
  const f = app({ Date: dateFixa('2026-12-31T14:30:00-03:00') });
  const state = estadoDoDia([['28T08:00:07', 0.1], ['28T09:00:07', 0.2], ['28T23:59:07', 19.99], ['29T00:00:07', 48.39], ['31T10:00:07', 7.77], ['10T10:00:07', 99]]);
  const { gastos } = f.gastosPorDia(state, f.calcStats(state));
  for (const d of f.semanaDoCiclo(state).filter(x => x.situacao === 'passou' || x.situacao === 'hoje')) {
    const n = Math.round((d.data - new Date('2026-12-20T00:00:00-03:00')) / 864e5);
    assert.equal(d.gasto, gastos[n], String(n));
    const r = f.resumoDoDia(state, d, 50);
    assert.equal(r.valor, d.gasto ? f.fmt(d.gasto) : '');
    assert.equal(Math.round(r.itens.reduce((s, t) => s + t.valor, 0) * 100), Math.round(d.gasto * 100));
  }
  // cota de R$ 48,387: o que se escreve igual a ela não passou, nem no balão nem na barra
  assert.deepEqual([f.passouDaCota(48.39, 1500 / 31), f.passouDaCota(48.4, 1500 / 31)], [false, true]);
  for (const nome of ['WeeklyMiniChart', 'GraficoPorDia']) assert.ok(componente(nome).includes('passouDaCota(v, '), nome);
});

test('escolher o dia: o mouse mostra e abre, o toque abre e fecha sem atrapalhar a rolagem, e Esc fecha', () => {
  const vm = require('node:vm');
  const codigo = corpoDe('function useDiaEscolhido(', '// fim de useDiaEscolhido');
  let estado, ouvintes = {}, h;
  const refs = []; let vez = 0;
  const React = { useRef: v => { const i = vez++; return (refs[i] ??= { current: v }); }, useState: v => { estado ??= v; return [estado, n => { estado = typeof n === 'function' ? n(estado) : n; }]; }, useEffect: fn => { ouvintes = {}; fn(); } };
  const alvo = { addEventListener: (t, fn) => { ouvintes[t] = fn; }, removeEventListener() {} };
  const ctx = vm.createContext({ React, document: alvo, window: alvo });
  vm.runInContext(codigo + '\nglobalThis.usar = useDiaEscolhido;', ctx);
  const area = { current: { contains: x => x === 'dentro' } };
  const desenhar = () => { vez = 0; h = ctx.usar(area, e => e.clientX >= 100 ? null : Math.floor(e.clientX / 10)); return h.dia; };
  const ev = (pointerType, x, y = 0) => ({ pointerType, clientX: x, clientY: y, target: 'dentro' });
  desenhar();
  h.mover(ev('mouse', 35)); assert.equal(desenhar(), 3);
  h.descer(ev('mouse', 35)); desenhar(); assert.equal(h.clicar(ev('mouse', 35)), 3, 'o clique abre o dia');
  h.mover(ev('mouse', 150)); assert.equal(desenhar(), null, 'dia que falta');
  h.mover(ev('mouse', 5)); assert.equal(desenhar(), 0); h.sair(ev('mouse', 5)); assert.equal(desenhar(), null);
  const tocar = x => { h.descer(ev('touch', x)); desenhar(); const abriu = h.clicar(ev('touch', x)); desenhar(); return abriu; };
  assert.equal(tocar(35), null, 'o toque não troca de tela'); assert.equal(h.dia, 3);
  tocar(35); assert.equal(h.dia, null, 'de novo, fecha');
  tocar(35); h.descer(ev('touch', 60)); desenhar(); h.mover(ev('touch', 62, 20)); assert.equal(desenhar(), 3, 'rolagem: nada muda'); h.cancelar(); assert.equal(desenhar(), 3);
  h.descer(ev('touch', 35)); desenhar(); h.mover(ev('touch', 60, 2)); assert.equal(desenhar(), 6, 'de lado, acompanha'); h.clicar(ev('touch', 60)); assert.equal(desenhar(), 6);
  ouvintes.pointerdown({ target: 'fora' }); assert.equal(desenhar(), null);
  h.escolher(4, 'teclado'); desenhar(); ouvintes.keydown({ key: 'Escape' }); assert.equal(desenhar(), null);
});

test('detalhes do dia: os dois gráficos usam o mesmo balão, e o clique abre o Histórico no dia', () => {
  for (const nome of ['WeeklyMiniChart', 'GraficoPorDia']) {
    const g = componente(nome);
    // um ref novo a cada desenho ainda está vazio quando o balão se mede: ele iria para o canto da tela
    assert.doesNotMatch(g, /ref=\{\w+ =>/, nome);
    for (const t of ['<BalaoDoDia ', 'useDiaEscolhido(', 'resumoDoDia(state, ', 'textoDoResumo(', "e.key === 'Enter'", 'onVerDia', "touchAction: 'pan-y pinch-zoom'"]) assert.ok(g.includes(t), `${nome}: ${t}`);
  }
  const balao = componente('BalaoDoDia');
  assert.deepEqual(foraDaEscala(balao), []);
  assert.doesNotMatch(balao, /color: T\.acento/);
  const { T } = app();
  assert.ok(contraste(sobrepor('#FFFFFF', 0xD9 / 255, T.avisoFundo), T.avisoFundo) >= 4.5);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.equal(noApp.split('onVerDia={abrirDia}').length - 1, 3, 'Hoje, Análise e fechamento');
});

// ── Visual novo, Task 19: organizar os cartões do painel ────────────────────
const CARTOES = ['resumo', 'semana', 'lista'];
const todasAsOrdens = CARTOES.flatMap(a => CARTOES.filter(b => b !== a).map(b => [a, b, CARTOES.find(c => c !== a && c !== b)]));
const CASOS_DO_PAINEL = ['trilho', 'largo'].flatMap(formato => [[formato, false, CARTOES], [formato, true, CARTOES], [formato, true, ['resumo', 'lista']]]);

test('organizar: a ordem padrão é o painel de sempre, em cada formato', () => {
  const { colunasDoPainel, ORDEM_PADRAO } = app();
  exige(colunasDoPainel, 'colunasDoPainel');
  const colunas = (...a) => plano(colunasDoPainel(ORDEM_PADRAO, ...a));
  assert.deepEqual(colunas('largo', false), [[], ['resumo', 'semana'], ['lista']]);
  assert.deepEqual(colunas('largo', true), [['semana'], ['resumo'], ['lista']]);
  assert.deepEqual(colunas('largo', true, ['resumo', 'lista']), [[], ['resumo'], ['lista']]);
  assert.deepEqual(colunas('trilho', false), [['resumo'], ['semana', 'lista']]);
  assert.deepEqual(colunas('trilho', true, ['resumo', 'lista']), [['resumo'], ['lista']]);
});

test('painel com poucos lançamentos: a lista nunca fica com uma coluna só dela, em nenhuma ordem', () => {
  const { poucosNoPainel, painelComPoucos, ordemDoPainel, trocarComPoucos, moverComPoucos } = app();
  exige(poucosNoPainel, 'poucosNoPainel'); exige(painelComPoucos, 'painelComPoucos');
  // nesse arranjo todo lançamento aparece: com mais um, a tela muda antes de esconder algum
  assert.deepEqual([0, 1, 5, 6, 30].map(n => poucosNoPainel(n, 900)), [true, true, true, false, false]);
  assert.deepEqual([4, 5].map(n => poucosNoPainel(n, 768)), [true, false]);
  assert.deepEqual([7, 8].map(n => poucosNoPainel(n, 1080)), [true, false]);
  assert.deepEqual([6, 7].map(n => poucosNoPainel(n, 940)), [true, false]);
  assert.deepEqual([5, 6].map(n => poucosNoPainel(n, 900)), [true, false]);
  // encerrado, a lista desce pela coluna do cartão do dia, que é curto: até oito, conforme a altura
  assert.deepEqual([650, 780, 860, 900, 940, 1080].map(h => [4, 5, 6, 7, 8].filter(n => poucosNoPainel(n, h, true)).length), [1, 1, 2, 3, 4, 5]);
  for (const o of todasAsOrdens) {
    const ordem = plano(ordemDoPainel(o, 'largo'));
    const correndo = plano(painelComPoucos(ordem, false)), fim = plano(painelComPoucos(ordem, true));
    for (const p of [correndo, fim]) assert.deepEqual([...p.doDia, ...p.inteiros, ...p.lado].sort(), [...CARTOES].sort(), 'cada cartão uma vez');
    assert.deepEqual(correndo.inteiros, ['resumo']);
    assert.deepEqual(correndo.lado, ordem[0] === 'lista' ? ['lista', 'semana'] : ['semana', 'lista'], 'a lista fica do lado que a pessoa escolheu');
    assert.deepEqual(fim.doDia, ['lista']);
    assert.deepEqual(fim.inteiros, ordem.filter(id => id !== 'lista'), 'encerrado, os gráficos seguem a ordem');
    assert.deepEqual(plano(painelComPoucos(ordem, true, ['resumo', 'lista'])), { doDia: ['lista'], inteiros: ['resumo'], lado: [] });
    // organizar: só o que muda alguma coisa na tela
    for (const encerrado of [false, true]) for (const id of CARTOES) {
      const antes = plano(painelComPoucos(ordem, encerrado));
      const par = encerrado ? antes.inteiros : antes.lado, eixo = encerrado ? ['cima', 'baixo'] : ['esq', 'dir'];
      for (const lado of ['cima', 'baixo', 'esq', 'dir']) {
        const nova = moverComPoucos(ordem, encerrado, CARTOES, id, lado), passo = par.indexOf(id) + (lado === eixo[0] ? -1 : 1);
        if (!par.includes(id) || !eixo.includes(lado) || !par[passo]) { assert.ok(!nova, `${ordem} ${id} ${lado}`); continue; }
        const depois = plano(painelComPoucos(plano(nova), encerrado));
        assert.deepEqual(encerrado ? depois.inteiros : depois.lado, [...par].reverse());
        assert.deepEqual([...plano(nova)].sort(), [...CARTOES].sort());
      }
      for (const alvo of CARTOES) assert.equal(!!trocarComPoucos(ordem, encerrado, CARTOES, id, alvo), id !== alvo && par.includes(id) && par.includes(alvo));
    }
  }
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(!painel.includes('A lista muda de lugar quando há poucos'), 'organizar mostra o arranjo que fica');
});

test('organizar: ordem guardada estragada, antiga ou desconhecida cai no padrão ou é completada', () => {
  const { ordemDoPainel, ORDEM_PADRAO } = app();
  exige(ordemDoPainel, 'ordemDoPainel');
  for (const formato of ['trilho', 'largo']) {
    for (const ruim of [undefined, null, 'x', 3, {}, [], [null], [{}], ['outro'], ['__proto__']]) assert.deepEqual(plano(ordemDoPainel(ruim, formato)), CARTOES, JSON.stringify(ruim));
    for (const o of [...todasAsOrdens, ['semana', 'semana', 'x', 'resumo'], ['lista'], ['semana']]) {
      const r = plano(ordemDoPainel(o, formato));
      assert.deepEqual([...r].sort(), [...CARTOES].sort());
      assert.notEqual(r.indexOf('lista'), formato === 'trilho' ? 0 : 1, `${formato} ${o}`);
      assert.deepEqual(plano(ordemDoPainel(r, formato)), r);
    }
    assert.deepEqual(plano(ordemDoPainel(['semana', 'novo', 'resumo'], formato)), ['semana', 'lista', 'resumo'].filter(() => formato === 'trilho').concat(formato === 'largo' ? CARTOES : []));
  }
  assert.deepEqual(plano(ordemDoPainel(['lista', 'resumo'], 'largo')), ['lista', 'resumo', 'semana']);
  assert.deepEqual(plano(ORDEM_PADRAO), CARTOES);
});

test('organizar: toda ordem alcançável é válida, cada cartão aparece uma vez e nenhuma coluna fica vazia', () => {
  const { colunasDoPainel, moverCartao, ordemDoPainel, trocarCartoes } = app();
  exige(moverCartao, 'moverCartao');
  const andar = (inicio, vizinhas) => { const vistas = new Map([[inicio.join(), inicio]]); for (const o of vistas.values()) for (const n of vizinhas(o)) if (n) vistas.set(n.join(), n); return [...vistas.values()]; };
  for (const [formato, encerrado, presentes] of CASOS_DO_PAINEL) {
    const caso = `${formato} ${encerrado} ${presentes}`;
    const porSetas = andar(CARTOES, o => presentes.flatMap(id => ['cima', 'baixo', 'esq', 'dir'].map(l => plano(moverCartao(o, formato, encerrado, presentes, id, l)))));
    const arrastando = andar(CARTOES, o => presentes.flatMap(id => presentes.map(alvo => plano(trocarCartoes(o, formato, encerrado, presentes, id, alvo)))));
    assert.deepEqual(porSetas.map(String).sort(), arrastando.map(String).sort(), `${caso}: arrastar e botões alcançam o mesmo`);
    if (presentes.length === 3) assert.equal(porSetas.length, 4, caso);
    for (const o of porSetas) {
      assert.deepEqual(plano(ordemDoPainel(o, formato)), o, caso);
      const colunas = plano(colunasDoPainel(o, formato, encerrado, presentes));
      assert.deepEqual(colunas.flat().sort(), [...presentes].sort(), caso);
      assert.ok(colunas.slice(1).every(c => c.length > 0), `${caso}: coluna vazia`); // na primeira está o cartão do dia
      if (formato === 'largo') assert.equal(colunas.find(c => c.includes('lista')).length, 1, 'a lista fica sozinha');
      else assert.ok(colunas[1].includes('lista'));
      // a ordem de leitura é a das colunas; e o cartão movido vai mesmo para o lado pedido
      for (const id of presentes) for (const [lado, dc] of [['esq', -1], ['dir', 1], ['cima', 0], ['baixo', 0]]) {
        const n = plano(moverCartao(o, formato, encerrado, presentes, id, lado));
        if (!n) continue;
        const depois = plano(colunasDoPainel(n, formato, encerrado, presentes)), onde = cs => [cs.findIndex(c => c.includes(id)), cs.find(c => c.includes(id)).indexOf(id)];
        const [a, b] = [onde(colunas), onde(depois)];
        if (dc) assert.equal(Math.sign(b[0] - a[0]), dc, `${caso} ${o} ${id} ${lado}`);
        else assert.deepEqual([b[0], b[1] - a[1]], [a[0], lado === 'baixo' ? 1 : -1], `${caso} ${o} ${id} ${lado}`);
      }
    }
  }
  assert.equal(trocarCartoes(CARTOES, 'largo', false, CARTOES, 'resumo', 'resumo'), null);
});

test('organizar: é um modo à parte, com alternativa sem arrastar, e a ordem não entra no estado nem na conta', () => {
  const painel = componente('TelaPainel'), cartao = componente('CartaoMovel'), arrasto = corpoDe('function useArrasto(', 'function CartaoMovel(');
  assert.deepEqual(foraDaEscala(cartao), []);
  // fora do modo a caixa não existe para o desenho, e nada responde ao ponteiro
  assert.ok(cartao.includes("{ display: 'contents' }}>") && cartao.includes('onPointerDown={organizando && !parado ?') && cartao.includes("inert={organizando ? '' : undefined}"));
  for (const t of ["'para cima'", "'para baixo'", "'para a esquerda'", "'para a direita'"]) assert.ok(arrasto.includes(t), t);
  for (const t of ["'Escape'", "'pointercancel'", 'setPointerCapture']) assert.ok(arrasto.includes(t), t);
  assert.ok(cartao.includes("touchAction: 'none'"));
  assert.ok(arrasto.includes('ev.target === window'), 'o foco que sai de um botão, ao apertar o mouse, não cancela o arrasto');
  for (const t of ["'Organizar'", "'Pronto'", 'Voltar ao padrão', 'aria-live="polite" style={SO_PARA_LEITOR}', 'podeOrganizar = computador &&']) assert.ok(painel.includes(t), t);
  assert.doesNotMatch(painel, /persistir|setState\(/);
  // quem usa o app é quem dá a chave: duas pessoas no mesmo aparelho têm ordens separadas
  assert.ok(SCRIPT.includes('<App chave={chave} uid={uid} ') && SCRIPT.includes('<TelaPainel state={state} uid={uid} ') && painel.includes('lerOrdens({ getItem: lerPreferencia }, uid)'));
  for (const arquivo of ['sincronizar', 'fila', 'converter', 'api', 'sessaoSync', 'estadoLocal']) assert.doesNotMatch(require('node:fs').readFileSync(require('node:path').join(__dirname, `../src/dados/${arquivo}.js`), 'utf8'), /hd_ordem|chaveOrdem|guardarOrdem/, arquivo);
});

// ── Visual novo, Task 19: correções da revisão ──────────────────────────────
test('balão do dia: sem altura em cima nem embaixo, vai para o lado da coluna e não cobre a barra, "Cota" nem "Média"', () => {
  const { lugarDoValor } = app();
  const bate = (r, w, h, b) => r.x < b.dir && r.x + w > b.esq && r.y < b.pe && r.y + h > b.topo;
  const w = 256, tela = { esq: 80, dir: 1440, topo: 0, pe: 900 };
  let ladoALado = 0;
  // o gráfico que ocupa a coluna inteira, na primeira, na do meio e na última coluna do painel
  for (const [esq, largura] of [[136, 360], [520, 400], [964, 420]]) for (let dia = 1; dia <= 30; dia++) for (const h of [120, 230, 270]) for (const yCota of [200, 420, 640]) for (const aDireita of [true, false]) {
    const passo = largura / 30, centro = esq + (dia - 0.5) * passo, coluna = { esq: centro - passo / 2, dir: centro + passo / 2 };
    const x = aDireita ? esq + largura - 70 : esq, rotulos = [{ esq: x, dir: x + 70, topo: yCota, pe: yCota + 15 }, { esq: x, dir: x + 70, topo: yCota + 40, pe: yCota + 55 }];
    const r = lugarDoValor({ centro, w, h, topo: 150, pe: 830, tela, coluna, rotulos }), caso = `${esq} dia ${dia} balão ${h} cota ${yCota}`;
    assert.equal(r.cabe, true, caso);
    assert.ok(r.x >= 88 && r.x + w <= 1432 && r.y >= 8 && r.y + h <= 892, `${caso}: fora da tela`);
    for (const b of [{ ...coluna, topo: 150, pe: 830 }, ...rotulos]) assert.ok(!bate(r, w, h, b), `${caso}: cobre`);
    ladoALado++;
  }
  assert.ok(ladoALado > 0);
  // com altura, continua em cima; numa tela estreita não vai para o lado, para não cobrir o gráfico inteiro
  const coluna = { esq: 60, dir: 100 };
  assert.deepEqual(plano(lugarDoValor({ centro: 80, w, h: 100, topo: 200, pe: 300, tela, coluna: { esq: 60, dir: 100 } })).y, 92);
  assert.equal(lugarDoValor({ centro: 80, w, h: 200, topo: 150, pe: 350, tela: { esq: 0, dir: 390, topo: 0, pe: 500 }, coluna }).cabe, false);
});

test('balão do dia: sem altura para a lista fica a compra que passou da cota, ou a maior, e quantas mais', () => {
  const { resumoCurto } = app();
  exige(resumoCurto, 'resumoCurto');
  const c = (id, passou = false) => ({ id, passou });
  const curto = (itens, resto) => { const r = plano(resumoCurto({ itens, resto })); return [r.itens.map(t => t.id), r.resto]; };
  assert.deepEqual(curto([c('a'), c('b', true), c('c')], 2), [['b'], 4]);
  assert.deepEqual(curto([c('a'), c('b')], 0), [['a'], 1]);
  assert.deepEqual(curto([c('a')], 0), [['a'], 0]);
  assert.deepEqual(curto([], 0), [[], 0]);
  // o que não coube volta quando a tela rola: nada guarda "não cabe" para o dia, e o último recurso ainda diz quantos gastos houve
  const balao = componente('BalaoDoDia');
  assert.doesNotMatch(balao, /semLugar/);
  for (const t of ['niveis.find(', 'resumoCurto(resumo)', "'gasto', 'gastos')} neste dia", '[data-rotulo]']) assert.ok(balao.includes(t), t);
  for (const nome of ['WeeklyMiniChart', 'GraficoPorDia']) assert.ok(componente(nome).includes('data-rotulo') && componente(nome).includes(' coluna={'), nome);
});

test('resumo do dia falado: total e comparação primeiro, e descrição comprida cortada', () => {
  const longa = 'Presente de aniversário para a turma inteira do trabalho';
  const r = doDia([['29T08:10:07', 73, longa], ['29T09:10:07', 2, 'Um nome com trinta caracteres!']], 29);
  assert.equal(r.falado, 'R$ 75,00, R$ 25,00 acima da cota. Presente de aniversário para…, R$ 73,00, passou da cota aqui. Um nome com trinta caracteres!, R$ 2,00');
  assert.equal(r.itens[0].nome, longa, 'no balão, a largura é que corta');
});

test('organizar: ordem recusada é dita no aviso do app, e "Pronto" não diz que guardou', () => {
  const painel = componente('TelaPainel'), noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ['const guardou = guardarOrdem(', "recusada() ? '' : 'Ordem dos cartões guardada.'", 'Ela vale só enquanto o app estiver aberto.', 'ordensRef.current?.ordens ?? lerOrdens(']) assert.ok(painel.includes(t), t);
  assert.ok(noApp.includes('ordensRef={ordensRef} onAvisar={showSnackbar}'), 'a ordem fica no App: trocar de aba não a perde');
});

test('organizar: arrasto sem limite de borda, com o lugar de origem marcado e cancelado se os cartões mudarem', () => {
  const painel = componente('TelaPainel'), cartao = componente('CartaoMovel'), arrasto = corpoDe('function useArrasto(', 'const LADOS');
  assert.ok(!arrasto.includes('area.right - caixa.right'), 'o cartão fica debaixo do ponteiro');
  assert.ok(painel.includes("organizando && { overflow: 'clip' }"), 'e a tela não ganha rolagem');
  assert.ok(cartao.includes('data-de-onde-saiu') && cartao.includes('2px dashed ${T.marcaMedia}'));
  assert.ok(arrasto.includes('some(nome => !cartao(nome))) return largar(false)'));
  assert.ok(painel.includes('if (nova) porNoLugar(id, nova);') && painel.includes('[formato, organizando, encerrado, presentes.join(), ordem.join(), curta]'));
});

test('de um dia do gráfico para o Histórico: a busca e o filtro de antes não escondem o dia', () => {
  assert.ok(SCRIPT.split('function abrirDia(')[1].split('}')[0].includes('filtrosDoHistoricoRef.current = null'));
});

test('fechamento sem gasto no computador: sempre o cartão da ação, com planejado ou janela baixa', () => {
  const tela = componente('TelaFechamentoCiclo');
  assert.ok(tela.includes('const acaoNoCartao = computador && semGasto;'));
  assert.ok(tela.includes('Math.max(0, Math.round((altura - 520) / 3))'), 'janela baixa: nunca negativo');
});

// ── Visual novo, revisão final ──────────────────────────────────────────────
test('dias que restam: um dia no singular, e nada de "0 dias restantes"', () => {
  const { textoDosDiasRestantes } = app();
  exige(textoDosDiasRestantes, 'textoDosDiasRestantes');
  const t = (diasRestantes, cicloEncerrado = false) => textoDosDiasRestantes({ diasRestantes, cicloEncerrado });
  assert.deepEqual([t(18), t(1), t(0), t(0, true)], ['18 dias restantes', '1 dia restante', 'Último dia do ciclo', 'Ciclo encerrado']);
  const painel = componente('TelaPainel');
  assert.ok(painel.includes("stats.diasRestantes === 1 ? 'amanhã, o último dia do ciclo' : `por dia pelos próximos ${stats.diasRestantes} dias`"));
  assert.ok(painel.includes('{textoDosDiasRestantes(stats)}'));
});

test('o app instalado diz que é em português, e a tela de erro usa "Guardar uma cópia"', () => {
  const config = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'vite.config.js'), 'utf8');
  assert.match(config, /manifest: \{\s*lang: 'pt-BR'/);
  assert.ok(!SCRIPT.includes('Baixar meus dados'));
  assert.equal(SCRIPT.split('toque antes em "Guardar uma cópia"').length - 1, 2);
});

test('organizar é um nível do voltar: fecha depois de qualquer janela e fica no painel', () => {
  const { destinoDoVoltar, aposVoltar, niveisAbertos } = app();
  const ctx = { tela: 'painel', aberto: { menu: true, organizar: true } };
  assert.equal(niveisAbertos(ctx), 2);
  assert.deepEqual(plano(destinoDoVoltar(ctx)), { acao: 'fechar', alvo: 'menu' });
  const depois = aposVoltar(ctx);
  assert.deepEqual(plano(destinoDoVoltar(depois)), { acao: 'fechar', alvo: 'organizar' });
  assert.deepEqual([aposVoltar(depois).tela, niveisAbertos(aposVoltar(depois))], ['painel', 0]);
  const noApp = corpoDe('function App(', 'function TrazerDados('), painel = componente('TelaPainel');
  // outra tela, celular ou nada a organizar: o modo acaba, e o nível dele sai com ele
  assert.ok(noApp.includes('organizar: modoOrganizar && tela === TELAS.painel') && noApp.includes('if (tela !== TELAS.painel) setModoOrganizar(false)'));
  assert.ok(painel.includes('if (modoOrganizar && !podeOrganizar) setModoOrganizar(false)'));
  assert.ok(noApp.includes('aberto: { ...aberto, ...modos }'), 'o modo não é uma janela: o aviso não some nem vai para trás');
});

test('Histórico ao lado da tabela: a coluna mostra quantas categorias cabem, sem passar da janela nem da tabela', () => {
  const { linhasNaColuna } = app();
  exige(linhasNaColuna, 'linhasNaColuna');
  for (let altura = 600; altura <= 1200; altura += 20) for (const lancamentos of [1, 5, 12, 80]) for (const ciclos of [0, 1, 3, 9]) for (const categorias of [0, 2, 4, 11]) {
    const { quantas, cada } = linhasNaColuna({ altura, lancamentos, ciclos, categorias });
    assert.ok(quantas === 0 || (quantas >= 3 && quantas <= categorias && cada >= 44 && cada <= 64));
    const coluna = 196 + (quantas && 48 + quantas * cada) + (ciclos && 76 + 64 * ciclos);
    if (quantas) assert.ok(coluna <= altura - 100 && coluna <= 128 + 48 * lancamentos, `${altura} ${lancamentos} ${ciclos} ${categorias}`);
  }
  assert.equal(linhasNaColuna({ altura: 900, lancamentos: 21, ciclos: 3, categorias: 8 }).quantas, 6);
});

test('letra ampliada: o nome quebra a linha em vez de sumir, e só os rótulos presos ao gráfico não crescem', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("flex: '1 1 112px', minWidth: 0")); // sem 112 px livres, o valor desce para a linha de baixo
  assert.equal(SCRIPT.split('className="no-grafico"').length - 1, 4); // os dias da semana, os dias do ciclo, "Cota" e "Média"
  assert.ok(componente('BalaoDoDia') && !componente('BalaoDoDia').includes('no-grafico')); // onde o valor é lido, a letra cresce
});

test('painel antes do começo do ciclo: cada cartão uma vez, e a lista ganha coluna a partir de quatro lançamentos', () => {
  const { painelAntesDoComeco } = app();
  exige(painelAntesDoComeco, 'painelAntesDoComeco');
  for (const n of [0, 1, 3]) assert.deepEqual(plano(painelAntesDoComeco(n)), { doDia: [], inteiros: ['resumo', 'lista'], lado: [] }, `${n}`);
  for (const n of [4, 7, 30]) assert.deepEqual(plano(painelAntesDoComeco(n)), { doDia: ['resumo'], inteiros: ['lista'], lado: [] }, `${n}`);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("const antes = formato === 'largo' && naoComecou;") && painel.includes('antes ? painelAntesDoComeco(recentes.length)'));
  assert.ok(painel.includes('const podeOrganizar = computador && !antes &&'), 'nesse arranjo não há o que trocar');
});
test('Análise com poucos gastos: as colunas se separam só onde tudo cabe sem rolar', () => {
  const { empilhaNaAnalise } = app();
  exige(empilhaNaAnalise, 'empilhaNaAnalise');
  const grupos = (...quantas) => quantas.map(n => ({ categorias: Array(n).fill({}) }));
  for (const [nome, lista, altura, esperado] of [
    ['sem categoria', [], 1080, false],
    ['uma categoria, janela baixa', grupos(1), 650, true],
    ['uma categoria, janela alta', grupos(1), 940, true],
    ['duas no mesmo grupo, no limite', grupos(2), 744, true],
    ['duas no mesmo grupo, um pixel a menos', grupos(2), 743, false],
    ['três em dois grupos, no limite', grupos(2, 1), 824, true],
    ['três em dois grupos, um pixel a menos', grupos(2, 1), 823, false],
    ['quatro em dois grupos, 1920×940', grupos(2, 2), 940, true],
    ['quatro em dois grupos, 1440×780', grupos(2, 2), 780, false],
  ]) assert.equal(empilhaNaAnalise(lista, altura), esperado, nome);
  // só no `largo`, com "Próximos dias" para descer e sem "Maiores gastos", que já enche a coluna
  assert.ok(componente('TelaAnalise').includes('const empilha = Boolean(largo && proximosDias && maiores.length === 0 && empilhaNaAnalise(grupos, altura));'));
});
test('painel em 1366×768: nove lançamentos e gráficos mais baixos, para caber sem rolar', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(painel.includes("const baixinha = formato === 'largo' && altura < 800;"));
  assert.ok(painel.includes('altura={baixinha ? 88 :') && painel.includes('minima={curta && altura >= 1000 ? (recentes.length > 5 ? 144 : 200) : encerrado && baixinha ? 136 : baixinha || curta ? 144 : 168}'));
});

// ── Casa, Task 7: entrar na Casa ────────────────────────────────────────────
const lerCasa = nome => ler('src', 'casa', nome);
const TELAS_DA_CASA = ['Pessoas.jsx', 'campos.jsx', 'Convite.jsx', 'TelaCasa.jsx', 'MesDaCasa.jsx', 'AjustesDaCasa.jsx', 'textos.js', 'mesDaCasa.js', 'TelaLancar.jsx', 'lancar.js'];

test('a Casa só é sincronizada quando está à vista, com sessão e sem recusa', () => {
  const portao = SCRIPT.slice(SCRIPT.indexOf('function PortaoDeSessao('));
  assert.equal((SCRIPT.match(/criarCasaSync\(/g) || []).length, 1);
  assert.ok(portao.indexOf('casaVisivel({ ligada: CASA_LIGADA, modo') < portao.indexOf('criarCasaSync('));
  assert.ok(portao.includes("const casaAtiva = comCasa && sessaoLida && situacao !== 'negado';") && portao.includes('if (!casaAtiva) return;'));
  assert.ok(portao.includes('comTrava: travaEntreAbas(chaveFilaCasa(uid))') && portao.includes('limparCasaDeQuemSaiu(localStorage)'));
});

test('telaQueAparece: sem ciclo é a configuração, menos na Casa', () => {
  const { telaQueAparece, telaDepoisDeBaixar } = carregar(['DO_MES_DA_CASA', 'DA_CASA', 'ABAS_COM_AREA', 'telaQueAparece', 'telaDepoisDeBaixar']);
  exige(telaQueAparece, 'telaQueAparece');
  assert.equal(telaQueAparece({ tela: 'painel', comConta: true, configurado: false }), 'config');
  assert.equal(telaQueAparece({ tela: 'casa', comConta: true, configurado: false }), 'casa');
  assert.equal(telaQueAparece({ tela: 'historico', comConta: true, configurado: true }), 'historico');
  assert.equal(telaQueAparece({ tela: 'painel', comConta: false, configurado: false }), 'painel');
  for (const tela of ['casaMes', 'casaContas', 'casaRepetem']) {
    assert.equal(telaQueAparece({ tela, comConta: true, configurado: false }), tela);
    assert.equal(telaDepoisDeBaixar(tela, false), tela);
  }
  assert.equal(telaDepoisDeBaixar('historico', false, true), 'historico');
  assert.equal(telaDepoisDeBaixar('historico', false), 'config');
  assert.equal(telaDepoisDeBaixar('painel', false, true), 'config');
  // um download do Pessoal não tira a pessoa da Casa
  assert.equal(telaDepoisDeBaixar('casa', false), 'casa');
  assert.equal(telaDepoisDeBaixar('casa', true), 'casa');
  assert.equal(telaDepoisDeBaixar('painel', false), 'config');
  assert.equal(telaDepoisDeBaixar('config', true), 'painel');
  assert.equal(telaDepoisDeBaixar('historico', true), 'historico');
});

test('sair e passar para "Só eu" nunca apagam a Casa sem conferir', () => {
  assert.ok(!SCRIPT.includes('apagarCopiaDaCasa('));
  const saida = corpoDe('function useSaida(', 'function JanelaSair(');
  assert.ok(saida.includes('await sairDaCasa(localStorage, uid, { vistos })') && saida.includes("situacao === 'mudou'"));
  const modo = corpoDe('function ModoDeUso(', 'function PortaoDeSessao(');
  assert.ok(modo.indexOf('casa?.sincronizar()') < modo.indexOf('contarFilaDaCasa(') && modo.indexOf('contarFilaDaCasa(') < modo.indexOf('await onEscolher(') && modo.indexOf('await onEscolher(') < modo.indexOf('sairDaCasa('));
});

test('convite: quem sai larga a tentativa, desistir confere antes, e o voltar de um código colado leva a "Tenho um convite"', () => {
  const portao = SCRIPT.slice(SCRIPT.indexOf('function PortaoDeSessao(')), convite = lerCasa('Convite.jsx');
  assert.ok(portao.slice(portao.indexOf('const aoSair = '), portao.indexOf('return sair(supabase)')).includes('esquecerTentativa(localStorage)'));
  assert.ok(portao.includes('tentou={tentou === uid}') && portao.includes("setAcabouDeEntrar('convite')") && portao.includes('tirarCopiasDeOutros(localStorage, uid)'));
  assert.doesNotMatch(convite, /onClick=\{onAgoraNao\}|onAgoraNao\(\)/);
  assert.ok(convite.includes('desistir(onAgoraNao)') && convite.includes('desistir(onVoltar)'));
  // depois de criar ou cancelar o link, o botão tocado some: o foco tem para onde ir
  assert.ok(convite.includes("focoRef.current = 'link'") && convite.includes("focoRef.current = 'titulo'"));
});

test('telas da Casa: nunca "O seu Pessoal"', () => {
  for (const nome of TELAS_DA_CASA) assert.doesNotMatch(lerCasa(nome), /seu Pessoal/, nome);
});

test('telas da Casa: escala, cores, sem alfa colado e com as palavras do app', () => {
  for (const nome of TELAS_DA_CASA) {
    const fonte = lerCasa(nome), codigo = fonte.replace(/\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '');
    assert.deepEqual(foraDaEscala(codigo), [], nome);
    assert.doesNotMatch(codigo, /opacity:|textTransform|→|<style|dangerouslySetInnerHTML/, nome);
    assert.doesNotMatch(codigo, /Você é o|o Caio|a Bia|convidado|convidada|bem-vind[oa]|transação|déficit|parceir[oa]|marido|esposa/i, nome);
  }
  for (const texto of ['Vale por 7 dias e para uma pessoa. O e-mail dela precisa estar liberado no app.', 'Cancelar link', 'Enviar link', 'Agora não', 'Entrar na Casa', 'Os meses anteriores só são divididos se vocês escolherem.', 'Apagar a minha casa e entrar']) assert.ok(lerCasa('Convite.jsx').includes(texto), texto);
  for (const texto of ['Criar a casa', 'Tenho um convite']) assert.ok(lerCasa('TelaCasa.jsx').includes(texto), texto);
  assert.ok(lerCasa('campos.jsx').includes('De 1 a 28, para existir em todos os meses.'));
});

test('celular com a Casa: "+" com nome no centro da barra, e "Gastei!" ao lado de "Recebi", como em qualquer formato', () => {
  const barra = componente('TabBar');
  assert.ok(barra.includes('comCasa && onLancar'));
  assert.match(barra, /<Icone nome="mais"[^>]*\/>\s*Lançar\s*<\/button>/);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  assert.ok(!SCRIPT.includes('lancarNaBarra'));
  assert.ok(painel.includes('Toque em <strong>Gastei!</strong> ou <strong>Recebi</strong>'));
});

test('recarregar a página mantém a aba, e o Meu ou a Casa dentro dela', () => {
  const { abaAoAbrir } = app();
  const plana = v => JSON.parse(JSON.stringify(v ?? null));
  const casos = [
    // guardada, usa a Casa, tem ciclo → aba (null: a de sempre)
    [null, true, true, null], [{}, true, true, null], [{ aba: 'painel', area: 'meu' }, true, true, null],
    [{ aba: 'casa', area: 'meu' }, true, true, 'casa'], [{ aba: 'casa', area: 'meu' }, true, false, 'casa'], [{ aba: 'casa', area: 'meu' }, false, true, null],
    [{ aba: 'historico', area: 'meu' }, false, true, 'historico'], [{ aba: 'analise', area: 'casa' }, true, true, 'analise'],
    [{ aba: 'historico', area: 'casa' }, true, false, 'historico'], [{ aba: 'historico', area: 'casa' }, false, false, null], [{ aba: 'analise', area: 'meu' }, true, false, null],
    ...['casaMes', 'casaContas', 'gasto', 'editar', 'config', 'fechamento', 'x', 3].map(aba => [{ aba, area: 'casa' }, true, true, null]),
  ];
  for (const [guardada, usaCasa, configurado, aba] of casos) assert.equal(plana(abaAoAbrir(guardada, { usaCasa, configurado })), aba, JSON.stringify([guardada, usaCasa, configurado]));
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  // O atalho do ícone e quem acabou de entrar na Casa vencem a aba guardada
  const comeco = noApp.slice(noApp.indexOf('const [tela, setTela]'), noApp.indexOf('const [showNovoMes'));
  assert.ok(comeco.indexOf('abrirNaCasa') < comeco.indexOf("get('action')") && comeco.indexOf("get('action')") < comeco.indexOf('abaGuardada'));
  assert.match(noApp, /guardarAba\(/);
  assert.match(corpoDe('function PortaoDeSessao(', 'aplicarMovimento(movimentoLigado())'), /esquecerAba\(/);
});

test('Casa com a letra ampliada: a barra de cinco botões e o número do arco não crescem, e os ajustes não rolam de lado', () => {
  assert.match(componente('TabBar'), /className=\{comCasa \? 'cinco-na-barra' : undefined\}/);
  assert.match(ler('src', 'estilos.css'), /\.cinco-na-barra \{ -webkit-text-size-adjust: 100%; text-size-adjust: 100%; \}/);
  assert.match(ler('src', 'casa', 'MesDaCasa.jsx'), /textos \? 'no-grafico' : undefined/);
  assert.match(ler('src', 'casa', 'AjustesDaCasa.jsx'), /celular \? 'minmax\(0, 1fr\)'/);
});

test('Casa: o "+" existe sempre, também sem ciclo, e nenhum texto manda tocar nele', () => {
  // Em qualquer aba, e também com o ciclo encerrado: no Meu, o formulário diz por que não dá; sem casa nenhuma, abre o resumo do ciclo
  assert.match(SCRIPT, /const lancarAqui = lancar \?\? \(temCasa \? \(\) => abrirLancamento\('gasto'\) : comCasa && state\.configurado \? verFechamento : undefined\);/);
  assert.equal((SCRIPT.match(/onLancar=\{lancarAqui\}/g) || []).length, 2);
  for (const nome of TELAS_DA_CASA) assert.doesNotMatch(lerCasa(nome), /[Tt]oque no \+/, nome);
});

test('perguntas que apagam algo da Casa: continuar é o botão cheio, e apagar é o secundário em vermelho', () => {
  const sair = corpoDe('function JanelaSair(', '// ─── Próximo estado'), modo = corpoDe('function ModoDeUso(', 'function PortaoDeSessao(');
  for (const [fonte, fica, apaga] of [[sair, 'Continuar aqui', 'Sair e apagar'], [modo, 'Continuar com a Casa', 'Passar e apagar']]) {
    assert.match(fonte, new RegExp(`<BotaoDeJanela principal data-foco-inicial [^\\n]*>${fica}<`), fica);
    assert.match(fonte, new RegExp(`<BotaoDeJanela secundario cor=\\{T\\.redText\\} [^\\n]*>${apaga}<`), apaga);
  }
  assert.ok(lerCasa('Convite.jsx').includes("botao('Continuar na minha casa'") && !lerCasa('Convite.jsx').includes('fundo={T.redText}'));
  assert.ok(lerCasa('MesDaCasa.jsx').includes("['Manter', () => setDescartando(false), { principal: true }]"));
  const lancar = lerCasa('TelaLancar.jsx'), janela = lancar.slice(lancar.indexOf('export function JanelaExcluirDaCasa('));
  assert.ok(/<BotaoDeJanela principal data-foco-inicial [^\n]*'Cancelar'/.test(janela) && /<BotaoDeJanela secundario cor=\{T\.redText\} [^\n]*'Excluir'/.test(janela) && !janela.includes('fundo={T.redText}'));
  assert.ok(janela.indexOf("'Cancelar'") < janela.indexOf("'Excluindo…'"));
  // No formulário, só para o que está na Casa: no Meu, a pergunta é a de sempre
  assert.ok(lancar.includes("const tiraDaCasa = Boolean(pergunta?.exclui) && ladoDeAgora?.lado === 'casa';"));
  assert.match(lancar, /style=\{tiraDaCasa \? \{ \.\.\.BOTAO_DA_PERGUNTA, background: T\.marcaTexto \} : BOTAO_CONTINUAR\}>Cancelar</);
  assert.match(lancar, /style=\{tiraDaCasa \? \{ \.\.\.BOTAO_CONTINUAR, color: T\.redText \} :/);
});

test('tela da Casa: "Todo mês" e "Parceladas" logo abaixo da folha, cada um com o botão de adicionar', () => {
  const tela = lerCasa('MesDaCasa.jsx');
  assert.ok(tela.includes("coluna(['folha', 'contas', 'meta', 'lista'])"));
  for (const t of ['Todo mês', 'Parceladas', 'Adicionar conta', 'Adicionar parcelada', 'já entrou', 'Falta pagar']) assert.ok(tela.includes(t), t);
  assert.match(tela, /onAdicionar=\{acontece \? onAdicionar : undefined\}/); // conta nova começa no mês de agora
  assert.match(lerCasa('campos.jsx'), /\['vez', 'Uma vez'\], \['mes', 'Todo mês'\], \['parcelada', 'Parcelada'\]/);
  for (const t of ['TelaLancar.jsx', 'Contas.jsx']) assert.ok(lerCasa(t).includes('<TipoDoGasto '), t); // a mesma chave nos dois formulários
});

test('tela da Casa: sem quem as atenda, as ações de fechar e de contas não aparecem', () => {
  const tela = lerCasa('MesDaCasa.jsx');
  for (const [acao, condicao] of [['onConferir', /\{onConferir && /], ['onLancar', /onLancar && /], ['onEscolherMes', /onEscolherMes \? /], ['onContas', /onContas && /], ['onAdicionar', /onAdicionar && /], ['onPreencher', /o\.falta && onPreencher;/]]) assert.match(tela, condicao, acao);
  assert.ok(tela.includes('preventScroll: true') && !/\.focus\(\)/.test(tela), 'nada na tela da Casa rola ao mover o foco');
});

test('Casa: o aviso de envio recebe quantos esperam, e o que se lê fica no lugar quando um aviso muda', () => {
  const mes = lerCasa('MesDaCasa.jsx');
  assert.ok(mes.includes('pendentes: situacao.pendentes.length')); // a lista inteira viraria "[object Object]" na frase
  assert.ok(mes.includes('const antes = medirCartoes();') && mes.includes('const ate = antes.rolagem.scrollTop + agora.topo - lido.topo') && mes.includes('antes.rolagem.scrollTop = ate'));
  assert.ok(mes.includes('if (falta > 1) abrirFolga(antes.rolagem, falta)')); // no fim da página, um espaço no pé segura a linha
});

test('Casa: o foco num aviso que some vai para o título, como nos cartões', () => {
  const tela = lerCasa('MesDaCasa.jsx');
  assert.match(tela, /closest\('\[data-cartao\], \[data-aviso\]'\)/);
  assert.match(tela, /<li data-aviso=/);
});

// ── Casa, Task 9: lançar, editar e mudar de área ────────────────────────────
test('lançar com a Casa: sem ela, o formulário é o de sempre', () => {
  const entrada = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.doesNotMatch(entrada, /Casa|Quem pagou|'meu'/);
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(noApp.includes("if (CASA_LIGADA && formDaCasa && ['gasto', 'editar'].includes(tela)) return formularioDaCasa();"));
  assert.ok(noApp.includes("if (CASA_LIGADA && tipo === 'gasto' && temCasa && lancador) return abrirFormDaCasa("));
  assert.ok(noApp.includes("if (CASA_LIGADA && temCasa && lancador && item.tipo === 'gasto')"));
  assert.ok(noApp.includes('const lancador = React.useMemo(() => CASA_LIGADA && ladoDoMeu ?'));
  // a cópia recuperada só passa pela Casa com "Com outra pessoa", e antes de gravar
  assert.ok(corpoDe('function handleConfirmarImport(', 'function recuperar(').includes('if (CASA_LIGADA && casaVista) return recuperarSemOsDaCasa(importPending);'));
});

test('saidaDoFormulario: mudar só a área, ou quem pagou, é mudança', () => {
  const { saidaDoFormulario: s } = app();
  const inicial = { valor: 10, descricao: '', categoria: 'mercado', data: '2027-04-12', area: 'casa', pagoPor: 'a' };
  assert.equal(s({ editando: true, inicial, atual: { ...inicial } }), 'sair');
  assert.equal(s({ editando: true, inicial, atual: { ...inicial, area: 'meu' } }), 'perguntar');
  assert.equal(s({ editando: true, inicial, atual: { ...inicial, pagoPor: 'b' } }), 'perguntar');
});

test('formulário aberto pela Casa: aparece sem ciclo, e voltar passa por ele', () => {
  const { destinoDoVoltar, telaQueAparece } = carregar(['DO_MES_DA_CASA', 'DA_CASA', 'ABAS_COM_AREA', 'destinoDoVoltar', 'telaQueAparece', 'ORDEM_DE_FECHAR']);
  assert.equal(telaQueAparece({ tela: 'gasto', comConta: true, configurado: false }), 'config');
  assert.equal(telaQueAparece({ tela: 'gasto', comConta: true, configurado: false, naCasa: true }), 'gasto');
  assert.deepEqual(plano(destinoDoVoltar({ tela: 'gasto', configurado: false, aberto: {}, telaDaEdicao: 'casa' })), { acao: 'formulario' });
});

test('TelaLancar: o botão cheio nunca lança de novo, o Meu desativado diz por quê, e excluir pergunta antes', () => {
  const tela = lerCasa('TelaLancar.jsx');
  for (const t of ['De quem é o gasto?', 'Quem pagou?', 'Lançar na Casa', 'Lançar como meu', 'Mudar para Casa', 'Mudar para Meu', 'Excluir este gasto da Casa?', "<Guarda chave={pergunta}>"]) assert.ok(tela.includes(t), t);
  assert.match(tela, /principal aria-disabled=\{ocupado\} onClick=\{onPrincipal\}/);
  assert.match(tela, /onOutra=\{[^\n]*repetido: 'lancar'/);
  assert.match(tela, /const comTipos = Boolean\(onRepetir\) && comCasa && !deAntes && !ladoDeAgora && !pedido\.preenchendo;/); // só num gasto novo
  // do Meu, o que se repete só vai para a Casa depois de um toque em "Abrir na Casa": a outra pessoa veria
  assert.match(tela, /if \(naCasa\) paraAConta\(tipo\);\s*else setSoNaCasa\(tipo\);/);
  assert.match(tela, /onClick=\{\(\) => paraAConta\(soNaCasa\)\}[^\n]*>Abrir na Casa</);
});

test('TelaLancar: tocar no Meu bloqueado sempre responde, com o motivo e o botão que resolve', () => {
  const tela = lerCasa('TelaLancar.jsx'), chave = tela.slice(tela.indexOf('function ChaveDaArea('), tela.indexOf('function QuemPagou('));
  assert.doesNotMatch(chave, /aria-disabled|if \(!parado\)/); // um toque sem resposta parece defeito
  assert.match(chave, /onClick=\{\(\) => \(parado \? onBloqueado\(\) : onMudar\(id\)\)\}/);
  assert.match(chave, /nome=\{parado \? 'cadeado' : icone\}/);
  assert.match(tela, /onClick=\{irComecarOCiclo\}/);
  assert.match(SCRIPT, /onComecarCiclo=\{\(\) => \(state\.configurado \? verFechamento\(\) : setTela\(TELAS\.config\)\)\}/);
});

test('campo de data: o escondido fica fora do Tab e do leitor de tela; o botão abre o calendário', () => {
  const campo = componente('NativeDatePicker').split('type="date"')[1].split('/>')[0];
  assert.ok(campo.includes('tabIndex={-1}') && campo.includes('aria-hidden="true"'));
  assert.match(componente('NativeDatePicker'), /role="button" tabIndex=\{0\}[^>]*onClick=\{openPicker\}/);
});

test('tela de erro com o armazenamento bloqueado: não promete que os dados estão guardados nem oferece copiar ou apagar', () => {
  const erro = SCRIPT.split('class ErrorBoundary')[1].split('\n}\n')[0];
  assert.ok(erro.includes('{chave && !bloqueado && <button') && erro.includes('{chave && !bloqueado && jaRecarregou && <button'));
  assert.match(erro, /\{bloqueado\s*\? 'Sem isso o Hoje Dá não abre\./);
});

test('excluir um gasto da Casa não oferece "Desfazer": ele voltaria com outro id, e em dobro', () => {
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'main.jsx'), 'utf8');
  assert.match(fonte, /showSnackbar\('Gasto excluído da Casa', null, null, 4000, true\)/);
  assert.doesNotMatch(fonte, /\.desfazer\(/);
});

test('"Mudar para Casa": o que o outro aparelho gravou entra mesmo com o formulário aberto, senão a pergunta nunca acaba', () => {
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'main.jsx'), 'utf8');
  assert.match(fonte, /criarLadoDoMeu\(\{\s*sinc, sincronizar: \(\) => sincronizar\(\{ naMudanca: true \}\)/);
  assert.match(fonte, /podeTrocarEstado\(naMudanca \? null : telaRef\.current, prevStateRef\.current\)/);
  const { podeTrocarEstado } = app();
  assert.equal(podeTrocarEstado(null, null), true);
  assert.equal(podeTrocarEstado(null, {}), false); // com o próximo ciclo sendo configurado, continua esperando
});
