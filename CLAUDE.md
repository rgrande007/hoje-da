# CLAUDE.md — Hoje Dá

## Stack
- React 18.3.1 (npm, empacotado no build). Não há mais React/Babel por CDN nem compilação no navegador.
- Vite 5 compila o JSX no build (`esbuild.jsx: 'automatic'`, então JSX não precisa de `import React`).
- Login com Google, banco no Supabase (`@supabase/supabase-js`) e uma fila de envio por pessoa. Sem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (ver `.env.example`) o app é só local, sem login.
- localStorage: chave `orcamento_diario_v6` (estado sem login), `hd_backup` (lembrete de backup), `hd_notif` (lembrete diário), `hd_movimento` (chave "Movimento"; fica no aparelho, com ou sem login), `hd_ordem` (ordem dos cartões do painel sem login). `hd_aba` (com login, `hd_aba_<uid>`) fica no sessionStorage: a aba aberta, com o Meu ou a Casa, para recarregar a página voltar a ela (`abaAoAbrir`); abrir o app de novo começa em "Hoje", e sair da conta a esquece (`esquecerAba`). Com login, chaves `hd_*` por pessoa (`src/dados/cache.js`).
- PWA: service worker em `sw.js` (estratégia `injectManifest` do `vite-plugin-pwa`). O manifest é gerado pelo plugin a partir do `vite.config.js`; não existe `public/manifest.json`. Sem `orientation`: o app instalado gira com o aparelho.

## Comandos
- `npm run dev` — servidor local (porta 5173). Service worker só roda no build.
- `npm run build` — build de produção em `dist/`
- `npm run preview` — serve o build (porta 4173), com service worker e modo offline
- `npm test` — testes em `tests/` (`*.test.js`, `*.test.mjs` e `tests/banco/*.test.mjs`; os de banco rodam localmente em PGlite, sem Docker nem nuvem). `tests/extrair.js` junta `src/tokens.js`, `src/base.jsx` e `src/main.jsx` num texto só (`SCRIPT`, sem `export`) e carrega as funções puras deles (o código real, não uma cópia) e roda no fuso de Brasília. Uma função nova usada por outra também precisa entrar na lista `NOMES` do teste. O `test-scenarios.js` antigo testa uma *cópia* do `calcStats`. `tests/dinheiro.test.js` guarda os casos de números errados já corrigidos.
- `node scripts/duas-abas.mjs` — duas abas num Chrome de verdade, com uma conta de mentira: nada se perde nem vai duas vezes. Rode ao mexer na fila ou em `sessaoSync.js`.
- `node scripts/gerar-icones.js` — gera os ícones do PWA a partir de `BRAND/icone.svg`

## Publicação
A Vercel publica automaticamente a branch `main` (produção: hoje-da.vercel.app). Outras branches geram preview.

## Arquitetura
- `index.html` — só a casca: metatags, fontes, `src/estilos.css`, tela de abertura (`.boot`, trocada pelo React ao montar) e `<script type="module" src="/src/main.jsx">`.
- `src/main.jsx` — cálculo do ciclo (`calcStats`), telas, `App` e o portão de sessão (`PortaoDeSessao`).
- `src/base.jsx` — peças comuns ao app e à Casa: formatos, datas, ícones, categorias, campos, `Janela`, avisos e pedaços de gráfico. `src/tokens.js` — `T`, `textoCor` e `comAlfa`, sem JSX (o Node lê nos testes).
  A dependência tem um sentido só: `tokens.js` ← `base.jsx` ← `main.jsx` e `src/casa/`. `base.jsx` nunca importa de quem o usa.
- `src/casa/` — área Casa, para quem usa "Com outra pessoa". `CASA_LIGADA` (`recursos.js`) desliga tudo: para voltar atrás, publique com `false`, nunca uma versão antiga, que não limpa as chaves da Casa ao sair. `estadoDoMes` é a única fonte de rótulo, ícone e cor do estado de um mês; um teste barra cor escolhida pelo estado em qualquer outro lugar.
- `src/telas/` — telas anteriores ao app: `TelaLogin`, `TelaModoUso`, `TelaTrazerDados`.
- `src/dados/` — dados e sincronização, ESM sem JSX:
  - `supabase` (cliente, ou `null` sem as variáveis) e `api` (acesso ao banco, entrada e saída da conta)
  - `converter` (estado ↔ linhas), `idFixo` (id calculado do conteúdo e da pessoa: os mesmos dados não duplicam), `fila` (operações a enviar), `sincronizar` (envio, download, importação), `estadoLocal` (ajustes do estado do aparelho)
  - `sessaoSync` (sincronização de uma pessoa com sessão), `cache` (nomes das chaves locais)
  - `portao` (que tela mostrar) e `primeiroAcesso` (trazer os dados do aparelho, modo de uso)
- `supabase/migrations/` — esquema do banco e regras de acesso por linha.
- No computador o app tem trilho lateral e colunas: `decidirLayout` decide o formato (`celular`, `trilho`, `largo`) e `larguraDoConteudo` a largura de cada tela.
- `src/estilos.css` — estilos globais (animações, foco visível, `prefers-reduced-motion`). Não coloque `<style>` dentro do `index.html`: no Windows, com caminho `a:\` minúsculo, o Vite falha no build ("No matching HTML proxy module").
- State centralizado no componente `App` via `React.useState`.

## Conta e sincronização
- A decisão do portão é uma função pura (`decidirTela`, em `portao.js`) com teste em tabela (`tests/portao.test.mjs`). Estado novo de tela entra lá.
- Dinheiro: centavos inteiros no banco (`Math.round(reais * 100)`), reais no `state`.
- No caminho logado, a chave antiga `orcamento_diario_v6` nunca é gravada nem removida (um teste barra isso).
- O service worker não intercepta o Supabase.
- Versão nova do app (`src/dados/atualizacao.js` e `sw.js`): um cache por versão, com página e programa sempre da mesma publicação, servidos sem esperar a rede (também `?action=` e `?code=`); nada é guardado depois de instalar, a não ser que o navegador apague o cache: aí a abertura seguinte refaz o da mesma versão, inteiro. A versão nova instala inteira e espera (sem `skipWaiting` na instalação). Quem a faz assumir é a página, e só recarrega com o painel parado, nas boas-vindas (`paradoRef`, no `App`) ou no login, e sem toque desde que o app abriu ou voltou à vista; senão, na próxima volta ou abertura. Nas outras abas, só se ninguém tocou em nada desde que a página abriu (`intacto`): recarregar volta para a mesma aba. A condição é conferida de novo na hora de recarregar, e só depois que a versão nova terminou de assumir (`activated`): antes disso a página ainda ficaria até 1 s aberta, perdendo o que se digita. Na volta ao app, no máximo uma vez por hora, ela pergunta se há versão nova. Nunca na primeira visita, nem com `?code=` ou `#convite=`. Tela, janela ou pergunta nova que não conte em `paradoRef` pode perder o que a pessoa digitou.
- Se o app não montar em 10 s, ou o programa não chegar, a abertura (`index.html`) diz isso com "Tentar de novo", e nunca oferece apagar. Esse botão e o "Recarregar" da tela de erro usam `abrirMaisNova` (no `index.html`, sem depender do programa, que pode ser o defeito): busca a versão mais nova, faz ela assumir e recarrega, com prazo de 8 s. É a saída de uma versão publicada com defeito.
- Planejado e grupos (`planejadoCategorias`, `gruposCategorias` no `state`) ficam em `perfis`, nas colunas `planejado_categorias` (centavos) e `grupos_categorias` da migração `0002_grupos_e_planejado.sql`. Vai para a fila só o que mudou: uma operação por coluna, com as categorias mudadas (`null` remove). No envio, `juntarAConta` lê o mapa da conta e troca só essas categorias: dois aparelhos em categorias diferentes não se apagam, e na mesma vale o último envio. Sem uma leitura completa nada é gravado: a operação espera no fim da fila e os lançamentos passam. Baixar com algo na fila mostra a conta mais o que falta enviar. O estado guarda só o que a pessoa mudou; uma categoria que o app não conhece é preservada e não aparece.
  Se a coluna ainda não existe no banco (`faltaColuna`), a operação vai para o fim da fila com `adiada`, sem aviso e sem segurar os lançamentos, e é tentada de novo a cada envio.
