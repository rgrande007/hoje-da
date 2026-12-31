# CLAUDE.md — Hoje Dá

## Stack
- React 18.3.1 (npm, empacotado no build). Não há mais React/Babel por CDN nem compilação no navegador.
- Vite 5 compila o JSX no build (`esbuild.jsx: 'automatic'`, então JSX não precisa de `import React`).
- Login com Google, banco no Supabase (`@supabase/supabase-js`) e uma fila de envio por pessoa. Sem `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (ver `.env.example`) o app é só local, sem login.
- localStorage: chave `orcamento_diario_v6` (estado sem login), `hd_backup` (lembrete de backup), `hd_notif` (lembrete diário), `hd_movimento` (chave "Movimento"; fica no aparelho, com ou sem login), `hd_ordem` (ordem dos cartões do painel sem login). Com login, chaves `hd_*` por pessoa (`src/dados/cache.js`).
- PWA: service worker em `sw.js` (estratégia `injectManifest` do `vite-plugin-pwa`). O manifest é gerado pelo plugin a partir do `vite.config.js`; não existe `public/manifest.json`. Sem `orientation`: o app instalado gira com o aparelho.

## Comandos
- `npm run dev` — servidor local (porta 5173). Service worker só roda no build.
- `npm run build` — build de produção em `dist/`
- `npm run preview` — serve o build (porta 4173), com service worker e modo offline
- `npm test` — testes em `tests/` (`*.test.js`, `*.test.mjs` e `tests/banco/*.test.mjs`; os de banco rodam localmente em PGlite, sem Docker nem nuvem). `tests/extrair.js` carrega as funções puras de `src/main.jsx` (o código real, não uma cópia) e roda no fuso de Brasília. Uma função nova usada por outra também precisa entrar na lista `NOMES` do teste. O `test-scenarios.js` antigo testa uma *cópia* do `calcStats`. `tests/dinheiro.test.js` guarda os casos de números errados já corrigidos.
- `node scripts/gerar-icones.js` — gera os ícones do PWA a partir de `BRAND/icone.svg`

## Publicação
A Vercel publica automaticamente a branch `main` (produção: hoje-da.vercel.app). Outras branches geram preview.

## Arquitetura
- `index.html` — só a casca: metatags, fontes, `src/estilos.css`, tela de abertura (`.boot`, trocada pelo React ao montar) e `<script type="module" src="/src/main.jsx">`.
- `src/main.jsx` — lógica, componentes, `App` e o portão de sessão (`PortaoDeSessao`).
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
- Planejado e grupos (`planejadoCategorias`, `gruposCategorias` no `state`) ficam em `perfis`, nas colunas `planejado_categorias` (centavos) e `grupos_categorias` da migração `0002_grupos_e_planejado.sql`. Vai para a fila só o que mudou: uma operação por coluna, com as categorias mudadas (`null` remove). No envio, `juntarAConta` lê o mapa da conta e troca só essas categorias: dois aparelhos em categorias diferentes não se apagam, e na mesma vale o último envio. Sem uma leitura completa nada é gravado: a operação espera no fim da fila e os lançamentos passam. Baixar com algo na fila mostra a conta mais o que falta enviar. O estado guarda só o que a pessoa mudou; uma categoria que o app não conhece é preservada e não aparece.
  Se a coluna ainda não existe no banco (`faltaColuna`), a operação vai para o fim da fila com `adiada`, sem aviso e sem segurar os lançamentos, e é tentada de novo a cada envio.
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
- Componentes do app ficam em `src/main.jsx`; `src/telas/` tem só as telas de entrada (não fragmentar mais sem combinar com o dono)
- Dependências npm de produção: só `react`, `react-dom` e `@supabase/supabase-js`; o resto é devDependency de build/teste
- Usar sempre a terminologia canônica acima nos textos visíveis ao usuário
- Perguntar antes de implementar decisões de layout ou UX ambíguas
- `corSaldo()` — É USADA em TelaAnalise (não é código morto)
- Backend: login e sincronização entraram na etapa 1; push e a área Casa ainda não

## Componentes principais (em `src/main.jsx`)
| Componente | Responsabilidade |
|-----------|-----------------|
| `calcStats` | Função pura de cálculo financeiro |
| `getStatusDiario` | Determina status e frase contextual |
| `SpendingGauge` | Régua de ritmo do ciclo |
| `UsoDoDiaBar` | Barra "Uso do dia" (spec aprovada em docs/superpowers/specs) |
| `Janela` | Toda sobreposição: folha, janela central ou ao lado do trilho; foco, Esc e o aviso dentro dela |
| `Trilho` | Navegação lateral de 768 px em diante, com "Lançar" e a foto |
| `CampoDeValor` | Valor do lançamento na janela (computador); no celular, `MoneyInput` |
| `FaixaDoTopo` | Faixa em gradiente no alto da tela; o conteúdo sobe `sobra - 16` sobre ela |
| `WeeklyMiniChart` | Barras da semana (Seg–Dom), só na família da marca; alturas por `escalaDaSemana` |
| `LinhasDaConta` | A soma de "Como chegamos aqui", na folha e no card do dia |
| `GraficoDoCiclo` | Gasto acumulado contra o planejado (computador) |
| `TelaPainel` | Dashboard principal (inclui `LembreteBackup`) |
| `CartaoMovel` | Cartão do painel que muda de lugar no modo "Organizar" |
| `BalaoDoDia` | O que houve no dia escolhido em "Esta semana" e "Gasto por dia" |
| `JanelaPlanejar` | Quanto planejar para cada categoria, e o grupo dela (`CampoDoPlanejado` é o valor) |
| `CalculationBreakdownSheet` | Sheet "Como chegamos aqui" |
| `TelaEntrada` | Registrar gasto/entrada |
| `TelaHistorico` | Lançamentos do ciclo e ciclos anteriores: cartões por dia no celular, tabela no computador |
| `TelaAnalise` | Previsão, ritmo, gasto por dia, "Para onde foi" (grupos e categorias), próximos dias |
| `TelaFechamentoCiclo` | Resumo do fim do ciclo (`CartaoDosGrupos`, `CartaoDoPlanejado`, `PeDoFechamento`) |
| `GraficoPorDia` | Uma barra por dia do ciclo (Análise, fechamento e painel encerrado), com a escala e as cores de "Esta semana" |
| `App` | Estado global e roteamento de telas |

## Brand — Design tokens
Paleta suave em constante `T` no início de `src/main.jsx` (só literais):
- `T.marca = '#5464CE'` — preenchimento de marca (ação principal, item ativo, barra de hoje, foco); `T.marcaClara` para fundo de item ativo e pílula; `T.marcaMedia` para trilho e borda
- `T.marcaTexto = '#4250B4'` — texto de marca: link, ícone ativo e número
- `T.tinta = '#29327B'` — tom escuro da marca (`theme-color`)
- Estado: "No plano" veste a marca (`T.noPlano`, fundo `T.marcaClara`); `T.green = '#509F74'`, `T.yellow = '#DFB965'`, `T.red = '#D36C73'` — para barras, bolinhas e fundos
- Gradientes são tokens à parte (`T.gradTopo` com `T.brilhoTopo`, `T.gradBotao`, `T.gradLancar`), nunca recebem transparência colada; texto sobre gradiente é branco sólido
- **Texto colorido usa `textoCor(cor)`** (ou `T.greenText`, `T.redText`, `T.yellowText`, `T.marcaTexto`): os preenchimentos não passam no contraste mínimo (4,5:1) como texto pequeno. Botão cheio com texto branco também usa o tom de texto como fundo.
- Fonte: DM Sans (Google Fonts)
- Referências visuais e princípios de UX: `BRAND/` (direção de arte, princípios de UX, sistema de componentes)

## Decisões de UX (nov/2026, aprovadas pelo dono — testes em tests/regressao.test.js protegem)
- Rótulos em caixa normal ("Disponível hoje"), nunca `textTransform: 'uppercase'`; sem "→" no fim de links/botões.
- Painel = "Quanto ainda dá hoje?": `FaixaDoTopo` (da marca em qualquer estado) com logo + foto de quem está usando (engrenagem só sem login); a foto abre "Conta e ajustes" (sem slogan; "Editar ciclo" fica nesse menu; com trilho, a foto fica no rodapé dele),
  card do dia, Gastei/Recebi, lembrete de guardar uma cópia, Esta semana, um único "Resumo do ciclo" (ritmo + previsão + barra), últimos lançamentos.
- Painel no computador: os mesmos blocos em duas colunas (`trilho`) ou três (`largo`), com "Gastei!"/"Recebi" e a conta aberta (`LinhasDaConta`) dentro do card do dia,
  e editar/apagar em cada um dos últimos lançamentos. No celular, e onde a lista tem menos de 350 px, a linha inteira abre para editar, e excluir fica dentro da edição. A data é a do Histórico ("Ontem, 19:40").
  No `largo` as três colunas (`juntas`) terminam juntas, no pé da janela ou em `tetoDoPainel` (o que o card do dia enche sem abrir vazios; 700 px com o ciclo encerrado): os dois gráficos crescem com `useAlturaLivre`, e a lista mostra os lançamentos que couberem (`linhasDoPainel`, no mínimo dez). A altura é mínima, nunca fixa: o que não cabe rola.
  Em 1440×900 e 1920×1080 o painel cabe sem rolar (sem o lembrete da cópia); abaixo de 960 px de altura o card do dia fica mais junto (`justo`). No card do dia a sobra de altura vai para as linhas da conta (até 72 px cada) e depois para a caixa "Uso do dia", nunca para os espaços. Quando sobram três linhas ou mais na lista, uma dica vem logo abaixo dela (`comDica`), menos com o ciclo encerrado. Com o ciclo encerrado, "Gasto por dia" (o ciclo inteiro) fica embaixo do card do dia, no lugar de "Esta semana".
  O resultado da conta usa a cor do número grande (`corDoNumero`, `fundoDoEstado`). O que põe o número em dúvida (envio, dados por trazer) vem antes do card em qualquer formato.
- Organizar o painel (`trilho` e `largo`; no celular nada muda): "Organizar", na faixa, liga um modo em que "Resumo do ciclo", "Esta semana" e "Últimos lançamentos" ganham alça e botões (`CartaoMovel`); "Pronto" termina e "Voltar ao padrão" desfaz. Fora do modo nada arrasta, e as caixas em volta dos cartões são `display: contents`. O cartão do dia, os avisos e o lembrete da cópia não saem do lugar.
  Só existem posições que ficam prontas (`colunasDoPainel`, quatro ordens por formato), e mover é sempre trocar (`trocarCartoes`; pelos botões e setas, `moverCartao`): no `largo` a lista tem uma coluna só dela, no meio ou no fim, com a largura junto; no `trilho` ela fica na segunda coluna, antes ou depois de um gráfico. Cartão novo entra em `ORDEM_PADRAO` e nessas regras; o teste percorre todas as ordens.
  A ordem é preferência do aparelho, por pessoa e por formato (`hd_ordem`, `hd_ordem_<uid>` em `cache.js`): nunca no `state`, na fila nem na conta. `ordemDoPainel` confere o que foi lido. O arrasto (`useArrasto`) é por eventos de ponteiro: o mouse pega o cartão inteiro; dedo e caneta, só a alça; Esc cancela, e também uma mudança nos cartões. O cartão fica debaixo do ponteiro mesmo além da borda (o painel corta, sem criar rolagem), e o lugar de onde saiu fica tracejado.
  Se o aparelho não guardar a ordem, ela vale enquanto o app estiver aberto (`ordensRef`, no `App`), e o aviso de sempre diz isso.
  O modo é um nível do voltar (`organizar`, em `modos`): voltar faz o mesmo que "Pronto". Ele acaba ao trocar de tela, ao lançar ou sem ter o que organizar (celular).
- Painel com o ciclo encerrado: "Saldo do ciclo" no lugar de "Disponível hoje", sem "Uso do dia" nem as linhas do dia, e um botão só, "Ver resumo do ciclo". No computador, "Esta semana" dá lugar a "Gasto por dia"; sem gasto nenhum, nenhum dos dois.
- Histórico é uma aba, sem seta de voltar: faixa do topo com a foto no celular, `<table>` a partir de `trilho` (no `trilho`, hora e categoria vão para a segunda linha). No celular apagar pede confirmação; na tabela apaga direto, com "Desfazer". Depois de apagar, o foco vai para a linha vizinha (na tabela, a linha em si, para um Enter segurado não acionar nada). Exclusão até 500 ms depois de outra é ignorada nas duas listas: num clique duplo, a linha de baixo sobe para debaixo do mouse.
  A lista fica em `useMemo` e segue a busca com `useDeferredValue`: dentro dela, as funções do `App` passam por `acoesRef`.
- Histórico: a busca ignora acento e acha descrição, categoria e valor (`combinaComBusca`). Com busca ou filtro, uma linha diz quantos aparecem e quanto somam (`textoDaSoma`), e os cartões de cima continuam com os totais do ciclo. No celular cada dia tem o total dele ao lado do nome, com gastos e entradas separados. A busca e o filtro continuam na volta da edição (`filtrosDoHistoricoRef`) e de "Editar ciclo", que no celular também guarda a rolagem (`voltaDoCicloRef`).
- Histórico em janela larga (`aoLado`, grade de 1360 em diante): os totais e os ciclos anteriores ficam numa coluna de 340 px à esquerda (presa só quando cabe inteira na janela; nunca com rolagem própria), e a tabela começa no alto, ao lado. `descricaoNaTabelaLarga` divide a sobra entre a descrição e a categoria.
- Análise no `largo`: as categorias têm 40% (até 600 px) e o gráfico, o resto. Com quatro categorias ou mais, os cartões vão até o pé da janela (altura mínima); com menos, ficam do tamanho do conteúdo. Com uma categoria aberta, o gráfico guarda a altura que teria com todas fechadas (`alturaPresa`, medida de novo quando a janela muda).
- Período do ciclo na faixa do Histórico e da Análise em qualquer formato (`PilulasDoCiclo`; no celular, `emLinha`).
- Histórico: os totais são os de `calcStats`; lançamento fora de `lancamentosDoCiclo` continua na lista, marcado "Fora do ciclo", para a soma visível fechar.
- `GraficoDoCiclo` (só no computador): gasto acumulado contra o planejado, sem cor de estado; a distância entre as linhas em hoje é o "Disponível hoje". Com entradas, o plano se chama "Planejado + entradas", aqui e no resumo.
  `pontosDoAcumulado` dá os valores e `desenhoDoCiclo` as posições: rótulo sem lugar livre não aparece. A frase do resumo e a linha "No ritmo atual" dependem da mesma `temPrevisao`.
- A régua de ritmo (`SpendingGauge`) fica na Análise ("Como está meu ritmo?").
- O número do dia usa `tamanhoDoNumero` para caber inteiro no cartão.
- Gráfico da semana: hoje em `T.marca`, dias anteriores em `T.marcaMedia`, só o pedaço acima da cota em `T.acento`; nenhuma cor de estado. `semanaDoCiclo` diz o que cada dia é: fora do ciclo fica vazio, mesmo com lançamento. Acima de 3x a cota o valor vem escrito sobre a barra (`valoresAcimaDaBarra`). No teclado e no leitor de tela, um `<input type="range">`, como em "Gasto por dia".
- "Esta semana" e "Gasto por dia": dia sem gasto ou que falta não desenha barra; o chão é cheio até hoje e pontilhado nos dias que faltam. A legenda (`LegendaDoGrafico`) só traz o que existe no gráfico e não está escrito nele.
- `UsoDoDiaBar`: folga em verde; amarela só quando o gasto de hoje passou da cota e está consumindo a folga. O rótulo é "margem"; toda usada, "margem usada", com o valor que ela tinha.
  Os valores vêm de `partesDoUso`, sobre `contaDoDia`: o que resta na barra nunca passa do "Disponível hoje", e a margem é a mesma da conta (entrada de hoje soma na cota, não na margem).
- Análise "Próximos dias": uma frase com `projecaoMargem(stats, n)`, não uma lista, no mesmo cartão da previsão, no alto da tela (ao lado dela no computador, embaixo no celular).
  No computador, com até quatro categorias o ritmo fica em cima delas e o gráfico sozinho ao lado; com cinco ou mais, o ritmo vai para cima do gráfico. No `largo`, `alturaDoGrafico` e `alturaDaLinha` fazem as duas colunas terminarem juntas.
- Análise: aba com a foto na faixa (sem botão de voltar), duas colunas no computador. Barras só na família da marca, inclusive as das categorias; cor de estado só na previsão, na régua e na margem prevista.
  `rotulosDasLinhas` põe "Cota" e "Média" sem se encostarem, na ordem das linhas quando ficam um em cima do outro, e fora das barras quando há lugar; `eixoDosDias` escolhe os dias escritos embaixo. Categoria que não existe mais conta em "Outros" (`gastosPorCategoria`).
  A barra e a porcentagem da categoria são a parte dela no total. As categorias somam `stats.totalGastos`: `lancamentosDoCiclo` é a condição de data de `calcStats` e delas.
- Detalhes do dia ("Esta semana" e "Gasto por dia", nas três telas que o usam): tocar, passar o mouse ou focar mostra o balão do dia mais perto (`BalaoDoDia`; dia que falta ou fora do ciclo, nada). O alvo é o gráfico inteiro (`useDiaEscolhido`); no teclado e no leitor de tela é um `<input type="range">` só, com o mesmo conteúdo (`textoDoResumo`).
  O conteúdo vem de `resumoDoDia`, em centavos e com o total da barra: a distância da cota e as três maiores compras. "Passou da cota aqui" só quando todos os gastos do dia têm hora real e ela não empata. Hoje nunca é dito como resultado ("Ainda dentro da cota", "acima da cota até agora"). Quem diz se um dia passou da cota é `passouDaCota`, em centavos, também para as barras e o fechamento.
  O balão fica por cima da tela, fora do gráfico (`lugarDoValor`: em cima ou embaixo dele). Sem altura, em tela larga vai para o lado da coluna do dia, por cima dos vizinhos; nunca cobre a barra do dia, "Cota" nem "Média" (`data-rotulo`). Se nem assim a lista couber, fica a compra que passou da cota, ou a maior, e "e mais N" (`resumoCurto`); por último, o total e quantos gastos houve. O tamanho é escolhido de novo a cada rolagem. Só numa janela estreita e muito baixa ele pode encostar no alto do gráfico.
  No texto falado, descrição com mais de 30 letras é cortada.
  Clicar com o mouse ou Enter abre o Histórico no lançamento mais novo do dia (`abrirDia`), sem a busca nem o filtro de antes. O toque só abre e fecha o balão.
- Análise com o ciclo encerrado: textos no passado (`fimDoCiclo`, `getPlanRhythmStatus`) e sem "Próximos dias". No último dia o resultado já é conhecido: nada de "ainda dá tempo".
  No computador, ao lado de como terminou fica o ritmo ou, sem gasto nenhum, o gráfico. As colunas terminam juntas: o gráfico cresce até a altura das categorias (`useAlturaLivre`) e as linhas delas, até a do gráfico.
- Títulos de cartão do painel: 18px/800.
- Fechamento: uma mensagem só, na faixa em gradiente: título ("Você ficou dentro do plano", "Você saiu do plano"), o verbo ("Sobraram", "Faltaram"; `verboDoResultado`) e o único número grande da tela. Embaixo dele a conta, em centavos (`contaDoFechamento`): planejado + entradas − gasto é sempre o resultado mostrado, e "entradas" só aparece quando houve. Resultado zero tem texto próprio, com "Sem sobra e sem falta" embaixo do número (`textosDoFechamento`). A mensagem é um título (`role="heading"`), antes dos cartões.
  O destino diz "soma R$ X ao próximo ciclo ou começa do zero", nunca "reserva": o valor entra na cota.
  Depois vêm até três cartões claros, cada um com uma conclusão no título e a prova embaixo. A conclusão vem de função pura e só é escrita quando os dados a sustentam: `conclusaoDosGrupos` (um grupo passou da metade), `conclusaoDosDias` (pelo menos 5 gastos, dentro da cota em pelo menos metade dos dias, e nenhum gasto com data depois do último dia: `temGastoForaDosDias`), `conclusaoDoPlanejado` (o cartão só existe com categoria planejada). Senão, título neutro. Dia mais caro, maior compra e ciclo anterior são linhas discretas (`DetalheDoFechamento`), ausentes quando não há o que comparar (`destaquesDoFechamento`, `cicloAnteriorResumido`).
  As categorias usam os mesmos totais da Análise: as quatro maiores e "Outras categorias" com o resto (`categoriasDoFechamento`). Sem gasto nenhum: "Nenhum gasto registrado", sem cartões e sem troféu.
  Só nesta tela o que passou da cota ou do planejado usa o acento mais claro (`suave`), para não disputar com o resultado; a legenda acompanha.
  No computador, com até duas categorias e nada planejado, os cartões ficam do tamanho do conteúdo, ao centro (`pouco`); sem gasto nenhum, em qualquer altura e com ou sem planejado, a ação vai num cartão logo abaixo da mensagem (`acaoNoCartao`). A altura máxima dos cartões vale só no `largo`: em duas colunas o planejado vai para a segunda linha.
  "Iniciar próximo ciclo" é a única ação, presa ao pé nos outros casos, com o destino da sobra ou da falta ao lado (`PeDoFechamento`). No computador, colunas na janela toda; em 1440×900 e 1920×1080 cabe sem rolar.
- Encerrar antes do fim: "Novo ciclo", no menu, abre o mesmo resumo (`verFechamento`), que não grava nada: "Se você encerrar hoje", verbos no presente ("Sobram"), "12 de 30 dias" (`duracaoDoCiclo`) e nenhum elogio de ciclo completo. Vale até o fim do último dia: o que decide é `cicloEncerrado`. `notaDosDiasQueFaltam` diz que parte da sobra é dos dias que faltam, com o mesmo "Disponível hoje" do painel. Voltar deixa o ciclo como estava e leva à aba de onde a pessoa veio (`telaDoFechamento`), com a busca do Histórico. Quem encerra é a janela "Novo ciclo", aberta pelo botão do resumo: a única confirmação.
  Ela vale só para o ciclo que a pessoa estava vendo (`cicloVistoRef`, `mesmoCiclo`). O download não espera: se outro aparelho encerrou aquele ciclo, nada é arquivado, o resumo e a janela fecham, e um aviso diz isso sobre o ciclo atual.
- Telas cheias (`telaCheia`): o gradiente é o da casca do `App`, na largura toda. Boas-vindas ficam numa coluna de até 560 ao centro, sem fundo próprio, até 1023 px. O fechamento não é tela cheia: usa a `FaixaDoTopo`, sem abas nem trilho.
  De 1024 px em diante (`emDuasPartes`), boas-vindas e a configuração do ciclo usam a janela inteira em duas partes: mensagem e botão à esquerda e o exemplo à direita; na configuração, valor e período à esquerda (com fundo claro) e, sobre o gradiente, o resultado sempre à vista: saldo levado, cota, soma, datas, avisos e o botão. "Como chegar nesse valor" vira uma linha. Texto branco sólido, blocos em `VIDRO_ESCURO`,
  botões em `BotaoSobreGradiente` (o principal é branco). O resultado nunca depende só da cor: a frase e o verbo ou o sinal dizem se sobrou ou faltou.
- Boas-vindas (`OnboardingScreen`): uma mensagem, "Quanto ainda dá hoje?", e um exemplo com números no mesmo cartão do painel (`UsoDoDiaBar` inclusive). Sem slogan nem passos; "Beta" fica discreto ao lado do nome. Com menos de 720 px de altura tudo fica mais junto, para o exemplo inteiro aparecer acima do botão.
- Configuração do ciclo: `periodoSugerido` propõe o período (30 dias no primeiro ciclo; depois, a duração do anterior, se for de 3 dias ou mais, começando no dia seguinte ao fim dele se faz de 2 a 15 dias, com "Começar hoje" ao lado).
  Em "Editar ciclo" os atalhos mantêm o início (`periodoDoAtalho`), e `quantosFicamFora` diz, antes de "Salvar alterações", quantos lançamentos deixam de contar: salvar continua permitido e nada é apagado.
  `valorSugerido`: o arquivo guarda o total com o saldo levado já somado, então o valor só vem preenchido quando não havia saldo a levar (ciclo único, ou o de antes fechou em zero); senão o campo fica vazio e o total é oferecido num toque ("pode incluir saldo levado").
  Editar para um período que já passou avisa que o ciclo vai aparecer como encerrado; fim antes do início é dito ao tocar no botão.
  No computador, "Editar ciclo" abre em `Janela` sobre a aba de onde a pessoa saiu (`cicloEmJanela`), em duas colunas; o primeiro ciclo e "Novo ciclo" continuam na tela cheia. Em qualquer formato, ele volta para essa aba (`telaDoCiclo`) e, com mudança não salva, pergunta "Descartar as alterações?" (`PerguntaDeSaida`, `useSegurarSaida`, os mesmos do lançamento).
  No celular, com o valor já preenchido, o foco começa no título: o teclado não sobe por cima do período.
  A cota aparece uma vez, no destaque, com a soma por extenso quando há saldo levado. O botão fica preso ao pé, menos em tela baixa; sem valor, ele leva o foco ao campo e mostra "Digite o valor do ciclo".
- Toda sobreposição usa `Janela` (sobre `<dialog>`): folha no celular, janela central no computador ("Conta e ajustes" abre ao lado do trilho); Esc, X e clique fora chamam `onFechar`.

Correções de uso (dez/2026):
- Voltar do navegador e do Android: `destinoDoVoltar` decide (fecha a janela de cima, depois volta uma tela; no painel, sai). O `App` mantém uma entrada de histórico por nível aberto (`niveisAbertos`, `ajusteDoHistorico`), e `passosDaPessoa` separa o voltar da pessoa do `history.go()` do próprio app; `aposVoltar` repete para onde cada `handle*` leva. Janela nova entra em `ORDEM_DE_FECHAR` e em `aberto`; tela nova, em `destinoDoVoltar` e em `aposVoltar`.
- "Como chegamos aqui?" abre com o mesmo número do painel; as linhas vêm de `contaDoDia` e somam o `disponivelHoje`; título, subtítulo e nota vêm de `textosDaConta`.
- Sair de um lançamento: `saidaDoFormulario` decide se pergunta; a pergunta fica presa ao cabeçalho. Com mudança não salva, a página também pede a confirmação do navegador antes de sair (`beforeunload`).
- Valor do lançamento aceita teclado físico (`teclaDoValor`, `aplicarTecla`). Numa escolha já marcada (`data-escolha` com `aria-pressed` verdadeiro: a categoria atual), o Enter confirma o lançamento; numa não marcada, ele a marca, como em qualquer botão.
- "Confirmar" fica preso ao pé do formulário, menos em tela baixa (`baixo`).
- Lançar no celular: valor, teclado, categorias, "O que foi?" e a data ("Hoje") cabem em 390×844 sem rolar. "Recebi" começa em "Outros" quando não há última categoria.
- Uma confirmação só: o botão fica verde por 350 ms e o aviso aparece na tela para onde se volta (`avisarSalvo`), nunca no formulário. Abrir um formulário dispensa o aviso de sucesso (`avisoDeSucesso`, pela marca `sucesso` dada por quem avisa, nunca pelo texto); falha e "Desfazer" ficam.
- "Excluir" fica dentro da edição e pergunta antes; a pergunta ignora toques nos primeiros 500 ms, voltar fecha só ela, e nunca aparece junto com "Descartar as alterações?". De volta da edição, a rolagem é a mesma e o lançamento (ou a linha vizinha, se foi excluído) fica à vista e com o foco (`voltaDaEdicaoRef`, `linhaDaVolta`).
- Texto que entra de uma vez passa por `valorDeTexto`, também no valor do ciclo: "1,500.00" e "45 reais e 90" têm um sentido só; "45 e 90" e "1,500", mais de um, e não preenchem nada. Qualquer palavra além de "R$", "reais" e "centavos", ou um sinal de menos, também não preenche ("mil e 500" não é 500). A exceção é o gasto como o app o escreve ("−R$ 14,00"), que lê R$ 14,00. Marcas invisíveis de texto copiado são ignoradas.
- Colar, ditar, soltar ou aceitar a sugestão do teclado no valor lê reais ("45" = R$ 45,00; "1 500" = R$ 1.500,00); só a digitação tecla a tecla entra pelos centavos. `parseValorBR` arredonda para centavos. Entrar em "Valor do ciclo" seleciona o que já está lá.
- No computador o lançamento abre em `Janela` sobre a tela de onde saiu e volta para ela (`abrirLancamento`, `editReturnTela`); o valor é um campo de texto com a regra de centavos do teclado (`valorDigitado`, `valorColado`). Na janela, "Cancelar" e "Confirmar" ficam no rodapé; só na tela do celular o "Confirmar" fica preso ao pé.
- Lançar, editar, excluir e tudo o que troca o ciclo (iniciar, editar, encerrar, cancelar, restaurar, apagar) gravam antes de mudar a tela: `if (!persistir(novo)) return`. Se o aparelho recusar, nada muda e só o aviso da falha aparece.
- Em repouso, o aviso de baixo não cobre botão: na configuração do ciclo fica no alto, abaixo da barra (em duas partes, no alto da metade direita, sobre o gradiente); no formulário do celular fica pendurado no cabeçalho, por cima do conteúdo e sem empurrá-lo (`topo` do `Snackbar`); dentro de uma `Janela`, no alto do painel, abaixo do título.
- Cor de categoria é `oklch`: transparência só por `comAlfa`, nunca alfa colado.

Visual novo (dez/2026):
- Formatos por `decidirLayout`: `celular` (barra embaixo), `trilho` (de 768 px, duas colunas) e `largo` (de 1200 px, três no painel); `larguraDoConteudo` dá a largura de cada tela: as abas ocupam a janela inteira, com 36 px de cada lado, até 1768 (uma janela de 1920), e ao centro daí em diante. O espaço novo vai para gráficos, listas e tabela; frase não passa de uns 75 caracteres por linha. `colunaDoDia` repete em JS a conta da grade do painel: mudou uma, muda a outra.
- Toda sobreposição é uma `Janela`. O foco abre em `data-foco-inicial` ou no X. O aviso aparece por cima do que vem sob o título: sem altura, não move nada. Nas janelas de conta e de ciclo não cobre botão; no menu pode cobrir o primeiro item (sem login, ou com aviso de mais de uma linha).
- No menu, "Recomeçar do zero" é o último item, separado dos outros.
- As folhas não têm alça, porque não arrastam. No trilho, "Conta" fica ativa enquanto a janela dela está aberta. O ícone de "Hoje" é o calendário, nunca uma pessoa.
- Foto de quem usa só por `avatarDaPessoa` (foto, inicial ou engrenagem).
- Gráficos de barra na família da marca (`T.marca`, `T.marcaMedia`, `T.acento` acima da cota); cor de estado só para estado.
- Gradiente só nos quatro tokens de `T`: topo e brilho (faixa, boas-vindas e telas de entrada), botão principal e "Lançar" (pêssego, só no trilho).
- A escala vale mais que o desenho: texto `f*`, raio `rP`/`rM`/`rG`/`rPilula`, sombras em token, espaços múltiplos de 4. O teste `foraDaEscala` barra tamanho ou cor solta.
- Abas: "Hoje", "Histórico" e "Análise", e o título da tela é o mesmo (no celular, a de "Hoje" se chama "Hoje Dá", com o logo). No celular, categorias em três por linha.
- Recorte da tela (`env(safe-area-inset-*)`): a faixa e as telas cheias vão até a borda; nas outras, o alto veste `T.tinta`. Nunca no `body`.
- Depois de apagar, o foco vai para a linha vizinha (`data-lancamento`); sem vizinha, para o aviso de lista vazia (`data-lista-vazia`). Depois de "Desfazer", para a linha que voltou; só aí, sem ela à vista, para a aba atual ou a seta de voltar. "Desfazer" com uma janela aberta mantém o foco nela. Nunca para o corpo da página.

Movimento (dez/2026):
- Só `transform` e `opacity` se mexem, nas animações (todas em `src/estilos.css`) e nas transições de barras (`parteDaBarra`, `BarraDoDia`), da régua e da chave (`DesenhoDaChave`): nunca largura, altura ou posição.
- Só o brilho pêssego (`Brilho`, em `TelaLogin.jsx`) é contínuo: camada própria, decorativa, atrás do conteúdo e mais larga que ele, para a borda nunca aparecer. Quem o usa tem `isolation: 'isolate'` e só `T.gradTopo` no fundo.
  Para com uma janela aberta (`:has(dialog[open])`), com a aba escondida, com "Movimento" desligado ou com menos movimento no sistema; o formulário do celular não tem faixa. Texto branco sobre ele mantém 4,5:1 nos dois extremos.
- O resto para sozinho em até 5 s: anel atrás de "Gastei!" sem nenhum lançamento (`AnelDoBotao`, acaba também no primeiro toque ou tecla), anel no ponto de hoje do `GraficoDoCiclo`, desenho dos estados vazios e troféu do ciclo completo e positivo (`Flutua`).
  Cada um toca uma vez por abertura do app (`useUmaVez`): redesenhar ou voltar à aba não repete.
- Nunca se mexem: número, frase, linha de lista, barra em repouso, estado amarelo ou vermelho, botão de excluir, "Lançar" do trilho e fechamento negativo. No limite do valor treme a moldura (`TremorDaMoldura`), não o número.
- Cartão que muda de lugar no painel desliza por 0,22 s (`.assenta`); arrastando, ele anda por `transform`.
- Animação nova entra em `estilos.css`, na lista de `data-movimento="nao"`, e parada precisa parecer pronta.

Grupos e planejado por categoria (dez/2026, spec em `docs/superpowers/specs/2026-12-31-grupos-e-planejado-design.md`):
- São 11 categorias de gasto, "Outros" por último. Cada uma nasce num grupo (`GRUPOS`: 🧺 Essencial, ✨ Desejos), que a pessoa pode trocar; "Outros" não tem grupo. Mercado, aluguel e contas da casa não entram: são da área Casa.
- O planejado é por categoria e opcional; grupo não tem teto. Nada disso entra em `calcStats`, cota, margem, previsão ou fechamento: "Disponível hoje" é a única resposta. Os textos descrevem ("ainda dá R$ 38,00", "R$ 12,00 acima"), nunca mandam reduzir.
- As regras são funções puras que recebem o estado ou uma lista de lançamentos: `grupoDaCategoria`, `contaDoPlanejado`, `textoDoPlanejado`, `gastosPorGrupo`, `cedoParaComparar`, `avisoDoPlanejado`, `categoriaMaisApertada`, `planoDoEstado`, `aplicarPlano`.
- Análise, "Para onde foi": uma barra com a parte de cada grupo, com nome e porcentagem escritos; depois os grupos, lado a lado no computador, e "Outros" embaixo. Com planejado, a barra da categoria é gasto ÷ planejado, com o excesso em `T.acento`; sem, é a parte dela no total. A do planejado tem trilho e a marca do limite; a da parte é uma barra solta. As porcentagens dos grupos somam 100 (`porcentagensDosGrupos`). "Outros" é vazado, para não parecer Desejos. Até o 5º dia ou com menos de 5 gastos, só valores e "Ainda é cedo para comparar.". No `largo`, as categorias ficam na coluna maior; no `trilho`, os cartões ocupam a largura toda.
  No fechamento, `porcentagensDoFechamento` também fecha em 100 ("<1%" à parte), e a categoria sozinha no grupo repete a porcentagem dele, nas duas telas.
- "Planejar" (no cartão e em "Conta e ajustes") abre `JanelaPlanejar`. Passar do valor do ciclo avisa e deixa salvar; sair com mudança pergunta. `aplicarPlano` grava só o que a pessoa mudou, por cima do que tenha chegado de outro aparelho. Ao abrir, a conta é conferida sem fazer esperar, e o que a pessoa não mexeu acompanha o que chegar, mesmo no campo com o foco: ele só guarda o próprio texto depois que ela digita. Acima de R$ 999.999,99 o campo não muda.
- Lançar gasto: a linha do planejado fica ao lado de "Categoria", já conta o valor digitado e não acrescenta passo. Ela descreve as categorias e o botão para o leitor de tela; passar do planejado é falado uma vez, sem o valor. Fora do ciclo não aparece; o grupo nunca aparece ali.
- Painel: uma linha no "Resumo do ciclo", só da categoria mais apertada e só a partir de 80% do planejado.
