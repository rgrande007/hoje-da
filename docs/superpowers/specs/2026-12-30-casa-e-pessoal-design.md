# Hoje Dá: Casa + Pessoal — projeto

Data: 30/12/2026 · Estado: revisado, aguardando aprovação do dono

> Todos os valores, datas e pessoas são exemplos fictícios; as duas pessoas da casa são "Pessoa A" e "Pessoa B". O repositório é público: não colocar aqui nem nos testes nomes, valores, e-mails ou fotos reais.

Legenda: **[dono]** = pedido ou confirmado pelo dono do app. **[proposta]** = apresentado ao dono na conversa, sem objeção, mas ainda não confirmado um a um. **[escolha]** = decisão minha neste documento, para o dono revisar.

## 1. Por que isto existe

Quando duas pessoas dividem os gastos da casa e a conta só é feita no fim do mês, durante o mês nenhuma das duas sabe quanto já foi gasto, quanto uma vai transferir à outra, nem em que categorias o dinheiro foi. O app precisa mostrar isso a qualquer momento, ao lado do controle dos gastos pessoais de cada uma.

O Hoje Dá já tem uma lógica de cotas diárias que funciona. O app cresce para reunir a vida financeira em um só lugar. **[dono]**

### Sucesso

- A qualquer momento, os dois sabem quanto a casa gastou no mês, em quê, e quanto uma pessoa passaria à outra se o mês fechasse agora.
- Cada pessoa abre o app e sabe quanto ainda pode gastar hoje.
- Lançar um gasto leva poucos segundos, na tela ou falando com uma IA.

### Objetivos

1. Área **🏠 Casa** compartilhada por duas pessoas. **[dono]**
2. Área **👤 Pessoal** com a lógica atual do Hoje Dá. **[dono]**
3. Lançamento por IA, inclusive por voz, usando mais de uma IA. **[dono]**
4. Hospedado e sem custo no início. **[dono]**
5. Estrutura que possa virar produto na Play Store, com cobrança. **[dono]**

### Fora desta versão

Conexão com bancos (Open Finance), importação de fatura, cadastro aberto ao público, Play Store (inclui política de privacidade e exclusão de conta), cobrança, mais de duas pessoas por casa, outras moedas.

### O que seria fracasso

- Lançar dar tanto trabalho que um dos dois para de usar.
- Um ver gastos pessoais do outro.
- O acerto do app não bater com a conta feita à mão.
- Perder os dados que já existem no Hoje Dá.

## 2. Restrições

- App atual: React 18 + Vite 5, PWA, quase todo em `src/main.jsx`, dados só em `localStorage` (`orcamento_diario_v6`), publicado pela Vercel a partir de `main`.
- Valem as regras do `CLAUDE.md`, exceto três que este projeto muda **se aprovado**: backend adiado, tudo em um arquivo e só `react`/`react-dom` em produção. O `CLAUDE.md` deve ser atualizado junto.
- **Supabase grátis:** 2 projetos ativos por conta, 500 MB cada, e pausa após uma semana com pouca atividade. O dono já tem um projeto ativo. Confirmar o plano da conta antes de criar outro.
- **Vercel Hobby:** só para uso pessoal e não comercial. Cobrar pelo app exige plano pago.
- **Claude:** o plano grátis aceita 1 conector personalizado. O conector é adicionado pela web ou desktop.
- **Muse:** as fontes são de terceiros e discordam sobre conectar qualquer servidor. Precisa de teste na conta do dono. Provavelmente funciona no app Muse, não no WhatsApp.
- **ChatGPT:** a OpenAI documenta servidores personalizados só para Business, Enterprise e Edu, pela web. Fora desta versão, mas o servidor usa o padrão MCP e não é preso a uma IA.

## 3. Caminhos considerados

| Caminho | Prós | Contras |
|---|---|---|
| **Evoluir o app web atual — escolhido pelo dono** | Aproveita telas, marca e cálculo; uso mais cedo; atualização automática | Precisa ser empacotado para a Play Store depois |
| Refazer como app nativo | Pronto para a loja | Refaz as telas; demora mais; instalar em casa é mais trabalhoso |
| Google Drive/Planilhas como banco | Sem serviço novo | Risco de um sobrescrever o outro; privacidade fraca; seria refeito ao virar produto |

Também foi descartado criar um app novo e manter o Hoje Dá separado. **[dono]**

## 4. Regras de dinheiro

Valores guardados em centavos inteiros. Datas no fuso de Brasília.