- Dois aparelhos, um atrasado: ele não desfaz o que é mais novo, não traz de volta o que foi apagado e nunca deixa dois ciclos abertos.
  Uma edição envia só as colunas que mudaram (`gravacaoDe`, pelo `antes` da operação: `api.atualizar`), e um item novo entra com `api.inserir`, que não mexe no que já existe. O que não teve efeito vira aviso (`novosAvisos`, `avisoDoOutroAparelho`). Um ciclo aberto no `antes` só muda se ainda estiver aberto na conta.
  O próximo ciclo tem o mesmo id em qualquer aparelho (`idDoProximo`). Ao baixar, `consertar` (função pura) junta ciclos repetidos, encerra o mais antigo de dois abertos e põe o lançamento atrasado nos totais do ciclo encerrado e no saldo levado, ou no ciclo atual se foi feito depois do encerramento. O ciclo juntado fica como marcador vazio, encerrado e com valor 0, que o app não mostra. Ciclo criado há menos de 2 minutos não é juntado: pode ser uma cópia sendo recuperada.
  Os totais de um ciclo encerrado são sempre somados dos lançamentos dele, nunca corrigidos por diferença, e só depois que o próximo ciclo existe: arquivo e saldo levado mudam juntos, uma vez.
  Num ciclo aberto, `saldo_final_centavos` é quanto do valor dele veio do anterior. O id do próximo pula os que já existem na conta, e o único ciclo aberto nunca é juntado a um encerrado. Um cancelamento atrasado não reabre um ciclo que já tem próximo.
  O conserto só atualiza linhas que existem, coluna por coluna, com a condição dos valores lidos; `hd_conserto_<uid>` guarda o que ficou pela metade.
  A conta é conferida a cada 45 s com o app em uso, 5 min sem uso e até 10 min com falhas (`esperaDaConferencia`), nunca escondido ou sem internet, e nesses casos por uma leitura leve (`espiarConta`: ciclos, perfil e o ciclo aberto), que só baixa tudo se algo mudou; e antes de editar ou encerrar, sem esperar mais de 0,6 s (`comContaConferida`).
- Duas abas da mesma pessoa: a fila tem uma chave por mudança (`hd_fila_<uid>:ordem:aba`), criada com um `setItem` e mexida depois só por quem tem a trava. Nunca volte a guardar a fila inteira numa chave: a leitura de uma aba pode estar atrasada. `hd_fila_<uid>` sozinha é a fila das versões antigas e só diminui.
  `hd_estado` e `hd_base` são um par, com a mesma marca `vez`; se ela difere, cada um é de uma aba, e o que falta em um não vale como apagado. O que outra aba anotou entra no estado por `aplicarFila`. As operações saem da comparação com o último estado que o app mostrou (`doApp`), não com a base. Com login, `persistir` grava por `sinc.guardar`, que já anota na fila.
  Encerrar, cancelar e iniciar o ciclo partem de `sinc.comAFila(state)`: a tela pode estar atrasada. Cancelar reabre o ciclo como ele está agora (`estadoAoCancelar`); uma tela antiga nunca é restaurada, porque o que falta nela viraria exclusão. Ciclo que já tem um seguinte não reabre, e o seguinte vem do que encerrou por último (`dataFim`), não do último da lista. `comAFila` relê a fila e também a cópia do aparelho, porque o aviso entre abas pode não chegar: dela só entram ciclos novos e encerramentos. "Salvar alterações" num ciclo que outra aba encerrou não grava e diz isso, e o id de um ciclo nunca é usado de novo.
- Dados antigos do aparelho: depois que outra conta respondeu neste aparelho ("Começar sem eles" inclusive), nada é oferecido sozinho. Ficam só no menu, atrás de "Estes dados são seus?", sem quantidade, data nem valor antes da resposta (`confirmar`, em `lerOferta`).
- Na conta de verdade, lançar num ciclo que não existe mais é recusado pela regra de acesso (42501), não pela chave estrangeira: `comMotivo` pergunta à conta qual foi o caso.
- Supabase, Google e Vercel são configurados fora do repositório. O repositório é público: nenhum e-mail, valor real ou chave entra nele. As variáveis ficam em `.env.local` e na Vercel.

## Lógica financeira central
```javascript
disponivelHoje = (valorDiarioBase × diaAtual) + totalEntradas − totalGastos
valorDiarioBase = valorMensal / diasDoMes
```
- `calcStats(state)` — função pura, retorna todos os dados calculados
- `calcStats` arredonda só o que mostra: `sobraPorDia` vai sem arredondar para `projecaoMargem`, e o último dia usa a própria `projecaoDiff`.
- Ciclo que ainda não começou: `diaAtual` 0 e `diasParaComecar` maior que 0. Sem cota, margem, previsão nem gráfico; o painel diz quando ele começa, e lançar continua possível ("Fora do ciclo").
- `comLancamentosDepoisDoFim`: começando do zero, o que tem data depois do fim do ciclo e já dentro do próximo passa para ele, com o mesmo id, e os totais do arquivo são refeitos. Com saldo levado nada muda de ciclo: o saldo já conta. Cada lançamento conta uma vez só.
- `getStatusDiario(stats, { gastosHoje, ratioMargem })` — determina status e frase contextual
- `ratioMargem = disponivelHoje / valorDiarioBase` — ratio que define os 4 estados
- `podeIniciarCiclo` — valor + saldo anterior precisa ser > 0 (dívida maior que o valor bloqueia)
- `sanitizeState` — limpa o estado ao carregar e ao importar backup (lançamento inválido, sem id, descrição não-texto)

## Datas (cuidado com fuso)
- Data "de hoje" sempre com `fmtDateKey(new Date())`, nunca `toISOString().split('T')[0]` (em UTC, depois das 21h já é amanhã). Um teste barra isso.
- Na tela, "hoje" é um só: `hojeDoApp()`, trocado por `useDiaDoApp` (no `App`) à meia-noite, na volta ao app e no primeiro toque. Cálculo, texto e `useMemo` de tela usam ele; só o que é gravado usa `new Date()`.
- O começo do ciclo é um dia: lido só por `inicioDoCiclo`, nunca por `new Date(dataInicio)`. O valor gravado continua um instante (a meia-noite do aparelho), que as versões antigas também leem.
- Lançamentos usam `dataLancamentoISO`: hoje = horário real; outro dia = meio-dia local (`temHoraReal` esconde esse "12:00").

## Terminologia canônica (OBRIGATÓRIO nos textos da UI)
- **"ciclo"** — nunca "mês" (o período entre pagamentos pode ter qualquer duração)
- **"cota"** — cota diária (`valorDiarioBase`)
- **"margem"** — folga acumulada de dias anteriores (`accBufferStart`). Decisão do dono (nov/2026): "cota" e "margem" continuam visíveis na UI.
- **"margem"**, nunca "folga", para o dinheiro dos dias anteriores; "Com folga" existe só como nome de estado
- **"lançamento"** — nunca "transação" nem "movimento"
- **"cópia"** — "Guardar uma cópia" e "Recuperar uma cópia", nunca "backup", "exportar" ou "JSON" na tela
- **"Outro dia"** — nunca "Retroativo"; **"o que passou"** — nunca "déficit"
- **"planejado"** — nunca "orçamento" ao se referir ao plano
- **"Saiu do plano"** — nunca "passou do plano" (mais suave)
- **"Novo ciclo"** — nunca "Novo mês" em menus e diálogos
- Status canônicos: **Passou | Apertado | No plano | Com folga**

## Regras de desenvolvimento
- Tela do app fica em `src/main.jsx`, tela da Casa em `src/casa/`, e o que as duas usam em `src/base.jsx`; `src/telas/` tem só as telas de entrada (não fragmentar mais sem combinar com o dono)
- Dependências npm de produção: só `react`, `react-dom` e `@supabase/supabase-js`; o resto é devDependency de build/teste
- Usar sempre a terminologia canônica acima nos textos visíveis ao usuário
- Perguntar antes de implementar decisões de layout ou UX ambíguas
- Backend: login e sincronização entraram na etapa 1; a área Casa (etapa 2) tem banco, telas e fila próprios; push ainda não

