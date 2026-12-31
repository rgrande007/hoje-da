# Hoje Dá: visual novo e versão de computador — projeto (etapa 2A)

Rascunho de 2026-12-30. O dono já escolheu a direção de cor (seção 5) e a lateral (seção 4).

Marcas: **[dono]** = pedido dele; **[escolha]** = decisão minha, pode ser revista; **[Axx]** = achado da auditoria de interface de 2026-12-30 (guardada fora do repositório).

## 1. Por que isto existe

A etapa 1 (login e sincronização) está no ar e em uso. Ao ver os primeiros desenhos da Casa e o app no computador, o dono pediu **[dono]**:

- cores mais modernas, com gradientes de mais de um tom ("tá tudo azul demais"; a referência dele é roxo com azul);
- a foto de cada pessoa visível, como no app de referência;
- uma versão de computador de verdade, com um painel lateral minimalista de ícones para navegar, como nos apps de finanças conhecidos, e um painel "bem visual" só com o que importa;
- uma interface moderna e fácil, apoiada em fundamentos de UI e UX.

A auditoria confirmou os pontos em tela: no computador o app aparece dentro de um celular desenhado [A01], que corta em telas baixas [A02]; as folhas ocupam a janela inteira [A03]; o azul faz papel de marca, link, estado e gráfico ao mesmo tempo [A11]; não há escala de texto, raio e sombra [A12]; há texto e botões abaixo do contraste mínimo [A13, A14]; a foto não aparece em lugar nenhum [A34].

### Sucesso

- Em 1440×900 e 1920×1080 o app mostra navegação lateral e conteúdo em colunas, sem moldura de celular. Em 390×844 a estrutura é a de hoje, com as cores novas.
- O dono escolhe a direção de cor olhando as mesmas telas lado a lado, e reconhece o resultado no app.
- Todo texto mede 4,5:1 ou mais contra o fundo, inclusive sobre gradiente.
- A foto de quem está usando aparece no computador em todas as telas com trilho e, no celular, no cabeçalho das três abas (Hoje, Histórico e Análise).
- Nenhum cálculo muda. `npm test` e `npm run build` passam.

### Fora desta etapa

- A área Casa (etapa 2B), que é construída sobre esta estrutura.
- Tema escuro: os tokens ficam prontos para ele, a decisão vem depois [A47].
- Dividir `src/main.jsx` em arquivos. A regra do `CLAUDE.md` continua.
- Enviar outra foto que não a da conta Google.
- As correções de uso sem mudança visual, que têm projeto próprio (`2026-12-30-correcoes-de-uso-design.md`) e entram antes.
- "Uso do dia": o sentido da barra [A18] é decisão do dono sobre um projeto aprovado; não muda aqui.

### O que seria fracasso

- Gradiente em tudo. Ele perde o efeito e derruba o contraste.
- Cor como único sinal de estado ou de pessoa.
- Um celular esticado no computador, ou um segundo conjunto de telas só para o computador.
- Mudar uma decisão protegida por teste sem mudar o teste e o `CLAUDE.md` no mesmo commit.
- Dado pessoal no repositório, que é público: nomes, fotos e valores dos exemplos são inventados.

## 2. Restrições

- Componentes do app ficam em `src/main.jsx`. Dependências de produção: só `react`, `react-dom` e `@supabase/supabase-js`. Ícones e gráficos são SVG escritos à mão.
- Os testes de `tests/regressao.test.js` leem o texto-fonte e recortam `src/main.jsx` entre declarações. A ordem e os nomes destas âncoras não mudam: `TelaConfig` < `SpendingGauge`; `UsoDoDiaBar` < `LembreteBackup`; `TelaPainel` < `TelaEntrada`; `TelaAnalise` < `DialogReiniciar`; `ErrorBoundary` < `TabBar`; `useSaida` < `JanelaSair`; `App` < `TrazerDados` < `ModoDeUso` < `PortaoDeSessao`; `const renderTela`; o último `{appContent}` depois de `if (faltaConta) return <TelaEspera`.
- `T` continua um `const` de topo só com literais (o teste o extrai).
- Há cerca de 16 pontos que colam transparência no fim de uma cor (`${cor}1A`). Todo token de cor é hexadecimal de 6 dígitos; gradiente é token à parte e nunca recebe transparência colada.
- Terminologia canônica do `CLAUDE.md`. Rótulos em caixa normal, sem "→".
- O dono é leigo e pediu para não ser consultado por texto: decisões de layout são mostradas em desenho (celular e computador) antes de construir.

