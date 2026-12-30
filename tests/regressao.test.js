'use strict';
// Testes de regressão dos bugs da auditoria de nov/2026.
// Rodam o código REAL do app (src/main.jsx, via tests/extrair.js).
// Executar: npm test
process.env.TZ = 'America/Sao_Paulo';

const test = require('node:test');
const assert = require('node:assert/strict');
const { SCRIPT, carregar, criarLocalStorage, dateFixa } = require('./extrair');

const NOMES = ['T', 'SK', 'SK_LEGACY', 'fmt', 'fmtDateKey', 'novoId', 'parseValorBR', 'dataLancamentoISO', 'dataEditadaISO',
  'temHoraReal', 'podeIniciarCiclo', 'DIAS_ENTRE_BACKUPS', 'deveLembrarBackup', 'sanitizeState', 'lerSalvo', 'loadState', 'lerCopiaAntiga', 'saveState', 'arquivarCiclo', 'calcStats', 'projecaoMargem', 'usoDoCiclo', 'contaDoDia', 'textosDaConta', 'comAlfa', 'TEMPO_AVISO_COM_ACAO',
  'aplicarEdicao', 'exclusaoComDesfazer', 'podeTrocarEstado', 'estadoNovoCiclo', 'estadoIniciado', 'estadoAoCancelar', 'estadoRestaurado', 'saidaDoFormulario', 'ORDEM_DE_FECHAR', 'destinoDoVoltar', 'aposVoltar', 'niveisAbertos', 'ajusteDoHistorico', 'passosDaPessoa',
  'aplicarTecla', 'focoDoElemento', 'teclaDoValor'];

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
  assert.ok(/sanitizeState\(/.test(corpo), 'handleImportFile não usa sanitizeState');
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

test('na barra "Uso do dia" a folga é verde e só fica amarela quando está sendo usada', () => {
  const barra = corpoDe('function UsoDoDiaBar(', 'function LembreteBackup(');
  assert.ok(barra.includes('background: emMargem ? T.yellow : T.green'), 'zona de folga sem a regra verde/amarelo');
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

test('TelaModoUso tem as duas opções e a nota da Casa', () => {
  const tela = lerTela('TelaModoUso.jsx');
  for (const texto of ['Como você vai usar?', 'Só eu', 'Com outra pessoa', 'A área Casa chega na próxima atualização.', '<ContaAtual ', "'so_eu'", "'com_outra_pessoa'"]) {
    assert.ok(tela.includes(texto), texto);
  }
  assert.ok(!/textTransform: 'uppercase'|→/.test(tela), 'rótulo fora do padrão');
});

test('o rodapé com a conta e "Sair" é o mesmo nas telas de trazer os dados e de modo de uso', () => {
  const rodape = lerTela('TelaLogin.jsx').split('export function ContaAtual(')[1]?.split('\n}')[0] || '';
  assert.ok(rodape.includes('Entrou como {email') && rodape.includes('>Sair</button>'));
  for (const nome of ['TelaModoUso.jsx', 'TelaTrazerDados.jsx']) assert.ok(!lerTela(nome).includes('Entrou como'), nome);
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
  assert.ok(corpo.indexOf('podeTrocarEstado(telaRef.current, prevStateRef.current)') < corpo.indexOf('setState('));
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
  const i = SCRIPT.indexOf('Restaurar backup?');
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
    ...base, TELAS: { config: 'config', painel: 'painel' }, state: 'estado', bloqueadoSemInternet: () => false, contaNaoConferida: () => false,
    faltaTerminarDeTrazer: () => false, avisoImportarBackup: null, trocaAdiadaRef: { current: false }, isNovoCicloRef: { current: false },
    prevStateRef: { current: null }, estadoIniciado: () => 'novo', estadoRestaurado: () => 'restaurado', ...contexto,
  });
  vm.runInContext(corpoDe(`function ${nome}(`, fim), ctx);
  ctx.args = args;
  vm.runInContext(`${nome}(...args)`, ctx);
  return { feito: feito.map(f => f[0]), avisos: feito.filter(f => f[0] === 'showSnackbar').map(f => f[1]), ctx };
}

test('editar o ciclo: não grava com a conta por conferir nem com um download esperando', () => {
  const editando = () => ({ prevStateRef: { current: { configurado: true } } });
  const iniciar = contexto => rodar('handleIniciar', 'function handleEntrada(', contexto, CONFIG);
  assert.ok(iniciar(editando()).feito.includes('persistir'));
  assert.ok(!iniciar({ ...editando(), contaNaoConferida: () => true }).feito.includes('persistir'));

  // Outro aparelho encerrou o ciclo, por exemplo: gravar o reabriria. O formulário fecha, e o download entra.
  const esperando = iniciar({ ...editando(), trocaAdiadaRef: { current: true } });
  assert.ok(!esperando.feito.includes('persistir'));
  assert.ok(esperando.feito.includes('handleCancelarNovoMes'));
  assert.deepEqual(esperando.avisos, ['Não foi salvo: sua conta mudou em outro aparelho. Confira o ciclo e edite de novo.']);
  assert.equal(esperando.ctx.trocaAdiadaRef.current, true); // é o que faz o download entrar ao sair da tela

  // Configurar o próximo ciclo não é edição: segue, e a conta é conferida depois.
  assert.ok(iniciar({ isNovoCicloRef: { current: true }, ...editando(), trocaAdiadaRef: { current: true } }).feito.includes('persistir'));

  const abrir = contexto => rodar('handleEditarCiclo', 'function handleVoltarParaOnboarding(', contexto).feito;
  assert.deepEqual(abrir({}), ['setTela']);
  assert.deepEqual(abrir({ contaNaoConferida: () => true }), []);
});

test('restaurar backup: espera a conta ser conferida, e com sessão prepara os ids pelo estado atual', () => {
  const restaurar = contexto => rodar('handleConfirmarImport', 'function handleRecomecarDoZero(', { importPending: 'backup', sinc: { uid: 'u' }, ...contexto });
  assert.ok(restaurar({}).feito.includes('persistir'));
  assert.deepEqual(restaurar({ contaNaoConferida: () => true }).feito, ['setImportPending']);

  let usado;
  const prepararRestauracao = (...a) => { usado = a; return 'preparado'; };
  const estadoRestaurado = (backup, preparar) => preparar ? preparar(backup) : backup;
  restaurar({ prepararRestauracao, estadoRestaurado });
  assert.deepEqual(usado, ['backup', 'estado', 'u']);
  usado = null;
  restaurar({ prepararRestauracao, estadoRestaurado, sinc: undefined });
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
  assert.ok(/situacao\(\)\.pendentes\) setAberta\(true\);\s*else onSair\(\);/.test(corpoDe('function useSaida(', 'function JanelaSair(')));
  for (const [ini, fim] of [['function App(', 'function TrazerDados('], ['function TrazerDados(', 'function ModoDeUso('], ['function ModoDeUso(', 'function PortaoDeSessao(']]) {
    const f = corpoDe(ini, fim);
    assert.ok(f.includes('useSaida(sinc, onSair)') && f.includes('{janelaSair}'), ini);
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

test('service worker: a volta do Google (endereço com "?") vem da rede e não fica guardada', async () => {
  const codigo = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'sw.js'), 'utf8');
  const ouvintes = {};
  const guardados = new Map();
  let semRede = false;
  const endereco = r => new URL(r.url ?? r, 'https://app.exemplo.test/').href;
  const cache = { match: async r => guardados.get(endereco(r)), put: async (r, res) => { guardados.set(endereco(r), res); } };
  const self = { addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; }, location: new URL('https://app.exemplo.test/sw.js') };
  const fetch = async r => { if (semRede) throw new TypeError('Failed to fetch'); return { ok: true, de: r.url, clone() { return this; } }; };
  class Response { constructor(corpo, { status }) { this.status = status; } }
  require('node:vm').runInNewContext(codigo, { self, caches: { open: async () => cache }, location: self.location, URL, fetch, Response });
  const abrir = async (caminho, mode = 'navigate') => {
    let resposta;
    ouvintes.fetch({ request: { url: 'https://app.exemplo.test' + caminho, method: 'GET', mode }, respondWith: r => { resposta = r; } });
    const res = await resposta;
    await new Promise(r => setTimeout(r));
    return res;
  };
  const VOLTA = '/?code=abc';

  semRede = true;
  assert.equal((await abrir(VOLTA)).status, 503); // nem o app foi guardado ainda
  semRede = false;
  await abrir('/');
  assert.deepEqual([...guardados.keys()], ['https://app.exemplo.test/']);
  assert.equal((await abrir(VOLTA)).de, 'https://app.exemplo.test' + VOLTA);
  assert.deepEqual([...guardados.keys()], ['https://app.exemplo.test/']);
  semRede = true;
  assert.equal((await abrir(VOLTA)).de, 'https://app.exemplo.test/'); // sem internet, o app guardado
  // Um arquivo com "?" continua guardado como antes.
  semRede = false;
  await abrir('/icons/icon-192.png?v=2', 'no-cors');
  assert.equal(guardados.size, 2);
});

// ─── Tarefa 1: porcentagem real no fechamento e título "Editar ciclo" ───────
test('fechamento: a porcentagem é a real, só a barra para em 100%', () => {
  const { usoDoCiclo } = app();
  exige(usoDoCiclo, 'usoDoCiclo');
  assert.deepEqual(plano(usoDoCiclo(1692.9, 1500)), { pct: 113, barra: 1 });
  assert.deepEqual(plano(usoDoCiclo(750, 1500)), { pct: 50, barra: 0.5 });
  assert.deepEqual(plano(usoDoCiclo(0, 1500)), { pct: 0, barra: 0 });
  assert.deepEqual(plano(usoDoCiclo(100, 0)), { pct: 100, barra: 1 }); // sem valor planejado: como hoje
  const tela = corpoDe('function TelaFechamentoCiclo(', 'function CalculationBreakdownSheet(');
  assert.ok(tela.includes('usoDoCiclo(stats.totalGastos, state.valorMensal)'));
  assert.ok(!tela.includes('Math.round(pct * 100)'));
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
  assert.equal(cores.length, 12);
  for (const c of cores) assert.match(comAlfa(c, '15'), /^oklch\([^)/]+ \/ 0\.08\)$/);
  assert.doesNotMatch(SCRIPT, /\$\{c\.cor\}[0-9A-Fa-f]{2}/);
  assert.equal((SCRIPT.match(/comAlfa\(c\.cor, '(15|28|20)'\)/g) || []).length, 5);
});