## Componentes principais (em `src/main.jsx` e `src/base.jsx`)
| Componente | Responsabilidade |
|-----------|-----------------|
| `calcStats` | Função pura de cálculo financeiro |
| `getStatusDiario` | Determina status e frase contextual |
| `SpendingGauge` | Régua de ritmo do ciclo |
| `UsoDoDiaBar` | Barra "Uso do dia" (spec aprovada em docs/superpowers/specs) |
| `Janela` | Toda sobreposição: folha, janela central ou ao lado do trilho; foco, Esc e o aviso dentro dela |
| `Trilho` | Navegação lateral de 768 px em diante, com "Lançar" e a foto |
| `CampoDeValor` | Valor do lançamento na janela (computador); no celular, `MoneyInput` |
| `CabecalhoDaFolha` | O alto da folha principal: a linha do período ou da data e, embaixo, o rótulo, o número e a frase, sobre `T.gradFolha` ou, com `falta`, `T.gradFalta`. `calmo`: sem cor, dentro de uma janela |
| `FaixaDaFolha` | Faixa amarela de margem, de borda a borda da folha |
| `NumeroGrande` | O número principal, em letra estreita, com "R$" menor; cabe pela conta de `tamanhoDoNumeroGrande` e, com letra ampliada, diminui por `parteQueCabe` (até quatro passos, sempre para menos; sem estado, para nunca entrar em laço). "R$", vírgula e centavos são menores. A cor padrão é a de `corDoSaldo`; no alto de cor, `cor="inherit"` (branco) |
| `TituloNoPapel` | O título da tela no papel, com a seta de voltar e o que vai à direita |
| `BotaoDeJanela` | Botão de janela: `principal` (cheio, em `T.marcaTexto`), `secundario` (contorno) ou só texto |
| `EmDuasPartes` | Telas de entrada de 1024 px em diante: de um lado o texto e a ação, no fundo claro; do outro, o gradiente forte na altura toda (`TelaLogin.jsx`) |
| `ExemploDoDia` | O dia de exemplo das telas de entrada: folha no celular, solto sobre a cor no computador |
| `Dinheiro` | Valor com sinal e cor (`corDoDinheiro`, `comSinal`) |
| `EtiquetaDeEstado` | Estado com cor, ícone e palavra (`ETIQUETAS`) |
| `WeeklyMiniChart` | Barras da semana (Seg–Dom), só na família da marca; alturas por `escalaDaSemana` |
| `LinhasDaConta` | A soma de "Como chegamos aqui", na folha e no card do dia |
| `GraficoDoCiclo` | Gasto acumulado contra o planejado (computador) |
| `TelaPainel` | Dashboard principal (inclui `LembreteBackup`) |
| `CartaoMovel` | Cartão do painel que muda de lugar no modo "Organizar" |
| `BalaoDoDia` | O que houve no dia escolhido em "Esta semana" e "Gasto por dia" |
| `JanelaPlanejar` | Quanto planejar para cada categoria, e o grupo dela (`CampoDoPlanejado` é o valor) |
| `PlanejadoAVista` | "Planejado por categoria" no pé do resumo, em "Hoje" e na aba Casa; uma linha só no computador |
| `CalculationBreakdownSheet` | Sheet "Como chegamos aqui" |
| `TelaEntrada` | Registrar gasto/entrada |
| `TelaHistorico` | Lançamentos do ciclo e ciclos anteriores: cartões por dia no celular, tabela no computador |
| `TelaAnalise` | Previsão, ritmo, gasto por dia, "Para onde foi" (grupos e categorias), próximos dias |
| `TelaFechamentoCiclo` | Resumo do fim do ciclo (`CartaoDosGrupos`, `CartaoDoPlanejado`, `PeDoFechamento`) |
| `GraficoPorDia` | Uma barra por dia do ciclo (Análise, fechamento e painel encerrado), com a escala e as cores de "Esta semana" |
| `App` | Estado global e roteamento de telas |

## Brand — Design tokens
Identidade "Folha do dia" na constante `T`, em `src/tokens.js` (só literais):
- Fundo: `T.fundo` (o papel, com um gradiente claro de azul a violeta no alto) e, nas telas de entrada, `T.fundoCheio`; no computador ficam no `<main>` e rolam com as abas (`.fundo-que-rola`), e no celular numa camada parada atrás dele: parado no `<main>`, seria pintado a cada quadro da rolagem, e sem fundo opaco no `<main>` a letra perde nitidez. Folhas são `T.card`, com raio `T.rG`. Texto direto sobre o fundo usa `T.text`, `T.secNoFundo` ou `T.linkNoFundo`: `textSec` e `marcaTexto` não chegam a 4,5:1 ali.
- **Uma área forte por tela**: `T.gradFolha` fica só atrás do número principal (`T.gradFalta`, vinho, quando ele é negativo). Número branco, sinal e etiqueta dizem o estado; a faixa amarela vem logo abaixo. Janelas têm cabeçalho calmo; botões são cheios e lisos (`T.marcaTexto`).
- Tamanho dos números grandes: tokens `T.n*`, desenhados por `NumeroGrande`.
- **Dinheiro**: verde é o que entrou ou o que sobra, vermelho é gasto ou falta, zero fica na cor do texto. Sempre por `corDoDinheiro(v)` (lançamento e linha de conta) ou `corDoSaldo(v)` (resultado: negativo em `T.vinho`), com `v` já com sinal. O texto vem de `comSinal` ("+R$ 50,00", "−R$ 18,50") ou `semMais`. Cota e margem são medidas: ficam em `T.text`. Cor nunca vai sozinha: sinal, ícone e palavra ficam.
- `T.marca = '#5464CE'`: preenchimento de marca; `T.marcaClara` para fundo de item ativo; `T.marcaMedia` para dia anterior nos gráficos; `T.marcaTexto = '#4250B4'`: link, item ativo e a barra de hoje
- `T.margem` (amarelo) é a margem, e só ela; `T.margemUsada`, listrada, a parte já usada. `T.lancar` (mostarda) é só do "Lançar".
- `T.acento` para o pedaço acima da cota; `T.vinho` para o excedente e o saldo negativo. `T.tinta` é o tom escuro da marca. A cor do navegador, da abertura e do app instalado é `T.ceu`, a cor do primeiro pixel do fundo no celular (`--alto`, em `estilos.css`).
- Gradientes são tokens à parte (`T.fundo`, `T.fundoCheio`, `T.gradFolha`, `T.gradFalta`, `T.brilhoTopo`), nunca recebem transparência colada; texto sobre gradiente é branco sólido
- **Outro texto colorido usa `textoCor(cor)`** (ou `T.greenText`, `T.redText`, `T.yellowText`, `T.marcaTexto`): os preenchimentos não passam no contraste mínimo (4,5:1) como texto pequeno. Botão cheio com texto branco também usa o tom de texto como fundo.
- Fonte: Sofia Sans, com algarismos de mesma largura nas colunas (`VALOR_EM_COLUNA`), e Sofia Sans Condensed 800 (`T.fonteNumero`) só nos números grandes. Ela fica guardada para abrir sem internet (`FONTS_CACHE`, em `sw.js`; o `crossorigin` do `<link>` é o que permite guardar a folha dela; o WebKit não usa essa cópia e, sem rede, fica com a reserva). Até ela chegar, `Sofia Reserva` (`estilos.css`) usa a letra do aparelho com as mesmas medidas.
- Referências visuais e princípios de UX: `BRAND/` (direção de arte, princípios de UX, sistema de componentes)

## Decisões de UX (nov/2026, aprovadas pelo dono — testes em tests/regressao.test.js protegem)
- Rótulos em caixa normal ("Disponível hoje"), nunca `textTransform: 'uppercase'`; sem "→" no fim de links/botões.
- Painel = "Quanto ainda dá hoje?": título no papel, com logo + foto de quem está usando (engrenagem só sem login); a foto abre "Conta e ajustes" (sem slogan; "Editar ciclo" fica nesse menu; com trilho, a foto fica no rodapé dele),
  folha do dia (cabeçalho com a data e "Dia 12 de 30"), Gastei/Recebi, lembrete de guardar uma cópia, Esta semana, um único "Resumo do ciclo" (ritmo + previsão + barra + planejado por categoria; no computador, o planejado fica no lugar da barra, que o gráfico já desenha), últimos lançamentos.