## 3. Caminhos considerados

**Como entregar a versão de computador**

1. *As mesmas telas, com disposição por largura* (escolhido). Uma função decide o formato (`celular`, `trilho`, `largo`) e cada tela arruma os mesmos blocos em uma, duas ou três colunas. Custa mexer em todas as telas, mas a Casa e o Pessoal passam a nascer nos dois formatos.
2. *Telas separadas para o computador.* Liberdade total de desenho, mas duplica a lógica de cada tela e dobra o trabalho de tudo o que vier depois.
3. *Só trocar a moldura por uma coluna central com a navegação ao lado.* É o mais barato e resolve A01 a A03, mas não entrega o painel visual em 16:9 que o dono pediu.

**Como aplicar as cores**

1. *Manter `T` e separar o azul por papel* (escolhido). `T` ganha tokens de marca, de estado e de gradiente; cada uso de `T.blue` e de azul solto é revisto e passa ao papel certo. Os 580 usos de `T` herdam o resto. Não permite trocar de tema em tempo de uso.
2. *Variáveis CSS.* Abre caminho para o tema escuro, mas quebra as transparências coladas, o mapa `COR_DE_TEXTO` (indexado pelo hexadecimal) e os atributos de SVG. Fica para quando o tema escuro for decidido.
3. *Trocar só os valores de `T`.* Rápido, e mantém o defeito: uma cor só para marca, link e estado.

**Janelas e folhas**

Hoje há oito sobreposições escritas à mão, todas de largura total. Entra um componente único, `Janela`, sobre o elemento `<dialog>`: folha inferior no celular, janela central no computador, com foco inicial, foco preso, Esc e devolução do foco [A03, A08]. A alternativa de corrigir cada uma no lugar repetiria o mesmo código oito vezes.

## 4. Estrutura

### Formatos **[escolha]**

`decidirLayout(largura, altura)` é uma função pura, com teste em tabela:

| Formato | Largura | Navegação | Conteúdo |
|---|---|---|---|
| `celular` | até 767 px | barra inferior | uma coluna, largura máxima de 560 px |
| `trilho` | 768 a 1199 px | trilho lateral | duas colunas |
| `largo` | 1200 px ou mais | trilho lateral | até três colunas, largura máxima de 1320 px |

O formato sai só da largura. A altura entra como um segundo resultado, `baixo`, verdadeiro com menos de 560 px de altura **[escolha]**: num celular deitado (844×390) o formato é `trilho`, porque a navegação ao lado gasta a largura que sobra e não a altura que falta; com `baixo`, o trilho aperta os espaços e a `Janela` ocupa a altura toda e rola por dentro. `decidirLayout` devolve `{ formato, baixo }`.

A moldura de celular (`src/android-frame.jsx`) sai do app. Conteúdo mais alto que a janela nunca é centralizado na vertical [A02]. O manifesto deixa de prender a orientação em pé [A46].

### Trilho lateral **[dono: painel minimalista de ícones; a disposição é escolha]**

Faixa fixa de cerca de 80 px, de cima para baixo: a marca; o botão de lançar, que é a ação principal e abre "Gastei"; Hoje, Histórico e Análise; no rodapé, a foto da pessoa, que abre conta e ajustes. Cada item tem ícone e nome pequeno embaixo: todos os apps conhecidos pesquisados mostram nome junto do ícone, e ícone sem nome falha para quem usa leitor de tela. O dono viu as duas variantes e ficou com a que tem os nomes, com o botão de lançar em pêssego ("o amarelinho") **[dono, 2026-12-30]**. O item da tela atual tem marcação forte e `aria-current="page"`. O trilho precisa caber e funcionar com 390 px de altura (celular deitado).

