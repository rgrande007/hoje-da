# Hoje Dá: correções de uso — projeto (etapa 2A, antes do visual novo)

Rascunho de 2026-12-30. Marcas: **[Axx]** = achado da auditoria de interface de 2026-12-30 (guardada fora do repositório); **[escolha]** = decisão deste projeto onde a auditoria deixava em aberto, pode ser revista.

## 1. Por que isto existe

A auditoria encontrou defeitos de uso que não dependem do visual novo: o painel e a folha "Como chegamos aqui?" dão dois números para a mesma pergunta [A05]; quem sai de um lançamento perde o que digitou sem ver a pergunta [A06, A07]; no Android o gesto de voltar fecha o app [A10]; no computador o valor só entra clicando tecla por tecla [A04]. Eles entram antes do visual novo (`2026-12-30-visual-novo-e-computador-design.md`) porque valem para qualquer desenho, e a reforma visual fica menor sem eles.

### Sucesso

- A folha abre com o mesmo número do painel, e a soma das linhas dá esse número em qualquer estado.
- Voltar (seta, Esc, navegador ou Android) nunca descarta um lançamento sem a pergunta à vista.
- Dá para lançar um gasto só com o teclado físico.
- Voltar do navegador fecha a janela aberta ou volta uma tela; só sai do app a partir do painel.
- O desenho das telas não muda. O que muda à vista está marcado **Aparece** na seção 4.
- `npm test` e `npm run build` passam em cada commit.

### Fora desta entrega

Paleta, gradientes, ícones, moldura de celular no computador, trilho lateral, layout em colunas, foto de perfil, componente único de janela [A08], contraste [A13, A14], tamanhos de fonte e de toque [A15, A16] e todo achado que não está na seção 4. Ficam para o visual novo.

## 2. Restrições

- Componentes continuam em `src/main.jsx`. Nenhuma dependência nova.
- Sem infraestrutura nova de teste: `npm test` (`node --test`), funções puras carregadas por `tests/extrair.js` e verificações de texto-fonte no estilo de `tests/regressao.test.js`. Não existe teste que renderize tela.
- Função pura nova: `function nome(` na coluna 0, sem JSX, usando só `Math`, `Number`, `JSON` e outras funções puras. O nome entra em `NOMES`.
- A ordem e os nomes das declarações que os testes recortam não mudam: `TelaConfig` < `SpendingGauge`; `UsoDoDiaBar` < `LembreteBackup`; `TelaPainel` < `TelaEntrada`; `TelaAnalise` < `DialogReiniciar`; `ErrorBoundary` < `TabBar`; `useSaida` < `JanelaSair`; `App` < `TrazerDados` < `ModoDeUso` < `PortaoDeSessao`; dentro do `App`, `handleIniciar` < `handleEntrada`, `handleEditar` < `handleSalvarEdicao` < `handleExcluir` < `handleNovoMes` < `handleCancelarNovoMes` < `handleEditarCiclo` < `handleVoltarParaOnboarding`, `handleImportFile` < `handleConfirmarImport` < `handleRecomecarDoZero` < `const renderTela`.
- `calcStats` e `getStatusDiario` não mudam. `T` continua um `const` de topo só com literais.
- Textos na terminologia canônica do `CLAUDE.md`, em caixa normal, sem "→"; a palavra "online" não entra em texto.
- Data de hoje com `fmtDateKey`, nunca `toISOString().split('T')[0]`.
- Repositório público: exemplos e testes só com valores inventados; nenhum nome, e-mail ou chave.

## 3. Caminhos considerados

### Voltar do navegador [A10]

1. *Uma entrada de reserva no histórico e uma função que decide o voltar* (escolhido). Enquanto houver para onde voltar dentro do app, existe uma única entrada extra (`history.pushState`). No `popstate`, a função pura `destinoDoVoltar` diz o que fazer: fechar a janela de cima, pedir ao formulário, ir ao painel ou cancelar a troca de ciclo. Se ainda houver para onde voltar, a entrada é reposta. Fica em um lugar só do `App`, não depende de cada `setTela`, e a pergunta "Sair sem salvar?" vale igual para a seta e para o navegador. Custo: o "avançar" do navegador não refaz a navegação.
2. *Uma entrada por tela e por janela.* `pushState` em cada troca e `popstate` restaurando por `event.state`. Dá "avançar", mas são mais de quinze pontos de troca de tela e nove janelas para manter em sincronia com o histórico, sem teste de tela que avise quando dessincronizar.
3. *Rotas por `#`.* Dá endereço a cada tela, que ninguém pediu, e disputa o endereço com `/?action=` e com a volta do login do Google.

Cuidados do caminho 1: a entrada de reserva só é criada depois que o `App` limpa `/?action=gasto|entrada` (o `history.replaceState` que já existe); as telas anteriores ao app (login, modo de uso, trazer dados) ficam de fora; ao recarregar a página com a entrada no histórico, ela é reconhecida em vez de duplicada.

### Teclado físico [A04]

1. *Ouvir o teclado enquanto o campo de valor está na tela* (escolhido). Um `keydown` na janela, traduzido por funções puras: dígitos e Backspace mexem no valor, Enter confirma, Esc volta. Não muda o desenho e não abre o teclado virtual no celular. Custo: precisa saber onde está o foco para não digitar em dois lugares.
2. *Campo `<input>` real, invisível, com foco.* O navegador cuida das teclas, mas no celular o foco abre o teclado virtual por cima do desenhado, e um campo escondido com foco é ruim para leitor de tela.
3. *Campo real no computador e teclado desenhado só no celular* (sugestão da auditoria). É a melhor forma final, mas muda o desenho da tela: fica para o visual novo, e as funções puras do caminho 1 continuam servindo.