- Painel no computador: os mesmos blocos em duas colunas (`trilho`) ou três (`largo`), com "Gastei!"/"Recebi" e a conta aberta (`LinhasDaConta`) dentro do card do dia,
  e editar/apagar em cada um dos últimos lançamentos. No celular, e onde a lista tem menos de 350 px, a linha inteira abre para editar, e excluir fica dentro da edição. A data é a do Histórico ("Ontem, 19:40").
  No `largo` as três colunas (`juntas`) terminam juntas, no pé da janela ou em `tetoDoPainel` (o que a folha do dia enche sem abrir vazios; 700 px com o ciclo encerrado): os dois gráficos crescem com `useAlturaLivre`, e a lista mostra os lançamentos que couberem (`linhasDoPainel`, no mínimo dez; nove abaixo de 800 px de altura). A altura é mínima, nunca fixa: o que não cabe rola. De 860 px de altura em diante (`alta`: um monitor de 1920×1080 deixa de 900 a 950 para a página), com qualquer quantidade de lançamentos, as linhas da conta vão até 96 px, explicadas quando há lugar, e as da lista até 100. Encerrado, as colunas vão de 700 a 900 px (972 com poucos lançamentos), até onde a lista enche.
  Em 1440×900 e 1920×1080 o painel cabe sem rolar (sem o lembrete da cópia); em 1366×768, no dia comum (com planejado apertado ou mais linhas na conta, rola um pouco). Abaixo de 960 px de altura o card do dia fica mais junto (`justo`), e abaixo de 800 os gráficos também diminuem (`baixinha`).
  Com poucos lançamentos (`poucosNoPainel`: até sete, seis abaixo de 960 px de altura, cinco abaixo de 910 ou quatro abaixo de 820; todos aparecem) a lista não ganha uma coluna só dela: o resumo ocupa as duas em cima, e a semana e a lista ficam embaixo, lado a lado (`painelComPoucos`); com o ciclo encerrado, a lista vai para baixo do card do dia (de quatro a oito, conforme a altura) e, em `alta`, se ainda sobra lugar, ele traz a conta do ciclo, com as linhas do fechamento (`parcelasDoFechamento`). "Organizar" mostra esse mesmo arranjo e só oferece o que muda alguma coisa nele (`moverComPoucos`: a semana com a lista ou, encerrado, os dois gráficos); cartão sem para onde ir não tem alça. Sem lançamento nenhum não há "Esta semana". Com mais lançamentos, as linhas crescem até 100 px e a lista termina com as outras colunas. Na folha do dia a sobra de altura vai para as linhas da conta (até 72 px cada, 96 em `alta`), nunca para a caixa "Uso do dia" nem para os espaços. Nos últimos lançamentos, categoria e data ficam numa linha só, e toda linha tem a mesma altura. Quando sobra lugar na lista, uma dica vem logo abaixo dela (`comDica`), menos com o ciclo encerrado. Com o ciclo encerrado, "Gasto por dia" (o ciclo inteiro) fica embaixo do card do dia, no lugar de "Esta semana".
  Na folha do dia: número branco no alto de cor (vinho quando negativo), etiqueta de estado (nenhuma sem lançamentos), e a faixa "vieram dos dias anteriores" só com margem dos dias anteriores acima de zero e o gasto de hoje dentro da cota. A frase (`fraseDoDia`) aparece quando algo pede atenção (Apertado, Passou, gasto de hoje acima da cota, mesmo com margem) e quando há o que contar (primeiro e último dia, ciclo encerrado, sem lançamentos): no resto, a etiqueta e a faixa já dizem. Sem lançamentos, nunca as duas. Negativo, o rótulo do número é "Saiu do plano", o mesmo da soma (`textosDaConta`).
  O cabeçalho cresce com a letra, e `NumeroGrande` se mede e diminui até caber.
  O resultado da conta tem a cor do saldo (`corDoSaldo`). O que põe o número em dúvida (envio, dados por trazer) vem antes do card em qualquer formato.
- Organizar o painel (`trilho` e `largo`; no celular nada muda): "Organizar", ao lado do título, liga um modo em que "Resumo do ciclo", "Esta semana" e "Últimos lançamentos" ganham alça e botões (`CartaoMovel`); "Pronto" termina e "Voltar ao padrão" desfaz. Fora do modo nada arrasta, e as caixas em volta dos cartões são `display: contents`. O cartão do dia, os avisos e o lembrete da cópia não saem do lugar.
  Só existem posições que ficam prontas (`colunasDoPainel`, quatro ordens por formato), e mover é sempre trocar (`trocarCartoes`; pelos botões e setas, `moverCartao`): no `largo` a lista tem uma coluna só dela, no meio ou no fim, com a largura junto; no `trilho` ela fica na segunda coluna, antes ou depois de um gráfico. Cartão novo entra em `ORDEM_PADRAO` e nessas regras; o teste percorre todas as ordens.
  A ordem é preferência do aparelho, por pessoa e por formato (`hd_ordem`, `hd_ordem_<uid>` em `cache.js`): nunca no `state`, na fila nem na conta. `ordemDoPainel` confere o que foi lido. O arrasto (`useArrasto`) é por eventos de ponteiro: o mouse pega o cartão inteiro; dedo e caneta, só a alça; Esc cancela, e também uma mudança nos cartões. O cartão fica debaixo do ponteiro mesmo além da borda (o painel corta, sem criar rolagem), e o lugar de onde saiu fica tracejado.
  Se o aparelho não guardar a ordem, ela vale enquanto o app estiver aberto (`ordensRef`, no `App`), e o aviso de sempre diz isso.
  O modo é um nível do voltar (`organizar`, em `modos`): voltar faz o mesmo que "Pronto". Ele acaba ao trocar de tela, ao lançar ou sem ter o que organizar (celular).
- Painel antes do começo do ciclo, no `largo` (`antes`): duas colunas do tamanho do conteúdo, ao centro (1040 px), sem "Organizar"; de quatro lançamentos em diante, a lista (até sete) ganha a coluna maior e o resumo vai para baixo do card do dia.
- Painel com o ciclo encerrado: "Saldo do ciclo" no lugar de "Disponível hoje", sem "Uso do dia" nem as linhas do dia, e um botão só, "Ver resumo do ciclo". No computador, "Esta semana" dá lugar a "Gasto por dia"; sem gasto nenhum, nenhum dos dois.
- Histórico é uma aba, sem seta de voltar: título no papel com a foto no celular, os totais na folha com cabeçalho, `<table>` a partir de `trilho` (no `trilho`, hora e categoria vão para a segunda linha). No celular apagar pede confirmação; na tabela apaga direto, com "Desfazer". Depois de apagar, o foco vai para a linha vizinha (na tabela, a linha em si, para um Enter segurado não acionar nada). Exclusão até 500 ms depois de outra é ignorada nas duas listas: num clique duplo, a linha de baixo sobe para debaixo do mouse.
  A lista fica em `useMemo` e segue a busca com `useDeferredValue`: dentro dela, as funções do `App` passam por `acoesRef`.
- Histórico: a busca ignora acento e acha descrição, categoria e valor (`combinaComBusca`). Com busca ou filtro, uma linha diz quantos aparecem e quanto somam (`textoDaSoma`), e os cartões de cima continuam com os totais do ciclo. No celular cada dia tem o total dele ao lado do nome, com gastos e entradas separados. A busca e o filtro continuam na volta da edição (`filtrosDoHistoricoRef`) e de "Editar ciclo", que no celular também guarda a rolagem (`voltaDoCicloRef`).
- Histórico em janela larga (`aoLado`, grade de 1190 em diante, janela de uns 1342): os totais, "Para onde foi" (quantas categorias a altura da tabela pede: `linhasNaColuna`) e os ciclos anteriores ficam numa coluna de 340 px à esquerda (presa só quando cabe inteira na janela; nunca com rolagem própria), e a tabela começa no alto, ao lado. `descricaoNaTabelaLarga` divide a sobra entre a descrição e a categoria.
- Análise: título no papel com a foto, como nas outras abas. No alto, a folha do resultado: período no cabeçalho, como o ciclo termina (com sinal) e a conta que leva até ele (`parcelasDoResultado`); "Próximos dias" (uma frase com `projecaoMargem`) embaixo dela no celular e dentro do ritmo no computador.
  Sem gasto nenhum e sem planejado, só essa folha, do tamanho do conteúdo, com "Registre o primeiro gasto" e o botão "Registrar gasto". Antes de haver previsão, no `largo`, cada coluna fica do tamanho do conteúdo dela (a folha e as categorias de um lado, o gráfico do outro).
  No `largo`, ritmo ao lado do resultado e, embaixo, categorias (40%) e gráfico (60%), que terminam juntos; as maiores compras (`maioresGastos`) ficam embaixo das categorias quando elas são poucas, e do gráfico quando são muitas. Com muitas, a parte de baixo cresce com a janela até o que as linhas enchem (`cresceAte`). Com uma categoria aberta, o gráfico guarda a altura que teria com todas fechadas (`alturaPresa`).
  Com menos de cinco gastos (`empilha`), se couber sem rolar, "Próximos dias" sai do ritmo para um cartão embaixo das categorias, e cada coluna segue por conta própria.
- Período do ciclo sempre no cabeçalho da folha: Histórico, Análise, fechamento e configuração do ciclo.
- Histórico: os totais são os de `calcStats`; lançamento fora de `lancamentosDoCiclo` continua na lista, marcado "Fora do ciclo", para a soma visível fechar.
- `GraficoDoCiclo` (só no computador): gasto acumulado contra o planejado, sem cor de estado; a distância entre as linhas em hoje é o "Disponível hoje". Com entradas, o plano se chama "Planejado + entradas", aqui e no resumo.
  `pontosDoAcumulado` dá os valores e `desenhoDoCiclo` as posições: rótulo sem lugar livre não aparece. A frase do resumo e a linha "No ritmo atual" dependem da mesma `temPrevisao`.
