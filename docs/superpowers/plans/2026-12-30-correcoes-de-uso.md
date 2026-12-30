# Correções de uso (etapa 2A, antes do visual novo) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir onze defeitos de uso apontados pela auditoria de interface (A04, A05, A06, A07, A09, A10, A26, A28, A30, A31, A39) sem mudar o desenho das telas.

**Architecture:** Cada comportamento ganha uma função pura de topo em `src/main.jsx` (a tecla aplicada ao valor, a conta do dia, a decisão de sair do formulário, o destino do voltar), testada em Node por `tests/extrair.js`. Os componentes só chamam essas funções; o que é marcação (rótulos, marcos, títulos) é conferido por testes de texto-fonte. O voltar do navegador usa uma única entrada de reserva no histórico, comandada pelo `App`.

**Tech Stack:** React 18 + Vite 5 (existentes), `node --test`. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-30-correcoes-de-uso-design.md`. Ler também `CLAUDE.md` e `docs/superpowers/specs/2026-05-16-como-chegamos-aqui-design.md` (a Task 4 muda esse projeto; a seção 5 da spec diz o quê).

## Global Constraints

- Branch de trabalho: `etapa-2a-correcoes`. Este plano não publica nem junta nada em `main`.
- Componentes continuam em `src/main.jsx`. Nenhuma dependência nova.
- Sem infraestrutura nova de teste: `npm test` (`node --test`), funções puras carregadas por `tests/extrair.js` e verificações de texto-fonte no estilo de `tests/regressao.test.js`. Não existe teste que renderize tela.
- Função pura nova: `function nome(` na coluna 0, sem JSX, usando só `Math`, `Number`, `JSON` e outras funções puras. O nome entra em `NOMES` (`tests/regressao.test.js:11`).
- A ordem e os nomes das declarações que os testes recortam não mudam: `TelaConfig` < `SpendingGauge`; `UsoDoDiaBar` < `LembreteBackup`; `TelaPainel` < `TelaEntrada`; `TelaAnalise` < `DialogReiniciar`; `ErrorBoundary` < `TabBar`; `useSaida` < `JanelaSair`; `App` < `TrazerDados` < `ModoDeUso` < `PortaoDeSessao`; dentro do `App`, `handleIniciar` < `handleEntrada`, `handleEditar` < `handleSalvarEdicao` < `handleExcluir` < `handleNovoMes` < `handleCancelarNovoMes` < `handleEditarCiclo` < `handleVoltarParaOnboarding`, `handleImportFile` < `handleConfirmarImport` < `handleRecomecarDoZero` < `const renderTela`.
- Código novo do `App`: estados junto dos outros `useState`; funções e efeitos novos entre o fim de `renderTela` e `const showTabBar`. Nada novo entre os `handle*` acima: os testes executam esses trechos isolados.
- `calcStats` e `getStatusDiario` não mudam. `T` continua um `const` de topo só com literais.
- Textos na terminologia canônica do `CLAUDE.md`, em caixa normal, sem "→"; a palavra "online" não entra em texto.
- Data de hoje com `fmtDateKey`, nunca `toISOString().split('T')[0]`.
- Repositório público: exemplos e testes só com valores inventados; nenhum nome, e-mail ou chave.
- O desenho não muda: ao trocar uma tag (`div` por `header`, `span` por `h1`), o estilo inline fica idêntico.
- Testes novos vão no fim de `tests/regressao.test.js`, uma seção por tarefa, com `app()`, `exige`, `corpoDe` e `plano` que já existem lá.
- Em toda tarefa: "ver falhar" é `node --test tests/regressao.test.js` com os testes novos falhando e os antigos passando; "ver passar" é `npm test` e `npm run build` sem erro.
- Um commit por tarefa, só com os arquivos da tarefa: `git commit -m "<assunto da tarefa>" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"`.

Onde fica cada função nova: `comAlfa` logo depois de `textoCor`; `usoDoCiclo` e `contaDoDia` logo depois de `projecaoMargem`; `aplicarTecla`, `focoDoElemento` e `teclaDoValor` imediatamente antes de `MoneyInput`; `saidaDoFormulario`, `ORDEM_DE_FECHAR`, `destinoDoVoltar` e `acaoDaSentinela` no bloco "Próximo estado de cada ação do App", antes de `function App(`.

## Review Focus

1. **Enter duas vezes ou segurado:** o lançamento é gravado uma vez só. O botão "Confirmar" se protege com `disabled`; o teclado não passa por ele. → Task 7.
2. **Dias anteriores no negativo e cota com dízima (R$ 1.000 em 30 dias):** as linhas da folha somam exatamente o número do painel. → Task 4.
3. **Voltar com a pergunta aberta, ou logo depois de confirmar:** não descarta sem "Descartar" e não pergunta sobre o que já foi salvo, pela seta, por Esc ou pelo navegador. → Tasks 6 e 8.
4. **Tecla com o foco em outro lugar:** dígito com o foco na descrição ou na data não mexe no valor; Enter com o foco na seta de voltar não confirma; com uma janela por cima, nada chega ao valor. → Task 7.
5. **Página recarregada ou aberta por `/?action=gasto` com a entrada de reserva no histórico:** o voltar não fica preso nem exige toques a mais. → Task 8.

---

### Task 1: Porcentagem real no fechamento e título "Editar ciclo" (A28, A39)

**Files:**
- Modify: `src/main.jsx` (nova `usoDoCiclo`; `TelaFechamentoCiclo`, linhas 1314, 1377 e 1380; `TelaConfig`, linhas 810-812)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces: `usoDoCiclo(totalGastos: number, valorMensal: number): { pct: number, barra: number }`. `pct` é a porcentagem real, inteira; `barra` vai de 0 a 1.

- [ ] **Step 1: Testes que falham**

```js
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
```

- [ ] **Step 2: Rodar e ver falhar** — `função usoDoCiclo não existe` e o título sem a condição.
- [ ] **Step 3: Implementar** — `usoDoCiclo` e `'usoDoCiclo'` em `NOMES`. No fechamento, o rótulo mostra `pct` e a largura da barra usa `barra`; a base continua `state.valorMensal`. Em `TelaConfig`, só o texto do título muda (`initialConfig` só existe ao editar o ciclo atual); a pílula "Configuração" fica.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Commit** — `fix: porcentagem real no fechamento e título "Editar ciclo"`

---

### Task 2: Cor de categoria com transparência válida (A26)

**Files:**
- Modify: `src/main.jsx` (nova `comAlfa`; linhas 2443, 2446, 2468, 2471 e 3067)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces: `comAlfa(cor: string, alfaHex: string): string`.

Regras: cor `#RRGGBB` devolve `cor + alfaHex` (igual a hoje). Cor `oklch(...)` devolve a mesma cor com ` / a` antes do `)`, onde `a = Math.round(parseInt(alfaHex, 16) / 255 * 100) / 100`. Qualquer outro formato volta sem alteração.

- [ ] **Step 1: Testes que falham**

```js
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
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar** — `comAlfa`, `'comAlfa'` em `NOMES`, e os cinco usos trocados mantendo os mesmos alfas (`15` no fundo, `28` na sombra, `20` na Análise). Bordas e barras que usam `c.cor` puro não mudam. As definições de `CATS` e `INCOME_CATS` não mudam.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Commit** — `fix: categoria escolhida com o fundo da própria cor`

---

### Task 3: Foco visível, nomes e marcos (A31, A09)

**Files:**
- Modify: `src/main.jsx` (`ScreenHeader` 541-563; `MoneyInput` 599; `TelaConfig` 794, 810, 895-907; `WeeklyMiniChart` 1217; `TelaFechamentoCiclo` 1329, 1340; `TelaPainel` 2022-2027, 2218, 2266; `TelaEntrada` 2488-2494; `TelaHistorico` 2629-2631; `TelaAnalise` 2919, 3116 e os demais títulos de cartão; `DialogNotificacoes` 3495; `TabBar` 3599-3604; `App` 4210)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces: `ScreenHeader` com raiz `<header>` e título `<h1>` (a Task 6 mexe nele de novo).

O que muda, sempre com o mesmo estilo inline:

| Onde | Mudança |
|---|---|
| Linhas 907, 2494, 2631, 3495 | sai `outline: 'none'` |
| Setas de voltar (550, 794, 1329) | `aria-label="Voltar"` |
| `ScreenHeader` | raiz vira `<header>`; o título vira `<h1>` |
| `TelaPainel` | o bloco do cabeçalho (2022) vira `<header>`; "Hoje Dá" vira `<h1>`; "Resumo do ciclo" e "Últimos movimentos" viram `<h2>` |
| `WeeklyMiniChart` | "Esta semana" vira `<h2>` |
| `TelaConfig` | o título vira `<h1>`; o campo do valor ganha `aria-label="Valor do ciclo"` |
| `TelaFechamentoCiclo` | "Ciclo encerrado" vira `<h1>` |
| `TelaAnalise` | títulos de cartão (15px/800, como "Gasto por dia" e "Próximos dias") viram `<h2>` |
| `MoneyInput` | a raiz ganha `role="group" aria-label="Valor"` |
| `TelaEntrada`, descrição | `aria-label={isGasto ? 'Descrição do gasto' : 'Descrição da entrada'}` |
| `TelaHistorico`, busca | `aria-label="Buscar lançamentos"` |
| `TabBar` | raiz vira `<nav aria-label="Navegação principal">`; cada botão ganha `aria-current={active ? 'page' : undefined}` |
| `App` | a área de rolagem vira `<main ref={scrollRef} …>` |

- [ ] **Step 1: Testes que falham**

```js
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
  for (const t of ['Esta semana', 'Resumo do ciclo', 'Últimos movimentos', 'Gasto por dia', 'Próximos dias']) {
    assert.match(SCRIPT, new RegExp(`<h2[^>]*>${t}</h2>`), t);
  }
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar** — a tabela acima. Se uma tag nova mudar a posição de algo (por exemplo `span` em linha que vira bloco), acrescentar ao estilo o `display` que o elemento tinha.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Commit** — `fix: foco visível, nomes e marcos para teclado e leitor de tela`

---

### Task 4: "Como chegamos aqui?" com o número do painel (A05)

**Files:**
- Modify: `src/main.jsx` (nova `contaDoDia`; `CalculationBreakdownSheet` 1452-1698; `TelaPainel` 1999-2002 e 2328-2337)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces:
  - `contaDoDia(stats, gastosHoje = 0, entradasHoje = 0): { total: number, linhas: Array<{ id: 'folga' | 'entradas' | 'cota' | 'gasto', rotulo: string, valor: number }> }`
  - `CalculationBreakdownSheet({ stats, gastosHoje, entradasHoje, onClose })`

`contaDoDia` faz a conta em centavos inteiros (`Math.round(v * 100)`): `total` é `stats.disponivelHoje`, e a folga é o que falta para fechar, `folga = total − cota − entradas + gasto`. Devolve reais. Ordem das linhas: folga, entradas, cota, gasto. Folga e entradas não aparecem quando valem zero; cota e gasto aparecem sempre; o gasto entra com valor negativo. Rótulos: "Folga dos dias anteriores" (folga negativa: "Saiu do plano nos dias anteriores"), "Entradas de hoje", "Cota de hoje", "Gasto de hoje".

- [ ] **Step 1: Testes que falham**

```js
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
  for (const t of ["'Disponível hoje'", "'Saiu do plano'"]) assert.ok(folha.includes(t), t);
  for (const t of ['Ainda dá hoje', 'Ainda sobra no plano', 'usedPlanBuffer', 'Quanto foi usado da folga', 'folga restante']) assert.ok(!folha.includes(t), t);
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('entradasHoje'));
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar `contaDoDia`** e acrescentar `'contaDoDia'` a `NOMES`.
- [ ] **Step 4: Reescrever o miolo da folha**
  - A folha calcula `const conta = contaDoDia(stats, gastosHoje, entradasHoje)` e tira dela `total`, cota e gasto. O cabeçalho, o botão de fechar, a animação e o `useEsc` não mudam.
  - Bloco do alto: rótulo `total < 0 ? 'Saiu do plano' : 'Disponível hoje'`; valor `fmt(total)`, e no negativo `−` seguido de `fmt` do valor absoluto, como no painel. Cor e ícone continuam pelo sinal. Subtítulo: negativo, "Você gastou mais do que tinha disponível hoje"; gasto acima da cota, "É o que sobra da folga dos dias anteriores"; dentro da cota com folga, "É a folga dos dias anteriores mais o que sobra da cota de hoje"; dentro da cota sem folga, "É o que ainda sobra da sua cota de hoje".
  - A faixa de três pílulas (1559-1591) sai.
  - A nota "i" fica como está: só com gasto acima da cota, com os dois textos atuais (com folga positiva e sem).
  - Linhas: uma `CalcRow` por item de `conta.linhas`, na ordem, cada valor com o seu sinal (`+ R$ 167,10`, `− R$ 18,90`), e uma última linha com o rótulo e o valor do bloco do alto. Saem "Quanto você passou hoje", "Folga acumulada", "usamos parte dela:", "Quanto foi usado da folga" e a linha só informativa da folga. Os subtítulos de "Cota de hoje" e "Gasto de hoje" ficam.
  - `TelaPainel`: calcular `entradasHoje` como `gastosHoje`, com `t.tipo === 'extra'`, e passar `stats`, `gastosHoje` e `entradasHoje`. `accBufferStart` continua, porque a `UsoDoDiaBar` o usa.
- [ ] **Step 5: Rodar e ver passar**
- [ ] **Step 6: Commit** — `fix: "Como chegamos aqui?" abre com o mesmo número do painel`

---

### Task 5: Aviso inferior anunciado, com mais tempo e sem cobrir janela (A30)

**Files:**
- Modify: `src/main.jsx` (novo `TEMPO_AVISO_COM_ACAO` antes de `function Snackbar(`; `Snackbar` 3516-3533; no `App`, `showSnackbar` 4014 e bloco novo depois de `renderTela`)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces:
  - `const TEMPO_AVISO_COM_ACAO = 7000`
  - No `App`: `const aberto = { recusa, sairDaConta, terminar, restaurar, recomecar, novoCiclo, lembretes, menu }` (booleanos), `const algoAberto = Object.values(aberto).some(Boolean)` e `function fecharAviso()`. A Task 8 usa `aberto`.

Valores de `aberto`, iguais às condições que já desenham cada janela: `recusa: Boolean(showRecusa && envio?.bloqueada)`, `sairDaConta: Boolean(janelaSair)`, `terminar: Boolean(showTerminar && onTerminarDeTrazer)`, `restaurar: Boolean(importPending)`, `recomecar: showConfirmRecomecar`, `novoCiclo: showNovoMes`, `lembretes: showNotif`, `menu: showMenu`.

- [ ] **Step 1: Testes que falham**

```js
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
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - `'TEMPO_AVISO_COM_ACAO'` em `NOMES`. `showSnackbar` passa a ter `duration = action ? TEMPO_AVISO_COM_ACAO : 4000`; as chamadas que já informam o tempo não mudam. `handleExcluir` não é tocado.
  - `Snackbar`: `role="status"` no texto da mensagem. O botão de ação ganha `minWidth: 44, minHeight: 44` e margem negativa que compense, para o aviso continuar com a altura de hoje.
  - `fecharAviso()` zera o aviso e o temporizador (`snackTimerRef`). O efeito é `React.useEffect(() => { if (algoAberto) fecharAviso(); }, [algoAberto]);`: só roda quando `algoAberto` muda, então um aviso que nasce com a janela já aberta (como "Sem internet…" sobre "Restaurar backup?") continua visível. A condição `!showRecusa` do desenho do aviso fica.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Commit** — `fix: aviso inferior anunciado, com mais tempo e sem cobrir janela`

---

### Task 6: Sair do lançamento com a pergunta à vista (A06, A07)

**Files:**
- Modify: `src/main.jsx` (nova `saidaDoFormulario`; `ScreenHeader` 541-563; `TelaEntrada` 2358-2363 e 2390-2416)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces:
  - `saidaDoFormulario({ editando, inicial, atual, perguntando = false, salvo = false }): 'sair' | 'perguntar' | 'esperar'`, com `inicial` e `atual` no formato `{ valor: number, descricao: string, categoria: string, data: 'AAAA-MM-DD' }`
  - `ScreenHeader({ title, onBack, right, abaixo })`
  - `handleBack()` de `TelaEntrada` continua com esse nome (as Tasks 7 e 8 o chamam).

Regras, nesta ordem: `perguntando` ou `salvo` devolve `'esperar'`. Lançamento novo: `'perguntar'` se o valor em centavos for maior que zero, senão `'sair'` (a regra de hoje). Edição: `'perguntar'` se o valor em centavos, a descrição sem espaços nas pontas, a categoria ou a data forem diferentes de `inicial`, senão `'sair'`.

- [ ] **Step 1: Testes que falham**

```js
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
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - `saidaDoFormulario` e o nome em `NOMES`.
  - `ScreenHeader`: o `<header>` passa a ser só o contêiner preso (`position: 'sticky'`, `top: 0`, `zIndex: 10`); dentro dele, a linha atual com os mesmos estilos e, abaixo, `{abaixo}`.
  - `TelaEntrada`: guardar num `useRef`, na montagem, os valores iniciais do formulário (valor, descrição, a categoria do tipo em uso, data). `handleBack` chama `saidaDoFormulario` com `perguntando: confirmSaida` e `salvo: saved`: `'perguntar'` abre a pergunta, `'sair'` chama `onVoltar()`, `'esperar'` não faz nada. A faixa da pergunta, com o mesmo desenho, passa a ser a propriedade `abaixo` do cabeçalho e ganha `role="alert"`. "Continuar" e "Descartar" não mudam.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Commit** — `fix: sair do lançamento pergunta à vista, também na edição`

---

### Task 7: Teclado físico no valor (A04)

**Files:**
- Modify: `src/main.jsx` (novas `aplicarTecla`, `focoDoElemento`, `teclaDoValor`; `MoneyInput` 566-632; `TelaEntrada`: `salvar` 2373, `<MoneyInput` 2432, campo de descrição 2488)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `handleBack()` (Task 6).
- Produces:
  - `aplicarTecla(raw: string, tecla: string): { raw: string, limite: boolean }` — `raw` é o texto de centavos do `MoneyInput`; `tecla` é `'0'` a `'9'`, `'⌫'` ou `'C'`.
  - `focoDoElemento(el): 'livre' | 'botao' | 'campo'`
  - `teclaDoValor(evento: { key, ctrlKey, metaKey, altKey, repeat }, foco): '0'…'9' | '⌫' | 'confirmar' | 'voltar' | null`
  - `MoneyInput({ value, onChange, onConfirmar, onVoltar, wrapperStyle, valueStyle })`

`focoDoElemento`: `'campo'` para `TEXTAREA`, `SELECT`, elemento com `isContentEditable` e `INPUT` que não seja dos tipos `button`, `submit`, `reset`, `checkbox`, `radio` ou `file`; senão `'botao'` se `tabIndex >= 0`; senão `'livre'`.

- [ ] **Step 1: Testes que falham**

```js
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
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar as três funções** e os nomes em `NOMES`. `aplicarTecla` reproduz o `pressKey` atual, sem mudar regra (inclusive o limite de 7 dígitos).
- [ ] **Step 4: Ligar ao `MoneyInput` e à `TelaEntrada`**
  - `pressKey(k)` passa a usar `aplicarTecla`, mantendo a atualização por função (`setRaw(r => aplicarTecla(r, k).raw)`) e o aviso "O valor máximo é R$ 99.999,99" quando `limite` for verdadeiro.
  - Um efeito registra `keydown` em `window` enquanto o `MoneyInput` está na tela. A cada tecla: se existir `document.querySelector('[aria-modal="true"]')`, não faz nada; senão `const tecla = teclaDoValor(e, focoDoElemento(document.activeElement))`; `null` não faz nada; nos outros casos `e.preventDefault()` e: `'confirmar'` chama `onConfirmar`, `'voltar'` chama `onVoltar`, o resto vai para `pressKey`. As funções recebidas ficam num `ref` atualizado a cada render, para a tecla usar sempre a versão atual.
  - `TelaEntrada`: `<MoneyInput value={valor} onChange={setValor} onConfirmar={salvar} onVoltar={handleBack} />`; `salvar()` começa com `if (saved || !valor || valor <= 0) return;`; o campo de descrição ganha `onKeyDown` que chama `salvar()` em Enter sem repetição.
- [ ] **Step 5: Rodar e ver passar**
- [ ] **Step 6: Commit** — `feat: teclado físico no valor do lançamento`

---

### Task 8: Voltar do navegador fecha a janela e volta uma tela (A10)

**Files:**
- Modify: `src/main.jsx` (novas `ORDEM_DE_FECHAR`, `destinoDoVoltar`, `acaoDaSentinela`; `useSaida` 3680-3687; `TelaPainel` 2001, 2148 e 2328-2337; `TelaEntrada`; no `App`: estado novo, `aberto`, `renderTela` 4191-4197 e bloco novo depois dele)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `aberto` (Task 5), `handleBack()` (Task 6), `CalculationBreakdownSheet({ stats, gastosHoje, entradasHoje, onClose })` (Task 4).
- Produces:
  - `const ORDEM_DE_FECHAR = ['recusa', 'sairDaConta', 'terminar', 'restaurar', 'recomecar', 'novoCiclo', 'lembretes', 'menu', 'conta']`
  - `destinoDoVoltar({ tela, aberto = {}, tutorial = false, configurado = true, cicloEmTroca = false })` devolve `{ acao: 'fechar', alvo }`, `{ acao: 'formulario' }`, `{ acao: 'tela', tela: 'painel' }`, `{ acao: 'cancelarCiclo' }` ou `{ acao: 'sair' }`
  - `acaoDaSentinela(tem: boolean, precisa: boolean): 'empurrar' | 'consumir' | 'nada'`
  - `useSaida` devolve também `fecharSaida`; `TelaPainel` recebe `contaAberta`, `onAbrirConta`, `onFecharConta`; `TelaEntrada` recebe `voltarRef`.

Regras de `destinoDoVoltar`, nesta ordem:
1. O primeiro nome de `ORDEM_DE_FECHAR` verdadeiro em `aberto`: `{ acao: 'fechar', alvo }`.
2. `tutorial`: com `configurado`, `{ acao: 'fechar', alvo: 'tutorial' }`; sem, `{ acao: 'sair' }`.
3. `tela === 'config'` ou `!configurado`: com `cicloEmTroca`, `{ acao: 'cancelarCiclo' }`; senão, com `configurado`, `{ acao: 'tela', tela: 'painel' }`; senão `{ acao: 'sair' }`.
4. `gasto`, `extra` ou `editar`: `{ acao: 'formulario' }`.
5. `historico`, `analise` ou `fechamento`: `{ acao: 'tela', tela: 'painel' }`.
6. O resto (painel): `{ acao: 'sair' }`.

- [ ] **Step 1: Testes que falham**

```js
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

test('acaoDaSentinela: uma entrada de reserva, só enquanto há para onde voltar', () => {
  const { acaoDaSentinela } = app();
  exige(acaoDaSentinela, 'acaoDaSentinela');
  assert.equal(acaoDaSentinela(false, true), 'empurrar');
  assert.equal(acaoDaSentinela(true, false), 'consumir');
  assert.equal(acaoDaSentinela(true, true), 'nada');
  assert.equal(acaoDaSentinela(false, false), 'nada');
});

test('A10: o App liga o voltar do navegador à função que decide', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ["window.addEventListener('popstate'", "history.pushState({ hd: 'voltar' }, '')", "history.state?.hd === 'voltar'",
    'destinoDoVoltar(', 'acaoDaSentinela(', 'conta: contaAberta', 'setPops(']) assert.ok(noApp.includes(t), t);
  // a entrada de reserva só entra depois de limpar /?action=
  assert.ok(noApp.indexOf("history.replaceState(null, '', '/')") < noApp.indexOf('history.pushState('));
  assert.equal((noApp.match(/voltarRef=\{voltarDoFormularioRef\}/g) || []).length, 3);
  assert.ok(!corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('setShowBreakdown'));
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar as funções puras** e os três nomes em `NOMES`.
- [ ] **Step 4: Subir para o `App` o que o voltar precisa alcançar**
  - "Como chegamos aqui?": o estado sai de `TelaPainel` e vira `const [contaAberta, setContaAberta]` no `App`; o painel abre com `onAbrirConta` e a folha fecha com `onFecharConta`. `aberto` ganha `conta: contaAberta`. O literal `lembrarBackup={deveLembrarBackup(state, backupInfo, new Date(), Boolean(sinc))}` não muda.
  - `useSaida` devolve `{ pedirSaida, fecharSaida, janelaSair }`; o texto `useSaida(sinc, onSair)` e `{janelaSair}` continuam no `App`.
  - `TelaEntrada` recebe `voltarRef` e, a cada render, guarda nele o `handleBack` (limpa ao sair da tela). O `App` cria `voltarDoFormularioRef` e o passa às três chamadas de `<TelaEntrada`.
- [ ] **Step 5: Ligar o histórico, no bloco depois de `renderTela`**

```js
const destino = destinoDoVoltar({ tela, aberto, tutorial: !onboardingVisto, configurado: state.configurado, cicloEmTroca: Boolean(prevStateRef.current) });
const precisaDeSentinela = !faltaConta && destino.acao !== 'sair';
// voltarUmPasso(): executa `destino` (ver a lista abaixo)
// sentinelaRef começa em: history.state?.hd === 'voltar'   (página recarregada com a entrada no histórico)
// popstate: se ignorarPopRef, zera e sai; senão sentinelaRef = false, voltarUmPasso(), setPops(n => n + 1)
// efeito em [precisaDeSentinela, pops], conforme acaoDaSentinela(sentinelaRef.current, precisaDeSentinela):
//   'empurrar': history.pushState({ hd: 'voltar' }, ''); sentinelaRef = true
//   'consumir': sentinelaRef = false; ignorarPopRef = true; history.back()
// ao desmontar o App com a entrada no histórico: history.back()
```

  `voltarUmPasso()`: `fechar` chama o fechamento que cada janela já tem (`recusa`: `setShowRecusa(false)`; `sairDaConta`: `fecharSaida()`; `terminar`: `setShowTerminar(null)`; `restaurar`: `setImportPending(null)`; `recomecar`: `closeRecomecarDialog()`; `novoCiclo`: `setShowNovoMes(false)`; `lembretes`: `setShowNotif(false)`; `menu`: `setShowMenu(false)`; `conta`: `setContaAberta(false)`; `tutorial`: `handleOnboardingVisto()`); `formulario` chama `voltarDoFormularioRef.current`, ou `setTela(TELAS.painel)` se estiver vazio; `tela` chama `setTela`; `cancelarCiclo` chama `handleCancelarNovoMes()`. O ouvinte de `popstate` é registrado uma vez e lê a versão atual de `voltarUmPasso` por um `ref`. O `setPops` existe para repor a entrada quando o voltar não muda de tela (a pergunta "Sair sem salvar?").
- [ ] **Step 6: Rodar e ver passar**
- [ ] **Step 7: Commit** — `feat: voltar do navegador fecha a janela e volta uma tela`

---

### Task 9: Conferência no navegador e registro no `CLAUDE.md`

**Files:**
- Modify: `CLAUDE.md`
- Capturas (fora do repositório, pasta já ignorada): `.superpowers/auditoria/png/depois/`

- [ ] **Step 1: Subir o app sem login** — `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite --port 5192 --strictPort`. A primeira tela tem de ser a do app, sem a de login; se o login aparecer, as variáveis não ficaram vazias.
- [ ] **Step 2: Montar o cenário**, pelo próprio app ou importando um backup criado na hora fora do repositório, só com valores inventados: ciclo de R$ 1.500,00 em 30 dias iniciado há 4 dias, gastos de dias anteriores somando R$ 32,90 e um gasto de R$ 18,90 hoje. O painel deve mostrar "Disponível hoje R$ 198,20".
- [ ] **Step 3: Conferir em 390×844**, sem erro no console:
  - **A05:** a folha abre com "Disponível hoje R$ 198,20" e as linhas + R$ 167,10, + R$ 50,00, − R$ 18,90. Lançar uma entrada hoje: aparece "Entradas de hoje" e o número continua igual ao do painel. Gastar até ficar negativo: mesmo número, com sinal, e as linhas somam. Captura `m-como-chegamos-folga.png`, ao lado da de antes (`.superpowers/auditoria/png/m-como-chegamos-folga.png`).
  - **A06:** em "Gastei", digitar um valor, rolar a tela e voltar: a pergunta aparece inteira junto do cabeçalho. Voltar de novo: nada muda. "Continuar" fecha a pergunta; "Descartar" sai. Captura `m-gastei-voltar-com-aviso.png`, ao lado de `m-gastei-voltar-sem-aviso-visivel.png`.
  - **A07:** editar um lançamento, mudar a descrição e voltar: "Descartar as alterações?". Sem mudar nada, voltar sai direto.
  - **A26:** em "Gastei" e "Recebi", a categoria escolhida tem o fundo claro da própria cor; na Análise, o quadrado do ícone também. Captura `m-gastei.png`, ao lado da de antes.
  - **A28:** com um ciclo encerrado de R$ 1.500,00 e gastos de R$ 1.692,90, o fechamento mostra "113%" e a barra cheia, sem estourar.
  - **A30:** apagar um lançamento: o aviso fica cerca de 7 s, tem a altura de antes e "Desfazer" funciona. Com o aviso na tela, abrir o menu: o aviso some. "Restaurar backup?" abre sem aviso por cima.
  - **A39:** menu, "Editar ciclo": o título é "Editar ciclo". Em "Novo ciclo", continua "Defina o valor do ciclo".
  - **A10:** voltar do navegador em "Gastei" vai ao painel; com o menu aberto, fecha o menu; com "Como chegamos aqui?" aberta, fecha a folha; em Histórico, editar e voltar retorna ao Histórico; com valor digitado, o primeiro voltar pergunta e o segundo não sai; no painel, sai do app. Abrir `/?action=gasto`: voltar vai ao painel e o seguinte sai. Recarregar a página numa tela interna: o voltar seguinte não fica preso.
- [ ] **Step 4: Conferir em 1440×900**
  - **A04:** em "Gastei", digitar 4590 mostra R$ 45,90; Backspace apaga; Enter confirma e o Histórico tem um lançamento só; Esc com valor digitado abre a pergunta. Com o foco na descrição, dígitos vão para a descrição e Enter confirma. Com o foco na seta, Enter volta e não lança. Com o calendário aberto, Esc fecha o calendário; anotar se a pergunta também abrir.
  - **A31:** com Tab, descrição, busca, valor do ciclo e hora do lembrete mostram o contorno inteiro, sem corte. Anotar se o valor do ciclo ficar com dois contornos.
  - **A09:** no painel de acessibilidade do navegador, cada tela tem um `h1`, há `main` e navegação com a aba atual marcada, e as setas se chamam "Voltar".
  - As teclas desenhadas, as cores e as posições estão iguais às capturas de antes, fora os pontos marcados **Aparece** na spec.
- [ ] **Step 5: Corrigir o que falhar** — teste que falha primeiro, na seção da tarefa dona, e commit próprio `fix: …`. O que for decisão de desenho (os dois "anotar" acima) vai para o dono em vez de ser decidido aqui.
- [ ] **Step 6: Registrar no `CLAUDE.md`**, em "Decisões de UX":
  - "Voltar do navegador e do Android: `destinoDoVoltar` decide (fecha a janela de cima, depois volta uma tela; no painel, sai). Janela nova entra em `ORDEM_DE_FECHAR` e em `aberto`; tela nova, em `destinoDoVoltar`."
  - "'Como chegamos aqui?' abre com o mesmo número do painel; as linhas vêm de `contaDoDia` e somam o `disponivelHoje`."
  - "Sair de um lançamento: `saidaDoFormulario` decide se pergunta; a pergunta fica presa ao cabeçalho."
  - "Valor do lançamento aceita teclado físico (`teclaDoValor`, `aplicarTecla`)."
  - "Cor de categoria é `oklch`: transparência só por `comAlfa`, nunca alfa colado."
- [ ] **Step 7: Rodar** `npm test` e `npm run build`.
- [ ] **Step 8: Commit** — `docs: correções de uso registradas no CLAUDE.md`

---

## Fora deste plano

Paleta, gradientes, ícones, moldura de celular no computador, trilho lateral, layout em colunas, foto de perfil, componente único de janela (A08), contraste (A13, A14), tamanhos de fonte e de toque (A15, A16) e qualquer achado da auditoria que não esteja nas Tasks 1 a 8. Tudo isso é da entrega seguinte (`docs/superpowers/specs/2026-12-30-visual-novo-e-computador-design.md`). Publicar e juntar em `main` também ficam fora: dependem do OK do dono.