Regras de foco **[escolha]**: com o foco em um campo de texto ou de data, dígitos e Backspace são do campo; com o foco em um botão, Enter aciona o botão; Enter no campo de descrição confirma; Esc sempre volta; combinações com Ctrl, Alt ou ⌘ passam direto; Enter segurado não repete; com uma janela aberta por cima, nenhuma tecla chega ao valor. Vírgula e ponto são ignorados, porque o valor já entra em centavos.

## 4. O que cada correção faz

| Achado | Passa a acontecer |
|---|---|
| A04 | Teclado físico no valor de "Gastei", "Recebi" e da edição (o único uso de `MoneyInput`). As teclas desenhadas continuam. |
| A05 | **Aparece.** A folha mostra o `disponivelHoje` do painel, com o mesmo rótulo e o mesmo sinal, e uma soma só: folga dos dias anteriores + entradas de hoje + cota de hoje − gasto de hoje. `contaDoDia` calcula em centavos, e a folga é o que falta para fechar a conta. |
| A06 | A pergunta "Sair sem salvar?" fica presa junto do cabeçalho e é anunciada (`role="alert"`). Com a pergunta aberta, voltar de novo não faz nada: só "Descartar" sai. |
| A07 | Na edição, voltar pergunta "Descartar as alterações?" quando valor, descrição, categoria ou data diferem do que a tela abriu. |
| A09 | `aria-label="Voltar"` nas três setas; nome nos campos de valor, descrição e busca; `main`, `nav` e `header`; um `h1` por tela e `h2` nos títulos de cartão; `aria-current="page"` na aba atual. Mesmos estilos. |
| A10 | Voltar do navegador ou do Android fecha a janela de cima, depois volta uma tela; no painel, sai do app. |
| A26 | **Aparece.** `comAlfa(cor, alfa)`: cor hexadecimal recebe o alfa colado, como hoje; `oklch(...)` recebe o alfa dentro dos parênteses, que tem o mesmo suporte de navegador das cores atuais. A categoria escolhida ganha o fundo claro da própria cor no lugar do cinza. A paleta não muda. |
| A28 | O rótulo mostra a porcentagem real (113%); só a barra para em 100%. A base continua o valor planejado, que é a régua desenhada na tela **[escolha]**. |
| A30 | Aviso inferior com `role="status"`; 7 s quando tem ação (os demais tempos ficam); "Desfazer" com 44 px de área de toque sem engrossar o aviso; abrir uma janela fecha o aviso que já estava na tela. |
| A31 | **Aparece.** Saem os quatro `outline: 'none'`: descrição, busca, valor do ciclo e hora do lembrete mostram o contorno global ao receber foco. |
| A39 | Título "Editar ciclo" quando a tela abre para editar; "Defina o valor do ciclo" nos outros casos. |

Outras escolhas **[escolha]**: quando os dias anteriores ficaram no negativo, a linha da folga vira "Saiu do plano nos dias anteriores", com valor negativo (hoje ela some e a conta não fecha); voltar durante a animação de "anotado" não faz nada; voltar no tutorial reaberto pelo menu fecha o tutorial; voltar na edição do ciclo cancela a edição, como a seta já faz.

## 5. O que muda no que foi aprovado em maio

**`2026-05-16-como-chegamos-aqui-design.md`**

- Resultado: o título e o valor passam a ser os do painel ("Disponível hoje" com `disponivelHoje`; negativo, "Saiu do plano" com o sinal). Saem "Ainda dá hoje" (que era cota − gasto) e "Ainda sobra no plano".
- Linhas: uma soma única nos três estados (folga, entradas de hoje, cota, gasto e a linha do resultado). Saem "Passou do valor de hoje" e "Folga usada hoje" (no código, "Quanto você passou hoje" e "Quanto foi usado da folga") e a linha só informativa da folga.
- A folga deixa de ser cortada em zero e deixa de incluir as entradas de hoje, que ganham linha própria.
- As propriedades da folha mudam, e o estado "aberta" sobe do painel para o `App` (o voltar precisa alcançá-lo). O projeto de maio dizia que as propriedades do painel não mudariam.
- Continuam: os três estados definem cor, ícone e a nota explicativa; linha com R$ 0,00 não aparece; `calcStats` intocada; nenhum gráfico; os termos da folha ("folga", "plano", "saiu do plano").
- O código já tinha se afastado de maio em três pontos, que ficam como estão: resultado no alto, "Cota de hoje" no lugar de "Valor de hoje", nota só quando o gasto passou da cota. A faixa de três pílulas, que não estava no projeto, sai: ela repetiria a conta com outros termos e, no negativo com folga, não fecha.

**`2026-05-17-uso-do-dia-bar-design.md`**: nada muda. A barra e o botão "Como chegamos aqui?" ficam iguais.

## 6. Como saber que está certo

- Testes de tabela das funções puras: `usoDoCiclo`, `comAlfa`, `contaDoDia`, `saidaDoFormulario`, `aplicarTecla`, `focoDoElemento`, `teclaDoValor`, `destinoDoVoltar`, `acaoDaSentinela`.
- Testes de texto-fonte para o que é marcação: rótulos, marcos, títulos, ausência de `outline: 'none'`, uso das funções puras nos componentes.
- Uma passada no navegador, sem login, em 390×844 e em 1440×900, com a lista por achado do plano e capturas de antes e depois de A05, A06 e A26.

## 7. Fica com quem constrói

Ícone e subtítulo de cada linha da folha; a forma de compensar a área de 44 px do "Desfazer"; nomes de estados e refs internos; a marcação exata dos marcos e títulos, desde que o estilo fique igual; a ordem dos testes no arquivo. Funções puras novas ficam junto do que servem (a posição de cada uma está no plano), nunca dentro dos trechos que os testes recortam para executar.