- A régua de ritmo (`SpendingGauge`) fica na Análise ("Como está meu ritmo?").
- Todo número grande usa `tamanhoDoNumeroGrande` para caber inteiro na folha.
- Gráfico da semana: hoje em `T.marcaTexto`, dias anteriores em `T.marcaMedia`, só o pedaço acima da cota em `T.acento`; nenhuma cor de estado. `semanaDoCiclo` diz o que cada dia é: fora do ciclo fica vazio, mesmo com lançamento. Acima de 3x a cota o valor vem escrito sobre a barra (`valoresAcimaDaBarra`). No teclado e no leitor de tela, um `<input type="range">`, como em "Gasto por dia".
- "Esta semana" e "Gasto por dia": dia sem gasto ou que falta não desenha barra; o chão é cheio até hoje e pontilhado nos dias que faltam. A legenda (`LegendaDoGrafico`) traz só o que existe no gráfico e não está escrito nele; na semana, "Acima da cota" e "Dias que faltam".
- `UsoDoDiaBar`: margem em amarelo, listrada na parte usada; gasto cheio na cor da marca, o que resta da cota vazado, e o excedente em `T.vinho`. O rótulo é "margem"; usada em parte, "margem" e "margem usada", cada uma com o valor dela; toda usada, "margem usada", com o valor que ela tinha. A barra é dita por extenso ao leitor de tela. Com entrada hoje, a cota se chama "cota + entradas".
  Os valores vêm de `partesDoUso`, sobre `contaDoDia`, e os pedaços de `pedacosDoUso`: o que resta na barra nunca passa do "Disponível hoje", e a margem é a mesma da conta (entrada de hoje soma na cota, não na margem).
- Análise: barras só na família da marca, inclusive as das categorias; cor de estado só na previsão, na régua e na margem prevista.
  No computador, "Cota" e "Média" ficam à direita das barras (`rotulosAoLado`); no celular, `rotulosDasLinhas` põe "Cota" e "Média" sem se encostarem, na ordem das linhas quando ficam um em cima do outro, e fora das barras quando há lugar; `eixoDosDias` escolhe os dias escritos embaixo. Categoria que não existe mais conta em "Outros" (`gastosPorCategoria`).
  A barra e a porcentagem da categoria são a parte dela no total. As categorias somam `stats.totalGastos`: `lancamentosDoCiclo` é a condição de data de `calcStats` e delas.
- Detalhes do dia ("Esta semana" e "Gasto por dia", nas três telas que o usam): tocar, passar o mouse ou focar mostra o balão do dia mais perto (`BalaoDoDia`; dia que falta ou fora do ciclo, nada). O alvo é o gráfico inteiro (`useDiaEscolhido`); no teclado e no leitor de tela é um `<input type="range">` só, com o mesmo conteúdo (`textoDoResumo`).
  O conteúdo vem de `resumoDoDia`, em centavos e com o total da barra: a distância da cota e as três maiores compras. "Passou da cota aqui" só quando todos os gastos do dia têm hora real e ela não empata. Hoje nunca é dito como resultado ("Ainda dentro da cota", "acima da cota até agora"). Quem diz se um dia passou da cota é `passouDaCota`, em centavos, também para as barras e o fechamento.
  O balão fica por cima da tela, fora do gráfico (`lugarDoValor`: em cima ou embaixo dele). Sem altura, em tela larga vai para o lado da coluna do dia, por cima dos vizinhos; nunca cobre a barra do dia, "Cota" nem "Média" (`data-rotulo`). Se nem assim a lista couber, fica a compra que passou da cota, ou a maior, e "e mais N" (`resumoCurto`); por último, o total e quantos gastos houve. O tamanho é escolhido de novo a cada rolagem. Só numa janela estreita e muito baixa ele pode encostar no alto do gráfico.
  No texto falado, descrição com mais de 30 letras é cortada.
  Clicar com o mouse ou Enter abre o Histórico no lançamento mais novo do dia (`abrirDia`), sem a busca nem o filtro de antes. O toque só abre e fecha o balão.
- Análise com o ciclo encerrado: textos no passado (`fimDoCiclo`, `getPlanRhythmStatus`) e sem "Próximos dias". No último dia o resultado já é conhecido: nada de "ainda dá tempo".
- Títulos de cartão do painel: 18px/800.
- Fechamento: uma mensagem só, na folha com cabeçalho (`CabecalhoDaFolha`, com o período e a duração): título ("Você ficou dentro do plano", "Você saiu do plano"), o verbo ("Sobraram", "Faltaram"; `verboDoResultado`) e o único número grande da tela, sem sinal, branco no alto de cor, que é vinho quando faltou. Embaixo, a conta em centavos (`contaDoFechamento`): planejado + entradas − gasto é sempre o resultado mostrado. Resultado zero tem texto próprio, com "Sem sobra e sem falta" embaixo do número (`textosDoFechamento`). A mensagem é um título (`role="heading"`), antes dos cartões.
  O destino diz "soma R$ X ao próximo ciclo ou começa do zero", nunca "reserva": o valor entra na cota.
  Depois vêm até três cartões claros, cada um com uma conclusão no título e a prova embaixo. A conclusão vem de função pura e só é escrita quando os dados a sustentam: `conclusaoDosGrupos` (um grupo passou da metade), `conclusaoDosDias` (pelo menos 5 gastos, dentro da cota em pelo menos metade dos dias, e nenhum gasto com data depois do último dia: `temGastoForaDosDias`), `conclusaoDoPlanejado` (o cartão só existe com categoria planejada). Senão, título neutro. Dia mais caro, maior compra e ciclo anterior são linhas discretas (`DetalheDoFechamento`), ausentes quando não há o que comparar (`destaquesDoFechamento`, `cicloAnteriorResumido`).
  As categorias usam os mesmos totais da Análise: as maiores, quantas a altura permitir, e "Outras categorias" com o resto (`categoriasDoFechamento`; sobrando uma só, ela aparece com o próprio nome). Sem gasto nenhum: "Nenhum gasto registrado", sem cartões e sem troféu.
  No computador, a folha é a primeira coluna e traz no pé o dia mais caro, a maior compra e o ciclo anterior. Ao lado, grupos e dias, com o planejado embaixo dos dias; com até três categorias (quatro sem planejado, ou cinco numa janela alta; `empilha`), grupos e planejado em cima e os dias embaixo. As colunas vão até o pé da janela, até o que as linhas enchem (`teto`, 84 px por linha).
  Com até duas categorias e nada planejado, tudo fica do tamanho do conteúdo, ao centro (`pouco`); sem gasto nenhum, a ação vai num cartão logo abaixo da mensagem (`acaoNoCartao`).
  "Iniciar próximo ciclo" é a única ação, presa ao pé nos outros casos, com o destino da sobra ou da falta ao lado, ou, no celular, na faixa amarela em cima do botão (`PeDoFechamento`). Em 1440×900 e 1920×1080 cabe sem rolar.
- Encerrar antes do fim: "Novo ciclo", no menu, abre o mesmo resumo (`verFechamento`), que não grava nada: "Se você encerrar hoje", verbos no presente ("Sobram"), "12 de 30 dias" (`duracaoDoCiclo`) e nenhum elogio de ciclo completo. Vale até o fim do último dia: o que decide é `cicloEncerrado`. `notaDosDiasQueFaltam` diz que parte da sobra é dos dias que faltam, com o mesmo "Disponível hoje" do painel. Voltar deixa o ciclo como estava e leva à aba de onde a pessoa veio (`telaDoFechamento`), com a busca do Histórico. Quem encerra é a janela "Novo ciclo", aberta pelo botão do resumo: a única confirmação.
  Ela vale só para o ciclo que a pessoa estava vendo (`cicloVistoRef`, `mesmoCiclo`). O download não espera: se outro aparelho encerrou aquele ciclo, nada é arquivado, o resumo e a janela fecham, e um aviso diz isso sobre o ciclo atual.
- Telas de entrada (login, modo de uso, trazer dados, boas-vindas) e configuração do ciclo: no celular, fundo claro e folhas, como o resto do app.
  De 1024 px em diante (`emDuasPartes`, `EmDuasPartes`), a janela inteira em duas partes: à esquerda a mensagem ou o formulário, no fundo claro; à direita, na altura toda, o gradiente forte com o exemplo (`ExemploDoDia`) ou, na configuração, o resultado sempre à vista: datas, "Você tem por dia", a soma com o saldo levado e o botão, branco. Sem valor, o período no lugar da cota. A frase e o sinal dizem se sobrou ou faltou, nunca só a cor.