### 4.1 Acerto da casa **[dono]**

Divisão 50/50 de todo gasto da casa.

```
acerto = (pago pela Pessoa B − pago pela Pessoa A) ÷ 2
```

Exemplos com valores fictícios:

| Pessoa B pagou | Pessoa A pagou | Total | Resultado |
|---|---|---|---|
| 15.700 | 300 | 16.000 | Pessoa A passa 7.700 |
| 200 | 1.000 | 1.200 | Pessoa B passa 400 |
| 500 | 500 | 1.000 | Quites |

- Centavo ímpar: arredonda a favor de quem transfere. **[escolha]**
- O percentual fica guardado em cada mês, mas não há tela para mudá-lo nesta versão. **[escolha]**

### 4.2 Mês da casa

- Conta pela **data da compra**, não pela fatura: cada compra é anotada durante o mês. **[dono]**
- **Dia em que o mês começa:** configurável, padrão dia 1. A mudança vale do próximo mês em diante. **[dono; a regra da mudança é escolha]**
- **Dia do acerto:** configurável, separado do início do mês. Exemplo fictício: o mês fecha no dia 1 e o pagamento é no dia 10. **[dono]** O mês passa por três estados: aberto → fechado, a pagar até o dia combinado → pago.
- **Contas fixas:** valor fixo (aluguel, faxineira) entra sozinho no dia escolhido. Valor variável (água, luz) vira lembrete "falta preencher" e só soma depois de preenchido. **[proposta]**
- **Parcelas:** cada uma conta no seu mês. O lançamento pede o valor total e o número de parcelas; a diferença de centavos vai na primeira. **[proposta]** Compras já em andamento entram com "começar na parcela X de N". **[escolha]**
- **Meta mensal:** total que os dois querem gastar juntos no mês; qualquer um dos dois altera. É o fundo de escala do velocímetro e a base da cota da casa (4.4). **[dono]**
- **Fechar o mês:** qualquer um dos dois confere e fecha, o que define o valor do acerto; depois, qualquer um marca como pago. Mês fechado fica travado; dá para reabrir, e o app mostra quem fechou ou reabriu. Meses não fechados continuam visíveis como pendentes. **[proposta; a reabertura é escolha]**
- **Gasto esquecido em mês fechado:** o app (ou a IA) não salva direto; avisa e oferece reabrir o mês. A transferência já feita continua registrada, e só a diferença aparece como devida. Um lançamento feito sem internet que chegue depois do fechamento fica em "para resolver", sem se perder. **[escolha]**

### 4.3 Valor livre e cota **[dono]**

```
livre = salário − investimento − parte da casa do mês que fechou − fixos e parcelas pessoais
cota  = livre ÷ dias do ciclo
disponível hoje = cota × dia atual + entradas − gastos pessoais
```

Exemplo com valores fictícios: 12.000 − 1.500 − 8.000 − 400 = 2.100; em 30 dias, 70 por dia.

- **Fixos e parcelas pessoais** (celular, academia, compra em 10x) saem antes da cota. **[dono]** São os que caem dentro do ciclo e já eram conhecidos quando ele começou.
- **Compra parcelada nova:** a primeira parcela desconta do "hoje dá" no dia da compra; as seguintes saem antes da cota nos próximos ciclos. O mesmo vale para a Casa, mês a mês. **[escolha]**

- A última linha é o `calcStats` atual e **não muda**. O que muda é a origem do `valorMensal`.
- **Qual mês da casa entra:** o último que fechou, porque é ele que o salário novo paga. Exemplo fictício: o salário de 10 de janeiro paga a casa de dezembro, fechada em 1º de janeiro. O valor já é conhecido, sem estimativa. **[escolha]**
- Salário e investimento são informados ao iniciar o ciclo e vêm preenchidos com os do anterior; a parte da casa vem sozinha. **[escolha]**
- O salário configurado não é lançado como entrada, para não contar duas vezes. Entradas extras somam no disponível.
- A parte da casa é a **metade inteira** da pessoa, não o valor da transferência: o que ela já pagou pela casa no próprio cartão faz parte dessa metade.
- Gasto da casa nunca consome a cota, seja quem for que pagou.
- Se o mês da casa ainda não fechou quando o ciclo começa, o app usa o total parcial, marcado como provisório, e pede confirmação para atualizar a cota quando fechar. A cota nunca muda sozinha. **[escolha]**
- Se um mês já usado for reaberto e mudar, a diferença entra no próximo ciclo. **[escolha]**
- Cada mês da casa entra em um só ciclo da pessoa. Mês fechado que ficou fora gera aviso. **[escolha]**
- No primeiro uso, sem mês fechado no app, a pessoa digita a parte da casa. **[escolha]**
- Durante o mês, o app mostra quanto a casa já soma para o **próximo** ciclo, para não haver surpresa. **[escolha]**
- "Livre" zero ou negativo impede iniciar o ciclo e mostra quanto falta, como já ocorre hoje.