// ── Task 3: foco visível, nomes e marcos (A31, A09) ─────────────────────────
test('A31: nenhum campo desliga o contorno de foco', () => {
  assert.ok(!SCRIPT.includes("outline: 'none'"));
});

test('A09: setas de voltar, campos e navegação têm nome', () => {
  const tem = (inicio, fim, trecho) => assert.ok(corpoDe(inicio, fim).includes(trecho), `${inicio} sem ${trecho}`);
  tem('function ScreenHeader(', 'function MoneyInput(', 'aria-label="Voltar"');
  tem('function TelaConfig(', 'function SpendingGauge(', 'aria-label="Voltar"');
  tem('function TelaFechamentoCiclo(', 'function CalculationBreakdownSheet(', 'aria-label="Voltar"');
  tem('function MoneyInput(', 'function NativeDatePicker(', 'role="group" aria-label="Valor"');
  tem('function TelaConfig(', 'function SpendingGauge(', 'aria-label="Valor do ciclo"');
  tem('function TelaEntrada(', 'function TelaHistorico(', "aria-label={isGasto ? 'Descrição do gasto' : 'Descrição da entrada'}");
  tem('function TelaHistorico(', 'function TelaAnalise(', 'aria-label="Buscar lançamentos"');
  tem('function TabBar(', 'function JanelaRecusa(', '<nav aria-label="Navegação principal"');
  tem('function TabBar(', 'function JanelaRecusa(', "aria-current={active ? 'page' : undefined}");
});