- Boas-vindas (`OnboardingScreen`): uma mensagem, "Quanto ainda dá hoje?", e um exemplo com números no mesmo cartão do painel (`UsoDoDiaBar` inclusive). Sem slogan nem passos; "Beta" fica discreto ao lado do nome. Com menos de 720 px de altura tudo fica mais junto, para o exemplo inteiro aparecer acima do botão.
- Configuração do ciclo: `periodoSugerido` propõe o período (30 dias no primeiro ciclo; depois, a duração do anterior, se for de 3 dias ou mais, começando no dia seguinte ao fim dele se faz de 2 a 15 dias, com "Começar hoje" ao lado).
  Em "Editar ciclo" os atalhos mantêm o início (`periodoDoAtalho`), e `quantosFicamFora` diz, antes de "Salvar alterações", quantos lançamentos deixam de contar: salvar continua permitido e nada é apagado.
  `valorSugerido`: o arquivo guarda o total com o saldo levado já somado, então o valor só vem preenchido quando não havia saldo a levar (ciclo único, ou o de antes fechou em zero); senão o campo fica vazio e o total é oferecido num toque ("pode incluir saldo levado").
  Editar para um período que já passou avisa que o ciclo vai aparecer como encerrado; fim antes do início é dito ao tocar no botão.
  No computador, "Editar ciclo" abre em `Janela` sobre a aba de onde a pessoa saiu (`cicloEmJanela`), em duas colunas; o primeiro ciclo e "Novo ciclo" continuam na tela cheia. Em qualquer formato, ele volta para essa aba (`telaDoCiclo`) e, com mudança não salva, pergunta "Descartar as alterações?" (`PerguntaDeSaida`, `useSegurarSaida`, os mesmos do lançamento).
  No celular, com o valor já preenchido, o foco começa no título: o teclado não sobe por cima do período.
  O botão fica preso ao pé, menos em tela baixa; sem valor, ele leva o foco ao campo e mostra "Digite o valor do ciclo".
- Toda sobreposição usa `Janela` (sobre `<dialog>`): folha no celular, janela central no computador ("Conta e ajustes" abre ao lado do trilho); Esc, X e clique fora chamam `onFechar`.

Correções de uso (dez/2026):
- Voltar do navegador e do Android: `destinoDoVoltar` decide (fecha a janela de cima, depois volta uma tela; no painel, sai). O `App` mantém uma entrada de histórico por nível aberto (`niveisAbertos`, `ajusteDoHistorico`), e `passosDaPessoa` separa o voltar da pessoa do `history.go()` do próprio app; `aposVoltar` repete para onde cada `handle*` leva. Janela nova entra em `ORDEM_DE_FECHAR` e em `aberto`; tela nova, em `destinoDoVoltar` e em `aposVoltar`.
- "Como chegamos aqui?" abre com o mesmo número do painel; as linhas vêm de `contaDoDia` e somam o `disponivelHoje`; título, subtítulo e nota vêm de `textosDaConta`.
- Sair de um lançamento: `saidaDoFormulario` decide se pergunta; a pergunta fica presa ao cabeçalho. Com mudança não salva, a página também pede a confirmação do navegador antes de sair (`beforeunload`).
- Valor do lançamento aceita teclado físico (`teclaDoValor`, `aplicarTecla`). Numa escolha já marcada (`data-escolha` com `aria-pressed` verdadeiro: a categoria atual), o Enter confirma o lançamento; numa não marcada, ele a marca, como em qualquer botão.
- "Confirmar" fica preso ao pé do formulário, menos em tela baixa (`baixo`).
- Lançar: "Quanto você gastou?" ou "Quanto entrou?", e o valor já com a cor e o sinal, vermelho com − ou verde com +. Categoria escolhida: contorno e fundo da marca, nunca a cor dela.
- Lançar no celular: valor, teclado, categorias, "O que foi?" e a data ("Hoje") cabem em 390×844 sem rolar. "Recebi" começa em "Outros" quando não há última categoria.
- Uma confirmação só: o botão fica verde por 350 ms e o aviso aparece na tela para onde se volta (`avisarSalvo`), nunca no formulário. Abrir um formulário dispensa o aviso de sucesso (`avisoDeSucesso`, pela marca `sucesso` dada por quem avisa, nunca pelo texto); falha e "Desfazer" ficam.
- "Excluir" fica dentro da edição e pergunta antes; a pergunta ignora toques nos primeiros 500 ms, voltar fecha só ela, e nunca aparece junto com "Descartar as alterações?". De volta da edição, a rolagem é a mesma e o lançamento (ou a linha vizinha, se foi excluído) fica à vista e com o foco (`voltaDaEdicaoRef`, `linhaDaVolta`).
- Texto que entra de uma vez passa por `valorDeTexto`, também no valor do ciclo: "1,500.00" e "45 reais e 90" têm um sentido só; "45 e 90" e "1,500", mais de um, e não preenchem nada. Qualquer palavra além de "R$", "reais" e "centavos", ou um sinal de menos, também não preenche ("mil e 500" não é 500). A exceção é o gasto como o app o escreve ("−R$ 14,00"), que lê R$ 14,00. Marcas invisíveis de texto copiado são ignoradas.
- Colar, ditar, soltar ou aceitar a sugestão do teclado no valor lê reais ("45" = R$ 45,00; "1 500" = R$ 1.500,00); só a digitação tecla a tecla entra pelos centavos. `parseValorBR` arredonda para centavos. Entrar em "Valor do ciclo" seleciona o que já está lá.
- No computador o lançamento abre em `Janela` sobre a tela de onde saiu e volta para ela (`abrirLancamento`, `editReturnTela`); o valor é um campo de texto com a regra de centavos do teclado (`valorDigitado`, `valorColado`). Na janela, "Cancelar" e "Confirmar" ficam no rodapé; só na tela do celular o "Confirmar" fica preso ao pé.
- Lançar, editar, excluir e tudo o que troca o ciclo (iniciar, editar, encerrar, cancelar, restaurar, apagar) gravam antes de mudar a tela: `if (!persistir(novo)) return`. Se o aparelho recusar, nada muda e só o aviso da falha aparece.
- Em repouso, o aviso de baixo não cobre botão: na configuração do ciclo fica no alto, abaixo da barra (em duas partes, no alto da metade direita); no formulário de lançamento, por cima do título e ao lado da seta ou do X, para não cobrir o valor (`aoLadoDaSeta` do `Snackbar`, `avisoNoTitulo` da `Janela`); nas outras janelas, no alto do painel, abaixo do título.
- Cor de categoria é `oklch`: transparência só por `comAlfa`, nunca alfa colado.

Visual novo (dez/2026):
- Formatos por `decidirLayout`: `celular` (barra embaixo), `trilho` (de 768 px, duas colunas) e `largo` (de 1200 px, três no painel); `larguraDoConteudo` dá a largura de cada tela: as abas ocupam a janela inteira, com 36 px de cada lado, até 1768 (uma janela de 1920), e ao centro daí em diante. O espaço novo vai para gráficos, listas e tabela; frase não passa de uns 75 caracteres por linha. `colunaDoDia` repete em JS a conta da grade do painel: mudou uma, muda a outra.
- Toda sobreposição é uma `Janela`. O foco abre em `data-foco-inicial` ou no X. O aviso aparece por cima do que vem sob o título: sem altura, não move nada. Nas janelas de conta e de ciclo não cobre botão; no menu pode cobrir o primeiro item (sem login, ou com aviso de mais de uma linha).
- No menu, "Recomeçar do zero" é o último item, separado dos outros por uma linha, em vermelho.
- Botão nunca é pílula: `rM` nos de 56 de altura, `rP` nos de 44; `rPilula` só em etiqueta e foto. Emoji solto, sem quadrado colorido, numa coluna de 28 (`minWidth`, para crescer com a letra). Com a letra ampliada, o valor de uma linha desce; nada fica por cima de nada.
- Letra do sistema a 200% em 320 px: nada rola de lado, e o nome desce de linha antes de ser cortado. Só os rótulos presos ao desenho de um gráfico não crescem (`.no-grafico`); o balão e a legenda crescem.
- O `<input type="date">` escondido do `NativeDatePicker` fica fora do Tab e do leitor de tela: quem abre o calendário é o botão.
- Atalho do ícone (`?action=`) com o ciclo encerrado abre "Hoje". O formulário do celular abre com o foco no título.
- Alto contraste do sistema (`forced-colors`, no fim de `estilos.css`): mantêm a cor o `div` ou `span` vazio e o que tem a classe `desenho` (barra, trilho, chave); texto nunca entra neles.
- Tela de erro: com o armazenamento bloqueado pelo navegador (`bloqueado`), diz isso, e não oferece copiar nem apagar. No resto, primeiro "Recarregar", depois a cópia; apagar só aparece se o erro voltar depois de recarregar, e pede confirmação.
- As folhas não têm alça, porque não arrastam. No trilho, "Conta" fica ativa enquanto a janela dela está aberta. O ícone de "Hoje" é o calendário, nunca uma pessoa.
- Foto de quem usa só por `avatarDaPessoa` (foto, inicial ou engrenagem).
- Gráficos de barra na família da marca (`T.marcaTexto` hoje, `T.marcaMedia`, `T.acento` acima da cota); cor de estado só para estado.
- Gradiente só nos tokens de `T`: os dois fundos, a folha principal (`gradFolha`, `gradFalta`), o brilho, `picoteDaLista` e `margemUsada`.
- A escala vale mais que o desenho: texto `f*`, raio `rP`/`rM`/`rG`/`rPilula`, sombras em token, espaços múltiplos de 4. O teste `foraDaEscala` barra tamanho ou cor solta.
- Abas: "Hoje", "Histórico" e "Análise", e o título da tela é o mesmo (no celular, a de "Hoje" se chama "Hoje Dá", com o logo). No celular, categorias em três por linha.
- Recorte da tela (`env(safe-area-inset-*)`): o alto veste `T.ceu`. Nunca no `body`.
- Depois de apagar, o foco vai para a linha vizinha (`data-lancamento`); sem vizinha, para o aviso de lista vazia (`data-lista-vazia`). Depois de "Desfazer", para a linha que voltou; só aí, sem ela à vista, para a aba atual ou a seta de voltar. "Desfazer" com uma janela aberta mantém o foco nela. Nunca para o corpo da página.