### 4.4 Cota diária da casa

A Casa usa a mesma lógica de cotas do Pessoal, separada dele: um valor para o mês, dividido por dia, em que cada compra de qualquer um dos dois desconta. **[dono]**

```
para o dia a dia = meta − contas fixas − parcelas do mês
cota da casa     = para o dia a dia ÷ dias do mês
hoje dá (casa)   = cota × dia atual − compras do dia a dia
```

Exemplo com valores fictícios: 16.000 − 7.000 = 9.000; em 30 dias, 300 por dia. No dia 12, com 3.400 em compras: 3.600 − 3.400 = **200**.

- Fixas e parcelas saem antes, para o aluguel não derrubar a cota de um dia. **[proposta]**
- Conta variável entra por um valor previsto, que os dois informam. Quando o valor real é preenchido, a conta passa a valer o que veio, e a diferença se reparte pelos dias do mês: a cota muda um pouco. Uma conta tirada do mês deixa de ser separada. Nunca vira dinheiro de um dia só. **[escolha, corrigida em 1º/jan/2027: antes a diferença entrava inteira no dia, e aparecia como "dias anteriores" no primeiro dia do mês]**
- Mesmo cálculo e mesmos estados do Pessoal: Com folga, No plano, Apertado, Passou.
- A cota da casa não altera o acerto: a divisão usa tudo o que foi pago, inclusive fixas.
- Sobra ou falta da meta não passa para o mês seguinte. **[escolha]**

## 5. Telas

Direção: marca do Hoje Dá (clara, DM Sans, tokens `T`), com a estrutura do Balance como referência: fotos, velocímetro, botão "+" central. Um número principal por tela e emojis nas categorias. **[dono: clareza, hierarquia, emojis, fotos, velocímetro]**

**Antes de construir as telas novas, o dono aprova mockups.** Os esboços abaixo definem conteúdo e ordem, não o visual.

Navegação: `👤 Hoje · 🏠 Casa · ＋ · 📋 Histórico · 📊 Análise`. Ajustes na engrenagem. **[escolha]**

### Visual **[dono]**

Moderno, fácil de usar, com gradientes de cor, e cada escolha apoiada em fundamentos de UI/UX (hierarquia, uma ação principal por tela, alvos de toque grandes, contraste, estados visíveis). Os gradientes partem da família azul que o app já usa. **[a família azul é escolha]**

### Celular e computador **[dono]**

O mesmo app tem dois formatos, com os mesmos dados e as mesmas ações (lançar, editar, apagar, fechar o mês):

- **Celular:** uma coluna, navegação embaixo, como hoje.
- **Computador (tela larga, 16:9):** navegação em barra lateral e conteúdo em colunas, para ver mais de uma coisa ao mesmo tempo: resumo e velocímetro, lista de lançamentos com edição direta, e análise por categoria. **[a disposição é proposta; os mockups decidem]**

Não é um segundo app: é o mesmo endereço, que se adapta à largura da tela. **[escolha]** Os mockups de cada tela nova mostram os dois formatos.

### 🏠 Casa

Esboço com valores fictícios:

```
        ‹  Abril  ›      dia 12 de 30
      ╭───────────────╮
     (   R$ 10.400     )   velocímetro até a meta
      ╰  de R$ 16.000 ╯
      Hoje ainda dá R$ 200     ● No plano
  (foto) Pessoa A    (foto) Pessoa B
  pagou R$ 400       pagou R$ 10.000
 ┌───────────────────────────────┐
 │ Se fechasse hoje, você passa  │
 │ R$ 4.800 para a Pessoa B      │
 └───────────────────────────────┘
  Para onde foi   🏠 ███████  🛒 ████
  Falta preencher 💧 Água  💡 Luz
  Últimos lançamentos
```

O velocímetro também mostra a parte paga por cada um com a cor da pessoa. O texto do acerto muda conforme quem está olhando.

### 👤 Hoje