O trilho aparece nas telas em que a barra inferior aparece hoje (Hoje, Histórico e Análise) e continua visível atrás da `Janela` de lançar. Configurar ciclo, fechamento e boas-vindas ocupam a tela sem trilho, como hoje ficam sem a barra: assim ninguém sai pela navegação no meio de uma troca de ciclo. Com o ciclo encerrado, o botão de lançar some do trilho, porque o painel troca "Gastei!" e "Recebi" por "Iniciar próximo ciclo" **[escolha]**.

No celular a barra inferior fica como hoje (Hoje, Histórico, Análise) e "Gastei!" e "Recebi" continuam no painel. O botão "+" central entra com a Casa, quando lançar passa a perguntar "Meu ou Casa".

### Foto **[dono]**

A foto e o nome vêm da conta Google (`dadosDaConta`, que já existe). Sem foto, sem internet ou com erro ao carregar, aparece a inicial do nome num círculo colorido. No modo sem login não há pessoa: fica a engrenagem de hoje.

- Celular: a foto fica no canto direito do cabeçalho das três abas (Hoje, Histórico e Análise) **[escolha]**. No painel ela ocupa o lugar da engrenagem. Abre o mesmo menu, que passa a se chamar "Conta e ajustes" e mostra o nome no alto. As telas com seta de voltar (lançar, editar ciclo) não mostram a foto.
- Computador: a foto fica no rodapé do trilho e abre o menu como janela pequena ao lado.

Isto muda a decisão aprovada "cabeçalho só com logo + engrenagem": vai para o desenho antes.

### Telas no computador

- **Hoje.** `largo`: (1) "Disponível hoje" com o uso do dia, Gastei e Recebi, e os avisos; (2) "Resumo do ciclo" com um gráfico novo de gasto acumulado contra o planejado, e "Esta semana"; (3) "Últimos movimentos", com mais linhas e editar e apagar na própria linha. `trilho`: duas colunas, com (1) e o resumo à esquerda. No celular a ordem aprovada não muda e o gráfico novo não entra no painel. No gráfico, a linha "Planejado" de cada dia é a cota vezes o dia mais as entradas acumuladas até ele (sobe um degrau na data de cada entrada), e a linha do gasto é o gasto acumulado: a distância entre as duas hoje é o "Disponível hoje" do cartão ao lado **[escolha]**. Os pontos saem de uma função pura, com teste.
- **Lançar e editar.** No computador abre em `Janela` sobre a tela atual, com o campo de valor em foco. Nos formatos `trilho` e `largo` o valor é um campo de texto de verdade (`inputMode="decimal"`, mostrado como dinheiro) e o teclado desenhado não aparece; num tablet sem teclado físico, o campo abre o teclado do sistema **[escolha]**. No celular continua em tela cheia, com o teclado desenhado.
- **Histórico.** Lista contínua em linhas de tabela (data, descrição, categoria, valor, ações), com a busca e os filtros no alto [A41].
- **Análise.** Os cartões atuais em duas colunas. A régua de ritmo continua só aqui.
- **Configurar ciclo, fechamento, boas-vindas.** Coluna central de até 560 px.
- **Telas de entrada** (login, modo de uso, trazer dados). Já funcionam no computador; só recebem as cores.

### Escala **[A12, A15, A16]**

Tokens novos em `T`, por papel: três raios mais o de pílula; duas sombras; seis tamanhos de texto (12, 14, 16, 18, 24 e o do número principal), com 11 px só nos nomes da navegação; espaços em múltiplos de 4. Área de toque mínima de 44 px. Os tokens antigos saem quando não tiverem uso.

### Ícones e emojis

A navegação, o menu, os títulos de folha e os estados vazios usam uma família só de ícones em traço [A25]. As categorias continuam com emoji, que é pedido do dono.

## 5. Cores

O dono viu três direções lado a lado, no celular e no computador, e escolheu a **A, azul e violeta** (2026-12-30) **[dono]**. Os valores abaixo saíram dos desenhos aprovados.

