# Visual novo e versão de computador (etapa 2A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao Hoje Dá as cores e a escala aprovadas pelo dono, um layout de computador de verdade (trilho lateral e colunas, sem moldura de celular) e a foto de quem está usando, sem mudar nenhum cálculo.

**Architecture:** As mesmas telas se arrumam por largura: `decidirLayout(largura, altura)` devolve `{ formato, baixo }` e cada tela dispõe os mesmos blocos em uma, duas ou três colunas. `T` continua um `const` de literais, agora com tokens por papel (marca, estado, gradiente) e de escala (raio, sombra, texto). Todas as sobreposições passam por um componente único, `Janela`, sobre `<dialog>`. O que é decisão vira função pura com teste em tabela; o que é ligação tem teste de texto-fonte; o que é aparência é conferido no navegador contra o desenho.

**Tech Stack:** React 18 + Vite 5, estilos em linha em `src/main.jsx`, `node --test`. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-30-visual-novo-e-computador-design.md`

## Global Constraints

- **Ramo e publicação.** Trabalho no ramo `etapa-2a-visual`, um commit por tarefa. Nada é publicado, juntado em `main` nem enviado para produção sem a palavra do dono. O app precisa continuar utilizável ao fim de cada tarefa: `npm test` e `npm run build` passam e nenhuma tela fica quebrada.
- **Repositório público.** Nenhum nome, e-mail, foto, valor ou chave real em código, teste, documento ou exemplo. Exemplos usam `'Pessoa Exemplo'`, `pessoa@exemplo.test`, `https://exemplo.test/foto.png`. Nomes, valores e e-mail que aparecem nos desenhos são inventados: o app mostra os textos e os números dele.
- **Dependências.** Produção: só `react`, `react-dom`, `@supabase/supabase-js`. Sem framework de CSS, sem pacote de ícones, sem devDependency nova. Ícones e gráficos são SVG escritos no código.
- **Nenhum cálculo muda.** `calcStats`, `getStatusDiario`, `projecaoMargem`, `usoDoCiclo`, `contaDoDia`, `textosDaConta` e os testes deles ficam como estão. Continuam funcionando, com os testes que já existem: `comAlfa`, `saidaDoFormulario`, `aplicarTecla`, `focoDoElemento`, `teclaDoValor`, `ORDEM_DE_FECHAR`, `destinoDoVoltar`, `aposVoltar`, `niveisAbertos`, `ajusteDoHistorico`, `passosDaPessoa`; o aviso de baixo sempre montado, com um único `role="status"`; a pergunta "Sair sem salvar?" presa ao cabeçalho (`abaixo`); o `beforeunload` com lançamento não salvo. Janela nova entra em `ORDEM_DE_FECHAR`, em `aberto` e no mapa `fechar`; tela nova, em `destinoDoVoltar` e em `aposVoltar`. Este plano não cria chave nova de janela nem tela nova.
- **Testes existentes nunca são apagados.** Quando uma tarefa reescreve a marcação que um teste de texto-fonte lê, ela reescreve o teste no mesmo commit para proteger o mesmo comportamento, e a tarefa diz qual. Se outro teste existente falhar fora dessa lista, pare e relate: não apague nem afrouxe.
- **Âncoras que não mudam de nome nem de ordem** (os testes recortam `src/main.jsx` entre elas): `ScreenHeader` < `MoneyInput` < `NativeDatePicker`; `TelaConfig` < `SpendingGauge`; `TelaFechamentoCiclo` < `CalculationBreakdownSheet` < `UsoDoDiaBar` < `LembreteBackup`; `TelaPainel` < `TelaEntrada` < `TelaHistorico` < `TelaAnalise` < `DialogReiniciar`; `OnboardingScreen` < `const SK_NOTIF`; `Snackbar` < `function baixarBackupDeEmergencia(` < `class ErrorBoundary` < `TabBar` < `JanelaRecusa`; `useSaida` < `JanelaSair`; `App` < `TrazerDados` < `ModoDeUso` < `PortaoDeSessao`. Dentro do `App`: `handleIniciar` < `handleEntrada` < `const [editReturnTela` < `handleEditar` < `handleSalvarEdicao` < `handleExcluir` < `handleNovoMes` < `handleCancelarNovoMes` < `handleEditarCiclo` < `handleVoltarParaOnboarding`; `handleImportFile` < `handleConfirmarImport` < `handleRecomecarDoZero` < `const renderTela`; o último `{appContent}` vem depois de `if (faltaConta) return <TelaEspera`; `<main ref={scrollRef}` continua existindo.
- **Onde entra código novo.** Componente de uso geral: entre `ScreenHeader` e o comentário `// ─── Teclado numérico reutilizável`. `Trilho`: logo depois de `TabBar`. Função pura de regra: logo depois de `const ESPERA_DO_HISTORICO`, antes do comentário do `App`. No `App`: estado e `useLayout()` junto dos outros `useState`; função e efeito novos entre o fim de `renderTela` e `const showTabBar`. Toda função pura nova declarada na coluna 0 entra na lista `NOMES` de `tests/regressao.test.js`.
- **Textos.** Terminologia canônica do `CLAUDE.md` ("ciclo", "cota", "margem", "planejado", "Saiu do plano", "Novo ciclo"; estados Passou, Apertado, No plano, Com folga). Rótulos em caixa normal, sem `textTransform: 'uppercase'` e sem "→". Data de hoje só por `fmtDateKey(new Date())`. Título de cartão continua um `<h2 …>Texto</h2>` escrito no lugar, em `T.fTitulo` e peso 800 (um teste procura o texto dentro do `<h2>`): não vira componente que recebe o título por propriedade.
- **`CLAUDE.md`.** Quando uma tarefa muda uma decisão documentada ali, o `CLAUDE.md` muda no mesmo commit.
- **Commit.** `git commit -m "<assunto>" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>"`.

### Tokens (`T`, em `src/main.jsx`)

`T` é um `const` de topo só com literais (o teste o extrai sozinho: nada de referência a outra constante). Esta é a paleta suave aprovada; a Task 1 a coloca no código e as demais só a usam.

```js
const T = {
  // superfícies e texto
  bg: '#F5F5F8', bgAlt: '#EDEDF2', bgSuave: '#F8F8FB', card: '#FFFFFF', sep: '#E6E6EE',
  text: '#0F172A', textSec: '#5B6678', textTer: '#5D6B82',
  // marca: ação principal, item ativo, links, foco
  marca: '#5464CE', marcaTexto: '#4250B4', marcaClara: '#EEF0FF', marcaMedia: '#BFC5FA', tinta: '#29327B',
  acento: '#F1A290', lancarTexto: '#3A1206', avisoFundo: '#1E293B',
  // estado ("No plano" veste a marca; os desvios, verde, amarelo e vermelho)
  noPlano: '#4250B4',
  green: '#509F74', greenLight: '#EAF7F0', greenText: '#1F7A4D',
  yellow: '#DFB965', yellowLight: '#FFF7E3', yellowText: '#8A6400',
  red: '#D36C73', redLight: '#FDECEF', redText: '#C23B4B',
  // gradientes: tokens à parte, nunca recebem transparência colada
  gradTopo: 'linear-gradient(135deg, #2F50B1 0%, #4F59C6 48%, #7651CC 100%)',
  brilhoTopo: 'radial-gradient(44% 62% at 60% 0%, rgba(255,150,140,0.20) 0%, rgba(255,150,140,0) 100%)',
  gradBotao: 'linear-gradient(135deg, #3958BF 0%, #6A4FC7 100%)',
  gradLancar: 'linear-gradient(135deg, #F6CBAE 0%, #F1A589 100%)',
  // escala
  rP: 12, rM: 20, rG: 28, rPilula: 999,
  sombra: '0 8px 24px rgba(15,23,42,0.07)', sombraAlta: '0 14px 36px rgba(15,23,42,0.10)',
  sombraBotao: '0 8px 24px rgba(79,70,229,0.24)', sombraLancar: '0 8px 18px rgba(255,150,110,0.36)',
  fNav: 11, fPeq: 12, fTexto: 14, fForte: 16, fTitulo: 18, fTela: 24, fNumero: 48, toque: 44,
  font: /* o valor de hoje */, border: '1px solid #E6E6EE',
  // r8 … r28: ficam como estão até a Task 13
};
```

- **Papéis.** Preenchimento de marca (barra de hoje, item ativo, foco): `T.marca`. Link, ícone ativo e número de marca: `T.marcaTexto`. Fundo de item ativo e de pílula: `T.marcaClara`. Trilho de barra, borda e "dias anteriores": `T.marcaMedia`. A faixa do topo é `` `${T.brilhoTopo}, ${T.gradTopo}` ``. Texto sobre gradiente é `#FFFFFF` sólido. Texto colorido sai sempre de `textoCor(cor)`. `T.green`, `T.yellow`, `T.red`, `T.acento` e `T.marcaMedia` nunca são cor de texto; botão cheio com texto branco usa `T.gradBotao` ou um tom de texto como fundo (`T.marcaTexto`, `T.greenText`, `T.redText`).
- **Gradiente só em:** faixa do topo, botão principal de cada tela ("Gastei!", "Confirmar"), botão de lançar (pêssego), login, fechamento do ciclo e boas-vindas. Cartões são brancos.
- **Transparência** só por `comAlfa(cor, 'XX')`, nunca alfa colado em template.
- **A escala vence o desenho.** Os desenhos têm medidas soltas; no código cada medida encosta no token mais perto. Texto: até 13 → `fPeq`; 14–15 → `fTexto`; 16–17 → `fForte`; 18–21 → `fTitulo`; 22–34 → `fTela`; 36 ou mais → `fNumero` (ou `tamanhoDoNumero`); `fNav` só nos nomes da navegação. Raio: até 14 → `rP`; 16–22 → `rM`; 24–28 → `rG`; pílula → `rPilula`; círculo → `'50%'`; raio composto vai em template com os tokens. Sombra: cartão `sombra`; o que fica por cima (cartão principal, janela, aviso) `sombraAlta`; os dois botões em gradiente têm a própria; anel (`0 0 0 Npx cor`) é livre e vem primeiro. `padding`, `margin` e `gap`: múltiplos de 4 (0 a 3 livres para ajuste fino). Todo alvo de clique ou toque mede pelo menos 44×44 (`T.toque`).
- **Em trecho refeito** não sobra cor solta (só `#FFFFFF`), `T.rNN` antigo nem medida fora da escala: o teste da tarefa aplica `foraDaEscala` ao trecho. A regra vale também onde a expressão escapa do padrão do teste.

### Testes

- `tests/regressao.test.js` carrega as funções de verdade de `src/main.jsx`. Já existem no topo do arquivo (não redeclarar): `test`, `assert`, `SCRIPT` (o texto de `src/main.jsx`), `NOMES`, `app(opts)`, `exige(fn, nome)`, `dateFixa`, `corpoDe(inicio, fim)`, `lerTela(nome)` (lê `src/telas/<nome>`), `plano(v)` (objeto da função como objeto comum), `linhasDeCodigo()`. A Task 1 acrescenta `ler`, `FONTES`, `componente`, `contraste`, `sobrepor`, `paradas`, `medidasSoltas`, `coresSoltas`, `foraDaEscala` (código na Task 1); `componente(nome)` devolve o texto de uma declaração `function nome(` até a próxima declaração de topo.
- Os testes de cada tarefa vão no fim do arquivo, numa seção `// ── Visual novo, Task N: … ──`.
- "Rodar e ver falhar": `node --test tests/regressao.test.js` (os testes novos falham, os antigos passam). "Rodar e ver passar": `npm test` e `npm run build`.

### Desenhos

Ficam fora do git, em `.superpowers/mockups/etapa-2-casa/`: páginas em `etapa-2a/*.html` (abrir com `?tema=a&mais=pessego&suave=1`), estilos em `base.css`, `etapa-2a/2a.css` e `etapa-2a/hoje-computador.css`, capturas aprovadas em `png/etapa-2a/*.png`. Cada tarefa diz qual desenho seguir. Do desenho saem a ordem dos blocos, as proporções e as cores por papel; as medidas passam pela escala acima; os textos e as condições são os que o app já tem, salvo quando a tarefa diz o texto novo.

### Conferência no navegador

Nada é desenhado nos testes: toda tarefa que muda tela termina conferindo no navegador.

1. Subir o app sem login: `VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= npx vite --port 5192 --strictPort`. A primeira tela tem de ser a do app; se aparecer o login, as variáveis não ficaram vazias. Ao terminar, pare só o servidor que você subiu.
2. Cenário inventado, montado pelo próprio app ou importando pelo menu um backup criado na hora fora do repositório (para o formato, exporte um e edite): ciclo de R$ 1.500,00 em 30 dias iniciado há 11 dias, uma entrada de R$ 60,00 em dia anterior, uns doze gastos em categorias variadas (dois hoje) e um ciclo anterior encerrado.
3. Dirigir com Playwright (a ferramenta de navegador da sessão; não entra no `package.json`) nas seis janelas da spec: 390×844, 844×390, 768×1024, 1366×768, 1440×900, 1920×1080. As capturas são sempre nas seis; quando o passo da tarefa cita uma janela, é ali que se faz aquela conferência a mais. Em cada uma: sem erro no console, sem rolagem lateral (`document.documentElement.scrollWidth <= innerWidth`), todo botão, link e campo visível com 44×44 ou mais, e a captura ao lado do desenho da tarefa. Capturas em `.superpowers/auditoria/png/etapa-2a/task-N/` (pasta ignorada pelo git).
4. O que só existe com login (foto, "Sair", "Modo de uso", telas de entrada) não abre desse jeito. A decisão fica numa função pura com teste, a ligação num teste de texto-fonte, e o dono confere no endereço de teste depois de publicado; a tarefa anota isso no relato.
5. Defeito achado: teste que falha primeiro, depois a correção, no mesmo commit da tarefa. O que for decisão de desenho vai para o dono em vez de ser decidido ali.