O painel atual, mais uma linha recolhida "De onde vem este valor": salário, investimento, casa, fixos e parcelas, livre.

### Primeira abertura: sozinho ou com alguém **[dono]**

O app pergunta "Como você vai usar?": **👤 Só eu** ou **👥 Com outra pessoa**.

- **Só eu:** some tudo o que é compartilhado: aba Casa, "Meu ou Casa", quem pagou, acerto, convite e a parte da casa no cálculo do livre. Aluguel e contas entram como fixos pessoais.
- **Com outra pessoa:** tudo o que está neste documento. Enquanto o convite não é aceito, a Casa já funciona para quem a criou.
- Dá para passar de um modo ao outro nos Ajustes. Voltar para "Só eu" esconde a Casa, sem apagar dados. **[escolha]**

### ＋ Lançar

Valor primeiro. Depois: Gasto ou Entrada; **👤 Meu ou 🏠 Casa**; categoria; quem pagou (só na Casa; dois cartões com foto e nome, já marcado quem está usando); data (hoje); descrição, parcelas e repetição opcionais. O app lembra a última escolha entre Meu e Casa. Um gasto pode mudar de área depois com um toque. Entradas são sempre pessoais. **[escolha]**

### Histórico e Análise

As telas atuais ganham um seletor Pessoal/Casa. Na Casa, a análise mostra categorias e comparação com o mês anterior. **[escolha]**

### Categorias da Casa **[escolha]**

🏠 Aluguel · 🛒 Mercado · 💡 Luz · 💧 Água · 📶 Internet · 🧹 Faxina · 🍽️ Comer fora · 🛠️ Manutenção · 💊 Saúde · 🐾 Pets · 🎉 Lazer · 📦 Outros. O Pessoal mantém as atuais. Criar categorias fica para depois.

## 6. Pessoas e privacidade

- Entrada com conta Google. Login obrigatório: ninguém além do dono usa o app hoje. **[dono]** No início, só e-mails de uma lista autorizada, guardada fora do código. **[escolha]** Os dados já ficam separados por pessoa e por casa, então abrir ao público é retirar a lista, sem refazer o banco.
- Uma pessoa cria a casa e gera um link de convite de uso único, que vence em 7 dias. A outra aceita. **[escolha]**
- Na Casa os dois têm os mesmos poderes: lançar, editar e apagar qualquer item, mudar a meta e as contas fixas, fechar e reabrir o mês. Não há "dono" da casa. **[dono]** Cada item mostra a foto de quem pagou e quem lançou ou alterou.
- O Pessoal é privado para cada um. A regra é imposta **no banco**, não só na tela. O outro também não vê salário nem investimento. **[proposta]**
- Ao mudar um gasto de Casa para Meu, ele some para o outro. Só quem pagou pode fazer isso, porque o gasto passa a ser privado dessa pessoa. **[escolha]**
- Foto: a da conta Google por padrão, com opção de enviar outra. **[escolha]**

## 7. Arquitetura

```
 📱 App (PWA)              🎙️ Claude / Muse
      │                          │ MCP + login da pessoa
      │                          ▼
      │                    Função na Vercel (/api/mcp)
      ▼                          │
   ┌──────────── Supabase ───────┴──┐
   │ login · Postgres com regras    │
   │ de acesso · fotos · tempo real │
   └────────────────────────────────┘
```

- **App:** o atual, com acesso a dados isolado em um módulo próprio e as regras de dinheiro em módulos puros, usados pelo app e pelo servidor MCP. `main.jsx` é dividido à medida que cada parte é tocada, sem reescrita geral.
- **Banco:** toda tabela com regras de acesso por linha. O servidor MCP age com a identidade da pessoa, nunca com a chave de administrador.
- **Tempo real:** o lançamento de um aparece para o outro sem recarregar.
- **Sem internet:** o app abre com os últimos dados e guarda lançamentos novos para enviar depois, sem duplicar. Editar e apagar exigem conexão. **[escolha]**
- **Contas fixas:** geradas por tarefa diária, de forma que rodar duas vezes não duplique. Essa tarefa também gera atividade no banco, o que reduz o risco de pausa, mas não o elimina.
- **Ambientes:** um só projeto Supabase, com os dados reais. Testes e desenvolvimento usam um banco local com dados fictícios; os endereços de teste nunca acessam os dados reais. **[escolha]** Se a conta não comportar o projeto no plano grátis, parar e perguntar ao dono antes de qualquer custo.
- **Cópia de segurança:** o "Exportar dados" atual continua e passa a incluir a Casa.