Movimento (dez/2026):
- Só `transform` e `opacity` se mexem, nas animações (todas em `src/estilos.css`) e nas transições de barras (`parteDaBarra`, `BarraDoDia`), da régua e da chave (`DesenhoDaChave`): nunca largura, altura ou posição.
- Só o brilho pêssego (`Brilho`, em `TelaLogin.jsx`, só nas telas de entrada) é contínuo: camada própria, decorativa, atrás do conteúdo e mais larga que ele, para a borda nunca aparecer. Quem o usa tem `isolation: 'isolate'` e só `T.gradFolha` no fundo.
  Para com uma janela aberta (`:has(dialog[open])`), com a aba escondida, com "Movimento" desligado ou com menos movimento no sistema. Texto branco sobre ele mantém 4,5:1 nos dois extremos.
- O resto para sozinho em até 5 s: anel atrás de "Gastei!" sem nenhum lançamento (`AnelDoBotao`, acaba também no primeiro toque ou tecla), anel no ponto de hoje do `GraficoDoCiclo`, desenho dos estados vazios e troféu do ciclo completo e positivo (`Flutua`).
  Cada um toca uma vez por abertura do app (`useUmaVez`): redesenhar ou voltar à aba não repete.
- Nunca se mexem: número, frase, linha de lista, barra em repouso, estado amarelo ou vermelho, botão de excluir, "Lançar" do trilho e fechamento negativo. No limite do valor treme a moldura (`TremorDaMoldura`), não o número.
- Cartão que muda de lugar no painel desliza por 0,22 s (`.assenta`); arrastando, ele anda por `transform`.
- Animação nova entra em `estilos.css`, na lista de `data-movimento="nao"`, e parada precisa parecer pronta.

Grupos e planejado por categoria (dez/2026, spec em `docs/superpowers/specs/2026-12-31-grupos-e-planejado-design.md`):
- São 11 categorias de gasto, "Outros" por último. Cada uma nasce num grupo (`GRUPOS`: 🧺 Essencial, ✨ Desejos), que a pessoa pode trocar; "Outros" não tem grupo. Mercado, aluguel e contas da casa não entram: são da área Casa.
  Com a Casa entram mais sete (`CATS_DA_CASA`, 18, na ordem de "Ver todas"; `PRIMEIRAS_CATS`, as sete do lançamento), todas em Essencial. As listas do app continuam em `CATS`; `getCat` conhece as 18. `areaDaCategoria` (a `areaSugerida` de `regrasCasa.js`) sugere Casa ou Meu, a última escolha vence, e na dúvida é Meu.
- O planejado é por categoria e opcional; grupo não tem teto. Nada disso entra em `calcStats`, cota, margem, previsão ou fechamento: "Disponível hoje" é a única resposta. Os textos descrevem ("ainda dá R$ 38,00", "R$ 12,00 acima"), nunca mandam reduzir.
- As regras são funções puras que recebem o estado ou uma lista de lançamentos: `grupoDaCategoria`, `contaDoPlanejado`, `textoDoPlanejado`, `gastosPorGrupo`, `cedoParaComparar`, `avisoDoPlanejado`, `categoriaMaisApertada`, `planoDoEstado`, `aplicarPlano`.
- Análise, "Para onde foi": uma barra com a parte de cada grupo, com nome e porcentagem escritos; depois os grupos, lado a lado no computador, e "Outros" embaixo. Com planejado, a barra da categoria é gasto ÷ planejado, com o excesso em `T.acento`; sem, é a parte dela no total. A do planejado tem trilho e a marca do limite; a da parte é uma barra solta. As porcentagens dos grupos somam 100 (`porcentagensDosGrupos`). "Outros" é vazado, para não parecer Desejos. Até o 5º dia ou com menos de 5 gastos, só valores e "Ainda é cedo para comparar.". No `largo`, as categorias ficam na coluna maior; no `trilho`, os cartões ocupam a largura toda.
  No fechamento, `porcentagensDoFechamento` também fecha em 100 ("<1%" à parte), `porcentagensDaLista` reparte a de "Outras categorias" quando cabem mais linhas, sem mudar a das quatro maiores, e a categoria sozinha no grupo repete a porcentagem dele, nas duas telas.
- "Planejar" (no bloco do resumo, no cartão da Análise e em "Conta e ajustes") abre `JanelaPlanejar`. Com a Casa são dois, cada um pelo nome: o menu tem "Planejar o meu" e "Planejar a Casa", e "Ajustes da Casa" leva ao da Casa (quem procura um limite para o mercado vai primeiro à meta). Passar do valor do ciclo avisa e deixa salvar; sair com mudança pergunta. `aplicarPlano` grava só o que a pessoa mudou, por cima do que tenha chegado de outro aparelho. Ao abrir, a conta é conferida sem fazer esperar, e o que a pessoa não mexeu acompanha o que chegar, mesmo no campo com o foco: ele só guarda o próprio texto depois que ela digita. Acima de R$ 999.999,99 o campo não muda.
- Lançar gasto: a linha do planejado fica ao lado de "Categoria", já conta o valor digitado e não acrescenta passo. Ela descreve as categorias e o botão para o leitor de tela; passar do planejado é falado uma vez, sem o valor. Fora do ciclo não aparece; o grupo nunca aparece ali.
- Painel e aba Casa: o bloco "Planejado por categoria" (`PlanejadoAVista`) fica sempre no pé do resumo ("Resumo do ciclo" no Hoje, "Janeiro até agora" na Casa), com o mesmo nome e o link "Planejar", também no primeiro dia e sem nada planejado: aí diz para que serve, com a palavra "limite", que é a que as pessoas procuram. As mais perto do planejado vêm primeiro (`planejadoAVista`: até três, nunca uma só escondida; `planejadoDoCiclo` no Meu, `planejadoDoMes` na Casa). No computador é uma linha só (`emLinha`), no lugar da barra do resumo: o painel continua cabendo sem rolar. Encerrado o ciclo, ou em mês da Casa que não é o de agora, não aparece.

Casa, o que vale para toda ela:
- Banco: migrações 0003 a 0006, coladas de uma vez só com `scripts/montar-ligar-casa.mjs` (entra tudo ou nada) e conferidas com `supabase/ligar-casa/conferir.sql`. Entram antes do app. Enquanto o banco não chega à 0005, o app é o de sempre: sem aba, sem aviso, e a fila do Pessoal segue (`casaRespondeu`, `SEM_FUNCAO`).
- "Só eu" não vê nada da Casa, e nada dela é pedido ao banco nem guardado. O Pessoal nunca aparece para a outra pessoa, e a Casa nunca entra em `calcStats`.
- Regras e contas só em `src/dados/regrasCasa.js`, em centavos; componente não recalcula dinheiro, e o banco confere de novo. O app só anota: não move dinheiro.
- Toda janela e pergunta da Casa vem de `guarda.jsx`, não de `base.jsx`: um toque duplo, ou o Enter preso, não confirma o que acabou de abrir. Valor digitado e não salvo pergunta antes de sair (`PerguntaDeSair`).
- Mês que terminou: "Falta fechar"; com uma pessoa só na Casa, "Terminou", porque não há acerto.