## Review Focus

1. Número grande ou negativo em "Disponível hoje" (R$ 12.345,67 negativo, R$ 1.000.000,00): continua inteiro dentro do cartão, no celular estreito e na coluna do computador → Task 6 (`tamanhoDoNumero`).
2. Esc duas vezes seguidas, ou Esc com "Sair sem salvar?" na tela: a janela continua aberta, nada é descartado e o foco volta a quem a abriu → Task 4 (a `Janela`) e Task 9 (o formulário dentro dela).
3. Valor colado ou digitado com vírgula no campo do computador ("12,50", "1.234,56", "R$ 45,90", oito dígitos): dá o mesmo valor do teclado desenhado, nunca cem vezes mais nem menos → Task 9 (`valorDigitado`, `valorColado`).
4. Foto que não carrega, conta sem nome, só com e-mail, ou endereço de foto que não é `https`: aparece a inicial num círculo; sem login, a engrenagem → Task 5 (`avatarDaPessoa`).
5. Girar o celular ou redimensionar a janela com um lançamento preenchido ou uma janela aberta: o que foi digitado continua lá → Task 9 (`key="lancamento"`) e Task 4.

---

### Task 1: Paleta por papel, escala e contraste

**Files:**
- Modify: `src/main.jsx` (`T`, `COR_DE_TEXTO` e cada uso de azul), `src/telas/TelaLogin.jsx`, `src/telas/TelaModoUso.jsx`, `src/telas/TelaTrazerDados.jsx`, `src/estilos.css`, `index.html`, `vite.config.js`, `CLAUDE.md`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces: `T` como em Global Constraints (sem nenhuma chave `blue*`; `shadow` vira `sombra`); `COR_DE_TEXTO` com `[T.marca]: T.marcaTexto`; os auxiliares de teste abaixo, usados por todas as tarefas seguintes.

Só cor muda aqui: nenhuma medida, ordem ou texto. O layout de cada tela fica para a tarefa dona.

- [ ] **Step 1: Auxiliares e testes que falham.** Acrescentar `'COR_DE_TEXTO', 'textoCor'` a `NOMES` e, no fim do arquivo:

```js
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
  const esperado = { bg: '#F5F5F8', bgAlt: '#EDEDF2', bgSuave: '#F8F8FB', card: '#FFFFFF', sep: '#E6E6EE', text: '#0F172A', textSec: '#5B6678', textTer: '#5D6B82',
    marca: '#5464CE', marcaTexto: '#4250B4', marcaClara: '#EEF0FF', marcaMedia: '#BFC5FA', tinta: '#29327B', noPlano: '#4250B4', acento: '#F1A290', lancarTexto: '#3A1206', avisoFundo: '#1E293B',
    green: '#509F74', greenLight: '#EAF7F0', greenText: '#1F7A4D', yellow: '#DFB965', yellowLight: '#FFF7E3', yellowText: '#8A6400', red: '#D36C73', redLight: '#FDECEF', redText: '#C23B4B' };
  for (const [nome, valor] of Object.entries(esperado)) assert.equal(T[nome], valor, nome);
  assert.deepEqual(paradas(T.gradTopo), ['#2F50B1', '#4F59C6', '#7651CC']);
  assert.deepEqual(paradas(T.gradBotao), ['#3958BF', '#6A4FC7']);
  assert.deepEqual(paradas(T.gradLancar), ['#F6CBAE', '#F1A589']);
  assert.match(T.brilhoTopo, /rgba\(255,150,140,0\.20\)/);
  assert.deepEqual([T.rP, T.rM, T.rG, T.rPilula, T.fNav, T.fPeq, T.fTexto, T.fForte, T.fTitulo, T.fTela, T.fNumero, T.toque], [12, 20, 28, 999, 11, 12, 14, 16, 18, 24, 48, 44]);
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
  const { T } = app();
  const BRANCO = '#FFFFFF';
  const pares = [];
  for (const fundo of [T.card, T.bg, T.bgAlt, T.bgSuave, T.marcaClara]) for (const texto of [T.text, T.textSec, T.textTer, T.marcaTexto, T.noPlano, T.tinta]) pares.push([texto, fundo]);
  for (const [texto, claro] of [[T.greenText, T.greenLight], [T.yellowText, T.yellowLight], [T.redText, T.redLight]]) for (const fundo of [T.card, T.bg, T.bgSuave, claro]) pares.push([texto, fundo]);
  for (const parada of paradas(T.gradTopo)) pares.push([BRANCO, parada], [BRANCO, sobrepor('#FF968C', 0.20, parada)], [BRANCO, sobrepor(T.tinta, 0.26, parada)]); // limpa, sob o brilho e sob o vidro escuro
  for (const parada of paradas(T.gradBotao)) pares.push([BRANCO, parada]);
  for (const parada of paradas(T.gradLancar)) pares.push([T.lancarTexto, parada]);
  for (const fundo of [T.marcaTexto, T.greenText, T.redText, T.tinta, T.avisoFundo]) pares.push([BRANCO, fundo]);
  pares.push([T.marcaMedia, T.avisoFundo]);
  for (const [texto, fundo] of pares) assert.ok(contraste(texto, fundo) >= 4.5, `${texto} sobre ${fundo}: ${contraste(texto, fundo).toFixed(2)}`);
});

test('textoCor: cada preenchimento tem o seu tom de texto', () => {
  const { T, textoCor } = app();
  assert.deepEqual([T.green, T.red, T.yellow, T.marca].map(textoCor), [T.greenText, T.redText, T.yellowText, T.marcaTexto]);
  assert.equal(textoCor(T.text), T.text);
});

test('a casca veste as cores dos tokens', () => {
  const { T } = app();
  assert.ok(ler('index.html').includes(`<meta name="theme-color" content="${T.tinta}" />`));
  const vite = ler('vite.config.js');
  assert.ok(vite.includes(`theme_color: '${T.tinta}'`) && vite.includes(`background_color: '${T.bg}'`));
  const css = ler('src', 'estilos.css');
  assert.ok(css.includes(`:focus-visible { outline: 3px solid ${T.marca};`));
  const valores = Object.values(T).map(v => String(v).toUpperCase());
  for (const [cor] of css.matchAll(/#[0-9A-Fa-f]{6}\b/g)) assert.ok(valores.includes(cor.toUpperCase()), `${cor} não é token`);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar.** Trocar o bloco `T` pelo de Global Constraints (mantendo `font` e as chaves `r8`…`r28` de hoje) e `COR_DE_TEXTO` por `{ [T.green]: T.greenText, '#3D8A60': T.greenText, [T.red]: T.redText, '#EF4444': T.redText, '#F87171': T.redText, [T.yellow]: T.yellowText, [T.marca]: T.marcaTexto }`. Depois, cada uso:

| Onde | Mudança |
|---|---|
| `T.blue` como preenchimento, borda de item ativo, barra | `T.marca` |
| `textoCor(T.blue)`, `T.blueText`, `T.blue` como cor de texto, link ou ícone | `T.marcaTexto` |
| `T.blueLight`, `#EEF4FF`, `#EFF6FF`, `#F4F8FF`, `#F0F6FF` | `T.marcaClara` |
| `T.blueMid`, `#7BAEFF`, `#60A5FA` | `T.marcaMedia` |
| `T.blueDark`, `#163B75`, `#0A1628` como cor sólida | `T.tinta` |
| Azul que representa o estado "No plano" ou "No ritmo" (etiqueta, número, bolinha) | `T.noPlano`, com fundo `T.marcaClara` |
| Gradiente azul de tela ou de cartão (inclusive o fundo do login) | `` `${T.brilhoTopo}, ${T.gradTopo}` `` |
| Gradiente azul de botão | `T.gradBotao`, com `boxShadow: T.sombraBotao` |
| `rgba(47,111,237,a)` e parentes em sombra de botão | `T.sombraBotao`; em outros realces, `comAlfa(T.marca, 'XX')` |
| `'#31A46C'`, `'#E8B63E'`, `'#E35D6A'` escritos à mão | `T.green`, `T.yellow`, `T.red` |
| Botão cheio verde ou vermelho com texto branco [A14] | fundo `textoCor(cor)` |
| `T.shadow` | `T.sombra` |
| `Snackbar`: `#1E293B` e a cor do botão | `T.avisoFundo` e `T.marcaMedia` |
| `src/telas/*.jsx` (recebem `T` por propriedade e não têm `comAlfa`) | as mesmas regras; em `TelaLogin.jsx`, o brilho radial azul vira `T.brilhoTopo`, as sombras escuras `T.sombraAlta` e a do botão `T.sombraBotao`; o "G" do Google fica |
| `src/estilos.css` | foco `#5464CE`; `#F6F8FB` → `#F5F5F8`; `#0f0f14` → `#29327B` |
| `index.html`, `vite.config.js` | `theme-color` e `theme_color` `#29327B`; `background_color` `#F5F5F8` |

  Gradientes e tons de estado que não são azuis ficam como estão até a tela dona ser refeita. No `CLAUDE.md`, reescrever "Brand — Design tokens": marca `T.marca`, texto de marca `T.marcaTexto`, `T.tinta` no `theme-color`, estados com os valores novos, "No plano" em `T.noPlano`, gradientes como tokens à parte, e a regra de `textoCor` como está.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador.** Em 390×844 e 1440×900 (a moldura de celular ainda existe), passar por todas as telas e janelas: não sobra azul antigo, todo texto se lê, nada mudou de lugar. Comparar só as cores com `png/etapa-2a/hoje-celular.png`. As telas de entrada ficam para o dono conferir depois de publicado.
- [ ] **Step 6: Commit** — `feat: paleta suave por papel, tokens de escala e teste de contraste`

---

### Task 2: Ícones em traço

**Files:**
- Modify: `src/main.jsx` (bloco dos `Ico*`, antes de `function Card(`, e cada uso)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Produces: `const ICONES = { nome: <>…</>, … }` (uma entrada por linha, com dois espaços de recuo: o teste lê os nomes assim) e `function Icone({ nome, tamanho = 24, cor = 'currentColor', traco = 2 })`, que devolve `<svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={traco} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONES[nome]}</svg>`. Listas que guardam o nome do ícone usam a chave `icone:`.

Os desenhos dos ícones estão prontos, como texto SVG, em `.superpowers/mockups/etapa-2-casa/comum.js` (`ICONES`) e `etapa-2a/2a.js` (`EXTRA`): copiar para JSX com os mesmos nomes, trocando `gear` por `engrenagem`. Nomes: `engrenagem, esq, dir, baixo, cima, mais, pessoa, casa, relogio, grafico, lapis, lixo, ok, seta, agenda, repetir, fechar, busca, cadeado, sino, baixar, subir, ajuda, sair, pessoas, tendencia, alvo, info, carteira, disco, pasta`, mais `menos: <path d="M5 12h14" />`. Emoji de categoria continua emoji.

- [ ] **Step 1: Teste que falha**

```js
// ── Visual novo, Task 2: ícones ─────────────────────────────────────────────
test('ícones: uma família só, em traço', () => {
  assert.doesNotMatch(SCRIPT, /\bIco[A-Z]\w*/, 'sobrou ícone antigo');
  const nomes = [...corpoDe('const ICONES = {', 'function Icone(').matchAll(/^  (\w+):/gm)].map(m => m[1]);
  for (const nome of ['engrenagem', 'esq', 'mais', 'menos', 'pessoa', 'relogio', 'grafico', 'lapis', 'lixo', 'ok', 'fechar', 'busca']) assert.ok(nomes.includes(nome), nome);
  for (const m of SCRIPT.matchAll(/<Icone[^>]*\bnome="(\w+)"/g)) assert.ok(nomes.includes(m[1]), `ícone sem desenho: ${m[1]}`);
  for (const m of SCRIPT.matchAll(/\bicone: '(\w+)'/g)) assert.ok(nomes.includes(m[1]), `ícone sem desenho: ${m[1]}`);
  for (const t of ['viewBox="0 0 24 24"', 'strokeLinecap="round"', 'aria-hidden="true"']) assert.ok(componente('Icone').includes(t), t);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar.** Trocar cada ícone antigo, mantendo o tamanho e a cor que o uso já passa: `IcoBack` → `esq`; `IcoPlus` → `mais`; `IcoMinus` → `menos`; `IcoHistory`, `IcoClock2` → `relogio`; `IcoTrash` → `lixo`; `IcoEdit` → `lapis`; `IcoCheck` → `ok`; `IcoChart` → `grafico`; `IcoGear` → `engrenagem`; `IcoTabHoje` → `pessoa`; `IcoWallet2` → `carteira`; `IcoCalendar2`, `IcoCalHdr` → `agenda`; `IcoTrend` → `tendencia`. Os testes que procuram `aria-label="Voltar"` continuam valendo: o nome fica no botão, não no ícone.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador.** Em 390×844: seta de voltar, abas, engrenagem, editar, apagar e os ícones do fechamento aparecem no traço novo, do mesmo tamanho de antes. Comparar com os ícones de `png/etapa-2a/hoje-celular.png` e `historico-celular.png`.
- [ ] **Step 6: Commit** — `refactor: uma família de ícones em traço`

---

### Task 3: Formatos, casca e trilho

**Files:**
- Modify: `src/main.jsx` (`useIsMobile` → `decidirLayout` e `useLayout`, no mesmo lugar; `Snackbar`; `ABAS`, `TabBar`, `Trilho`; o fim do `App`), `src/estilos.css`, `vite.config.js`, `CLAUDE.md`
- Delete: `src/android-frame.jsx`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `T`, `Icone`.
- Produces:
  - `function decidirLayout(largura, altura)` → `{ formato: 'celular' | 'trilho' | 'largo', baixo: boolean }`: até 767 `celular`; 768 a 1199 `trilho`; 1200 ou mais `largo`; `baixo` é altura menor que 560; sem medida nenhuma, `celular` e não baixo.
  - `function useLayout()` → `{ formato, baixo, largura, altura }`, de `window.innerWidth` e `innerHeight`, atualizado no `resize`. No `App`: `const layout = useLayout();`, junto dos `useState`.
  - `const TELAS_EM_COLUNAS = [];` e `function larguraDoConteudo(formato, tela)` → `560` no `celular` ou em tela fora da lista; `1320` no `largo`; `null` (sem limite) no `trilho`. As Tasks 7, 10 e 11 põem a tela delas na lista.
  - `const ABAS = [{ id: 'painel', rotulo: 'Hoje', icone: 'pessoa' }, { id: 'historico', rotulo: 'Histórico', icone: 'relogio' }, { id: 'analise', rotulo: 'Análise', icone: 'grafico' }];`, antes de `TabBar`.
  - `function Trilho({ tela, onChange, onLancar, onConta, baixo })`, logo depois de `TabBar`.

Desenho: o trilho de `png/etapa-2a/hoje-computador.png` (`.side` em `etapa-2a/2a.css`); a barra de baixo de `png/etapa-2a/hoje-celular.png`.

- [ ] **Step 1: Testes que falham.** Acrescentar `'decidirLayout', 'TELAS_EM_COLUNAS', 'larguraDoConteudo'` a `NOMES`.

```js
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
  for (const [formato, tela] of [['celular', 'painel'], ['largo', 'config'], ['trilho', 'fechamento'], ['largo', 'gasto']]) assert.equal(larguraDoConteudo(formato, tela), 560, `${formato} ${tela}`);
});