test('A09: marcos e títulos de verdade', () => {
  const cabecalho = corpoDe('function ScreenHeader(', 'function MoneyInput(');
  assert.match(cabecalho, /<header[\s>]/);
  assert.match(cabecalho, /<h1[\s>]/);
  assert.match(corpoDe('function TelaPainel(', 'function TelaEntrada('), /<header[\s>]/);
  assert.match(corpoDe('function TelaConfig(', 'function SpendingGauge('), /<h1[\s>]/);
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('<main ref={scrollRef}'));
  assert.match(SCRIPT, /<h1[^>]*>Hoje Dá<\/h1>/);
  assert.match(SCRIPT, /<h1[^>]*>\s*Ciclo encerrado\s*<\/h1>/);
  assert.match(corpoDe('function OnboardingScreen(', 'const SK_NOTIF'), /<h1[^>]*>\s*Organize seus gastos<br \/>do dia a dia\s*<\/h1>/);
  for (const t of ['Esta semana', 'Resumo do ciclo', 'Últimos movimentos', 'Gasto por dia', 'Próximos dias']) {
    assert.match(SCRIPT, new RegExp(`<h2[^>]*>${t}</h2>`), t);
  }
});

// ── Task 4: "Como chegamos aqui?" com o número do painel (A05) ──────────────
const linhasDe = conta => plano(conta).linhas.map(l => [l.id, l.rotulo, l.valor]);