Casa: criar, convidar, aceitar e ajustar:
- A aba "Casa" aparece para quem usa "Com outra pessoa" (`casaVisivel`, `abasDe`): Hoje, Casa, +, Histórico, Análise. No celular o "+" do meio da barra tem nome ("Lançar") e está em todas as abas, também com o ciclo encerrado (`lancarAqui`: o formulário abre na Casa e diz por que o Meu não pode); "Gastei!" continua no painel, ao lado de "Recebi". Os nomes da barra com cinco botões não crescem com a letra (`.cinco-na-barra`).
- A Casa não depende do ciclo: sem ciclo ela abre por cima da configuração dele (`telaQueAparece`, `telaDepoisDeBaixar`), que tem "Ir para a Casa". Na aba Casa há sempre "+", com ou sem ciclo.
- `src/casa/`: `TelaCasa` (sem casa, começar; com casa, abre `MesDaCasa`), `MesDaCasa` (o mês: folha, meta, contas, para onde foi, lançamentos e avisos), `Convite` (`JanelaConvidar`: página no celular, janela no computador; `TelaConvite`: a de quem recebe o link), `AjustesDaCasa`, `Pessoas` (círculos, duas letras se a inicial for igual), `campos`. As regras e frases vêm de `recursos.js` e `regrasCasa.js`.
- Convite: `receberConvite` guarda o código do endereço antes do login e limpa o endereço; `decidirTela` mostra `convite` depois de "trazer dados". O código só é esquecido com uma resposta final do banco ou "Agora não". Entrar grava "Com outra pessoa"; se só isso falhar, a tela pede para tentar de novo. O link criado fica só no aparelho de quem criou. `tentou` guarda quem tocou em "Entrar na Casa" sem receber a resposta, e sai com a conta; `casa_ver_convite` só lê, e responde "aceito" a quem já entrou por aquele link. Depois de um pedido sem resposta, "Agora não" confere antes. Casa com meta, dias escolhidos, contas, lançamentos ou algo na fila do aparelho nunca é trocada sem perguntar (`oQueTemNaCasa` diz o que se perde).
- Sair e passar para "Só eu" (`useSaida`, `ModoDeUso`): o que a Casa tem por enviar é contado e dito, e só `sairDaCasa` apaga, com os ids vistos. Se a fila mudou, a pergunta volta com o número novo. Nenhuma tela chama `apagarCopiaDaCasa`.
- "Todo mês" e "Parceladas" (spec em `docs/superpowers/specs/2027-01-01-contas-a-vista-design.md`): dois cartões logo abaixo da folha no celular, juntos na mesma coluna no computador. Cada um traz quanto soma no mês e o botão de adicionar, só no mês de agora. `todoMes` põe primeiro o que pede o valor, depois o que vem, depois o que já entrou; `parceladasDoMes` diz a parcela, quando termina e quanto falta pagar, sem contar a que já entrou em outro mês aberto. A linha inteira abre a conta. Lista com limite nunca esconde uma linha só (`aVistaDe`).
  No computador, com parcelada, "Para onde foi" sai se empurraria a tela para baixo (`ondeOpcional`): a Análise também tem.
- Mês da Casa: "Hoje ainda dá" no alto e o acerto logo abaixo. As regras só desta tela ficam em `mesDaCasa.js`, e as frases de pergunta em `textos.js`. As telas que faltam entram por funções (`onConferir`, `onContas`, `onAbrirConta`, `onAdicionar`, `onEscolherMes`, `onPreencher`, `onLancar`, `onCorrigir`): sem a função, o botão não aparece. Mês que não vem no retrato é lido por `lerMes`.
  No computador, `arranjoDaCasa` escolhe as colunas em que os cartões terminam mais perto uns dos outros: só as linhas das listas crescem, até um limite (`LINHA`), nunca um cartão em branco. Num monitor alto (860 px em diante, `LINHA_ALTA`), as linhas e o arco da meta crescem mais, as contas podem ficar embaixo da folha, e a lista mostra o que couber. Com pouco, duas colunas ao centro. "Para onde foi" só com quatro lançamentos e duas categorias.
  O que a outra pessoa muda não tira o foco nem empurra o que se lê: se um aviso muda acima, a rolagem compensa (`medirCartoes`). Lendo a lista, quem fica no lugar é a linha (`queFicaNoLugar`).
  As contas saem da meta pelo que valem agora (`contas`, em `contaDaCasa`): o que veio ou, na que ainda vem, o previsto; a tirada do mês não conta. Quando uma muda, a diferença se reparte pelos dias do mês, e nunca vira dinheiro de um dia só: no primeiro dia não existe "dias anteriores" (um teste barra isso).
  Contas acima da meta (`livre` negativo): não há cota por dia, e "Hoje ainda dá" é o que resta no mês.
  No mês em que a Casa começa (`casa.criado_em` dentro dele), só contam os dias desde o começo, ou desde a primeira compra anotada com data de antes (`desde` e `contados`, em `contaDaCasa`): criada no dia 20, abre com a cota do dia, não com vinte. A cota por dia e os outros meses não mudam.
  O número grande é um botão (`NumeroQueAbre`, em `base.jsx`), em qualquer tamanho de tela: abre "Como chegamos aqui" com a conta inteira, da meta ao número (`contaInteira`). Nela, a meta abre os ajustes por cima e, ao salvar, a conta nova já está ali; as contas abrem a tela delas; as compras levam à lista desta tela. No Hoje do celular o número abre a conta do dia com o mesmo gesto.
- Pergunta que apaga: ficar é o botão cheio e recebe o foco ("Continuar aqui", "Manter"); apagar é o de contorno, em vermelho.
- Voltar: ajustes, convite e "Como chegamos aqui" fecham antes da tela; da Casa volta-se a Hoje ou, sem ciclo, à configuração.

Casa: lançar, editar e mudar de área (só com a pessoa em uma Casa):
- Gasto abre `TelaLancar` (`src/casa/TelaLancar.jsx`), com "De quem é o gasto?" (Meu | Casa) e "Quem pagou?". Sem a Casa, com "Só eu" e em toda entrada, continua o `TelaEntrada`, que não sabe da Casa. O que o App abriu fica em `formDaCasa`, e não muda com o formulário aberto.
- A ordem do que é gravado fica em `src/casa/lancar.js` (`criarLancador`), sem tela. Gasto da Casa nunca entra no `state`; o do Meu só aparece para a outra pessoa depois do "Mudar para Casa" confirmado, e já com o texto novo: a edição é salva e enviada antes de mover. Da Casa para o Meu é o contrário: move primeiro, edita depois.
- `pedido` é a memória de um formulário aberto: depois de uma resposta perdida, o próximo toque corrige o mesmo registro, com o que estiver escrito, e nunca cria outro. Não recrie o `pedido` a cada redesenho.
- O que o banco já mudou entra no Pessoal por `sinc.mudarSemEnviar`, que não gera operação. `jaSaoDaCasa` tira do Pessoal o que outro aparelho moveu, e só roda quando chega um retrato da Casa.
- Lançar funciona sem internet (fila da Casa). Editar, excluir e mudar de área pedem conexão. Sem ciclo aberto, o Meu fica bloqueado, com um cadeado e o motivo escrito (`porQueNaoMeu`). Tocar nele sempre responde: o motivo ganha destaque e, se é o ciclo que falta, vem com "Começar meu ciclo" (`paraUsarOMeu`).
- "Uma vez | Todo mês | Parcelada" (`TipoDoGasto`) fica no alto do lançamento novo e no da conta nova, no mesmo lugar; no celular ocupa o lugar do título, que continua para o leitor de tela. Trocar leva o que já foi digitado, nos dois sentidos (`repetirDaCasa`, `voltarAUmaVez`); a categoria só vai se a pessoa a escolheu.
  Conta que se repete e compra parcelada só existem na Casa. Com o gasto no Meu, nada vai para lá sem o toque em "Abrir na Casa", que diz quem também vê.
- Gasto repetido e mês fechado perguntam antes de gravar; na pergunta do repetido, o botão cheio nunca lança de novo.
- Recuperar uma cópia e trazer os dados do aparelho perguntam antes à Casa (`semOsDaCasa`, `casa_quais`): o que já foi para ela fica de fora, e sem resposta nada entra.
- No celular de 390×844 o formulário novo cabe sem rolar: teclas de 44, `junto` no cabeçalho e no `MoneyInput`. Linha nova ali precisa tirar altura de outra.
- Na lista da Casa, o lápis e a lixeira só existem de 1340 px em diante, onde cabem na linha; no resto a linha abre a edição. Mês fechado não edita.

Revisão de uso (jan/2027, com pessoas simuladas; testes em tests/regressao.test.js, "revisão de uso"):
- Primeiro ciclo: sem "gastos variáveis", "investimentos" nem "contas fixas". O valor é "quanto você pode gastar no dia a dia", e a cota é explicada onde aparece.
- "Novo ciclo": o botão que não leva o saldo é "Começar sem esse saldo" (ou "sem essa dívida"), e a janela diz que o ciclo fica guardado no Histórico. "Do zero" é só "Recomeçar do zero", do menu, que apaga tudo.
- Com a Casa, o alto do "Hoje" diz "Só você vê", na linha do mês: o "Disponível hoje" não é o da casa.
- Depois de lançar, o Histórico e a Análise abrem do lado (Meu ou Casa) em que o gasto ficou (`onSalvou`).
- Conta da Casa: o link é "Tirar do mês ou encerrar"; "Só este mês" não fica atrás de uma palavra que parece definitiva.
- O menu diz "O que você anota fica guardado nesta conta", para quem tem medo de perder o aparelho.
- Ao fim das boas-vindas a tela seguinte começa do alto (com letra grande elas rolam).