test('casca: sem moldura de celular, com trilho ao lado e barra embaixo', () => {
  assert.doesNotMatch(SCRIPT, /android-frame|AndroidDevice|useIsMobile/);
  assert.ok(!require('node:fs').existsSync(require('node:path').join(__dirname, '..', 'src', 'android-frame.jsx')));
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  for (const t of ['const layout = useLayout();', '<Trilho ', '<TabBar ', 'larguraDoConteudo(layout.formato, ', 'onLancar={calcStats(state).cicloEncerrado ? undefined : ']) assert.ok(noApp.includes(t), t);
  for (const nome of ['TabBar', 'Trilho']) {
    for (const t of ['<nav aria-label="Navegação principal"', "aria-current={active ? 'page' : undefined}", 'ABAS.map(']) assert.ok(componente(nome).includes(t), `${nome}: ${t}`);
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
```

  Reescrever no teste `A09: setas de voltar, campos e navegação têm nome` as duas linhas `tem('function TabBar(', 'function JanelaRecusa(', …)`: saem, porque o teste novo cobre a navegação nos dois componentes, um por um.
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **Casca.** `appContent` passa a ser a coluna do conteúdo: `<div>` com `flex: 1`, `minWidth: 0`, `height: '100dvh'`, coluna, `position: 'relative'`, fundo `T.bg`; dentro, o `<main ref={scrollRef}>` de hoje (o conteúdo dele fica sempre dentro de um mesmo `<div>` com `margin: '0 auto'`, que só muda de estilo: `maxWidth` 560 quando `larguraDoConteudo(layout.formato, <tela mostrada>)` dá 560 e `'none'` nos outros casos; o `<div>` nunca aparece e some, para não remontar a tela quando a janela muda de tamanho), a `TabBar` só no formato `celular` e as janelas. O `App` termina em `if (faltaConta) return <TelaEspera … />;` seguido de `return <div style={{ display: 'flex', height: '100dvh', background: T.bg }}>{comTrilho && <Trilho … />}{appContent}</div>;`, com `comTrilho = onboardingVisto && showTabBar && layout.formato !== 'celular'`. O teste que exige o último `{appContent}` depois da linha da espera continua passando sem mudança. Sai o `import` da moldura e o arquivo.
  - **`Trilho`.** Faixa branca de 80 px, borda direita `T.border`, altura toda, coluna. De cima para baixo: a marca (`<img src="/icons/icon-192.png" alt="" />` de 40×40, raio `T.rP`); dentro de `<nav aria-label="Navegação principal">`, o botão de lançar (só com `onLancar`: círculo de 48 em `T.gradLancar`, `Icone` `mais` em `T.lancarTexto`, `T.sombraLancar`, nome "Lançar", item de 76 de altura) e as três abas de `ABAS` (itens de 64×60, ícone de 24, nome em `T.fNav`; a atual com fundo `T.marcaClara`, texto e ícone `T.marcaTexto`, peso 700, uma marca de 4 px em `T.marca` na borda esquerda e `aria-current`; as outras em `T.textTer`); um espaço que estica; no rodapé, um botão de 44 ou mais com `Icone` `engrenagem` e o nome "Ajustes", que chama `onConta` (a foto entra na Task 5). Com `baixo`: a marca some, as abas têm 52 de altura, o item de lançar 60 (círculo de 44), o rodapé 44 sem nome (com `aria-label="Ajustes"`), 8 de respiro e 4 entre os itens: cabe em 390 de altura.
  - **Ligação no `App`.** `<Trilho tela={tela} onChange={setTela} onLancar={calcStats(state).cicloEncerrado ? undefined : () => setTela(TELAS.gasto)} onConta={() => setShowMenu(true)} baixo={layout.baixo} />`.
  - **`TabBar`.** Mesmas três abas, de `ABAS`, com `Icone`: fundo branco, borda de cima `T.border`, cada aba com 48 ou mais de altura, nome em `T.fNav`, a atual em `T.marcaTexto` com peso 700, as outras em `T.textTer`.
  - **`Snackbar`.** Centrado na coluna do conteúdo, largura máxima de 480, `minHeight` 48, `padding: '0 16px'`, raio `T.rP`, `T.sombraAlta`, texto em `T.fTexto`; sai a margem negativa do botão (ele continua com `minWidth: 44, minHeight: 44`). A estrutura `return (<div …><span role="status"` não muda. Fica 16 acima da barra no celular e a 24 do rodapé nos outros formatos.
  - **`src/estilos.css`.** `body { font-family: …; background: #F5F5F8; }` sem centralizar; `#root { width: 100%; min-height: 100dvh; display: flex; flex-direction: column; }`; um único `@media (max-width: 767px) { ::-webkit-scrollbar { width: 0; height: 0; } body { padding-top: env(safe-area-inset-top); } }` [A42]; `.boot` em `#0F172A`, sem a regra de `min-width: 501px`.
  - **`vite.config.js`.** Sai a linha `orientation` [A46].
  - **`CLAUDE.md`.** Em "Arquitetura": sai `src/android-frame.jsx`; entra "No computador o app tem trilho lateral e colunas: `decidirLayout` decide o formato (`celular`, `trilho`, `largo`) e `larguraDoConteudo` a largura de cada tela".
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador**, nas seis janelas. No celular a barra de baixo aparece nas três abas e some em "Gastei". De 768 em diante o trilho aparece no lugar da barra, com a aba atual marcada, e o conteúdo fica numa coluna de 560 ao centro (as colunas vêm nas tarefas das telas). Em 844×390 o trilho inteiro cabe sem rolar. Tela mais alta que a janela rola e começa no topo, nunca centrada na vertical. O aviso de "Desfazer" aparece centrado na coluna. Com o ciclo encerrado, "Lançar" some do trilho. Só com Tab: o trilho inteiro é alcançável e mostra o contorno de foco.
- [ ] **Step 6: Commit** — `feat: formatos por largura, trilho lateral e fim da moldura de celular`

---

### Task 4: Janela única

**Files:**
- Modify: `src/main.jsx` (`Janela` nova; as nove sobreposições; sai `useEsc`; `handleExcluir`), `src/estilos.css`, `CLAUDE.md`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `useLayout()`, `Icone`, `T`.
- Produces: `function Janela({ titulo, rotulo, onFechar, variante = 'folha', largura = 480, abaixo = null, rodape = null, children })`. `titulo`: texto do `<h2>` do alto (sem ele, `rotulo` vira `aria-label`). `onFechar`: chamado por Esc, pelo X e pelo clique fora; quem decide se fecha é o dono da janela. `variante`: `'folha'` (folha inferior no celular, janela central nos outros formatos) ou `'lado'` (a Task 5 a desenha; até lá se comporta como `'folha'`). `abaixo`: faixa presa sob o título. `rodape`: botões presos embaixo. Classes `janela` e `janela-leve` em `src/estilos.css`.

Regras da `Janela`:
- Um único `<dialog className="janela" aria-modal="true" aria-labelledby=…>` aberto com `showModal()` ao montar: o foco fica preso e o resto da página inerte, sem código próprio. O `<dialog>` ocupa a janela inteira e é transparente; o véu é o `::backdrop`; o painel fica dentro dele, e clique no próprio `<dialog>` (fora do painel) chama `onFechar`.
- Esc: `onCancel` faz `e.preventDefault()` e chama `onFechar()`. O Chrome não deixa segurar dois Esc seguidos: se o `<dialog>` fechar sozinho (evento `close`) com a `Janela` ainda montada, ela chama `showModal()` de novo e `onFechar()`. Ao desmontar, chama `close()` para o foco voltar a quem abriu, sem que esse `close` reabra a janela.
- Foco inicial: depois de `showModal()`, o primeiro `[data-foco-inicial]` de dentro, ou o próprio painel (`tabIndex={-1}`).
- Formato: a `Janela` lê `useLayout()` e só troca o estilo do painel; os filhos nunca são desmontados por mudança de formato. `celular`: painel embaixo, largura toda (máximo 560), raio `` `${T.rG}px ${T.rG}px 0 0` ``, até 92% da altura, com a alça de hoje. `trilho` e `largo`: painel central, `width: min(largura, 100vw − 48px)`, raio `T.rG`, `T.sombraAlta`. Com `baixo`: o painel ocupa a altura toda e o miolo rola por dentro, com título e rodapé presos. Respiro de 20 no celular e 24 nos outros.
- Todo painel tem o título à esquerda e um botão X (`Icone` `fechar`, `aria-label="Fechar"`, 44×44) à direita. Título de janela não leva emoji.

- [ ] **Step 1: Testes que falham**

```js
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
  for (const t of ['dialog.janela {', 'dialog.janela::backdrop { background: rgba(18,16,48,0.5); }', 'dialog.janela-leve::backdrop { background: rgba(18,16,48,0.24); }']) assert.ok(css.includes(t), t);
  for (const nome of ['Janela', 'CalculationBreakdownSheet', 'DialogReiniciar', 'DialogNotificacoes', 'JanelaRecusa', 'JanelaTerminarDeTrazer', 'JanelaSair']) assert.deepEqual(foraDaEscala(componente(nome)), [], nome);
});

test('o aviso de baixo é fechado num lugar só', () => {
  const noApp = corpoDe('function App(', 'function TrazerDados(');
  assert.ok(corpoDe('function handleExcluir(', 'function handleNovoMes(').includes('fecharAviso()'));
  assert.equal((noApp.match(/clearTimeout\(snackTimerRef\.current\)/g) || []).length, 2); // ao mostrar e em fecharAviso
});
```

  Reescrever, nos testes `A09: setas de voltar, campos e navegação têm nome`, `A09: marcos e títulos de verdade` e `A06: a pergunta de saída fica presa ao cabeçalho e é anunciada`, o recorte `corpoDe('function ScreenHeader(', 'function MoneyInput(')` (três lugares: `aria-label="Voltar"`, `<header`/`<h1`, `{abaixo}`) para `componente('ScreenHeader')`: a `Janela` entra entre os dois e o recorte antigo deixaria de olhar só o cabeçalho.
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar.** Criar a `Janela` logo depois de `ScreenHeader` e passar para ela as nove sobreposições, cada uma com o título e os botões que já tem. As chaves de `aberto`, `ORDEM_DE_FECHAR` e do mapa `fechar` não mudam.

| Onde | Chave em `aberto` | `onFechar` |
|---|---|---|
| `CalculationBreakdownSheet` | `conta` | `onClose` |
| `DialogReiniciar` | `novoCiclo` | `onCancelar` |
| `DialogNotificacoes` | `lembretes` | `onFechar` |
| `JanelaRecusa` | `recusa` | `onFechar` |
| `JanelaTerminarDeTrazer` | `terminar` | o fechar que ela já recebe |
| `JanelaSair` | `sairDaConta` | `onFechar` |
| menu, no `App` | `menu` | `() => setShowMenu(false)` |
| "Tem certeza?" (recomeçar), no `App` | `recomecar` | `closeRecomecarDialog` |
| "Restaurar backup?", no `App` | `restaurar` | `() => setImportPending(null)` |

  Em janela de confirmação, o botão que desiste leva `data-foco-inicial`. Emoji de enfeite dentro de janela vira `Icone` (📂 → `pasta`, 🔔 → `sino`). `useEsc` sai, com a definição e os sete usos. No "Desfazer" de `handleExcluir`, as duas linhas que limpam o aviso viram `fecharAviso()`. Em `src/estilos.css`: `dialog.janela { padding: 0; border: 0; margin: 0; background: transparent; width: 100%; height: 100%; max-width: 100%; max-height: 100%; overflow: hidden; }` e os dois `::backdrop` do teste. Continuam passando sem mudança: os textos de "Restaurar backup?", os itens do menu (`label: 'Editar ciclo'`, `onModoDeUso ? [{ label: 'Modo de uso'`, `onTrazerDados ? [{ label: 'Trazer dados deste aparelho'`, `onSair ? [{ label: 'Sair'`), `<Snackbar message={showRecusa ? undefined : snackbar?.message}` e a checagem `document.querySelector('[aria-modal="true"]')` do `MoneyInput`. No `CLAUDE.md`, em "Decisões de UX": "Toda sobreposição usa `Janela` (sobre `<dialog>`): folha no celular, janela central no computador; Esc, X e clique fora chamam `onFechar`."
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador.** Em 390×844 e 1440×900, abrir cada uma das nove: folha embaixo no celular, janela ao centro no computador, véu por cima do trilho. Para cada uma: Esc fecha e o foco volta ao botão que abriu; Tab não sai da janela; clique fora fecha; o voltar do navegador fecha a de cima primeiro. **Esc duas vezes seguidas** com duas janelas possíveis (menu e, dentro dele, "Lembretes diários"): cada Esc fecha uma coisa só e nada some sem pedir. Com uma janela aberta, redimensionar de 1440 para 390 e voltar: ela continua aberta, com o que foi digitado (a hora do lembrete). Em 844×390: a janela ocupa a altura e rola por dentro. Apagar um lançamento, tocar "Desfazer": o aviso some e o lançamento volta. No Android, o botão voltar com janela aberta fica para o dono conferir depois de publicado.
- [ ] **Step 6: Commit** — `feat: Janela única sobre dialog para todas as sobreposições`

---

### Task 5: Foto e "Conta e ajustes"

**Files:**
- Modify: `src/main.jsx` (`import` de `dadosDaConta`; `avatarDaPessoa`; `Avatar`, `BotaoDaConta`; `Trilho`; cabeçalho de `TelaPainel`; menu e assinatura do `App`; `PortaoDeSessao`), `CLAUDE.md`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `Janela` (variante `'lado'`), `Trilho({ tela, onChange, onLancar, onConta, baixo })`, `Icone`, `dadosDaConta(usuario)` de `src/dados/api.js` (devolve `{ nome, foto_url }`).
- Produces:
  - `function avatarDaPessoa(pessoa, fotoFalhou = false)` → `{ tipo: 'engrenagem' }` sem pessoa; `{ tipo: 'foto', url, inicial }` com `foto_url` que começa por `https://` e não falhou; senão `{ tipo: 'inicial', inicial }`. A inicial é a primeira letra, maiúscula, do nome sem espaços nas pontas; sem nome, do e-mail; sem os dois, `'?'`.
  - `function Avatar({ pessoa, tamanho = 44 })` e `function BotaoDaConta({ pessoa, onAbrir, tamanho = 44, sobreFaixa = false })`.
  - `App` ganha `pessoa = null` (`{ nome, foto_url, email }` com sessão). No `App`: `const botaoDaConta = layout.formato === 'celular' ? <BotaoDaConta pessoa={pessoa} onAbrir={() => setShowMenu(true)} /> : null;`. `TelaPainel` ganha a propriedade `botaoDaConta`; `Trilho` ganha `pessoa`.

Desenhos: `png/etapa-2a/conta-celular.png`, `conta-computador.png` (`.folha` e `.pop` em `etapa-2a/2a.css`), `hoje-celular-sem-login.png`. O nome é `pessoa` porque `conta`, no `App`, já é a folha "Como chegamos aqui?".

- [ ] **Step 1: Testes que falham.** Acrescentar `'avatarDaPessoa'` a `NOMES`.

```js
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
  for (const [rotulo, icone] of [['Editar ciclo', 'lapis'], ['Novo ciclo', 'repetir'], ['Lembretes diários', 'sino'], ['Exportar dados', 'baixar'], ['Importar backup', 'subir'], ['Trazer dados deste aparelho', 'pasta'], ['Modo de uso', 'pessoas'], ['Como funciona?', 'ajuda'], ['Recomeçar do zero', 'lixo'], ['Sair', 'sair']]) {
    assert.ok(noApp.split('\n').find(l => l.includes(`label: '${rotulo}'`)).includes(`icone: '${icone}'`), rotulo);
  }
  for (const t of ['avatarDaPessoa(pessoa, falhou)', 'referrerPolicy="no-referrer"', 'onError={', 'alt=""']) assert.ok(componente('Avatar').includes(t), t);
  assert.ok(componente('BotaoDaConta').includes("aria-label={pessoa ? 'Conta e ajustes' : 'Ajustes'}"));
  assert.ok(componente('Trilho').includes('<BotaoDaConta'));
  assert.ok(corpoDe('function TelaPainel(', 'function TelaEntrada(').includes('{botaoDaConta}'));
  assert.ok(!SCRIPT.includes('aria-label="Abrir opções"'));
  for (const nome of ['Avatar', 'BotaoDaConta']) assert.deepEqual(foraDaEscala(componente(nome)), [], nome);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **`Avatar`.** Guarda `falhou` (zera quando `pessoa?.foto_url` muda) e desenha conforme `avatarDaPessoa(pessoa, falhou)`: foto num círculo (`<img src={url} alt="" referrerPolicy="no-referrer" onError={…} />`, `objectFit: 'cover'`); inicial em branco, peso 800, sobre círculo `T.marcaTexto`; engrenagem com `Icone`. O service worker não guarda pedidos a outra origem: sem internet a foto falha e a inicial aparece.
  - **`BotaoDaConta`.** Botão de 44×44 ou mais, com `aria-label`, que chama `onAbrir`. Com `sobreFaixa` (sobre o gradiente): a foto ganha anel branco de 2 px, e a engrenagem fica branca sobre um círculo `comAlfa(T.tinta, '42')`.
  - **`PortaoDeSessao`.** `<App … pessoa={usuario && { ...dadosDaConta(usuario), email: usuario.email }} />` só no caso `'app'`; o `<App />` sem login fica como está (um teste exige `<ErrorBoundary chave={SK}><App /></ErrorBoundary>`).
  - **`Trilho`.** O rodapé passa a ser `<BotaoDaConta pessoa={pessoa} onAbrir={onConta} tamanho={38} />` com o nome "Conta" embaixo (com pessoa) ou "Ajustes" (sem); com `baixo`, sem o nome.
  - **`TelaPainel`.** No cabeçalho, a engrenagem (`aria-label="Abrir opções"`) dá lugar a `{botaoDaConta}`. Nos formatos com trilho o `App` passa `null`: a foto já está no trilho.
  - **Menu.** `<Janela titulo={pessoa ? 'Conta e ajustes' : 'Ajustes'} variante="lado" onFechar={() => setShowMenu(false)}>`. Com pessoa, o alto mostra `Avatar` de 44, o nome (sem nome, o e-mail) em `T.fForte` e peso 800 e o e-mail em `T.fPeq` e `T.textSec`. Cada item continua numa linha só e troca a chave `ico` (emoji) por `icone`: Editar ciclo `lapis`; Novo ciclo `repetir`; Lembretes diários `sino`; Exportar dados `baixar`; Importar backup `subir`; Trazer dados deste aparelho `pasta`; Modo de uso `pessoas`; Como funciona? `ajuda`; Recomeçar do zero `lixo` (perigo: texto `T.redText`, ícone sobre `T.redLight`); Sair `sair`. Linha de 56 ou mais: ícone de 20 num quadrado de 40 com raio `T.rP` e fundo `T.marcaClara`, título em `T.fTexto` e peso 700, subtítulo em `T.fPeq`. Os rótulos, as condições e as ações dos itens não mudam; sai o botão "Fechar" do fim (o X fecha).
  - **`Janela`, variante `'lado'`.** No celular, igual a `'folha'`. Nos outros formatos: `className` `janela janela-leve`, painel de 348 de largura, preso a 92 da esquerda e 16 de baixo, raio `T.rM`, `T.sombraAlta`, altura máxima `calc(100dvh − 32px)`.
  - **`CLAUDE.md`.** Em "Decisões de UX", a linha do painel passa a dizer "cabeçalho com logo + foto de quem está usando (engrenagem só sem login); a foto abre 'Conta e ajustes'".
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador** (sem login: só a engrenagem). Em 390×844, a engrenagem do painel abre "Ajustes" como folha, com ícones em traço, e o X fecha. Em 1440×900, "Ajustes" no rodapé do trilho abre a janela pequena ao lado, com véu leve; Esc fecha e o foco volta ao rodapé do trilho. Em 844×390 a janela cabe e rola por dentro. Comparar com `conta-celular.png` e `conta-computador.png`. A foto, o nome, "Modo de uso" e "Sair" só existem com login: ficam cobertos pelos dois testes acima e o dono confere depois de publicado (anotar no relato).
- [ ] **Step 6: Commit** — `feat: foto de quem está usando e menu "Conta e ajustes"`

---

### Task 6: Hoje no celular

**Files:**
- Modify: `src/main.jsx` (`tamanhoDoNumero`; `FaixaDoTopo`; `WeeklyMiniChart`; de `UsoDoDiaBar` até o fim de `TelaPainel`; `botaoDaConta` no `App`)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `BotaoDaConta` (propriedade `sobreFaixa`), `{botaoDaConta}` em `TelaPainel`, `useLayout()`, `Icone`, `T`.
- Produces:
  - `function tamanhoDoNumero(texto, maximo, larguraUtil)` → `Math.max(24, Math.min(maximo, Math.floor(larguraUtil / (0.56 * texto.length))))`.
  - `function FaixaDoTopo({ titulo, marca = false, direita = null, abaixo = null, sobra = 96, computador = false, larguraMax = null })`: `<header className="fundo-escuro">` com fundo `` `${T.brilhoTopo}, ${T.gradTopo}` ``; uma linha de 52 de altura (92 com `computador`) com a marca opcional (`<img src="/icons/icon-192.png" alt="" />` de 32, raio `T.rP`), `<h1>{titulo}</h1>` branco em `T.fTela` e peso 800, e `direita` no canto; `abaixo` numa segunda linha; `sobra` px de faixa embaixo, onde o conteúdo sobe `sobra − 16`; respiro lateral de 16 (36 com `computador`); `larguraMax` limita e centraliza as linhas de dentro.

Desenhos: `etapa-2a/hoje-celular.html` (`png/etapa-2a/hoje-celular.png` e `hoje-celular-topo.png`), `hoje-celular-sem-login.png`, `hoje-celular-saiu-do-plano.png`.

- [ ] **Step 1: Testes que falham.** Acrescentar `'tamanhoDoNumero'` a `NOMES`.

```js
// ── Visual novo, Task 6: Hoje no celular ────────────────────────────────────
test('tamanhoDoNumero: o número principal cabe na largura que tem', () => {
  const { tamanhoDoNumero } = app();
  exige(tamanhoDoNumero, 'tamanhoDoNumero');
  const casos = [ // [texto, máximo, largura útil, tamanho]
    ['R$ 71,40', 48, 310, 48], ['R$ 1.234,56', 48, 310, 48], ['-R$ 12.345,67', 48, 310, 42],
    ['R$ 1.000.000,00', 48, 240, 28], ['R$ 100.000.000,00', 48, 200, 24],
    ['R$ 71,40', 84, 340, 75], ['-R$ 0,05', 84, 340, 75], ['R$ 1.234,56', 84, 340, 55],
  ];
  for (const [texto, maximo, largura, tamanho] of casos) {
    assert.equal(tamanhoDoNumero(texto, maximo, largura), tamanho, texto);
    if (tamanho > 24) assert.ok(0.56 * texto.length * tamanho <= largura, `${texto} não cabe`);
  }
});

test('Hoje no celular: faixa do topo, cartão branco e gráfico na família da marca', () => {
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  for (const t of ['<FaixaDoTopo', 'titulo="Hoje Dá"', '{botaoDaConta}', 'tamanhoDoNumero(']) assert.ok(painel.includes(t), t);
  const faixa = componente('FaixaDoTopo');
  assert.match(faixa, /<header[\s>]/);
  assert.match(faixa, /<h1[^>]*>\{titulo\}<\/h1>/);
  for (const t of ['T.gradTopo', 'T.brilhoTopo', 'fundo-escuro']) assert.ok(faixa.includes(t), t);
  const semana = componente('WeeklyMiniChart');
  for (const t of ['T.marcaMedia', 'T.acento', 'Dias anteriores', 'Acima da cota', 'Dias que faltam']) assert.ok(semana.includes(t), t);
  assert.doesNotMatch(semana, /T\.(green|yellow|red)/);
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('<BotaoDaConta pessoa={pessoa} onAbrir={() => setShowMenu(true)} sobreFaixa />'));
  for (const trecho of [faixa, semana, corpoDe('function UsoDoDiaBar(', 'function TelaEntrada(')]) assert.deepEqual(foraDaEscala(trecho), []);
});
```

  Reescrever no teste `A09: marcos e títulos de verdade`: a linha que procura `<header` no recorte de `TelaPainel` e a que procura `<h1[^>]*>Hoje Dá</h1>` no arquivo saem; o marco e o título do painel passam a ser conferidos pelo teste novo (`<FaixaDoTopo` com `titulo="Hoje Dá"`, e `FaixaDoTopo` com `<header` e `<h1>{titulo}</h1>`). No teste `cor de categoria só recebe transparência por comAlfa`, a última linha (a contagem exata de cinco `comAlfa(c.cor, '(15|28|20)')`) dá lugar a `assert.match(SCRIPT, /comAlfa\(c\.cor, '[0-9A-Fa-f]{2}'\)/)`: o visual novo muda quantas vezes e com que força a cor de categoria aparece, e a proteção (nunca alfa colado) continua nas linhas de cima do mesmo teste.
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar.** Só a aparência muda: nenhuma condição, texto ou ação do painel sai, e a ordem dos blocos é a aprovada. Testes existentes leem estes trechos de `TelaPainel` e arredores, que ficam: `entradasHoje`, `{onTerminarDeTrazer && <LembreteDeTrazer`, os três `<h2>` (Esta semana, Resumo do ciclo, Últimos movimentos), nenhum `<SpendingGauge` e nenhum `setShowBreakdown`.
  - **Topo.** `<FaixaDoTopo titulo="Hoje Dá" marca direita={botaoDaConta} abaixo={…} />`: em `abaixo`, a data por extenso curta (branca, `T.fTexto`) e a pílula "Dia X de N". Pílula sobre a faixa: fundo `comAlfa(T.tinta, '42')`, texto branco em `T.fPeq` e peso 700 (o branco translúcido do desenho não chega a 4,5:1 na ponta clara da faixa). A faixa é da marca em qualquer estado, também em "Saiu do plano".
  - **Cartão "Disponível hoje".** Branco, raio `T.rG`, respiro 24, `T.sombraAlta`, subindo 80 sobre a faixa. Dentro: a etiqueta do estado em pílula (fundo claro do estado, texto no tom de texto dele; "No plano" em `T.noPlano` sobre `T.marcaClara`), o rótulo "Disponível hoje" em `T.fTexto` e `T.textSec`, o número em peso 800, sem quebrar linha, na cor de texto do estado e no tamanho `tamanhoDoNumero(fmt(disponivelHoje), T.fNumero, Math.min(largura, 560) - 80)`, a frase do estado (a de quem ainda não lançou nada perde o ✏️), um separador, a `UsoDoDiaBar` e o link "Como chegamos aqui?" (`T.marcaTexto`, 44 de altura).
  - **`UsoDoDiaBar`.** Dentro do cartão, sem cartão próprio; trilho da barra em `T.bgAlt`. A linha `background: emMargem ? T.yellow : T.green` e as regras de cor da barra não mudam.
  - **Ações.** "Gastei!": altura 64, pílula, `T.gradBotao`, texto branco em `T.fTitulo` e peso 800, `T.sombraBotao`, ocupando o que sobra. "Recebi": largura 124, altura 64, pílula branca com borda de 2 px `T.green`, texto `T.greenText`, `Icone` `mais` de 18. Com o ciclo encerrado, o botão "Iniciar próximo ciclo" de hoje, em `T.gradBotao`.
  - **Avisos** (`LembreteBackup`, `LembreteDeTrazer`, `AvisoDeEnvio`). Cartão branco de raio `T.rM` com ícone em traço num quadrado de 40, título em `T.fForte`, texto em `T.fTexto`, botões de 44 de altura (o principal em `T.marcaTexto` com texto branco). O aviso de ciclo encerrado segue o mesmo molde: cartão branco, texto nos tokens, o 🏆 fica.
  - **"Esta semana"** (`WeeklyMiniChart`). Cartão branco de raio `T.rM` e respiro 20, com `<h2>Esta semana</h2>`, o link "Ver análise" e o subtítulo "Seu ritmo de gastos nos últimos dias". Barras: dias anteriores em `T.marcaMedia`; hoje em `T.marca`; só o pedaço acima da cota em `T.acento`; dias que ainda não chegaram como barra-fantasma até a linha da cota (contorno tracejado `T.marcaMedia`, fundo `comAlfa(T.marcaMedia, '47')`); a linha tracejada da cota com o rótulo "Cota R$ X". Legenda em duas colunas: "Hoje", "Dias anteriores", "Acima da cota", "Dias que faltam". Nenhuma cor de estado no gráfico.
  - **"Resumo do ciclo".** `<h2>` e a pílula do ritmo, a frase da previsão com o valor no tom de texto do estado, a barra de progresso (trilho `T.bgAlt`, preenchimento `T.marca`), "R$ X de R$ Y" e os dias restantes.
  - **"Últimos movimentos".** `<h2>` e "Ver tudo"; cada linha com o emoji num quadrado de 40 de raio `T.rP` e fundo `comAlfa(c.cor, …)`, descrição e valor, "Categoria · quando", e o botão de apagar (`Icone` `lixo`, 44×44). Sem lançamento: um `Icone` e a frase de hoje.
  - **`App`.** O `botaoDaConta` ganha `sobreFaixa`.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador**, nas seis janelas (de 768 em diante o painel ainda é uma coluna de 560 ao lado do trilho; as colunas vêm na Task 7). Em 390×844 comparar com `hoje-celular.png` e `hoje-celular-sem-login.png`. Gastar até passar da cota: o cartão fica como em `hoje-celular-saiu-do-plano.png` e a faixa continua da marca. Importar um ciclo de R$ 1.000.000,00 e outro com saldo muito negativo: em 320×568 e 390×844 o número fica inteiro dentro do cartão. "Como chegamos aqui?" abre a folha com o mesmo número.
- [ ] **Step 6: Commit** — `feat: Hoje no celular com faixa do topo, cartão branco e gráfico na família da marca`

---

### Task 7: Hoje no computador

**Files:**
- Modify: `src/main.jsx` (`pontosDoAcumulado`; `LinhasDaConta`, logo depois de `CalculationBreakdownSheet`; `GraficoDoCiclo`, logo antes de `function TelaPainel(`; `TelaPainel`; `TELAS_EM_COLUNAS`)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `FaixaDoTopo({ titulo, marca, direita, abaixo, sobra, computador, larguraMax })`, `tamanhoDoNumero(texto, maximo, larguraUtil)`, `useLayout()`, `larguraDoConteudo(formato, tela)`, `TELAS_EM_COLUNAS`, `contaDoDia`, `textosDaConta`.
- Produces:
  - `function pontosDoAcumulado(state, stats)` → `{ dias, hoje, planejado, gasto, projecao: { dia, valor }, teto }`. `dias`: dias do ciclo. `hoje`: `stats.diaAtual`. `planejado[d]`, de 0 a `dias`: cota × d mais as entradas até o dia d (`planejado[0]` é 0; sobe um degrau no dia de cada entrada). `gasto[d]`, de 0 a `hoje`: gasto acumulado até o fim do dia d. `projecao`: `{ dia: dias, valor: gasto[hoje] + stats.mediaGastoPorDia × (dias − hoje) }`. `teto`: o maior entre `planejado[dias]`, `projecao.valor` e `gasto[hoje]`. Valores em reais, arredondados ao centavo. Valem os mesmos lançamentos que `calcStats` conta (do início do ciclo até hoje), e o dia de cada um sai da mesma conta de dias locais do `rawDia`; lançamento feito depois do último dia do ciclo conta no último dia.
  - `function LinhasDaConta({ stats, gastosHoje, entradasHoje })` (as linhas de "Como chegamos aqui?", usadas pela folha e pelo cartão) e `function GraficoDoCiclo({ state, stats })`.
  - `'painel'` em `TELAS_EM_COLUNAS`.

Desenho: `etapa-2a/hoje-computador.html` com `etapa-2a/hoje-computador.css` (`png/etapa-2a/hoje-computador.png`, feito em 1600×900).

- [ ] **Step 1: Testes que falham.** Acrescentar `'pontosDoAcumulado'` a `NOMES`.

```js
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
});

test('Hoje no computador: colunas, conta aberta e gráfico novo', () => {
  const { larguraDoConteudo } = app();
  assert.deepEqual([larguraDoConteudo('largo', 'painel'), larguraDoConteudo('trilho', 'painel'), larguraDoConteudo('celular', 'painel')], [1320, null, 560]);
  const painel = corpoDe('function TelaPainel(', 'function TelaEntrada(');
  for (const t of ["titulo={formato === 'celular' ? 'Hoje Dá' : 'Hoje'}", "{formato !== 'celular' && <GraficoDoCiclo ", '<LinhasDaConta ', 'useLayout()', "larguraDoConteudo(formato, 'painel')"]) assert.ok(painel.includes(t), t);
  const grafico = componente('GraficoDoCiclo');
  for (const t of ['pontosDoAcumulado(state, stats)', 'role="img"', 'aria-label="Gasto acumulado no ciclo comparado com o planejado"', 'Gasto real', 'Planejado', 'No ritmo atual']) assert.ok(grafico.includes(t), t);
  assert.doesNotMatch(grafico, /T\.(green|yellow|red)/);
  assert.ok(corpoDe('function CalculationBreakdownSheet(', 'function UsoDoDiaBar(').includes('function LinhasDaConta('));
  assert.ok(componente('CalculationBreakdownSheet').includes('<LinhasDaConta '));
  for (const trecho of [grafico, componente('LinhasDaConta'), painel]) assert.deepEqual(foraDaEscala(trecho), []);
});
```

  Reescrever no teste da Task 6 a exigência `titulo="Hoje Dá"`: passa a ser a expressão `titulo={formato === 'celular' ? 'Hoje Dá' : 'Hoje'}`, que este teste já confere (no celular o título continua "Hoje Dá").
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **`LinhasDaConta`.** Tirar da folha as linhas de `contaDoDia(stats, gastosHoje, entradasHoje)` e os textos de `textosDaConta(conta, stats.valorDiarioBase, gastosHoje)` para esse componente, que fica entre `CalculationBreakdownSheet` e `UsoDoDiaBar` (o teste da folha procura as duas chamadas nesse recorte). A folha passa a usá-lo e continua igual.
  - **Formatos.** `TelaPainel` lê `const { formato, largura } = useLayout()`. No `celular`, nada muda em relação à Task 6 e o gráfico novo não aparece.
  - **Topo.** Uma `FaixaDoTopo` só, com as propriedades conforme o formato: `titulo={formato === 'celular' ? 'Hoje Dá' : 'Hoje'}`, `marca` e `{botaoDaConta}` só no celular, `computador` e `sobra={84}` nos outros, `larguraMax={larguraDoConteudo(formato, 'painel')}`. No computador não há marca nem foto (estão no trilho), e a data e a pílula "Dia X de N" vão em `direita`, na linha do título.
  - **`largo`: três colunas.** Grade `gridTemplateColumns: '400px minmax(0, 1fr) minmax(0, 1fr)'`, `gap: 24`, `padding: '0 36px 32px'`, largura máxima 1320 ao centro, subindo 68 sobre a faixa. (1) O cartão "Disponível hoje" com respiro 32, o número em `tamanhoDoNumero(fmt(disponivelHoje), 84, 336)`, "Gastei!" (altura 68) e "Recebi" (largura 150) dentro do cartão, a `UsoDoDiaBar` e, no lugar do link, `<LinhasDaConta … />` sob o título "Como chegamos aqui"; depois os avisos. (2) "Resumo do ciclo" com o `GraficoDoCiclo` entre a frase e a barra de progresso; depois "Esta semana". (3) "Últimos movimentos" com até dez linhas, cada uma com editar (`Icone` `lapis`, `aria-label` "Editar" e a descrição) e apagar (`lixo`), de 44×44, sempre visíveis.
  - **`trilho`: duas colunas iguais.** `gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)'`, `gap: 24`, `padding: '0 24px 32px'`. Esquerda: (1) e "Resumo do ciclo" com o gráfico. Direita: "Esta semana" e "Últimos movimentos". Número em `tamanhoDoNumero(fmt(disponivelHoje), 84, Math.floor((largura - 152) / 2) - 64)`.
  - **`GraficoDoCiclo`.** `<svg viewBox="0 0 456 184" role="img" aria-label="Gasto acumulado no ciclo comparado com o planejado">`, largura toda. Área de desenho: x de 6 a 450 (dia 0 a `dias`), y de 158 (zero) a 18 (`teto`). Linhas de base em `T.sep`; "Planejado" tracejada de 2 px em `T.textTer`, em degraus; "Gasto real" de 3 px em `T.marca` até hoje, com a área de baixo em `comAlfa(T.marca, '14')` e um ponto de raio 5,5 em hoje; "No ritmo atual" pontilhada de 2,5 px em `T.marca`, de hoje até `projecao`; uma linha vertical tracejada em hoje. Textos em `T.fPeq` e `T.textSec`: "Planejado: R$ X" no fim da linha planejada, "R$ X até hoje" junto do ponto, "R$ X abaixo do planejado" (ou "acima do planejado", quando o disponível é negativo) entre as duas linhas em hoje, "sobra R$ X" (ou "falta R$ X") no fim da projeção, e no eixo "Dia 1", "Hoje, dia N" e "Dia N". Com o ciclo encerrado não há projeção nem "Hoje". Legenda embaixo: "Gasto real", "Planejado", "No ritmo atual". Nenhuma cor de estado.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador**, nas seis janelas. Em 1440×900 e 1920×1080: três colunas, conteúdo centrado até 1320, comparar com `hoje-computador.png`. Em 1366×768: as três colunas cabem sem rolagem lateral. Em 768×1024 e 844×390: duas colunas. Em 390×844: igual à Task 6, sem o gráfico. No gráfico, a distância entre as duas linhas em hoje é o número do cartão; lançar uma entrada: a linha "Planejado" sobe um degrau no dia dela. Ciclo de R$ 1.000.000,00: o número não sai do cartão em nenhuma largura. Editar e apagar pela linha, com "Desfazer".
- [ ] **Step 6: Commit** — `feat: Hoje no computador em colunas, com o gráfico de gasto acumulado`

---

### Task 8: Lançar e editar no celular

**Files:**
- Modify: `src/main.jsx` (`CATS`; `focoDoElemento`, `teclaDoValor`; `MoneyInput`, `NativeDatePicker`; `TelaEntrada`)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `Icone`, `T`, `comAlfa`.
- Produces: `focoDoElemento(el)` devolve também `'escolha'` (elemento com `data-escolha`); `teclaDoValor(evento, foco)` trata `'escolha'` como `'livre'` (Enter confirma, dígito e Backspace vão para o valor). A Task 9 usa os dois.

Desenho: `etapa-2a/lancar-celular.html` (`png/etapa-2a/lancar-celular.png` e `lancar-celular-topo.png`). "Recebi" e "Editar lançamento" seguem o mesmo desenho.

- [ ] **Step 1: Testes que falham**

```js
// ── Visual novo, Task 8: lançar e editar no celular ─────────────────────────
test('Enter depois de escolher a categoria confirma o lançamento', () => {
  const { focoDoElemento, teclaDoValor } = app();
  assert.equal(focoDoElemento({ tagName: 'BUTTON', tabIndex: 0, dataset: { escolha: '' } }), 'escolha');
  assert.equal(focoDoElemento({ tagName: 'BUTTON', tabIndex: 0, dataset: {} }), 'botao');
  assert.equal(focoDoElemento({ tagName: 'BUTTON', tabIndex: 0 }), 'botao');
  assert.equal(teclaDoValor({ key: 'Enter' }, 'escolha'), 'confirmar');
  assert.equal(teclaDoValor({ key: 'Enter', repeat: true }, 'escolha'), null);
  assert.equal(teclaDoValor({ key: '7' }, 'escolha'), '7');
  assert.equal(teclaDoValor({ key: 'Backspace' }, 'escolha'), '⌫');
  assert.equal(teclaDoValor({ key: 'Enter' }, 'botao'), null); // seta de voltar e teclas desenhadas continuam com o Enter delas
});

test('lançar no celular: três categorias por linha, maçã e títulos sem emoji', () => {
  assert.ok(SCRIPT.includes("{ id: 'alimentacao', label: 'Alimentação', emoji: '🍎'") && !SCRIPT.includes('🍽'));
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const t of ["isGasto ? 'Quanto você gastou?' : 'Quanto entrou?'", 'data-escolha', 'aria-pressed={', "gridTemplateColumns: 'repeat(3, minmax(0, 1fr))'", 'T.gradBotao']) assert.ok(tela.includes(t), t);
  assert.doesNotMatch(SCRIPT, /\$\{c\.cor\}[0-9A-Fa-f]{2}/);
  assert.match(tela, /comAlfa\(\w+\.cor, '[0-9A-F]{2}'\)/);
  for (const trecho of [tela, corpoDe('function MoneyInput(', 'function TelaConfig(')]) assert.deepEqual(foraDaEscala(trecho), []);
});
```

  A contagem exata de usos de `comAlfa(c.cor, …)` já saiu do teste `cor de categoria só recebe transparência por comAlfa` na Task 6; continua valendo, lá e no teste novo, que cor de categoria nunca recebe alfa colado.
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **Funções.** Em `focoDoElemento`, antes da linha do `tabIndex`: `if (el.dataset && 'escolha' in el.dataset) return 'escolha';`. Em `teclaDoValor`, Enter confirma quando o foco é `'livre'` ou `'escolha'` e a tecla não é repetição. As tabelas que já existem continuam passando.
  - **`CATS`.** "Alimentação" troca 🍽️ por 🍎.
  - **Tela.** Cabeçalho claro com a seta (`ScreenHeader`), título sem emoji (`'Editar lançamento'` continua). Valor grande em `T.fNumero` e peso 800, na cor de texto do tipo. Teclado desenhado com as mesmas teclas de hoje, incluindo a "C": teclas de 54 de altura, raio `T.rP`, fundo `T.card`, borda `T.border`, dígitos em `T.fTela`. Categorias em grade de três por linha: cada uma com 72 de altura, raio `T.rP`, emoji e nome em `T.fPeq`; a escolhida com borda de 2 px na cor da categoria, fundo `comAlfa(c.cor, …)`, `aria-pressed` verdadeiro; todas com `data-escolha`. Campo de descrição e data com 52 de altura mínima, raio `T.rP`, borda `T.border`, rótulo em cima em `T.fPeq` e peso 700. "Confirmar": altura 60, pílula, `T.gradBotao` com texto branco em `T.fForte` e peso 800 e `T.sombraBotao` nos dois tipos; sem valor, fundo `T.bgAlt` e texto `T.textTer`. A faixa "Sair sem salvar?": fundo `T.yellowLight`, texto `T.yellowText`, botões de 44.
  - **O que não muda** (testes existentes leem estes trechos de `TelaEntrada` e de `MoneyInput`): `abaixo={confirmSaida && (`, `role="alert"`, `saidaDoFormulario({`, `isEdit ? 'Descartar as alterações?' : 'Sair sem salvar?'`, `onConfirmar={salvar} onVoltar={handleBack}`, o começo de `function salvar()`, o `onKeyDown` da descrição, `aria-label={isGasto ? 'Descrição do gasto' : 'Descrição da entrada'}`, a linha `const porSalvar = …`, o efeito do `beforeunload`, `role="group" aria-label="Valor"`, `teclaDoValor(e, focoDoElemento(document.activeElement))` e a checagem de `[aria-modal="true"]`.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador.** Em 390×844 comparar "Gastei" com `lancar-celular.png`; abrir também "Recebi" e a edição de um lançamento. Com teclado físico: digitar 4590 mostra R$ 45,90; clicar numa categoria com o mouse e apertar Enter confirma, e o Histórico ganha um lançamento só; com o foco na seta, Enter volta e não lança; Esc com valor digitado pergunta. Em 844×390 e 768×1024 o formulário ainda ocupa a coluna de 560 (a janela do computador vem na Task 9) e funciona inteiro.
- [ ] **Step 6: Commit** — `feat: lançar e editar no celular no visual novo`

---

### Task 9: Lançar e editar no computador

**Files:**
- Modify: `src/main.jsx` (`valorDigitado`, `valorColado`; `CampoDeValor`; `TelaEntrada`; `aposVoltar`; no `App`: `editReturnTela`, `abrirLancamento`, `fundo`, `renderTela`, `showTabBar`, o efeito de rolagem, o `<main>`), `src/estilos.css`, `CLAUDE.md`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `Janela({ titulo, onFechar, largura, abaixo, rodape })`, `useLayout()`, `focoDoElemento` com `'escolha'`, `teclaDoValor`, `parseValorBR`, `Trilho` (`onLancar`).
- Produces:
  - `function valorDigitado(texto, rawAnterior)` → `{ raw, limite }`: `raw` são só os dígitos de `texto`, sem zeros à esquerda (centavos como texto, o mesmo `raw` do teclado desenhado); com mais de 7 dígitos, `{ raw: rawAnterior, limite: true }`.
  - `function valorColado(texto, rawAnterior)` → `{ raw, limite }`: `parseValorBR(texto)` em centavos; se der zero, `{ raw: rawAnterior, limite: false }`; com mais de 7 dígitos, `{ raw: rawAnterior, limite: true }`.
  - `function CampoDeValor({ value, onChange, onConfirmar })`; classes `campo` e `campo-interno` em `src/estilos.css` (a Task 12 reusa).
  - No `App`: `function abrirLancamento(tipo)`.

Desenho: `etapa-2a/lancar-computador.html` (`png/etapa-2a/lancar-computador.png`).

O formulário continua sendo uma tela (`TELAS.gasto`, `TELAS.extra`, `TELAS.editar`): `destinoDoVoltar` devolve `'formulario'` como hoje e nenhuma chave entra em `ORDEM_DE_FECHAR`. O que muda é onde ele aparece e para onde volta.

- [ ] **Step 1: Testes que falham.** Acrescentar `'valorDigitado', 'valorColado'` a `NOMES`.

```js
// ── Visual novo, Task 9: lançar e editar no computador ──────────────────────
test('campo de valor do computador: digitar e colar dão o mesmo valor do teclado desenhado', () => {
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
  for (const [texto, raw] of [['12,50', '1250'], ['1.234,56', '123456'], ['R$ 45,90', '4590'], ['45', '4500'], ['0,07', '7'], ['99.999,99', '9999999']]) {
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
  for (const t of ['key="lancamento"', "onLancar={calcStats(state).cicloEncerrado ? undefined : () => abrirLancamento('gasto')}"]) assert.ok(noApp.includes(t), t);
  const tela = corpoDe('function TelaEntrada(', 'function TelaHistorico(');
  for (const t of ['const pergunta = confirmSaida && (', '<Janela', 'onFechar={handleBack}', '<CampoDeValor', "gridTemplateColumns: 'repeat(5, minmax(0, 1fr))'", '>Cancelar</button>']) assert.ok(tela.includes(t), t);
  assert.equal(tela.split('abaixo={pergunta}').length - 1, 2);
  const campo = componente('CampoDeValor');
  for (const t of ['className="campo"', 'className="campo-interno"', 'data-foco-inicial', 'inputMode="decimal"', 'aria-label="Valor"', 'valorDigitado(', 'valorColado(', 'onPaste={']) assert.ok(campo.includes(t), t);
  const css = ler('src', 'estilos.css');
  for (const t of ['.campo:focus-within { outline: 3px solid #5464CE; outline-offset: 2px; }', '.campo .campo-interno:focus-visible { outline: none; }']) assert.ok(css.includes(t), t);
  assert.equal(css.split('outline: none').length - 1, 1, 'o contorno só é desligado dentro de .campo');
  assert.deepEqual(foraDaEscala(campo), []);
});
```

  Reescrever no teste `A06: …` a exigência `abaixo={confirmSaida && (` em `TelaEntrada`: passa a ser `const pergunta = confirmSaida && (` mais `abaixo={pergunta}`; as outras linhas do teste ficam (a pergunta continua presa ao cabeçalho, agora ao da tela ou ao da janela).
- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **`CampoDeValor`.** Guarda `raw` como o `MoneyInput` (parte de `value`) e avisa `onChange(Number(raw || 0) / 100)`. Marcação: `<div className="campo">` de 88 de altura, borda de 2 px `T.marca`, anel `` `0 0 0 4px ${T.marcaClara}` ``, raio `T.rM`, com "R$" em `T.fTitulo` e `T.textSec` e um `<input className="campo-interno" data-foco-inicial inputMode="decimal" aria-label="Valor" placeholder="0,00" …>` em `T.fNumero` e peso 800, sem borda. O campo mostra os centavos como dinheiro, sem "R$" ("45,90"). `onChange` aplica `valorDigitado(e.target.value, raw)`; `onPaste` cancela o colar do navegador e aplica `valorColado(texto, raw)`; `limite` faz o mesmo sinal do teclado desenhado (classe `shake`); Enter chama `onConfirmar`.
  - **`src/estilos.css`.** As duas regras do teste: o contorno de foco aparece uma vez, em volta do campo inteiro.
  - **`TelaEntrada`.** `const pergunta = confirmSaida && (…)` uma vez, usada como `abaixo={pergunta}` nos dois caminhos. No `celular`, a tela da Task 8, sem mudança. Nos formatos `trilho` e `largo`: `<Janela titulo={…} onFechar={handleBack} largura={600} abaixo={pergunta} rodape={…}>` com o rótulo "Valor" e o `<CampoDeValor value={valor} onChange={setValor} onConfirmar={salvar} />` (o teclado desenhado não aparece); o rótulo "Categoria" e a grade de cinco por linha (cada uma com 68 de altura, `data-escolha`); duas colunas com "O que foi? (opcional)" e "Data do lançamento"; no rodapé, à direita, "Cancelar" (botão de texto de 52 de altura, chama `handleBack`) e "Confirmar" (52, pílula, `T.gradBotao`). No miolo, `onKeyDown` confirma quando `teclaDoValor(e, focoDoElemento(e.target)) === 'confirmar'`: depois de clicar numa categoria, Enter lança.
  - **`aposVoltar`.** No caso `'formulario'`: `tela: contexto.telaDaEdicao || 'painel'` para os três formulários.
  - **`App`.** `editReturnTela` começa em `TELAS.painel` (o atalho `?action=gasto`, que já escolhe a tela inicial, passa a abrir a janela sobre o painel sem mais mudança). `function abrirLancamento(tipo) { setEditReturnTela(['painel', 'historico', 'analise'].includes(tela) ? tela : TELAS.painel); setTela(TELAS[tipo]); }` substitui todo `setTela(TELAS.gasto)` e `setTela(TELAS.extra)` (painel, trilho, atalho de abertura). Em `renderTela`, o `onVoltar` de `case TELAS.gasto:` e de `case TELAS.extra:` termina em `setTela(editReturnTela); }}`, como o de `case TELAS.editar:`. Junto dos estados: `const emLancamento = ['gasto', 'extra', 'editar'].includes(tela);` e `const fundo = emLancamento ? (layout.formato === 'celular' ? null : editReturnTela) : tela;` (a tela de baixo; `null` quando o formulário ocupa a tela). Dentro do `<main>`, no mesmo `<div>` de largura (que passa a usar `larguraDoConteudo(layout.formato, fundo ?? tela)`): `fundo !== null && <React.Fragment key={fundo}>{renderTela(fundo)}</React.Fragment>` e `emLancamento && <React.Fragment key="lancamento">{renderTela(tela)}</React.Fragment>`: a tela de baixo não é remontada ao abrir e fechar a janela, e o formulário não é remontado quando o formato muda. Com `sinc && !state.configurado`, só a tela de configurar aparece, como hoje. `const showTabBar = ['painel', 'historico', 'analise'].includes(fundo ?? tela);` (o trilho continua atrás da janela). O efeito que rola o `<main>` para o topo passa a depender de `fundo ?? tela`. `onLancar` do trilho chama `abrirLancamento('gasto')`.
  - **`CLAUDE.md`.** Em "Correções de uso": "No computador o lançamento abre em `Janela` sobre a tela de onde saiu e volta para ela (`abrirLancamento`, `editReturnTela`); o valor é um campo de texto com a regra de centavos do teclado (`valorDigitado`, `valorColado`)."
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador.** Em 1440×900: "Lançar" no trilho abre a janela sobre a tela atual, com o trilho visível atrás e o cursor no valor; comparar com `lancar-computador.png`. Digitar 4590 mostra 45,90; colar "12,50", "1.234,56", "R$ 45,90" e "45" dá 12,50, 1.234,56, 45,90 e 45,00; um oitavo dígito não entra. Clicar numa categoria e apertar Enter lança uma vez só. Esc com valor digitado mostra "Sair sem salvar?" dentro da janela; Esc de novo não fecha nem descarta; "Continuar" fecha a pergunta. Abrir pelo Histórico com uma busca digitada e a lista rolada: ao fechar, a busca e a rolagem continuam. **Com valor e descrição preenchidos, redimensionar de 1440 para 390 e voltar, e girar 844×390 ↔ 390×844: nada do que foi digitado some.** Editar um lançamento pelo Histórico: volta ao Histórico. Voltar do navegador com a janela aberta: fecha a janela; no painel, sai. `/?action=gasto` em 1440×900 abre a janela sobre o painel. Em 768×1024 e 844×390 a janela usa o campo de texto e rola por dentro. Em 390×844 nada mudou em relação à Task 8.
- [ ] **Step 6: Commit** — `feat: lançar e editar em Janela no computador, com campo de valor de verdade`

---

### Task 10: Histórico

**Files:**
- Modify: `src/main.jsx` (`TelaHistorico`; `TELAS_EM_COLUNAS`; `case TELAS.historico:` em `renderTela`)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `FaixaDoTopo`, `const botaoDaConta` do `App`, `useLayout()`, `larguraDoConteudo`, `Icone`.
- Produces: `TelaHistorico` ganha `botaoDaConta` e deixa de receber `onVoltar` (é uma aba); `'historico'` em `TELAS_EM_COLUNAS`.

Desenhos: `etapa-2a/historico-celular.html` (`png/etapa-2a/historico-celular.png`) e `etapa-2a/historico-computador.html` (`png/etapa-2a/historico-computador.png`).

- [ ] **Step 1: Teste que falha**

```js
// ── Visual novo, Task 10: Histórico ─────────────────────────────────────────
test('Histórico: aba com foto no celular, tabela no computador', () => {
  const { larguraDoConteudo } = app();
  assert.deepEqual([larguraDoConteudo('largo', 'historico'), larguraDoConteudo('trilho', 'historico'), larguraDoConteudo('celular', 'historico')], [1320, null, 560]);
  const tela = corpoDe('function TelaHistorico(', 'function TelaAnalise(');
  for (const t of ['<FaixaDoTopo', 'titulo="Histórico"', '{botaoDaConta}', 'aria-label="Buscar lançamentos"', '<table', '<th scope="col"', 'role="region" aria-label="Ciclos anteriores"', "larguraDoConteudo(formato, 'historico')"]) assert.ok(tela.includes(t), t);
  for (const coluna of ['Data', 'Descrição', 'Categoria', 'Valor', 'Ações']) assert.match(tela, new RegExp(`<th scope="col"[^>]*>${coluna}</th>`), coluna);
  assert.ok(!tela.includes('title="Movimentos"'));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').split('\n').find(l => l.includes('case TELAS.historico:')).includes('botaoDaConta={botaoDaConta}'));
  assert.deepEqual(foraDaEscala(tela), []);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar.** Os filtros, a busca, a ordem e as ações de hoje não mudam; muda a apresentação.
  - **Celular.** `<FaixaDoTopo titulo="Histórico" sobra={64} direita={botaoDaConta} />`, sem seta. Sobre a faixa, dois cartões de total lado a lado ("Gasto total" e "Entradas", valor em `T.fTitulo` e peso 800; o das entradas em `T.greenText`). Filtros "Todos / Gastos / Entradas" em pílulas de 44 (a escolhida em `T.marcaTexto` com texto branco; as outras brancas com borda `T.border`). Busca de 52 de altura com `Icone` `busca`, marcador "Buscar por descrição ou categoria..." e o `aria-label` de hoje. Grupos por dia com o nome do dia em `T.fTexto` e peso 700, cada grupo num cartão branco de raio `T.rM`; linha de 64 ou mais com o emoji no quadrado de 40, descrição, "Categoria · hora", valor à direita (entrada com "+" e `T.greenText`) e `Icone` `baixo` (ou `cima`, aberta). Tocar abre "Editar" e "Excluir" (este em `T.redText`), de 44 de altura, como hoje. "Ciclos anteriores": cartões com o período em negrito, "N gastos · R$ X/dia", o saldo final com sinal e "saldo final"; sem seta, porque não abrem nada.
  - **Computador** (`trilho` e `largo`). `<FaixaDoTopo titulo="Histórico" computador sobra={84} larguraMax={…} direita={…} />` com as pílulas do período do ciclo e "Dia X de N". Conteúdo com `padding: '0 36px 32px'` (24 no `trilho`), até 1320 ao centro. Uma faixa com dois cartões: "Neste ciclo" (os dois totais) e "Ciclos anteriores" (um bloco por ciclo, lado a lado, dentro de `<div role="region" aria-label="Ciclos anteriores" tabIndex={0}>` com `overflowX: 'auto'`: com mais de três, rola de lado). Embaixo, um cartão com os filtros à esquerda, a busca à direita (até 440 de largura) e uma `<table>` na largura toda: `<th scope="col">` Data, Descrição, Categoria, Valor, Ações; cabeçalho de 40 de altura em `T.fPeq`, peso 700 e `T.textSec`; linhas de 52 com separador `T.sep`; Data como "**Hoje** · 13:05"; Descrição com o emoji num quadrado de 32 e o texto em peso 700; Categoria com um quadradinho da cor e o nome; Valor à direita; Ações com `lapis` e `lixo` de 44×44 e `aria-label` "Editar" ou "Excluir" mais a descrição. Lista contínua, sem cabeçalho por dia. Apagar pela linha usa o `onExcluir` de hoje, com "Desfazer". No `largo`: Data 180, Categoria 220, Valor 160, Ações 104. No `trilho`: sem a coluna Categoria (o nome dela vai sob a descrição), Data 132, Valor 128, Ações 104.
  - Lista vazia e busca sem resultado: um `Icone` e a frase de hoje.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador**, nas seis janelas, contra `historico-celular.png` e `historico-computador.png`. No celular: filtrar, buscar, abrir uma linha, editar e voltar ao Histórico, excluir. No computador: a tabela ocupa a largura, as ações funcionam por mouse e só com Tab e Enter, apagar mostra "Desfazer". Com quatro ciclos anteriores importados: a faixa rola de lado e a página não. Em 768×1024 a tabela cabe sem rolagem lateral.
- [ ] **Step 6: Commit** — `feat: Histórico com faixa do topo no celular e tabela no computador`

---

### Task 11: Análise

**Files:**
- Modify: `src/main.jsx` (`SpendingGauge`; `TelaAnalise`; `TELAS_EM_COLUNAS`; `case TELAS.analise:` em `renderTela`)
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: `FaixaDoTopo`, `const botaoDaConta` do `App`, `useLayout()`, `larguraDoConteudo`, `Icone`, `projecaoMargem`, `corSaldo`.
- Produces: `TelaAnalise` ganha `botaoDaConta` e deixa de receber `onVoltar`; `'analise'` em `TELAS_EM_COLUNAS`.

Desenhos: `etapa-2a/analise-celular.html` (`png/etapa-2a/analise-celular.png`) e `etapa-2a/analise-computador.html` (`png/etapa-2a/analise-computador.png`).

- [ ] **Step 1: Teste que falha**

```js
// ── Visual novo, Task 11: Análise ───────────────────────────────────────────
test('Análise: aba com foto no celular, duas colunas no computador', () => {
  const { larguraDoConteudo } = app();
  assert.deepEqual([larguraDoConteudo('largo', 'analise'), larguraDoConteudo('trilho', 'analise'), larguraDoConteudo('celular', 'analise')], [1320, null, 560]);
  const tela = corpoDe('function TelaAnalise(', 'function DialogReiniciar(');
  for (const t of ['<FaixaDoTopo', 'titulo="Análise"', '{botaoDaConta}', '<SpendingGauge', 'projecaoMargem(', 'corSaldo(', "larguraDoConteudo(formato, 'analise')", 'Dias anteriores', 'Acima da cota', 'Dias que faltam']) assert.ok(tela.includes(t), t);
  for (const titulo of ['Como está meu ritmo\\?', 'Gasto por dia', 'Gastos por categoria', 'Próximos dias']) assert.match(tela + componente('SpendingGauge'), new RegExp(`<h2[^>]*>${titulo}</h2>`), titulo);
  assert.ok(!tela.includes('title="Análise do ciclo"'));
  assert.ok(corpoDe('function App(', 'function TrazerDados(').split('\n').find(l => l.includes('case TELAS.analise:')).includes('botaoDaConta={botaoDaConta}'));
  for (const trecho of [tela, componente('SpendingGauge')]) assert.deepEqual(foraDaEscala(trecho), []);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar.** Os cartões e os números de hoje continuam; mudam o título, as cores e a disposição.
  - **Topo.** Celular: `<FaixaDoTopo titulo="Análise" sobra={64} direita={botaoDaConta} />`. Computador: `computador sobra={84}`, com as pílulas do período e "Dia X de N" em `direita`.
  - **Cartões** (brancos, raio `T.rM`, respiro 20; o primeiro sobe sobre a faixa). A previsão do fim do ciclo, com o rótulo "Como o ciclo vai terminar", o valor com sinal em `T.fNumero` na cor de `corSaldo()` passada por `textoCor` e a frase de hoje. "Como está meu ritmo?": a `SpendingGauge` com a pílula do ritmo, as quatro zonas e as duas médias ("Planejado R$ X/dia", "Sua média R$ X/dia"). "Gasto por dia": barras na família da marca como em "Esta semana" (dias anteriores `T.marcaMedia`, hoje `T.marca`, o pedaço acima da cota `T.acento`, dias que faltam como barra-fantasma), as linhas "Cota R$ X" (tracejada, `T.textTer`) e "Média R$ X" (`T.marcaTexto`), e a legenda "Hoje", "Dias anteriores", "Acima da cota", "Dias que faltam", "Cota por dia", "Média atual". "Gastos por categoria": linha com o emoji no quadrado de 40, nome, porcentagem em `T.fPeq`, valor e uma barra em `T.marca` sobre trilho `T.bgAlt`, todas da mesma cor; se a linha abre os lançamentos hoje, continua abrindo, com `Icone` `dir`. "Próximos dias": uma frase só, de `projecaoMargem(stats, n)`.
  - **Computador.** Duas colunas, `gap: 24`, `padding: '0 36px 32px'` (24 no `trilho`), até 1320 ao centro: `gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)'` no `largo` e duas iguais no `trilho`. Esquerda: a previsão e "Gastos por categoria". Direita: "Como está meu ritmo?", "Gasto por dia" (barras com até 280 de altura) e "Próximos dias".
  - A régua de ritmo continua só aqui, e `corSaldo()` continua em uso.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador**, nas seis janelas, contra `analise-celular.png` e `analise-computador.png`. Ciclo no primeiro dia e ciclo encerrado: os gráficos não quebram. Em 844×390: duas colunas, sem rolagem lateral.
- [ ] **Step 6: Commit** — `feat: Análise no visual novo, em duas colunas no computador`

---

### Task 12: Ciclo, boas-vindas, erro e telas de entrada

**Files:**
- Modify: `src/main.jsx` (`TelaConfig`, `TelaFechamentoCiclo`, `OnboardingScreen`, `ErrorBoundary`, o fundo do `<main>` no `App`), `src/telas/TelaLogin.jsx`, `src/telas/TelaModoUso.jsx`, `src/telas/TelaTrazerDados.jsx`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: classes `campo` e `campo-interno` (o contorno de foco em volta do campo inteiro), `Icone`, `T`, `comAlfa`, `usoDoCiclo`.

Desenhos: `etapa-2a/editar-ciclo-celular.html` (`png/etapa-2a/editar-ciclo-celular.png`), `etapa-2a/fechamento-celular.html` (`fechamento-celular.png`), `etapa-2a/login-celular.html` (`login-celular.png`). No computador, as três são a mesma coluna central de até 560. As boas-vindas não têm desenho próprio: seguem o fechamento e o login.

- [ ] **Step 1: Teste que falha**

```js
// ── Visual novo, Task 12: ciclo, boas-vindas, erro e telas de entrada ───────
test('ciclo, boas-vindas e erro no visual novo', () => {
  const config = corpoDe('function TelaConfig(', 'function SpendingGauge(');
  for (const t of ['className="campo"', 'className="campo-interno"', 'aria-label="Valor do ciclo"', 'T.gradBotao']) assert.ok(config.includes(t), t);
  const fechamento = corpoDe('function TelaFechamentoCiclo(', 'function CalculationBreakdownSheet(');
  assert.ok(fechamento.includes('fundo-escuro'));
  assert.doesNotMatch(fechamento, /T\.(green|red|yellow)Text|corSaldo\(|textoCor\(T\.(green|red|yellow)\)/); // sobre o gradiente o texto é branco
  const erro = corpoDe('class ErrorBoundary', 'function TabBar(');
  assert.match(erro, /<h1[^>]*>\s*Algo não funcionou\s*<\/h1>/);
  assert.ok(corpoDe('function App(', 'function TrazerDados(').includes('background: telaCheia ? `${T.brilhoTopo}, ${T.gradTopo}` : T.bg'));
  const telas = ['TelaLogin.jsx', 'TelaModoUso.jsx', 'TelaTrazerDados.jsx'].map(lerTela);
  for (const trecho of [config, fechamento, corpoDe('function OnboardingScreen(', 'const SK_NOTIF'), erro, ...telas]) assert.deepEqual(foraDaEscala(trecho), []);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Implementar**
  - **`TelaConfig`.** Cabeçalho claro com a seta e o `<h1>` de hoje (`initialConfig ? 'Editar ciclo' : 'Defina o valor do ciclo'`). "Valor do ciclo": `<div className="campo">` de 68 de altura, borda de 2 px `T.marca`, anel `` `0 0 0 4px ${T.marcaClara}` ``, raio `T.rM`, com o `<input className="campo-interno" aria-label="Valor do ciclo" …>` dentro: um contorno de foco só, em volta do campo. Datas em campos de 52. "Resumo do seu plano" num cartão, com o valor por dia em `T.fNumero` e `T.marcaTexto`. Botão principal de 60, pílula, `T.gradBotao`. `handleBlur` e `handleChange` continuam usando `parseValorBR`.
  - **`TelaFechamentoCiclo`.** Sem fundo próprio (o gradiente vem do `<main>`), `className="fundo-escuro"`, todo texto em branco sólido. Ficam o `<h1>Ciclo encerrado</h1>`, a seta com `aria-label="Voltar"` e o emoji do resultado (🏆 ou 💪). A frase do resultado em `T.fTela` e peso 800; os números em blocos de vidro escuro (`comAlfa(T.tinta, '42')`, raio `T.rM`); a porcentagem de `usoDoCiclo(stats.totalGastos, state.valorMensal)` e o saldo em branco, com sinal e palavra dizendo se sobrou ou faltou (resolve o "113%" em verde: a cor deixa de ser o sinal). Botões: o principal branco, de 60, pílula, texto `T.marcaTexto`; o secundário de 56, só contorno branco de 2 px e texto branco.
  - **`OnboardingScreen`.** Mesmo tratamento: sem fundo próprio, `fundo-escuro`, texto branco, o `<h1>Organize seus gastos<br />do dia a dia</h1>` e o selo "BETA" de hoje, cartões de vidro escuro, botão principal branco de 60.
  - **`App`.** `const telaCheia = !onboardingVisto || <tela mostrada> === TELAS.fechamento;` e, no `<main ref={scrollRef} …>`, `` background: telaCheia ? `${T.brilhoTopo}, ${T.gradTopo}` : T.bg ``: o gradiente cobre a largura toda, com a coluna de 560 ao centro.
  - **`ErrorBoundary`.** "Algo não funcionou" vira `<h1>`; cores e escala dos tokens; o `confirm(` continua.
  - **Telas de entrada.** Só cores e escala, sem mudar texto nem fluxo: fundo `` `${T.brilhoTopo}, ${T.gradTopo}` ``; cartão branco de raio `T.rG` e respiro 24, com até 440 de largura; ícone do app de 84; "Entrar com Google" de 60, pílula, `T.gradBotao`, texto branco, com o "G" colorido num círculo branco de 32; títulos em `T.fTela`, textos em `T.fTexto`, botões de 44 ou mais.
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Conferir no navegador**, nas seis janelas. "Editar ciclo" pelo menu, contra `editar-ciclo-celular.png`: com Tab, o valor do ciclo mostra um contorno só. Um ciclo encerrado, contra `fechamento-celular.png`; com gastos acima do valor do ciclo, a porcentagem passa de 100% em branco. "Como funciona?" abre as boas-vindas. Em 1440×900 as três ficam na coluna central, sem trilho, e o gradiente cobre a janela toda. As telas de login, "Modo de uso" e "Trazer dados" só existem com login: os testes de texto que já existem e o `foraDaEscala` acima cobrem o código, e o dono confere contra `login-celular.png` depois de publicado (anotar no relato).
- [ ] **Step 6: Commit** — `feat: ciclo, fechamento, boas-vindas e telas de entrada no visual novo`

---

### Task 13: Conferência final e limpeza

**Files:**
- Modify: `src/main.jsx` (o que sobrou fora da escala; chaves antigas de `T` e de `COR_DE_TEXTO`), `CLAUDE.md`
- Test: `tests/regressao.test.js`

**Interfaces:**
- Consumes: tudo o que as Tasks 1 a 12 produziram. Não cria nada.

- [ ] **Step 1: Testes que falham**

```js
// ── Visual novo, Task 13: nada fora da escala ───────────────────────────────
test('escala e paleta: nada solto em todo o app', () => {
  const semTokens = SCRIPT.replace(corpoDe('const T = {', 'const COR_DE_TEXTO'), '');
  for (const [nome, fonte] of [['main.jsx', semTokens], ...['TelaLogin.jsx', 'TelaModoUso.jsx', 'TelaTrazerDados.jsx'].map(n => [n, lerTela(n)])]) assert.deepEqual(foraDaEscala(fonte), [], nome);
  assert.equal((SCRIPT.match(/(linear|radial)-gradient\(/g) || []).length, 4, 'gradiente só nos quatro tokens');
  const usadoFora = (token, ...trechos) => trechos.reduce((resto, trecho) => resto.replace(trecho, ''), semTokens).includes(token);
  assert.ok(!usadoFora('T.gradLancar', componente('Trilho')), 'pêssego só no botão de lançar');
  assert.ok(!usadoFora('T.gradTopo', componente('FaixaDoTopo'), corpoDe('function App(', 'function TrazerDados(')), 'gradiente do topo só na faixa e nas telas cheias');
  assert.doesNotMatch(FONTES().join('\n'), /\$\{(T\.\w+|\w*[Cc]or|c\.cor)\}[0-9A-Fa-f]{2}\b/, 'alfa colado');
  const { T } = app();
  assert.deepEqual(Object.keys(T).filter(k => /^r\d+$/.test(k)), []);
});
```

- [ ] **Step 2: Rodar e ver falhar**
- [ ] **Step 3: Limpar.** Passar pelos achados do teste, trecho a trecho, com as regras de Global Constraints (cinza de texto solto vira `T.textSec` ou `T.textTer`; cinza claro vira `T.bgAlt`, `T.bgSuave` ou `T.sep`; `rgba(0,0,0,a)` vira `rgba(15,23,42,a)`; alfa colado vira `comAlfa`). Tirar de `T` as chaves `r8`…`r28` e de `COR_DE_TEXTO` as chaves escritas à mão (`'#3D8A60'`, `'#EF4444'`, `'#F87171'`).
- [ ] **Step 4: Rodar e ver passar**
- [ ] **Step 5: Capturar tudo**, nas seis janelas, ao lado do desenho: Hoje (normal, sem lançamento, "Saiu do plano", ciclo encerrado), lançar, editar, Histórico, Análise, "Ajustes", "Editar ciclo", fechamento, boas-vindas e cada uma das nove janelas. Em todas: sem erro no console, sem rolagem lateral, alvos de 44 ou mais, gradiente só onde Global Constraints permite.
- [ ] **Step 6: Uma passada só com teclado** em 1440×900: do trilho, lançar um gasto (valor, categoria, Enter), editar e apagar pelo Histórico com "Desfazer", abrir e fechar cada janela com Esc, trocar o ciclo. O foco está sempre visível, nunca fica preso nem se perde ao fechar uma janela.
- [ ] **Step 7: Voltar do navegador, com o botão do próprio Chrome e sem tocar na página entre os apertos**, em 390×844 e 1440×900: em "Gastei" vai para a tela de onde saiu; com o menu aberto, fecha o menu; com "Como chegamos aqui?" aberta, fecha a folha; no Histórico, editar e voltar retorna ao Histórico; com valor digitado, o primeiro pergunta e o segundo não sai; no painel, sai do app. Abrir `/?action=gasto`: voltar vai ao painel e o seguinte sai. Recarregar numa tela interna: o voltar seguinte não fica preso.
- [ ] **Step 8: Corrigir o que falhar** — teste que falha primeiro, na seção da tarefa dona, e commit próprio `fix: …`. O que for decisão de desenho vai para o dono.
- [ ] **Step 9: Registrar no `CLAUDE.md`.** Em "Decisões de UX", um bloco "Visual novo (dez/2026)": formatos e trilho (`decidirLayout`, `larguraDoConteudo`); `Janela` única; foto por `avatarDaPessoa`; gráficos de barra na família da marca, cor de estado só para estado; gradiente só nas superfícies listadas; a escala vence o desenho, e `foraDaEscala` barra medida e cor soltas; títulos das abas "Histórico" e "Análise"; categorias em três por linha no celular. Em "Componentes principais", entram `Janela`, `Trilho`, `FaixaDoTopo`, `GraficoDoCiclo`, `CampoDeValor`. Em "Stack", o manifesto sem orientação presa.
- [ ] **Step 10: Rodar** `npm test` e `npm run build`.
- [ ] **Step 11: Commit** — `chore: limpeza final da escala e registro do visual novo no CLAUDE.md`. Avisar que o ramo está pronto para o dono ver; não publicar.

---

## Fora deste plano

A área Casa e as cores de pessoa (etapa 2B; o trilho e a `Janela` já deixam lugar para ela), o botão "+" central no celular, tema escuro, dividir `src/main.jsx` em arquivos, enviar outra foto que não a da conta Google, o sentido da barra "Uso do dia" [A18], trocar o ícone do app, e publicar ou juntar em `main`: tudo isso depende do dono ou de projeto próprio.
