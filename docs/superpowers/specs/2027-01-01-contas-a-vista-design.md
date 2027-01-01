# Contas à vista: "Todo mês", "Parceladas" e a chave do lançamento

Pedido do dono (1/1/2027): as contas recorrentes "têm que estar ali", e as compras parceladas têm de ser mais claras. Ele escolheu a proposta A, por imagem.

## Propostas
- **A, escolhida:** dois cartões na tela da Casa, logo abaixo da folha. Nada a procurar, e a tela fica mais comprida no celular.
- **B:** uma aba só de contas. Mais espaço, mas as contas continuam a um toque de distância, e a barra ganha um sexto botão.

## O que foi combinado
- "Todo mês": as contas que se repetem no mês, com quem paga, o dia e o valor. Primeiro as que pedem o valor ("Preencher"), depois as próximas, depois as que já entraram.
- "Parceladas": para cada compra, a parcela de agora, a barra com uma parte por parcela, quando termina e quanto falta pagar.
- Cada cartão soma o mês e tem o botão de adicionar.
- Ao lançar, "Uma vez | Todo mês | Parcelada" no alto do formulário, no lugar do botão "Repetir" do pé.

## Decisões de construção
- "Falta pagar" soma as parcelas do mês mostrado em diante, menos as que já entraram. A parcela de um mês que não teve não conta.
- No celular a chave ocupa o lugar do título do formulário: uma linha a mais tiraria a data da tela em 390×844.
- Nada no banco muda. No Pessoal não há conta que se repete nem compra parcelada: isso pede colunas novas e fica para outra etapa.
- Com o gasto no "Meu", a chave não leva nada para a Casa sozinha: a outra pessoa veria. Ela explica e oferece "Abrir na Casa".