### Dados

| Tabela | Guarda |
|---|---|
| `perfis` | nome, foto, modo de uso (só eu / com outra pessoa) |
| `casas`, `membros`, `convites` | a casa, dia em que o mês começa, dia do acerto, quem participa, convites |
| `lancamentos` | dono, casa (vazia = pessoal), tipo, centavos, categoria, descrição, data, quem pagou, quem lançou/alterou, origem (tela, IA, conta fixa), parcela |
| `contas_fixas` | dono, casa (vazia = pessoal), categoria, valor ou "variável", dia, quem paga, ativa |
| `meses_casa` | casa, início e fim, meta, percentual, estado, quem fechou |
| `transferencias` | casa, mês, de quem, para quem, centavos, data |
| `ciclos` | dono, início, dias, salário, investimento, mês e parte da casa (provisória ou final), fixos e parcelas descontados, saldo anterior |

### Trazer os dados atuais

No primeiro login, se houver dados no aparelho, o app mostra um resumo e pergunta se quer trazê-los. Ciclos antigos entram com o valor livre já calculado, sem salário nem investimento. A cópia local **não é apagada**, e repetir o processo não duplica.

## 8. Lançamento por IA

O servidor MCP oferece:

| Ação | Exemplo |
|---|---|
| Registrar gasto | "Gastei 25 num café da manhã com um amigo" → 👤, 🍽️, hoje |
| Registrar entrada | "Consegui 100 vendendo um objeto antigo" → entrada, hoje |
| Consultar hoje | "Quanto ainda dá hoje?" |
| Consultar a casa | "Quanto a casa gastou com mercado?" |
| Desfazer | Apaga só o último lançamento feito por IA, da própria pessoa |

- Sem valor, a IA pergunta. Se não estiver claro se é Meu ou Casa, também pergunta. **[escolha]**
- "Paguei" significa que quem fala pagou. Dizer o nome da outra pessoa, como em "a Pessoa B pagou", marca a outra pessoa.
- A resposta sempre repete o que foi salvo: valor, área, categoria, data e quem pagou.
- Um pedido repetido por falha de conexão não cria lançamento duplicado.
- Lançamentos por IA aparecem com 🎙️ e podem ser editados na tela.
- A pessoa conecta com o próprio login e pode desconectar nos Ajustes.
- A voz usa o recurso da própria IA ou o ditado do teclado; o app não grava áudio.

**Teste antes de construir:** um servidor mínimo, com login, conectado ao Claude e ao Muse nas contas do dono, inclusive por voz no celular. Se o Muse não aceitar, a versão sai só com o Claude.

## 9. Ordem de entrega

Cada etapa é utilizável e tem o próprio plano. O trabalho ocorre em branches com endereço de teste; `main` só recebe a etapa aprovada pelo dono.

1. **Base:** login, banco, regras de acesso, dados atuais trazidos, escolha do modo de uso ("Com outra pessoa" fica disponível na etapa 2). As telas novas já se adaptam à tela larga.
2. **🏠 Casa:** estrutura para computador (barra lateral e colunas), convite, lançar, velocímetro, cota diária, categorias, contas fixas, parcelas, acerto e fechamento.
3. **👤 Pessoal:** telas atuais (Hoje, Histórico, Análise) no formato de computador, salário − investimento − casa − fixos e parcelas, avisos, prévia do próximo ciclo.
4. **🎙️ IA:** teste, Claude, depois Muse.
5. **Depois, em projetos próprios:** Open Finance, Play Store, cobrança.

## 10. Como saber que está certo

- Testes das regras da seção 4 (acerto e as duas cotas), incluindo todos os exemplos, centavo ímpar, parcelas e virada de mês.
- Testes de acesso com duas contas: uma não lê nem altera o Pessoal da outra, pelo app, pelo banco ou pelo MCP. Uma terceira conta não vê a casa.
- Os testes atuais continuam passando.
- Importação testada com uma cópia de um backup, conferindo totais antes e depois.
- Teste real: os dois usam em paralelo com a conta manual por um mês, e o acerto precisa bater.

## 11. Fica com quem constrói

Bibliotecas, nomes internos, desenho exato das tabelas, divisão dos arquivos, animações, textos menores (seguindo a terminologia do Hoje Dá: "ciclo" no Pessoal; "mês" só na Casa) e estados vazios e de erro.