| Papel | Valor |
|---|---|
| Marca | `#4F5BE8` |
| Marca como texto e número | `#3D47CC` |
| Marca clara (fundo de item ativo, pílulas) | `#EEF0FF` |
| Marca média (trilhos de barra, bordas) | `#BFC5FA` |
| Tinta escura da marca (`theme-color`) | `#262A8C` |
| Fundo da tela, fundo alternativo, separador | `#F5F5F8`, `#EDEDF2`, `#E6E6EE` |
| Texto secundário e terciário | `#5B6678`, `#5D6B82` |
| Gradiente da faixa do topo | `linear-gradient(135deg, #2447C9 0%, #4B4FE0 48%, #7A3FE6 100%)`, com um brilho quente pequeno por cima (`rgba(255,126,116,.26)`) |
| Gradiente do botão principal ("Gastei!", "Acertar") | `linear-gradient(135deg, #2F4FD8 0%, #6D3FE0 100%)` |
| Botão de lançar (lateral do computador e "+" do celular) | pêssego: `linear-gradient(135deg, #FFC8A2 0%, #FF9E7A 100%)`, com o "+" em `#3A1206` |
| Acento quente (pedaço da barra acima da cota, detalhes) | `#FF9A84` |
| Estados (não mudam) | verde `#31A46C`, amarelo `#E8B63E`, vermelho `#E35D6A`, com as cores de texto atuais |
| Pessoas (entram na 2B) | turquesa `#0891B2` (texto `#0E6B85`, fundo `#E1F5F9`) e magenta `#C81D94` (texto `#9C1470`, fundo `#FCE9F6`) |

No ponto mais claro da faixa do topo o branco mede 4,82:1: é a menor folga da paleta, e o teste de contraste cobre esse ponto.

### Versão suave **[dono: "diminuir um pouquinho a saturação, mais pastel"]**

Depois de escolher a direção, o dono pediu as cores um pouco menos saturadas (2026-12-30). A versão suave mantém a luminosidade de cada cor e reduz a saturação em cerca de um quinto (croma × 0,78 em OKLCH). Ele recebeu o antes e depois e, em seguida, todas as telas da etapa 2A já nas cores suaves, e respondeu "Pode continuar" (2026-12-30) **[dono]**: estes valores substituem os da tabela acima e são a paleta que vai para o código; os fundos claros, os cinzas e o texto não mudam.

| Papel | Valor suave |
|---|---|
| Marca | `#5464CE` |
| Marca como texto e número | `#4250B4` |
| Tinta escura da marca | `#29327B` |
| Gradiente da faixa do topo | `#2F50B1` → `#4F59C6` → `#7651CC`, com o brilho quente em `rgba(255,150,140,.20)` |
| Gradiente do botão principal | `#3958BF` → `#6A4FC7` |
| Botão de lançar | `#F6CBAE` → `#F1A589`, com o "+" em `#3A1206` |
| Acento quente | `#F1A290` |
| Estados | verde `#509F74`, amarelo `#DFB965`, vermelho `#D36C73` |
| Pessoas | turquesa `#3E8EA8` (texto `#2E697D`) e magenta `#B9408E` (texto `#90306B`) |

Contraste medido na versão suave: branco sobre a faixa do topo 7,23, 5,87 e 5,50:1; branco sobre o botão principal 6,32 e 5,91:1; marca como texto sobre branco 6,91:1; "+" sobre o pêssego 8,26:1. As cores de texto dos estados precisam ser medidas de novo antes de entrar no código.

Regras:

- Papéis separados no código: **marca** (ação principal, item ativo, links, foco), **estado** (Passou, Apertado, No plano, Com folga) e **dados** (categorias e gráficos). Cada papel tem o seu token. "No plano" ganha token próprio, que começa com o mesmo valor da marca como texto, como nos desenhos aprovados: o estado normal veste a cor da marca, e os desvios vestem verde, amarelo e vermelho [A11].
- Gráficos de barra vestem a família da marca, não as cores de estado **[dono: achou feia a mistura de verde e roxo no gráfico da semana]**: dias anteriores no tom médio da marca, hoje na cor cheia da marca, e só o pedaço que passa da cota no acento quente. Os dias que ainda não chegaram aparecem como barras-fantasma até a linha da cota (contorno tracejado no tom médio, quase sem preenchimento), para o gráfico não ficar com um lado vazio. A legenda diz "Hoje", "Dias anteriores", "Acima da cota" e "Dias que faltam". Verde, amarelo e vermelho ficam para o que é estado: a etiqueta do dia, "Deve sobrar", a barra "Uso do dia".
- Gradiente só em poucas superfícies: a faixa do topo de cada tela (atrás do título e da data), o botão principal ("Gastei!", "Acertar"), o botão de lançar (pêssego), a tela de login, o fechamento do ciclo e as boas-vindas. O resto é claro e neutro.
- Os cartões são brancos, inclusive "Disponível hoje", como nos desenhos: a etiqueta e o número vestem a cor do estado sobre o branco, e a barra "Uso do dia" fica dentro do cartão, com as cores de hoje. A faixa do topo fica na cor da marca em qualquer estado, também em "Saiu do plano" **[escolha]**: quem avisa do estado é o cartão.
- Texto sobre gradiente é branco sólido e mede 4,5:1 nas duas pontas [A43]. Botões "Confirmar" verde e vermelho escurecem até passar [A14].
- Texto colorido continua por `textoCor()`. Cor nova entra no mapa `COR_DE_TEXTO`.
- A direção traz duas cores de pessoa, distantes entre si e das cores de estado. Elas entram no código na etapa 2B.
- `theme-color` e a cor de fundo do manifesto acompanham a marca. O ícone do app só muda se o dono aprovar em desenho.

## 6. Decisões aprovadas que mudam

O `CLAUDE.md` e os testes mudam no mesmo commit da mudança.

| Hoje | Passa a ser |
|---|---|
| Paleta `T` com azul como cor principal | Marca na direção escolhida; azul dividido por papel |
| Cabeçalho do painel só com logo + engrenagem | Logo + foto (engrenagem só sem login) |
| No computador, o app dentro de uma moldura de celular | Trilho lateral e colunas |
| Menu de opções em folha de largura total | "Conta e ajustes" em `Janela` |
| Ordem fixa do painel em uma coluna | Igual no celular; em colunas no computador |
| Gradientes "da família azul" (projeto Casa e Pessoal, seção 5) | Mais de um tom, a partir da referência do dono |
| Ordem de entrega (projeto Casa e Pessoal, seção 9) | 2A: visual e computador das telas atuais. 2B: Casa. |

Continuam: caixa normal, sem "→", sem slogan, "Editar ciclo" no menu, termos canônicos, "cota" e "margem" visíveis, um único "Resumo do ciclo", régua de ritmo na Análise, títulos de cartão em 18px/800.

## 7. Desenhos

Os desenhos ficam fora do repositório, em `.superpowers/mockups/etapa-2-casa/` (HTML com `base.css` e `comum.js`; a direção escolhida abre com `?tema=a&mais=pessego`, e a versão suave com `&suave=1`). As capturas ficam em `png/` da mesma pasta.

| Tela | Celular | Computador |
|---|---|---|
| Hoje (com conta, sem login e em "Saiu do plano") | desenhado | desenhado |
| Lançar um gasto | desenhado | desenhado (`Janela`) |
| Histórico | desenhado | desenhado |
| Análise | desenhado | desenhado |
| Conta e ajustes | desenhado | desenhado |
| Editar ciclo, fechamento, login | desenhado | coluna central, sem desenho próprio |
| "Recebi", editar um lançamento, aviso com "Desfazer" | seguem o desenho de Lançar e do Histórico; sem desenho próprio | idem |

As páginas estão em `etapa-2a/` e as capturas em `png/etapa-2a/`. O dono recebeu todas em 2026-12-30, e depois as cinco que mudaram na conferência. Perguntado se aprovava as telas, as cores suaves e a maçã em "Alimentação", respondeu "Pode continuar" (2026-12-30): os desenhos valem como aprovados, com as escolhas abaixo. Qualquer reparo dele depois disso entra como ajuste.

Escolhas feitas nos desenhos, que o dono vê ao aprovar **[escolha]**:

- No computador, o cartão "Disponível hoje" mostra a conta de "Como chegamos aqui?" aberta, no lugar do espaço vazio.
- Os títulos das abas passam a ser "Histórico" e "Análise" (hoje as telas se chamam "Movimentos" e "Análise do ciclo"), iguais aos nomes da navegação. O cartão da régua se chama "Como está meu ritmo?".
- O ícone de "Hoje" é uma pessoa; a casa fica guardada para a Casa.
- Categorias em 3 por linha no celular (hoje são 4) e em 5 + 4 no computador. As barras de "Gastos por categoria" ficam todas na cor da marca.
- Lançar no computador: rótulos acima dos campos e um botão "Cancelar" ao lado de "Confirmar".
- "Conta e ajustes" fecha no X; no computador abre ao lado da foto, com um véu leve sobre a tela.
- Histórico no computador: uma faixa no alto com os totais de "Neste ciclo" e os "Ciclos anteriores" lado a lado, e a tabela na largura toda embaixo, com os filtros à esquerda e a busca à direita. Com mais de três ciclos anteriores a faixa precisa rolar de lado ou quebrar; isso não está desenhado.
- O ícone de "Alimentação" troca o prato (🍽️) pela maçã (🍎): no Windows o prato fica quase invisível sobre o fundo claro. É uma mudança na lista de categorias do app.
- O teclado desenhado do celular continua com as mesmas teclas de hoje, incluindo a "C".
- As linhas de "Ciclos anteriores" não têm seta: hoje elas não abrem nada.

As telas da Casa que o dono viu (painel no celular e no computador) são da etapa 2B e serviram para escolher a direção. Nada do que está "a desenhar" é construído antes de o dono ver o desenho.

## 8. Como saber que está certo

- Teste novo de contraste: uma função calcula a razão entre duas cores e uma tabela cobre cada cor de texto sobre cada fundo em que é usada e o branco sobre as pontas de cada gradiente.
- Teste em tabela de `decidirLayout`.
- Testes de texto-fonte: `src/main.jsx` não importa mais a moldura; as âncoras da seção 2 seguem no lugar.
- Capturas de cada tela em 390×844, 844×390, 768×1024, 1366×768, 1440×900 e 1920×1080, comparadas com os desenhos aprovados.
- Uma passada só com teclado: navegar, abrir e fechar cada janela, lançar um gasto.
- O dono vê no endereço de teste e diz se pode publicar.

## 9. Fica com quem constrói

Medidas exatas, proporção das colunas, o desenho de cada ícone, o interior dos componentes, a ordem em que as telas migram e onde cada token antigo é trocado. Componentes novos de uso geral entram entre `ScreenHeader` e `MoneyInput`, e o trilho logo depois de `TabBar`, para não cair dentro dos trechos que os testes recortam.

## 10. Herdado das correções de uso

Pontos pequenos que a revisão das correções de uso (ramo `etapa-2a-correcoes`) deixou para esta entrega, porque as telas serão refeitas aqui:

- **Enter depois de um clique.** No computador, depois de clicar numa categoria (ou num dígito do teclado desenhado) com o mouse, Enter repete o botão em vez de confirmar. No formulário novo do computador, "digitar o valor, clicar na categoria, Enter" tem de confirmar o lançamento.
- **Dois contornos em "Valor do ciclo".** O campo mostra a moldura azul dele e o contorno de foco por dentro, já ao abrir a tela. O campo novo tem um contorno só.
- **Título da tela de erro.** "Algo não funcionou" (`ErrorBoundary`) vira um título de verdade (`h1`).
- **"113%" em verde no fechamento.** A porcentagem de uso do ciclo pode passar de 100% com a cor de saldo positivo quando houve entrada ou saldo anterior. Decidir a cor junto com o desenho do fechamento.
- **Fechar o aviso de baixo.** O código que fecha o aviso existe em dois lugares do `App`; a `Janela` única é a hora de juntar.
- **Janelas e telas novas entram no voltar.** Cada janela nova entra em `ORDEM_DE_FECHAR` e em `aberto`; cada tela nova, em `destinoDoVoltar` e em `aposVoltar` (ver "Decisões de UX" no `CLAUDE.md`). A conferência do voltar com o botão do próprio Chrome, sem toque entre os apertos, repete-se ao fim desta entrega.