test('contaDoDia: as linhas somam o disponível do painel', () => {
  const { contaDoDia } = app();
  exige(contaDoDia, 'contaDoDia');
  const a = contaDoDia({ disponivelHoje: 198.2, valorDiarioBase: 50 }, 18.9, 0); // o caso da auditoria
  assert.equal(a.total, 198.2);
  assert.deepEqual(linhasDe(a), [['folga', 'Folga dos dias anteriores', 167.1], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
  // a entrada de hoje tem linha própria e não infla a folga
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 298.2, valorDiarioBase: 50 }, 18.9, 100)),
    [['folga', 'Folga dos dias anteriores', 167.1], ['entradas', 'Entradas de hoje', 100], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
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
    [['folga', 'Folga dos dias anteriores', 0.02], ['cota', 'Cota de hoje', 50], ['gasto', 'Gasto de hoje', -18.9]]);
  assert.deepEqual(linhasDe(contaDoDia({ disponivelHoje: 31.08, valorDiarioBase: 50 }, 18.9))[0],
    ['folga', 'Saiu do plano nos dias anteriores', -0.02]);
});

test('textosDaConta: título, subtítulo e nota não dizem o que as linhas não mostram', () => {
  const { contaDoDia, textosDaConta } = app();
  exige(textosDaConta, 'textosDaConta');
  const NEGATIVO = 'Você gastou mais do que tinha disponível hoje';
  const CONTA    = 'É o resultado da conta abaixo';
  const DA_FOLGA = 'É o que sobra da folga dos dias anteriores';
  const COM_COTA = 'É a folga dos dias anteriores mais o que sobra da cota de hoje';
  const SO_COTA  = 'É o que ainda sobra da sua cota de hoje';
  const COM = 'Você gastou mais do que o valor de hoje, então usamos sua folga acumulada para manter o plano equilibrado.';
  const SEM = 'Você gastou mais do que o valor de hoje e não havia folga acumulada para cobrir a diferença.';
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
  const aviso = corpoDe('function Snackbar(', 'class ErrorBoundary');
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
  const aviso = corpoDe('function Snackbar(', 'function baixarBackupDeEmergencia(');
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
  assert.ok(corpoDe('function ScreenHeader(', 'function MoneyInput(').includes('{abaixo}'));
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.ok(tela.includes('abaixo={confirmSaida && ('));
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
    { tela: 'config', cicloEmTroca: true }, { tela: 'config', configurado: false, cicloEmTroca: true },
    { tela: 'config', configurado: false }, { tela: 'painel', tutorial: true },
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
    state: { configurado: false }, prevStateRef: { current: anterior }, persistir() {},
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
  assert.equal((noApp.match(/voltarRef=\{voltarDoFormularioRef\}/g) || []).length, 3);
  assert.ok(!corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('setShowBreakdown'));
});

test('A10: cada janela do App tem lugar na ordem de fechar e sabe como fechar', () => {
  const { ORDEM_DE_FECHAR } = app();
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  const chaves = (de, ate) => [...noApp.slice(noApp.indexOf(de), noApp.indexOf(ate)).matchAll(/^ {4,8}(\w+):/gm)].map(m => m[1]).sort();
  assert.deepEqual(chaves('const aberto = {', 'const algoAberto'), plano(ORDEM_DE_FECHAR).sort());
  assert.deepEqual(chaves('const fechar = {', '}[destino.alvo]'), [...plano(ORDEM_DE_FECHAR), 'tutorial'].sort());
});

test('A10: sair da página com um valor por salvar pede confirmação, e só nesse caso', () => {
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  assert.match(tela, /const porSalvar = confirmSaida \|\| saidaDoFormulario\(\{[^}]*salvo: saved \}\) === 'perguntar';/);
  assert.match(tela, /if \(!porSalvar\) return;[\s\S]*?addEventListener\('beforeunload', segurar\);\s*return \(\) => window\.removeEventListener\('beforeunload', segurar\);\s*\}, \[porSalvar\]\);/);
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
