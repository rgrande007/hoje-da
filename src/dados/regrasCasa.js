// Contas e datas da Casa: o acerto entre as duas pessoas, os meses, as contas que se repetem e a
// cota. Funções puras, sem relógio. Dinheiro em centavos inteiros; dia é o texto AAAA-MM-DD de
// Brasília. Pessoa 1 e 2 são a `posicao` do membro. O banco refaz parte destas contas em SQL:
// tests/casos-casa.mjs confere os dois lados.

const somar = (lista, valor) => lista.reduce((s, item) => s + valor(item), 0);

// ─── Acerto ─────────────────────────────────────────────────────────────────
// Positivo: a pessoa 1 passa para a 2. O centavo ímpar fica a favor de quem transfere, por isso
// a metade é arredondada para zero. "Sem acerto": cada uma fica com o que pagou.
export function acertoDoMes({ pago1, pago2, transferencias = [], semAcerto = false }) {
  const total = pago1 + pago2;
  // `+ 0` porque −0 apareceria na tela como "−R$ 0,00".
  const acerto = semAcerto ? 0 : Math.trunc((pago2 - pago1) / 2) + 0;
  const transferido = somar(transferencias, t => t.de === 1 ? t.valor : -t.valor);
  const parte1 = pago1 + acerto;
  return { total, parte1, parte2: total - parte1, acerto, transferido, falta: semAcerto ? 0 : acerto - transferido };
}

// ─── Dias e meses ───────────────────────────────────────────────────────────
// As contas de calendário são feitas em UTC, que não tem horário de verão: o resultado não muda
// com o fuso do aparelho. Mês e dia fora do intervalo passam para o mês ou ano vizinho.
const DIA_MS = 864e5;
const partes = dia => dia.split('-').map(Number); // [ano, mês de 1 a 12, dia]
const numeroDoDia = dia => { const [a, m, d] = partes(dia); return Date.UTC(a, m - 1, d) / DIA_MS; };
const texto = ms => new Date(ms).toISOString().slice(0, 10);
const montar = (ano, mes, dia) => texto(Date.UTC(ano, mes - 1, dia));
const somarDias = (dia, n) => texto((numeroDoDia(dia) + n) * DIA_MS);
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

const EM_BRASILIA = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function diaDeBrasilia(instante) {
  const p = Object.fromEntries(EM_BRASILIA.formatToParts(new Date(instante)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Meio-dia: longe da virada, o dia continua o mesmo em quase qualquer fuso.
export const instanteDoDia = dia => new Date(`${dia}T12:00:00-03:00`).toISOString();

// `diferenca` é o relógio do servidor menos o do aparelho, em ms.
export const hojeDaCasa = (agoraDoAparelho, diferenca = 0) => diaDeBrasilia(Number(agoraDoAparelho) + diferenca);

// `diaInicio` vai de 1 a 28, para existir em todos os meses.
export function mesQueContem(dia, diaInicio) {
  const [ano, mes, d] = partes(dia);
  const m = d >= diaInicio ? mes : mes - 1;
  return { inicio: montar(ano, m, diaInicio), fim: montar(ano, m + 1, diaInicio - 1) };
}

// Começa no dia seguinte e termina na véspera do primeiro início que esteja a 15 dias ou mais:
// ao mudar o dia de início, o mês de transição fica com 15 a 45 dias.
export const proximoMes = (fimAnterior, diaInicio) =>
  ({ inicio: somarDias(fimAnterior, 1), fim: mesQueContem(somarDias(fimAnterior, 15), diaInicio).fim });

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function nomeDoMes({ inicio, fim }) {
  const [, mes, dia] = partes(inicio);
  return MESES[(dia <= 15 ? mes : partes(fim)[1]) - 1];
}

// O primeiro dia combinado depois do fim do mês.
export function prazoDoAcerto(fim, diaAcerto) {
  const [ano, mes, dia] = partes(fim);
  return montar(ano, diaAcerto > dia ? mes : mes + 1, diaAcerto);
}

// ─── Contas que se repetem ──────────────────────────────────────────────────
// A diferença de centavos vai na primeira parcela. `i` conta de 1.
export const valorDaParcela = (total, n, i) => Math.floor(total / n) + (i === 1 ? total % n : 0);

const numeroDoMes = (ano, mes) => ano * 12 + mes - 1;

// O que a conta gera entre `inicio` e `fim`: uma por mês do calendário (`competencia`). O número
// da parcela sai da competência, e não da data: trocar o dia não cria nem pula parcela. `deslocamento`
// é do banco: se o dia novo passou para o outro lado do início do mês da casa, a competência anda junto.
export function ocorrenciasNoPeriodo(conta, { inicio, fim }) {
  const [anoI, mesI] = partes(inicio);
  const [anoF, mesF] = partes(fim);
  const [anoP, mesP] = partes(conta.primeira_competencia);
  const lista = [];
  for (let n = numeroDoMes(anoI, mesI); n <= numeroDoMes(anoF, mesF); n++) {
    const ano = Math.floor(n / 12), mes = n % 12 + 1;
    const vez = n + (conta.deslocamento ?? 0);
    const competencia = montar(ano, mes + vez - n, 1).slice(0, 7);
    const dia = montar(ano, mes, Math.min(conta.dia, ultimoDia(ano, mes)));
    const parcela = conta.parcelas ? conta.parcela_inicial + vez - numeroDoMes(anoP, mesP) : null;
    if (dia < inicio || dia > fim || competencia < conta.primeira_competencia
      || competencia > (conta.ultima_competencia ?? '9999-12') || parcela > conta.parcelas) continue;
    lista.push({ competencia, dia, parcela,
      // No banco a parcelada já traz o valor de cada uma e a sobra; antes de criar, só há o total.
      valor: conta.valor_centavos == null ? valorDaParcela(conta.total_centavos, conta.parcelas, parcela)
        : conta.valor_centavos + (parcela && parcela === conta.sobra_em ? conta.sobra_centavos : 0) });
  }
  return lista;
}

// ─── A conta do mês ─────────────────────────────────────────────────────────
// `mes`, `ocorrencias` e `lancamentos` têm os nomes das colunas do banco. As listas são as de um mês
// só, o de `mes`: o que traz `mes_id` de outro fica de fora, e o que não traz já tem de ser dele.
// Em `mes`, `pessoa_1` e `pessoa_2` dizem quem é cada uma, e quem chama escolhe de onde vêm pelo
// `estado`: no mês aberto, dos membros; no fechado ou pago, das colunas guardadas no fechamento.
const diaDoLancamento = l => l.dia ?? diaDeBrasilia(l.data);
const valorDe = l => l.valor_centavos;
const jaEntrou = (livre, dia, dias) => Math.round(livre * dia / dias); // as cotas do 1º dia até este

// `desde` (opcional): o dia em que a Casa começou. Quando cai dentro deste mês, os dias de antes não têm cota: a Casa não existia,
// e ninguém anotou o que se gastou neles. Sem isso, a Casa criada no dia 20 mostrava 20 cotas como dinheiro do primeiro dia.
export function contaDaCasa({ mes, hoje, desde = null, ...listas }) {
  const doMes = item => item.mes_id == null || mes.id == null || item.mes_id === mes.id;
  const ocorrencias = listas.ocorrencias.filter(doMes);
  const lancamentos = listas.lancamentos.filter(doMes);
  const total = somar(lancamentos, valorDe);
  const pago1 = somar(lancamentos.filter(l => mes.pessoa_1 && l.pago_por === mes.pessoa_1), valorDe);
  const pago2 = somar(lancamentos.filter(l => mes.pessoa_2 && l.pago_por === mes.pessoa_2), valorDe);
  // Um valor de fora das duas somas deixaria o acerto errado sem ninguém perceber.
  if (pago1 + pago2 !== total) throw new Error('contaDaCasa: quem pagou não é nenhuma das pessoas do mês');

  const dias = numeroDoDia(mes.fim) - numeroDoDia(mes.inicio) + 1;
  const dia = Math.min(dias, Math.max(0, numeroDoDia(hoje) - numeroDoDia(mes.inicio) + 1));

  const lancadas = new Map();
  for (const l of lancamentos) if (l.ocorrencia_id) lancadas.set(l.ocorrencia_id, l.valor_centavos);
  // As contas saem da meta antes da cota, pelo que valem agora: o que veio ou, na que ainda vem, o previsto. A que foi tirada do mês
  // não conta. Assim, uma conta que muda de valor se reparte pelos dias do mês, e nunca vira dinheiro de um dia só.
  // `no_dia_a_dia` (o banco decide ao criar): a 1ª parcela de uma compra feita até aquele dia, que é compra do dia dela. Criada com data
  // adiante, é conta do mês inteiro, antes e depois de entrar. Por garantia, uma marcada que ainda não entrou também fica separada.
  const porEntrar = o => !o.dispensada && !lancadas.has(o.id);
  const separadas = ocorrencias.filter(o => porEntrar(o) || (lancadas.has(o.id) && !o.no_dia_a_dia));
  const idsSeparados = new Set(separadas.map(o => o.id));
  const contas = somar(separadas, o => lancadas.get(o.id) ?? o.previsto_centavos);
  const aEntrar = somar(ocorrencias.filter(porEntrar), o => o.previsto_centavos);

  const doDiaADia = lancamentos.filter(l => !idsSeparados.has(l.ocorrencia_id));
  const compras = somar(doDiaADia, valorDe);
  const comprasHoje = somar(doDiaADia.filter(l => diaDoLancamento(l) === hoje), valorDe);

  // Os dias que têm cota, até hoje. Uma compra anotada com data de antes do começo puxa a contagem para o dia dela:
  // o que se gastou ali tem a cota dali.
  const comeca = desde && desde > mes.inicio && desde <= mes.fim
    ? [desde, ...doDiaADia.map(diaDoLancamento).filter(d => d >= mes.inicio && d <= mes.fim)].sort()[0] : mes.inicio;
  const contados = Math.max(0, dia - (numeroDoDia(comeca) - numeroDoDia(mes.inicio)));

  const comum = { total, pago1, pago2, dia, dias, contados, contas, comprasHoje, aEntrar };
  const meta = mes.meta_centavos;
  if (meta == null) return { ...comum, livre: null, cota: null, hojeDa: null, margem: null };
  const livre = meta - contas;
  // Contas acima da meta: não há cota por dia, e o "hoje" é o que resta no mês inteiro.
  const cota = livre < 0 ? 0 : Math.round(livre / dias);
  const hojeDa = (livre < 0 ? livre : jaEntrou(livre, contados, dias)) - compras + 0;
  return { ...comum, livre, cota, hojeDa, margem: hojeDa - cota + comprasHoje };
}

// ─── Possível repetido ──────────────────────────────────────────────────────
// Nestas, um gasto da mesma categoria é a própria conta. Nas outras, só a descrição igual.
const UMA_POR_CATEGORIA = ['aluguel', 'luz', 'agua', 'internet', 'faxina'];
const semAcento = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// `novo` é o que se vai lançar: `{ valor, categoria, descricao, data }`, em centavos. As listas
// são as do mês da data dele. O item devolvido é a ocorrência em `preencher` (ainda não entrou,
// com ou sem valor) e o lançamento em `ja_entrou` e `igual`. `data` pode ser um instante ou o dia.
export function possivelRepetido(novo, { ocorrencias, lancamentos }) {
  const descricao = semAcento(novo.descricao);
  const ativas = ocorrencias.filter(o => !o.dispensada);
  // A descrição igual vale mais que a categoria: há quem tenha aluguel e garagem na mesma.
  const mesmoNome = descricao === '' ? [] : ativas.filter(o => semAcento(o.descricao) === descricao);
  const contas = mesmoNome.length ? mesmoNome
    : ativas.filter(o => UMA_POR_CATEGORIA.includes(novo.categoria) && o.categoria === novo.categoria);
  const doLancamento = o => lancamentos.find(l => l.ocorrencia_id === o.id);

  const vaga = contas.find(o => !doLancamento(o));
  if (vaga) return { tipo: 'preencher', item: vaga };
  if (contas.length) return { tipo: 'ja_entrou', item: doLancamento(contas[0]) };

  // Um dia sem hora seria lido como meia-noite em UTC, que em Brasília ainda é a véspera.
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(novo.data) ? novo.data : diaDeBrasilia(novo.data);
  const igual = lancamentos.find(l =>
    l.categoria === novo.categoria && l.valor_centavos === novo.valor && diaDoLancamento(l) === dia);
  return igual ? { tipo: 'igual', item: igual } : null;
}

// ─── Textos: dinheiro, datas e nomes ────────────────────────────────────────
// Daqui para baixo ficam as regras e as frases das telas da Casa. O valor chega em centavos, e "hoje", como argumento.
const EM_REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const reais = centavos => `${centavos < 0 ? '−' : ''}${EM_REAIS.format(Math.abs(centavos) / 100)}`;
// "Faltam R$ 920,00", mas "Falta R$ 1,00": o verbo acompanha os reais inteiros.
const plural = (centavos, um, varios) => (Math.abs(centavos) < 200 ? um : varios);
const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const semanaDe = dia => SEMANA[new Date(numeroDoDia(dia) * DIA_MS).getUTCDay()];
const doMesDe = dia => MESES[partes(dia)[1] - 1].toLowerCase();
const numeral = dia => (partes(dia)[2] === 1 ? '1º' : String(partes(dia)[2]));
const nomeMinusculo = mes => nomeDoMes(mes).toLowerCase();

export const diaPorExtenso = dia => `${numeral(dia)} de ${doMesDe(dia)}`;
export const diaComSemana = dia => `${semanaDe(dia)}, ${diaPorExtenso(dia)}`;

export function periodoDoMes({ inicio, fim }) {
  return inicio.slice(0, 7) === fim.slice(0, 7) ? `${partes(inicio)[2]} a ${partes(fim)[2]} de ${doMesDe(fim)}`
    : `${diaPorExtenso(inicio)} a ${diaPorExtenso(fim)}`;
}

// Como cada pessoa aparece nos textos: o primeiro nome, sem artigo, porque o app não sabe o gênero de ninguém. Com o
// mesmo primeiro nome, os dois vão com o último também.
const MAIOR_NOME = 20;
const cortado = nome => ([...nome].length > MAIOR_NOME ? `${[...nome].slice(0, MAIOR_NOME - 1).join('')}…` : nome);
const palavras = nome => String(nome ?? '').trim().split(/\s+/).filter(Boolean);

export function nomesDaCasa(nomes) {
  const primeiros = nomes.map(n => palavras(n)[0] ?? '');
  const iguais = primeiros.length === 2 && primeiros[0] !== '' && semAcento(primeiros[0]) === semAcento(primeiros[1]);
  return nomes.map((n, i) => {
    const p = palavras(n);
    if (!p.length) return 'a outra pessoa';
    return cortado(iguais && p.length > 1 ? `${p[0]} ${p.at(-1)}` : primeiros[i]);
  });
}

// Nunca iguais: é o que separa as duas pessoas onde só cabe a inicial.
export function iniciaisDaCasa(nomes) {
  const letras = (nome, n) => maiuscula([...(palavras(nome)[0] ?? '?')].slice(0, n).join(''));
  const doisNomes = nome => palavras(nome).length > 1 ? maiuscula([...palavras(nome)[0]][0]) + maiuscula([...palavras(nome).at(-1)][0]) : letras(nome, 2);
  for (const forma of [n => letras(n, 1), n => letras(n, 2)]) {
    const feitas = nomes.map(forma);
    if (new Set(feitas.map(semAcento)).size === nomes.length) return feitas;
  }
  const feitas = nomes.map(doisNomes);
  if (new Set(feitas.map(semAcento)).size === nomes.length) return feitas;
  // A primeira letra que muda, no nome inteiro ("Ana Silva" e "Ana Souza": Ai e Ao). Se um acaba antes, só a inicial.
  const inteiros = nomes.map(n => [...palavras(n).join('').normalize('NFC')]);
  const onde = inteiros[0].findIndex((l, i) => semAcento(l) !== semAcento(inteiros[1][i]));
  const lugar = onde < 0 ? inteiros[0].length : onde;
  if (inteiros.every(l => l.length === lugar)) return nomes.map((n, i) => `${letras(n, 1)}${i + 1}`);
  return nomes.map((n, i) => letras(n, 1) + (inteiros[i][lugar] ?? ''));
}

// ─── Criar a Casa e ajustes ─────────────────────────────────────────────────
export const validadeDoConvite = venceEm => `O link vale até ${diaComSemana(diaDeBrasilia(venceEm))}.`;

// Com as contas usando a meta inteira, ou mais, não há cota por dia: a frase que fica no lugar dela. `null` com cota ou sem meta.
// `passou`: o mês já terminou.
export function textoSemCota({ livre, cota, contas }, passou = false) {
  if (livre == null || cota > 0 || !contas) return null;
  return `Sem cota por dia: as contas ${livre < 0 ? `${passou ? 'passaram' : 'passam'} da meta` : `${passou ? 'usaram' : 'usam'} ${livre ? 'quase toda a meta' : 'a meta inteira'}`}.`;
}

// Quanto a meta dá por dia, ao criar a Casa e nos ajustes. A cota é a de `contaDaCasa`, com um mês ainda sem gastos.
// `contas`: o que elas somam agora, como em `contaDaCasa`.
export function previaDaMeta({ meta, contas = 0, mes }) {
  if (!(meta > 0)) return null;
  const { livre, cota, dias } = contaDaCasa({ mes: { ...mes, meta_centavos: meta }, lancamentos: [], hoje: mes.inicio,
    ocorrencias: contas ? [{ id: 'contas', previsto_centavos: contas }] : [] });
  if (!contas) return { rotulo: 'Dá por dia, antes das contas', valor: cota, conta: `${reais(meta)} em ${dias} dias` };
  const conta = `${reais(meta)} menos ${reais(contas)} de contas`, semCota = textoSemCota({ livre, cota, contas });
  if (livre < 0) return { rotulo: 'As contas passam da meta em', valor: -livre, conta };
  if (semCota) return { rotulo: 'Sobra da meta, depois das contas', valor: livre, conta: `${conta}. ${semCota}` };
  return { rotulo: 'Dá por dia, para as compras', valor: cota, conta: `${conta}, em ${dias} dias` };
}

// A prévia com as contas que o mês tem agora. `null` sem meta. Quem pagou não importa aqui, nem se já saiu da Casa.
export function previaComAsContas({ meta, mes, hoje, retrato: { ocorrencias, lancamentos } }) {
  const { contas } = contaDaCasa({ mes: { ...mes, pessoa_1: 'casa', pessoa_2: null }, hoje, ocorrencias, lancamentos: lancamentos.map(l => ({ ...l, pago_por: 'casa' })) });
  return previaDaMeta({ meta, contas, mes });
}

// Ao trocar o dia de início, o que muda, antes de salvar. O mês de agora continua como está.
export function previaDoProximoMes(fimAtual, diaInicio) {
  const { inicio, fim } = proximoMes(fimAtual, diaInicio);
  const de = inicio.slice(0, 7) === fim.slice(0, 7) ? numeral(inicio) : diaPorExtenso(inicio);
  return `O próximo mês vai de ${de} a ${diaPorExtenso(fim)}.`;
}

// ─── Quem é quem no mês ─────────────────────────────────────────────────────
const membrosAtuais = membros => membros.filter(m => !m.saiu_em).sort((a, b) => a.posicao - b.posicao);

// Aberto, o mês é dos membros de agora; fechado ou pago, de quem estava no fechamento. Vai junto do mês em `contaDaCasa`:
// `{ ...mes, ...pessoasDoMes(mes, membros) }`.
export function pessoasDoMes(mes, membros) {
  if (mes.estado !== 'aberto') return { pessoa_1: mes.pessoa_1, pessoa_2: mes.pessoa_2 };
  const na = posicao => membrosAtuais(membros).find(m => m.posicao === posicao)?.pessoa ?? null;
  return { pessoa_1: na(1), pessoa_2: na(2) };
}

// `acertoDoMes` com as linhas do banco. `mes` já com as pessoas dele.
export function acertoDaCasa({ mes, pago1, pago2, transferencias = [] }) {
  const doMes = transferencias.filter(t => t.mes_id === mes.id).map(t => {
    if (t.de !== mes.pessoa_1 && t.de !== mes.pessoa_2) throw new Error('acertoDaCasa: a transferência não é de nenhuma das pessoas do mês');
    return { de: t.de === mes.pessoa_1 ? 1 : 2, valor: t.valor_centavos };
  });
  return acertoDoMes({ pago1, pago2, transferencias: doMes, semAcerto: mes.escolha === 'sem_acerto' });
}

// A pessoa que entrou por último, se o mês terminou antes do dia em que ela entrou. O banco faz a mesma conta ao fechar.
function entrouDepoisDe(mes, membros) {
  const ultima = membrosAtuais(membros).reduce((a, b) => (a && Date.parse(a.entrou_em) >= Date.parse(b.entrou_em) ? a : b), null);
  return ultima && mes.fim < diaDeBrasilia(ultima.entrou_em) ? ultima : null;
}

const nomeDe = (pessoa, membros) => nomesDaCasa(membros.map(m => m.nome))[membros.findIndex(m => m.pessoa === pessoa)] ?? 'a outra pessoa';
// "você" ou o nome. `eu` é o id de quem está olhando.
const quem = (pessoa, { membros, eu }) => (pessoa === eu ? 'você' : nomeDe(pessoa, membros));

// ─── Hoje na Casa ───────────────────────────────────────────────────────────
// Os mesmos limites de `getStatusDiario`, no Hoje do app. Recebe o que `contaDaCasa` devolve.
// Sem cota (as contas usam a meta inteira, ou mais) não há etiqueta: a frase explica, e um valor positivo nunca diz "Passou".
export function estadoDoDiaDaCasa({ hojeDa, cota }) {
  if (hojeDa == null || cota <= 0) return null;
  if (hojeDa < 0) return 'Passou';
  const parte = hojeDa / cota;
  return parte < 0.25 ? 'Apertado' : parte < 1.5 ? 'No plano' : 'Com folga';
}

// O alto da folha. `margem` é a da faixa amarela, ou `null` sem ela. Fora do mês não há "hoje": devolve `null`.
export function textosDeHoje({ conta, mes, hoje, sozinho = false }) {
  if (hoje < mes.inicio || hoje > mes.fim) return null;
  const { hojeDa, cota, livre, dia, dias, contados = dia } = conta;
  const comum = { etiqueta: estadoDoDiaDaCasa(conta), dia: `Dia ${dia} de ${dias}`, margem: null };
  if (hojeDa == null) {
    return { ...comum, rotulo: 'Total até hoje', valor: conta.total, frase: 'Com uma meta, aparece aqui quanto ainda dá hoje.', acao: 'Definir meta' };
  }
  const ultimo = hoje === mes.fim;
  let frase;
  if (livre < 0) frase = `As contas do mês já passam da meta em ${reais(-livre)}.`;
  else if (cota <= 0) frase = `As contas do mês já usam ${livre ? 'quase toda a meta' : 'a meta inteira'}.`;
  else if (hojeDa < 0 && ultimo) frase = `Amanhã começa ${proximoNome(mes)}, com a cota nova.`;
  else if (hojeDa < 0) {
    const amanha = hojeDa + jaEntrou(livre, contados + 1, dias) - jaEntrou(livre, contados, dias);
    frase = `Amanhã entra a cota de ${reais(cota)}, e ${amanha > 0 ? `volta a dar ${reais(amanha)}`
      : amanha === 0 ? 'a diferença zera' : `a diferença ${amanha > hojeDa ? 'cai para' : amanha === hojeDa ? 'continua em' : 'sobe para'} ${reais(-amanha)}`}.`;
  } else if (ultimo) frase = `Último dia de ${nomeMinusculo(mes)}.`;
  else frase = conta.contas ? 'Para as compras da casa. As contas do mês já estão separadas.' : 'Só para as compras da casa.';
  return {
    ...comum, frase, valor: Math.abs(hojeDa),
    rotulo: hojeDa < 0 ? 'Até hoje, a casa passou' : sozinho ? 'Hoje ainda dá' : 'Hoje ainda dá, para vocês',
    margem: livre >= 0 && hojeDa >= 0 && conta.margem > 0 && conta.comprasHoje <= cota ? conta.margem : null,
  };
}

// O nome do mês que começa amanhã. Só o começo é certo (o dia de início pode ter mudado), e o nome sai dele.
function proximoNome({ fim }) {
  const inicio = somarDias(fim, 1);
  return nomeMinusculo({ inicio, fim: somarDias(inicio, 28) });
}

// ─── Acerto: a frase ────────────────────────────────────────────────────────
const MOMENTOS = { aberto: 'Se fechasse hoje, ', conferir: 'Se fechar agora, ', dividindo: 'Dividindo ao meio, ', fechado: '', pago: '' };

// `falta` e `transferido` como `acertoDoMes` os devolve (positivo: a pessoa 1 para a 2). `eu` é 1 ou 2, e `outro`, o nome
// da outra pessoa, ou `null` enquanto não há. `valor` vem sem sinal, e `null` quando não há o que mostrar.
export function fraseDoAcerto({ falta, transferido = 0, eu, outro, momento, semAcerto = false }) {
  if (!outro) return { antes: 'O acerto aparece aqui', valor: null, depois: 'Quando a outra pessoa entrar na Casa.' };
  if (semAcerto) return { antes: 'Encerrado sem acerto', valor: null, depois: 'Cada um ficou com o que pagou.' };
  const quites = maiuscula(`${MOMENTOS[momento]}vocês estão quites`);
  const saldo = falta || (momento === 'pago' ? transferido : 0);
  if (!saldo) return { antes: quites, valor: null, depois: '' };
  const passo = (saldo > 0) === (eu === 1);
  const sujeito = passo ? 'você' : outro;
  const depois = passo ? `para ${outro}` : 'para você';
  const valor = Math.abs(saldo);
  if (!falta) return { antes: `${quites}. ${maiuscula(sujeito)} passou`, valor, depois };
  // Já passou uma parte, no mesmo sentido do que falta.
  const parte = transferido !== 0 && (transferido > 0) === (falta > 0);
  if (parte && momento === 'fechado') return { antes: `Ainda falta ${sujeito} passar`, valor, depois };
  return { antes: maiuscula(`${MOMENTOS[momento]}${sujeito} passa${parte ? ' mais' : ''}`), valor, depois };
}

// ─── Meta ───────────────────────────────────────────────────────────────────
// O pedaço de cada pessoa no arco, de 0 a 1. Acima da meta, o arco inteiro é o total. Sem meta não há arco.
export function arcoDaMeta({ pago1, pago2, meta }) {
  if (!(meta > 0)) return [];
  const inteiro = Math.max(meta, pago1 + pago2);
  const meio = pago1 / inteiro;
  return [{ pessoa: 1, de: 0, ate: meio }, { pessoa: 2, de: meio, ate: (pago1 + pago2) / inteiro }];
}

export function textosDaMeta({ total, meta, sozinho = false }) {
  if (!(meta > 0)) return null;
  const acima = total - meta;
  const resumo = acima === 0 ? 'igual à meta' : `${reais(Math.abs(acima))} ${acima > 0 ? 'acima' : 'abaixo'} da meta`;
  if (acima <= 0) return { linha: `de ${reais(meta)} de meta`, resumo, aviso: null };
  return { linha: `a meta é ${reais(meta)}`, resumo, aviso: { titulo: resumo, texto: sozinho ? '' : 'A meta é de vocês dois. O acerto não muda.' } };
}

// O cartão do mês que já terminou e ninguém fechou. Com uma pessoa só não há o que fechar.
export function avisoDoMesTerminado({ mes, hoje, membros, eu }) {
  if (mes.estado !== 'aberto' || hoje <= mes.fim || membrosAtuais(membros).length < 2) return null;
  const nome = nomeDoMes(mes), acao = `Conferir ${nomeMinusculo(mes)}`;
  if (mes.reaberto_em) return { titulo: `${nome} foi reaberto`, texto: 'Falta conferir e fechar de novo', acao };
  const nova = entrouDepoisDe(mes, membros);
  return { titulo: nova ? `${nome} terminou antes de ${quem(nova.pessoa, { membros, eu })} entrar` : `${nome} terminou`, texto: 'Falta conferir e fechar', acao };
}

// ─── Lançar ─────────────────────────────────────────────────────────────────
// As outras categorias, inclusive as que o app não conhece, sugerem Meu: na dúvida, ninguém mais vê o gasto.
const COSTUMAM_SER_DA_CASA = ['mercado', 'aluguel', 'luz', 'agua', 'internet', 'faxina', 'manutencao', 'moradia', 'pets'];
const ehArea = a => a === 'casa' || a === 'meu';

// `aprendidas`: `{ categoria: 'casa' | 'meu' }`, o que a pessoa escolheu da última vez.
export function areaSugerida(categoria, aprendidas) {
  const escolhida = aprendidas && Object.hasOwn(aprendidas, categoria) ? aprendidas[categoria] : null;
  return ehArea(escolhida) ? escolhida : COSTUMAM_SER_DA_CASA.includes(categoria) ? 'casa' : 'meu';
}

// `tocada`: a pessoa escolheu a área, ou o formulário já abriu numa. Trocar a categoria não desfaz a escolha.
export function areaDoFormulario({ categoria, aprendidas, tocada, area, comCasa, entrada = false }) {
  if (!comCasa || entrada) return 'meu';
  return tocada && ehArea(area) ? area : areaSugerida(categoria, aprendidas);
}

const FEMININAS = ['alimentacao', 'moradia', 'saude', 'educacao', 'luz', 'agua', 'internet', 'faxina', 'manutencao', 'assinaturas'];
const NO_PLURAL = ['assinaturas', 'pets'];

export function textoDaSugestao({ categoria, rotulo, area }) {
  if (categoria === 'outros') return null;
  const varias = NO_PLURAL.includes(categoria);
  const dona = area === 'casa' ? 'da Casa' : `${FEMININAS.includes(categoria) ? 'sua' : 'seu'}${varias ? 's' : ''}`;
  return `${rotulo} ${varias ? 'costumam' : 'costuma'} ser ${dona}`;
}

export function textoDaArea({ area, outro, outroDia = false }) {
  if (area === 'casa') return `${outro ? `${maiuscula(outro)} também vê` : 'Por enquanto, só você vê'}. Não sai da sua cota.`;
  return `Só você vê.${outroDia ? '' : ' Sai da sua cota de hoje.'}`;
}

// "Os dois" pagaram: dois lançamentos que somam o valor. O centavo ímpar é de quem lança.
export const metades = valor => (valor >= 2 ? { meu: Math.ceil(valor / 2), outro: Math.floor(valor / 2) } : null);
export function textoDasMetades(valor) {
  const m = metades(valor);
  return m && (m.meu === m.outro ? `${reais(m.meu)} cada um` : `${reais(m.meu)} e ${reais(m.outro)}`);
}

// ─── Contas do mês ──────────────────────────────────────────────────────────
// As listas são as de um mês só, em ordem de dia. A de valor variável pede o valor a partir do dia dela; a de valor fixo
// entra sozinha, e fica em `proximas` até o banco lançar. Em `entraram`, cada uma traz o `lancamento`.
export function contasDoMes({ ocorrencias, lancamentos, hoje }) {
  const doItem = new Map(lancamentos.filter(l => l.ocorrencia_id).map(l => [l.ocorrencia_id, l]));
  const ativas = ocorrencias.filter(o => !o.dispensada).sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  const faltam = ativas.filter(o => !doItem.has(o.id));
  const pede = o => o.variavel && o.dia <= hoje;
  return {
    faltaPreencher: faltam.filter(pede),
    proximas: faltam.filter(o => !pede(o)),
    entraram: ativas.filter(o => doItem.has(o.id)).map(o => ({ ...o, lancamento: doItem.get(o.id) })),
    aEntrar: somar(faltam, o => o.previsto_centavos),
  };
}

// O cartão "Todo mês": as contas sem parcela, primeiro o que pede a pessoa, depois o que vem, depois o que já entrou (a mais nova antes).
// `total` é o do mês inteiro: o que entrou pelo valor que veio, o resto pelo previsto.
export function todoMes({ faltaPreencher, proximas, entraram }) {
  const de = (lista, falta) => lista.filter(o => !o.parcela).map(o => ({ ...o, falta }));
  const linhas = [...de(faltaPreencher, true), ...de(proximas, false), ...de(entraram, false).reverse()];
  return { linhas, total: somar(linhas, o => o.lancamento?.valor_centavos ?? o.previsto_centavos) };
}

// O cartão "Parceladas": cada compra que ainda tem parcela em `mes` ou depois dele. `ocorrencias` e `lancamentos` são os do retrato inteiro:
// uma parcela de outro mês que já entrou não falta mais. `feitas`: quantas vieram antes da de agora; `parcela` é nula quando o mês não tem nenhuma.
export function parceladasDoMes({ contas, ocorrencias, lancamentos, mes }) {
  const doItem = new Map(lancamentos.filter(l => l.ocorrencia_id).map(l => [l.ocorrencia_id, l]));
  const [ano, m] = partes(mes.inicio);
  const noMes = dia => `${doMesDe(dia)}${partes(dia)[0] === ano ? '' : ` de ${partes(dia)[0]}`}`;
  const lista = contas.filter(c => c.parcelas).flatMap(conta => {
    const dela = new Map(ocorrencias.filter(o => o.conta_id === conta.id).map(o => [o.competencia, o]));
    const adiante = ocorrenciasNoPeriodo(conta, { inicio: mes.inicio, fim: montar(ano, m + conta.parcelas + 13, 0) }).filter(p => !dela.get(p.competencia)?.dispensada);
    const atual = [...dela.values()].find(o => o.mes_id === mes.id && !o.dispensada);
    if (!atual && !adiante.length) return [];
    const veio = atual && doItem.get(atual.id), proxima = adiante[0], ultima = adiante.at(-1)?.dia ?? atual.dia;
    const faltam = adiante.filter(p => !doItem.has(dela.get(p.competencia)?.id));
    const feitas = (atual ?? proxima).parcela - 1, n = conta.parcelas;
    return [{
      id: atual?.id ?? conta.id, conta: conta.id, dia: atual?.dia ?? proxima.dia, categoria: (atual ?? conta).categoria, nome: (atual ?? conta).descricao, quem: veio?.pago_por ?? (atual ?? conta).quem_paga,
      feitas, parcela: atual?.parcela ?? null, parcelas: n, entrou: Boolean(veio),
      valor: veio?.valor_centavos ?? atual?.previsto_centavos ?? proxima.valor, falta: somar(faltam, p => dela.get(p.competencia)?.previsto_centavos ?? p.valor),
      quando: !atual ? `${proxima.parcela === conta.parcela_inicial ? 'Começa' : 'Continua'} em ${noMes(proxima.dia)}` : ultima <= atual.dia ? 'Última parcela' : `Termina em ${noMes(ultima)}`,
      texto: atual ? `Parcela ${atual.parcela} de ${n}` : feitas ? `Faltam ${n - feitas} de ${n}` : `${n} parcelas`,
    }];
  }).sort((a, b) => (a.parcela === null) - (b.parcela === null) || (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  return { lista, total: somar(lista.filter(p => p.parcela !== null), p => p.valor) };
}

// Uma lista com limite nunca esconde uma linha só: o botão que a mostraria ocuparia o lugar dela.
export const aVistaDe = (quantas, limite) => (quantas <= limite + 1 ? quantas : limite);

// A segunda linha de cada conta. `parcelas` é o total delas, que fica na conta e não na ocorrência.
export function linhaDaConta(o, { hoje, parcelas }) {
  const d = partes(o.dia)[2];
  const quando = o.dia === hoje ? 'Hoje' : o.dia < hoje ? `Dia ${d}` : o.dia === somarDias(hoje, 1) ? 'Amanhã'
    : o.dia.slice(0, 7) === hoje.slice(0, 7) ? `${maiuscula(semanaDe(o.dia))}, dia ${d}` : maiuscula(diaComSemana(o.dia));
  const parcela = o.parcela ? `, parcela ${o.parcela}${parcelas ? ` de ${parcelas}` : ''}` : '';
  return `${quando}${parcela}${o.variavel && !o.lancamento ? `, previsto ${reais(o.previsto_centavos)}` : ''}`;
}

// ─── Compra parcelada ───────────────────────────────────────────────────────
const TETO_DO_VALOR = 99999999; // o do banco, por lançamento

// Antes de salvar: `inicial` é a parcela que cai em `primeiraCompetencia` (AAAA-MM). `lista` traz todas, e as de `antes`
// ficam com quem pagou. `null` quando o banco recusaria: menos de um centavo por parcela, valor alto demais.
export function resumoDaParcela({ total, parcelas, inicial = 1, primeiraCompetencia, dia }) {
  if (!Number.isInteger(parcelas) || parcelas < 2 || parcelas > 120 || !(inicial >= 1 && inicial <= parcelas)) return null;
  if (!Number.isInteger(total) || total < parcelas || valorDaParcela(total, parcelas, 1) > TETO_DO_VALOR) return null;
  const [ano, mes] = partes(primeiraCompetencia);
  const primeiro = montar(ano, mes - inicial + 1, 1);
  const lista = ocorrenciasNoPeriodo(
    { primeira_competencia: primeiro.slice(0, 7), dia, parcelas, parcela_inicial: 1, total_centavos: total },
    { inicio: primeiro, fim: montar(ano, mes - inicial + parcelas + 1, 0) },
  ).map(p => ({ ...p, antes: p.parcela < inicial }));
  const daCasa = lista.filter(p => !p.antes);
  const ultima = daCasa.at(-1).dia;
  return {
    valor: valorDaParcela(total, parcelas, 2), primeira: valorDaParcela(total, parcelas, 1),
    de: doMesDe(daCasa[0].dia), ate: `${doMesDe(ultima)}${partes(ultima)[0] === ano ? '' : ` de ${partes(ultima)[0]}`}`,
    quantas: daCasa.length, soma: somar(daCasa, p => p.valor), lista,
  };
}

export function textosDaParcela(compra) {
  const r = resumoDaParcela(compra);
  if (!r) return null;
  const { parcelas, inicial = 1, casaDesde } = compra;
  // `casaDesde`: o começo do primeiro mês da Casa. Parcela de depois dele não é "de antes da Casa": é de um mês que já passou.
  const deQuando = r.lista.some(p => p.antes && casaDesde && p.dia >= casaDesde) ? 'de meses anteriores' : 'de antes da Casa';
  const antes = inicial === 1 ? null : inicial === 2 ? `A 1ª é ${deQuando} e fica com quem pagou.`
    : `${inicial === 3 ? 'A 1ª e a 2ª' : `As ${inicial - 1} primeiras`} são ${deQuando} e ficam com quem pagou.`;
  return {
    titulo: r.primeira === r.valor ? `${parcelas} parcelas de ${reais(r.valor)}` : `1ª de ${reais(r.primeira)} e ${parcelas - 1} de ${reais(r.valor)}`,
    entram: r.quantas === 1 ? `Entra 1 na Casa, em ${r.ate}: ${reais(r.soma)}.` : `Entram ${r.quantas} na Casa, de ${r.de} a ${r.ate}: ${reais(r.soma)}.`,
    antes,
  };
}

// ─── Preencher e mudar uma conta ────────────────────────────────────────────
// "Luz" vira "luz" no meio da frase. O resto, que pode ser um nome próprio ou uma sigla, continua como a pessoa escreveu.
const noMeio = t => (UMA_POR_CATEGORIA.includes(semAcento(t)) ? t.toLowerCase() : t);

// `hojeDa` e `novo`: quanto ainda dá hoje, antes e depois de confirmar, os dois de `contaDaCasa`. `null` sem meta e quando o mês não é o de agora.
// `resta`: depois dela não há cota por dia, o `novo` é o que resta no mês inteiro, e a frase diz isso.
export function textosDoPreencher({ valor, previsto, hojeDa, novo = null, resta = false, descricao, mes }) {
  const pergunta = `Quanto veio de ${noMeio(descricao)} em ${mes.toLowerCase()}?`;
  if (!valor) return { pergunta, diferenca: null, depois: null };
  const d = valor - previsto, igual = novo === hojeDa;
  return {
    pergunta,
    diferenca: d === 0 ? 'igual ao previsto' : `${reais(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'} que o previsto`,
    depois: novo === null ? null : novo < 0 ? `Ao confirmar, a casa passa em ${reais(-novo)}.`
      : resta ? `Ao confirmar, o resto de ${mes.toLowerCase()} ${igual ? 'continua' : 'fica'} com ${reais(novo)}.`
      : `Ao confirmar, hoje ${igual ? 'continua dando' : 'passa a dar'} ${reais(novo)}.`,
  };
}

// `mes` é o mês da vez que se muda; `fechado`, um mês anterior já fechado, se houver.
export function textosDaMudanca({ de, para, mes, parcelada = false, fechado = null }) {
  return {
    titulo: `De ${reais(de)} para ${reais(para)}`,
    soEste: parcelada ? `As outras parcelas continuam em ${reais(de)}.` : `Em ${proximoNome(mes)} volta para ${reais(de)}.`,
    proximos: parcelada ? `As próximas parcelas passam a ser de ${reais(para)}.` : `Passa a ser ${reais(para)} todo mês.`,
    fechado: fechado && `${nomeDoMes(fechado)} já está fechado e não muda.`,
  };
}

// O que mostrar com o achado de `possivelRepetido`, no primeiro toque em "Lançar na Casa". `principal` não grava nada novo.
export function avisoDeRepetido(achado, mes) {
  if (!achado) return null;
  const conta = `${achado.item.descricao || 'Essa conta'} de ${nomeMinusculo(mes)}`;
  if (achado.tipo === 'preencher') {
    return { titulo: `${conta} já está na lista`, texto: 'Preencher essa conta evita contar duas vezes.', principal: 'Preencher essa conta', outra: 'Lançar à parte' };
  }
  return {
    titulo: 'Este gasto já está na Casa?', principal: 'Não lançar de novo', outra: 'Lançar mesmo assim',
    texto: achado.tipo === 'ja_entrou' ? `${conta} já entrou. Se for outra conta, pode lançar.`
      : 'Mesmo valor, mesma categoria e mesmo dia. Se forem duas compras, pode lançar.',
  };
}

// ─── Conferir e fechar ──────────────────────────────────────────────────────
// Sem o nome, "por" e "de" se juntam ao artigo.
const contrair = t => t.replaceAll('por a outra pessoa', 'pela outra pessoa').replaceAll('de a outra pessoa', 'da outra pessoa');
const emLista = nomes => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0]);

// A conta do acerto na visão de quem olha (`eu`: 1 ou 2), com o que `acertoDoMes` devolve. O valor vem com sinal, e as
// linhas de cima somam a última. Quem passa começa pela metade; quem recebe, pelo que já pagou. Sem acerto não há conta.
export function linhasDoAcerto({ acerto, eu, outro = 'a outra pessoa', semAcerto = false }) {
  if (semAcerto) return [];
  const sinal = eu === 1 ? 1 : -1;
  const parte = eu === 1 ? acerto.parte1 : acerto.parte2;
  const pago = parte - sinal * acerto.acerto;
  const falta = sinal * acerto.falta, passei = sinal * acerto.transferido;
  const passa = falta > 0 || (falta === 0 && sinal * acerto.acerto >= 0);
  const lado = passa ? 1 : -1;
  const daParte = { rotulo: acerto.parte1 === acerto.parte2 ? 'Metade de cada um' : 'Sua parte', valor: lado * parte + 0 };
  const doPago = { rotulo: 'Você já pagou', valor: -lado * pago + 0 };
  return [
    ...(passa ? [daParte, doPago] : [doPago, daParte]),
    ...(passei ? [{ rotulo: `${passei > 0 ? 'Você' : maiuscula(outro)} já passou`, valor: -lado * passei }] : []),
    { rotulo: `Falta ${falta ? 'você ' : ''}${passa ? 'passar' : 'receber'}`, valor: lado * falta + 0 },
  ];
}

// As mesmas condições do banco, na mesma ordem, para explicar antes do toque. `pede: 'escolha'`: o mês terminou antes de
// a segunda pessoa entrar. `lancamentos` diz quais contas já entraram e o que ainda espera envio.
export function podeFechar({ mes, hoje, membros, ocorrencias, lancamentos = [] }) {
  const nao = motivo => ({ pode: false, motivo, pede: null });
  const doMes = item => item.mes_id == null || item.mes_id === mes.id;
  if (mes.estado !== 'aberto') return nao(`${nomeDoMes(mes)} já foi fechado.`);
  if (hoje <= mes.fim) return nao(`Dá para fechar a partir de ${diaPorExtenso(somarDias(mes.fim, 1))}.`);
  if (membrosAtuais(membros).length < 2) return nao('Dá para fechar quando a outra pessoa entrar na Casa.');
  const { faltaPreencher, proximas } = contasDoMes({ ocorrencias: ocorrencias.filter(doMes), lancamentos, hoje });
  const faltam = [...faltaPreencher, ...proximas].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  if (faltam.length) return nao(`Falta preencher: ${emLista(faltam.map(o => o.descricao))}.`);
  const esperando = lancamentos.filter(l => l.aguardando && doMes(l)).length;
  if (esperando) return nao(esperando === 1 ? '1 lançamento ainda espera envio.' : `${esperando} lançamentos ainda esperam envio.`);
  return { pode: true, motivo: null, pede: entrouDepoisDe(mes, membros) ? 'escolha' : null };
}

// "Como fechar março?". `mes` já com as pessoas dele, e `eu`, o id de quem olha. `sem_acerto` só existe sem transferências.
export function escolhasDoFechamento({ mes, pago1, pago2, transferencias = [], membros, eu }) {
  const { falta, transferido } = acertoDaCasa({ mes: { ...mes, escolha: null }, pago1, pago2, transferencias });
  const nova = entrouDepoisDe(mes, membros);
  const outra = membrosAtuais(membros).find(m => m.pessoa !== eu);
  const outro = nomeDe(outra?.pessoa, membros);
  const minha = eu === mes.pessoa_1 ? 1 : 2;
  const [meu, dela] = minha === 1 ? [pago1, pago2] : [pago2, pago1];
  const pagaram = [meu > 0 && `você pagou ${reais(meu)}`, dela > 0 && `${outro} pagou ${reais(dela)}`].filter(Boolean);
  const { antes, valor, depois } = fraseDoAcerto({ falta, eu: minha, outro, momento: 'fechado' });
  const dividir = valor === null ? (transferido ? 'Vocês já estão quites.' : 'Ninguém passa nada.') : `${antes} ${reais(valor)} ${depois}.`;
  return {
    texto: [nova && `${nomeDoMes(mes)} terminou antes de ${quem(nova.pessoa, { membros, eu })} entrar.`,
      pagaram.length ? `${maiuscula(pagaram.join(', e '))}.` : 'Nenhum gasto registrado.'].filter(Boolean).join(' '),
    opcoes: [{ id: 'dividir', titulo: 'Dividir ao meio', texto: dividir },
      ...(transferencias.some(t => t.mes_id === mes.id) ? []
        : [{ id: 'sem_acerto', titulo: 'Encerrar sem acerto', texto: 'Cada um fica com o que pagou. Ninguém passa nada.' }])],
  };
}

// O que mudou desde que o mês foi fechado, ou `null` se ele nunca foi reaberto. `mes` já com as pessoas dele. O item que
// saiu (apagado, ou que virou Meu) não vem com nome: só `saiu`, quando nada mais explica a diferença.
export function oQueMudou({ mes, lancamentos }) {
  if (!mes.mudou_desde) return null;
  const desde = Date.parse(mes.mudou_desde);
  const depois = quando => Date.parse(quando) > desde;
  const doMes = lancamentos.filter(l => l.mes_id == null || l.mes_id === mes.id);
  const entraram = doMes.filter(l => l.aguardando || depois(l.criado_em));
  const alterados = doMes.filter(l => !entraram.includes(l) && depois(l.alterado_em));
  const { pago1, pago2 } = contaDaCasa({ mes, ocorrencias: [], lancamentos: doMes, hoje: mes.fim });
  const antes = { pago1: mes.antes_1_centavos, pago2: mes.antes_2_centavos };
  const semNome = pago1 + pago2 - antes.pago1 - antes.pago2 - somar(entraram, valorDe);
  return { entraram, alterados, saiu: !alterados.length && semNome < 0, antes, agora: { pago1, pago2 } };
}

const emQueDia = instante => `em ${diaPorExtenso(diaDeBrasilia(instante))}`;

// As duas linhas do alto do mês: o período e o que houve por último.
export function cabecalhoDoMes({ mes, hoje, membros, eu }) {
  const por = pessoa => `por ${quem(pessoa, { membros, eu })}`;
  const nova = entrouDepoisDe(mes, membros);
  let linha;
  if (mes.estado === 'pago' && mes.pago_por) linha = `Marcado ${por(mes.pago_por)} ${emQueDia(mes.pago_em)}`;
  else if (mes.estado !== 'aberto') {
    const como = { sem_acerto: 'Encerrado sem acerto', dividir: 'Dividido ao meio' }[mes.escolha] ?? 'Fechado';
    linha = `${como} ${por(mes.fechado_por)} ${emQueDia(mes.fechado_em)}`;
  } else if (hoje <= mes.fim) {
    linha = `Dia ${Math.max(1, numeroDoDia(hoje) - numeroDoDia(mes.inicio) + 1)} de ${numeroDoDia(mes.fim) - numeroDoDia(mes.inicio) + 1}`;
  } else if (mes.reaberto_em) linha = `Reaberto ${por(mes.reaberto_por)} ${emQueDia(mes.reaberto_em)}`;
  else if (nova) linha = `Terminou antes de ${quem(nova.pessoa, { membros, eu })} entrar`;
  else linha = hoje === somarDias(mes.fim, 1) ? 'Terminou ontem' : `Terminou em ${diaPorExtenso(mes.fim)}`;
  return { periodo: periodoDoMes(mes), linha: contrair(linha) };
}

// A frase acima do botão. `transferido` é o de `acertoDoMes`.
export function peDoFechamento({ mes, hoje, membros, eu, lancamentos = [], transferido = 0 }) {
  const nome = nomeMinusculo(mes);
  const passou = mes.pagar_ate && hoje > mes.pagar_ate ? `O dia ${partes(mes.pagar_ate)[2]} já passou: combinem quando.` : null;
  if (mes.estado === 'pago') return `Nada mais a passar em ${nome}.`;
  if (mes.estado === 'fechado') return passou ?? `Combinado para ${diaComSemana(mes.pagar_ate)}.`;
  if (transferido) return ['O que já foi passado continua valendo.', passou].filter(Boolean).join(' ');
  const outra = membrosAtuais(membros).find(m => m.pessoa !== eu)?.pessoa;
  // Quem lançou, e não quem pagou: a dúvida é se a outra pessoa já pôs tudo. As contas que entram sozinhas não contam.
  const dias = lancamentos.filter(l => (l.mes_id == null || l.mes_id === mes.id) && l.criado_por === outra && l.origem !== 'conta_fixa').map(diaDoLancamento).sort();
  const ultimo = dias.length ? `O último lançamento de ${nomeDe(outra, membros)} foi em ${diaPorExtenso(dias.at(-1))}.`
    : `Nenhuma compra lançada por ${nomeDe(outra, membros)} em ${nome}.`;
  return contrair(`${ultimo} Depois de fechar, ${nome} só muda se for reaberto.`);
}

// ─── Pagar e reabrir ────────────────────────────────────────────────────────
// `falta` e `transferido` como `acertoDoMes` os devolve; `valor`, o digitado. O app só anota: não move dinheiro.
export function textosDoPagamento({ falta, transferido = 0, eu, outro, valor, mes }) {
  const passo = (falta > 0) === (eu === 1);
  const devido = Math.abs(falta), resta = devido - valor;
  // O que já tinha sido passado no mesmo sentido também conta para completar.
  const combinado = devido + Math.max(0, Math.sign(falta) * transferido);
  const base = { pergunta: passo ? `Quanto você passou para ${outro}?` : `Quanto ${outro} passou para você?`, tudo: passo ? 'Passei tudo' : 'Recebi tudo' };
  if (!(valor > 0)) return { ...base, botao: null, resto: null, nota: null };
  const volta = passo ? `${outro} passa essa diferença para você` : `você passa essa diferença para ${outro}`;
  return {
    ...base, botao: `Registrar ${reais(valor)}`,
    resto: resta > 0 ? `Ainda ${plural(resta, 'falta', 'faltam')} ${reais(resta)}` : resta === 0 ? 'Com isso, vocês ficam quites.'
      : `${plural(resta, 'É', 'São')} ${reais(-resta)} a mais que o que faltava. Depois, ${volta}.`,
    nota: resta > 0 ? `${nomeDoMes(mes)} continua a pagar até completar ${reais(combinado)}.` : null,
  };
}

// Só o número, e sem ponto de milhar, que muitos aplicativos de banco não aceitam ao colar.
export const valorParaCopiar = centavos => (Math.abs(centavos) / 100).toFixed(2).replace('.', ',');

export function linhaDaTransferencia(t, { membros, eu }) {
  return {
    titulo: `${reais(t.valor_centavos)} para ${quem(t.para, { membros, eu })}`,
    texto: contrair(`Dia ${diaPorExtenso(diaDeBrasilia(t.em))}, registrado por ${quem(t.marcado_por, { membros, eu })}`),
  };
}

// Com dois pagamentos ou mais, a lista para escolher qual não aconteceu, do mais novo para o mais antigo. `id` é o do
// pagamento, que `casa_desfazer_pagamento` recebe.
export function linhasParaDesfazer({ mes, transferencias, membros, eu }) {
  return transferencias.filter(t => t.mes_id === mes.id).sort((a, b) => new Date(b.em) - new Date(a.em))
    .map(t => ({ id: t.id, ...linhaDaTransferencia(t, { membros, eu }) }));
}

// `falta` e `transferido` como `acertoDoMes` os devolve; `pagamentos`, quantos estão registrados no mês: podem se anular, e
// `transferido` ser zero. O banco desfaz um por vez, também com o mês ainda a pagar.
export function textosDeReabrir({ mes, falta = 0, transferido, pagamentos = transferido ? 1 : 0, eu, outro }) {
  const nome = nomeDoMes(mes), valor = reais(Math.abs(transferido));
  const autor = (transferido > 0) === (eu === 1) ? 'você' : outro;
  const mudar = !transferido ? `${nome} volta para “Falta fechar” até vocês fecharem de novo.`
    : `${plural(transferido, `O valor de ${valor}`, `Os ${valor}`)} que ${autor} passou ${plural(transferido, 'continua', 'continuam')} valendo. Só a diferença aparece.`;
  const pago = mes.estado === 'pago';
  const semEle = fraseDoAcerto({ falta: falta + transferido, eu, outro, momento: 'fechado' });
  const depois = pago ? `${nome} volta para “A pagar”, com ${valor}.` : semEle.valor === null ? 'Sem ele, vocês ficam quites.'
    : `${nome} continua “A pagar”. Sem ele, ${semEle.antes.replace(/^Você/, 'você')} ${reais(semEle.valor)} ${semEle.depois}.`;
  const desfazer = pagamentos > 1
    ? { id: 'desfazer', titulo: 'Um pagamento não aconteceu',
      texto: `Escolha qual na lista de pagamentos. ${pago ? `${nome} volta para “A pagar”, com o valor dele.` : 'O valor a passar é refeito sem ele.'}` }
    : { id: 'desfazer', titulo: 'O pagamento não aconteceu', texto: `${depois} Os lançamentos ficam como estão.` };
  return {
    titulo: `Por que reabrir ${nome.toLowerCase()}?`,
    opcoes: [{ id: 'mudar', titulo: 'Mudar lançamentos', texto: mudar }, ...(mes.estado !== 'aberto' && pagamentos > 0 ? [desfazer] : [])],
    aviso: `${maiuscula(outro)} vai ver que você reabriu, e o dia.`,
  };
}

// ─── Histórico e Análise ────────────────────────────────────────────────────
// `atual` e `anterior`: `{ mes, lancamentos }`, com a lista só daquele mês. `ateODia` é a posição no mês (o "12" de "Dia 12
// de 30"): com outro dia de início, os números do calendário não batem. Mês inteiro compara com mês inteiro.
export function compararMeses(atual, anterior, ateODia) {
  if (!anterior) return null;
  const inteiro = ateODia > numeroDoDia(atual.mes.fim) - numeroDoDia(atual.mes.inicio);
  const ate = ({ mes, lancamentos }) => (inteiro ? lancamentos : lancamentos.filter(l => diaDoLancamento(l) <= somarDias(mes.inicio, ateODia - 1)));
  const agora = ate(atual), antes = ate(anterior);
  const daCategoria = (lista, id) => somar(lista.filter(l => l.categoria === id), valorDe);
  const categorias = [...new Set([...agora, ...antes].map(l => l.categoria))].map(id => {
    const valor = daCategoria(agora, id), deAntes = daCategoria(antes, id);
    return { id, valor, antes: deAntes, diferenca: valor - deAntes };
  }).sort((a, b) => b.valor - a.valor || b.antes - a.antes);
  const total = somar(agora, valorDe), totalAntes = somar(antes, valorDe);
  return { total, antes: totalAntes, diferenca: total - totalAntes, inteiro, categorias };
}

export const diferencaCurta = d => (d === 0 ? 'igual' : `${reais(Math.abs(d))} a ${d > 0 ? 'mais' : 'menos'}`);

// `destaque` vai em negrito, e `resto`, em seguida. `anterior` é o mês comparado.
export function textoDaComparacao(comparacao, { anterior }) {
  if (!comparacao) return null;
  const { diferenca, antes, inteiro } = comparacao;
  const quando = `que em ${nomeMinusculo(anterior)}${inteiro ? '' : ' até o mesmo dia'}`;
  return diferenca === 0 ? { destaque: 'O mesmo valor', resto: `${quando}.` } : { destaque: diferencaCurta(diferenca), resto: `${quando} (${reais(antes)}).` };
}

// "Quem pagou?" muda só a lista e a soma dela. Os totais do mês continuam os de `contaDaCasa`.
export function gastosDe(lancamentos, pessoa) {
  const lista = pessoa ? lancamentos.filter(l => l.pago_por === pessoa) : lancamentos;
  return { lancamentos: lista, soma: somar(lista, valorDe) };
}

// `de`: "você", o nome ou `null`, sem filtro por pessoa.
export function textoDosLancamentos({ quantos, soma, de = null }) {
  const um = quantos < 2;
  const dono = !de ? '' : de === 'você' ? ` seu${um ? '' : 's'}` : ` de ${de}`;
  return { quantos: contrair(`${quantos || 'Nenhum'} lançamento${um ? '' : 's'}${dono}`), soma: quantos ? `${um ? 'soma' : 'somam'} ${reais(soma)}` : '' };
}

// Em "Meses da Casa", numa linha só. `null` enquanto há uma pessoa.
export function linhaDoMes({ mes, hoje, falta, transferido = 0, eu, outro, semAcerto = false }) {
  if (!outro) return null;
  if (semAcerto) return 'Encerrado sem acerto';
  const momento = mes.estado !== 'aberto' ? mes.estado : hoje > mes.fim ? 'conferir' : 'aberto';
  if (momento === 'pago' && !transferido) return 'Vocês ficaram quites';
  const { antes, valor } = fraseDoAcerto({ falta, transferido, eu, outro, momento });
  return valor === null ? antes : `${antes.replace('Vocês estão quites. ', '')} ${reais(valor)}`;
}

const diasDoMes = ({ inicio, fim }) => numeroDoDia(fim) - numeroDoDia(inicio) + 1;
const emAndamento = (mes, hoje) => mes.estado === 'aberto' && hoje <= mes.fim;
// O "12" de "Dia 12 de 30"; num mês que terminou ou foi fechado, todos os dias.
export const diaNoMes = (mes, hoje) => (emAndamento(mes, hoje) ? Math.max(1, numeroDoDia(hoje) - numeroDoDia(mes.inicio) + 1) : diasDoMes(mes));

// O mês que as duas abas mostram ao abrir: o de hoje ou, sem ele, o último.
export function mesDasAbas(meses, id, hoje) {
  const ordem = [...meses].sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  const i = ordem.findIndex(m => m.id === id), j = i >= 0 ? i : ordem.findIndex(m => m.inicio <= hoje && hoje <= m.fim);
  const onde = j >= 0 ? j : ordem.length - 1;
  return { mes: ordem[onde] ?? null, anterior: ordem[onde - 1] ?? null, seguinte: ordem[onde + 1] ?? null };
}

// `compararMeses` no dia certo. `null` também quando o mês anterior não tinha nada até esse dia: "a mais que R$ 0,00" não diz nada.
export function comparacaoDoMes({ atual, anterior, hoje }) {
  const r = compararMeses(atual, anterior, diaNoMes(atual.mes, hoje));
  return r && r.antes > 0 ? r : null;
}

// O rótulo do número principal, em cada aba.
export function rotulosDoTotal({ mes, hoje }) {
  if (!emAndamento(mes, hoje)) return { historico: `Total de ${nomeMinusculo(mes)}`, analise: `Total de ${nomeMinusculo(mes)}` };
  return { historico: 'Total até hoje', analise: `Até o dia ${partes(hoje)[2]}` };
}
export function textoDosDoisMeses({ mes, hoje }) {
  if (diaNoMes(mes, hoje) === diasDoMes(mes)) return 'os dois meses inteiros';
  return partes(mes.inicio)[2] === 1 ? `os dois até o dia ${partes(hoje)[2]}` : `os dois até o ${diaNoMes(mes, hoje)}º dia`;
}

// A lista do Histórico: os dias do mais novo para o mais antigo, e em cada um também.
export function lancamentosPorDia(lancamentos) {
  const dias = [...new Set(lancamentos.map(diaDoLancamento))].sort().reverse();
  const quando = l => Date.parse(l.data);
  return dias.map(dia => {
    const itens = lancamentos.filter(l => diaDoLancamento(l) === dia).sort((a, b) => quando(b) - quando(a) || (a.id < b.id ? 1 : -1));
    return { dia, soma: somar(itens, valorDe), itens };
  });
}
export function tituloDoDia(dia, hoje) {
  const nome = dia === hoje ? 'Hoje' : dia === somarDias(hoje, -1) ? 'Ontem' : maiuscula(semanaDe(dia));
  return { numero: partes(dia)[2], nome: nome === 'Hoje' || nome === 'Ontem' || dia.slice(0, 7) === hoje.slice(0, 7) ? nome : `${nome}, ${doMesDe(dia).slice(0, 3)}` };
}
const HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
// Em Brasília. `null` numa conta do mês, e no meio-dia exato de quem lançou em outro dia (`instanteDoDia`).
export const horaDoLancamento = l => (l.ocorrencia_id || Date.parse(l.data) === Date.parse(instanteDoDia(diaDoLancamento(l))) ? null : HORA.format(new Date(l.data)));
// O nome na lista, com a parcela. `rotulo`: o da categoria, para quem não escreveu nada.
export function nomeDoLancamento(l, { ocorrencias, contas = [], rotulo }) {
  const o = l.ocorrencia_id && ocorrencias.find(x => x.id === l.ocorrencia_id);
  const parcelas = o && contas.find(c => c.id === o.conta_id)?.parcelas;
  return `${l.descricao || o?.descricao || rotulo}${o?.parcela ? `, ${o.parcela}${parcelas ? ` de ${parcelas}` : 'ª parcela'}` : ''}`;
}

// "Compras por dia": sem contas nem parcelas. `cota` é a da casa, ou `null` sem meta, com a meta toda em contas ou sem `visao`
// (`visaoDoMes`, que põe as pessoas no mês aberto: no banco elas só entram ao fechar).
export function comprasPorDia({ mes, visao, hoje, ocorrencias, lancamentos }) {
  const compras = lancamentos.filter(l => !l.ocorrencia_id), dias = diasDoMes(mes), ate = diaNoMes(mes, hoje);
  const gastos = Array.from({ length: ate }, (_, i) => somar(compras.filter(l => diaDoLancamento(l) === somarDias(mes.inicio, i)), valorDe));
  const conta = visao && contaDaCasa({ mes: visao.mes, hoje, ocorrencias, lancamentos }), cota = conta?.cota, andamento = emAndamento(mes, hoje);
  const total = somar(gastos, v => v);
  return { dias, ate, gastos, total, cota: cota > 0 ? cota : null, semCota: conta ? textoSemCota(conta, !andamento) : null, andamento, texto: `${reais(total)} em ${ate} ${ate === 1 ? 'dia' : 'dias'}, sem contas nem parcelas` };
}
// O balão de um dia (de 1 a `ate`). Hoje ainda não acabou: nada nele é dito como resultado.
export function resumoDoDiaDaCasa({ mes, hoje, lancamentos, dia, cota }) {
  const data = somarDias(mes.inicio, dia - 1), ehHoje = data === hoje;
  const itens = (lancamentosPorDia(lancamentos.filter(l => !l.ocorrencia_id)).find(d => d.dia === data)?.itens ?? []);
  const soma = somar(itens, valorDe);
  const comparacao = !soma ? `Nenhuma compra${ehHoje ? ' até agora' : ''}` : !cota ? '' : soma > cota ? `${reais(soma - cota)} acima da cota${ehHoje ? ' até agora' : ''}`
    : ehHoje ? 'Ainda dentro da cota' : soma === cota ? 'O mesmo que a cota' : `${reais(cota - soma)} abaixo da cota`;
  return { chave: data, titulo: `${ehHoje ? 'Hoje' : maiuscula(semanaDe(data))}, ${diaPorExtenso(data)}`, valor: soma ? reais(soma) : '', comparacao,
    itens: [...itens].sort((a, b) => valorDe(b) - valorDe(a)).slice(0, 3), resto: Math.max(0, itens.length - 3), ultimo: itens[0]?.id ?? null };
}
export function maioresCompras(lancamentos, hoje) {
  const quando = dia => (dia === hoje ? 'hoje' : dia === somarDias(hoje, -1) ? 'ontem' : `dia ${partes(dia)[2]}`);
  return lancamentos.filter(l => !l.ocorrencia_id).sort((a, b) => valorDe(b) - valorDe(a) || Date.parse(b.data) - Date.parse(a.data)).map(l => ({ ...l, quando: quando(diaDoLancamento(l)) }));
}

// "Meses da Casa" e "Quem pagou, mês a mês", do mais novo para o mais antigo. `visao` nula: a conta do mês não fecha.
export function mesesDaCasa({ retrato, hoje, eu }) {
  const { membros, transferencias } = retrato;
  const doMes = (lista, id) => lista.filter(x => x.mes_id === id);
  return [...retrato.meses].sort((a, b) => (a.inicio < b.inicio ? 1 : -1)).map(mes => {
    const visao = visaoDoMes({ mes, membros, eu, hoje, transferencias, lancamentos: doMes(retrato.lancamentos, mes.id), ocorrencias: doMes(retrato.ocorrencias, mes.id) });
    const ano = mes.fim.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${mes.fim.slice(0, 4)}`;
    return { mes, visao, nome: `${nomeDoMes(mes)}${ano}`, linha: !visao ? 'Há um gasto de quem não está mais na Casa.'
      : linhaDoMes({ mes, hoje, ...visao.acerto, eu: visao.eu, outro: visao.outro, semAcerto: mes.escolha === 'sem_acerto' }) };
  });
}

// O planejado e os grupos que valem num mês: os da época, no fechado; os de agora, no aberto. Em centavos.
export const planoDoMes = ({ mes, casa }) => (mes.estado === 'aberto' ? { planejado: casa.planejado_categorias ?? {}, grupos: casa.grupos_categorias ?? {} }
  : { planejado: mes.planejado_categorias ?? {}, grupos: mes.grupos_categorias ?? {} });

// O planejado de cada categoria contra o que já foi lançado nela no mês, para o bloco "Planejado por categoria" da aba Casa.
// Em centavos. `conhece`: a categoria existe no app; a que ele não conhece continua guardada e não aparece.
export function planejadoDoMes({ lancamentos, mes, casa, conhece = () => true }) {
  const { planejado } = planoDoMes({ mes, casa });
  return Object.keys(planejado).filter(id => planejado[id] > 0 && conhece(id))
    .map(id => ({ id, gasto: somar(lancamentos.filter(l => l.categoria === id), valorDe), planejado: planejado[id] }));
}

// O que mandar a `casa_planejar`. `plano` e `salvo`: { categoria: { valor, grupo } }; `padrao(id)`, o grupo de início, que não se
// guarda. `enviado`: um pedido sem resposta, que pode ter chegado: as categorias dele vão de novo, com o valor de agora.
export function mudancasDoPlanejado({ salvo, plano, enviado = null, padrao }) {
  const planejado = {}, grupos = {};
  for (const [id, { valor, grupo }] of Object.entries(plano)) {
    if (valor !== salvo[id].valor || Object.hasOwn(enviado?.planejado ?? {}, id)) planejado[id] = valor || null;
    if (grupo !== salvo[id].grupo || Object.hasOwn(enviado?.grupos ?? {}, id)) grupos[id] = grupo === padrao(id) ? null : grupo;
  }
  return Object.keys(planejado).length + Object.keys(grupos).length ? { planejado, grupos } : null;
}
export const planejadoChegou = ({ enviado, casa }) => Object.entries(enviado.planejado).every(([id, v]) => (casa.planejado_categorias?.[id] ?? null) === v)
  && Object.entries(enviado.grupos).every(([id, g]) => (casa.grupos_categorias?.[id] ?? null) === g);
export function resumoDoPlanejado({ plano, meta }) {
  const total = somar(Object.values(plano), c => c.valor), acima = meta > 0 ? Math.max(0, total - meta) : 0;
  return { total, acima, parte: !(meta > 0) ? null : acima ? meta / total : total / meta, de: meta > 0 ? `de ${reais(meta)} de meta` : '', aviso: acima ? `${reais(acima)} acima da meta. Dá para salvar assim.` : null };
}

// ─── Respostas do banco ─────────────────────────────────────────────────────
// `ok`: aconteceu. `aviso`: não há o que corrigir, e o formulário pode fechar. `erro`: não aconteceu, e o que a pessoa
// digitou fica (`manter`). `recarregar`: a tela mostrava algo que já mudou.
const resposta = (tom, texto, { recarregar = false, manter = tom === 'erro', detalhes = [] } = {}) => ({ tom, texto, detalhes, manter, recarregar });
const ok = (texto, detalhes) => resposta('ok', texto, { detalhes });
const feito = texto => resposta('aviso', texto, { recarregar: true });
const nao = texto => resposta('erro', texto);
const velho = texto => resposta('erro', texto, { recarregar: true });

const SEM_CONFIRMACAO = 'Não deu para confirmar. O que você digitou continua aqui.';
const DIGITAM = ['casa_criar', 'casa_ajustar', 'casa_lancar', 'casa_editar', 'casa_pagar', 'casa_conta_criar', 'casa_conta_mudar', 'casa_preencher', 'casa_planejar'];
const JA_FECHADO = (r, c) => velho(`${c.nome} já está fechado. Para mudar, é preciso reabrir.`);
const DATA_FUTURA = () => nao('Essa data ainda não chegou. Escolha hoje ou um dia antes.');
const ANTES_DO_INICIO = () => nao('Essa data é de antes do começo da Casa. Escolha outra, ou lance no Meu.');
const E_CONTA = () => nao('Este gasto é de uma conta que se repete. Mude pela conta.');
const APAGADO = () => velho('Este lançamento já tinha sido apagado.');
const SAIU = () => velho('Este lançamento não está mais na Casa.');
const MES_SUMIU = () => velho('Este mês não está mais na Casa.');
const CONTA_SUMIU = () => velho('Esta conta não está mais na Casa.');
const NAO_FECHADO = (r, c) => velho(`${c.nome} ainda não foi fechado. Feche o mês antes.`);
const CONTA_MUDOU = () => velho('Esta conta mudou agora há pouco. Confira e tente de novo.');
const DADOS = () => nao('Algum dado não foi aceito. Confira o valor, o dia e as parcelas.');

const quemMudou = (atual, c, pergunta) => {
  const por = atual?.alterado_por;
  const outro = por === c.eu ? ' em outro aparelho' : '';
  const autor = por ? `${maiuscula(c.quem(por))} mudou este lançamento${outro}` : 'Este lançamento mudou';
  return velho(`${autor}${atual?.valor_centavos ? ` para ${reais(atual.valor_centavos)}` : ''}. ${pergunta}`);
};
const FECHADOS = 'Meses já fechados não mudam.';
const CAMPOS = { categoria: 'a categoria', descricao: 'o nome', quem_paga: 'quem paga', valor_centavos: 'o valor' };

// `competencia` é do calendário; o nome dito é o do mês da Casa, que `c.mesDaVez` acha.
const nomeDaVez = (f, c) => { const mes = c.mesDaVez(f.competencia); return mes ? nomeMinusculo(mes) : 'um dos meses abertos'; };

// `ficaram`: o que "este e os próximos" não mudou. O dia só muda nos meses que ainda não existem: isso não é uma falha.
function oQueFicou(ficaram, c) {
  const abertos = ficaram.filter(f => !f.fechado);
  const comDia = abertos.filter(f => f.campos.includes('dia')).map(f => f.competencia).sort().at(-1);
  const ultimo = comDia && c.mesDaVez(comDia);
  const linhas = comDia ? [`O dia novo vale a partir ${ultimo ? `de ${proximoNome(ultimo)}` : 'do próximo mês'}.`] : [];
  for (const f of abertos) {
    const outros = f.campos.filter(x => x !== 'dia');
    if (!outros.length) continue;
    const nomes = outros.filter(x => Object.hasOwn(CAMPOS, x)).map(x => CAMPOS[x]);
    linhas.push(`Em ${nomeDaVez(f, c)}, ${!nomes.length ? 'algo fica como estava' : nomes.length === 1 ? `fica como estava: ${nomes[0]}` : `ficam como estavam: ${emLista(nomes)}`}.`);
  }
  return [...new Set(ficaram.some(f => f.fechado) ? [...linhas, FECHADOS] : linhas)];
}

function contaCriada({ em_mes_aberto: entrou, de_fora }) {
  const fora = de_fora ?? [];
  const quais = fora.length === 1 ? `A ${fora[0].parcela}ª parcela é` : fora.length === 2 ? `A ${fora[0].parcela}ª e a ${fora[1].parcela}ª parcelas são` : `${fora.length} parcelas são`;
  return ok('Conta salva.', [
    ...(fora.length ? [`${quais} de antes da Casa ou de um mês já fechado: ${fora.length === 1 ? 'fica' : 'ficam'} com quem pagou.`] : []),
    ...(entrou === false ? ['Ela não entra em nenhum mês aberto agora.'] : []),
  ]);
}

function contaEncerrada({ ficaram = [] }, c) {
  if (c.soEste || c.alcance === 'este') return ok(`A conta não entra em ${c.nome.toLowerCase()}.`);
  const abertos = [...new Set(ficaram.filter(f => !f.fechado).map(f => nomeDaVez(f, c)))];
  return ok(c.alcance === 'depois' && c.mes ? `Conta encerrada a partir de ${proximoNome(c.mes)}.` : 'Conta encerrada.', [...(abertos.length ? [`Ela continua em ${emLista(abertos)}.`] : []), ...(ficaram.some(f => f.fechado) ? [FECHADOS] : [])]);
}

function jaPreenchida({ lancamento }, c) {
  const autor = lancamento?.criado_por ? `${maiuscula(c.quem(lancamento.criado_por))} já preencheu` : 'Esta conta já foi preenchida';
  return resposta('aviso', `${autor}${lancamento ? `: ${reais(lancamento.valor_centavos)}` : ''}.`, { recarregar: true, manter: true });
}

const mesFechado = ({ falta }, c) => {
  const { antes, valor, depois } = c.acerto(falta);
  return ok(`${c.nome} fechado.${valor === null ? '' : ` ${antes} ${reais(valor)} ${depois}.`}`);
};

// Quem pagou a mais troca o sinal de `falta`: agora é a outra pessoa quem passa. Por isso a frase sempre diz quem.
function pagamentoRegistrado({ falta }, c) {
  if (!falta || !c.mes) return ok('Pagamento registrado.');
  const continua = Math.sign(c.faltaAntes ?? 0) === Math.sign(falta);
  const { antes, valor, depois } = c.acerto(falta, continua ? falta : 0);
  return ok(`Registrado. ${continua ? antes : `Agora ${antes.replace(/^Você/, 'você')}`} ${reais(valor)} ${depois}.`);
}

// Por função do banco e situação. Uma resposta nova sem linha aqui cai no texto seguro, e tests/respostasCasa.test.mjs falha.
const RESPOSTAS = {
  casa_criar: { criada: () => ok('Casa criada.'), ja_tem: () => feito('Você já tem uma Casa.') },
  casa_convidar: {
    criado: r => ok(r.vence_em ? validadeDoConvite(r.vence_em) : 'Link criado.'),
    cheia: () => feito('A Casa já tem duas pessoas.'),
    ja_criado: () => velho('O link foi criado, mas não chegou aqui. Crie outro.'),
    mudou: () => velho('Já existe outro link. Criar um novo cancela o anterior. Continuar?'),
    id_em_uso: () => nao('Não deu para criar o link. Tente de novo.'),
  },
  casa_cancelar_convite: { cancelado: () => ok('Link cancelado.'), nao_havia: () => feito('Este link já não valia.') },
  casa_ver_convite: {
    valido: r => ok(`${maiuscula(nomesDaCasa([r.nome])[0])} convidou você para cuidar da Casa.`),
    aceito: () => ok('Você já entrou nesta Casa.'),
    invalido: () => nao('Este convite não vale mais. Peça um link novo.'),
  },
  casa_aceitar: {
    aceito: () => ok('Você entrou na Casa.'),
    invalido: () => nao('Este convite não vale mais. Peça um link novo.'),
    cheia: () => nao('Esta Casa já tem duas pessoas.'),
    tem_casa_com_outra_pessoa: () => nao('Você já está em uma Casa com outra pessoa.'),
    tem_casa_com_dados: r => nao(`A sua Casa tem ${r.itens === 1 ? '1 item' : `${r.itens ?? 'alguns'} itens`}. Para entrar nesta, ela precisa ser apagada.`),
  },
  casa_ajustar: { salvo: () => ok('Ajustes salvos.'), mudou: () => velho('Os ajustes mudaram agora há pouco. Confira e salve de novo.') },
  casa_planejar: { salvo: () => ok('Planejado salvo.') },
  // Estas acontecem sem a pessoa pedir: dão certo em silêncio.
  casa_abrir: { pronta: () => ok(null) }, casa_me_atualizar: { salvo: () => ok(null) },
  casa_lancar: {
    lancado: () => ok('Lançado na Casa.'), ja_lancado: () => ok('Lançado na Casa.'),
    para_resolver: () => feito('Este mês já está fechado. O gasto espera uma decisão na Casa.'),
    apagado: () => feito('Este gasto já tinha sido apagado da Casa.'),
    outra_casa: () => velho('Este gasto era de outra Casa. Confira e lance de novo.'),
    id_em_uso: () => nao('Não deu para lançar. Confira os dados e tente de novo.'),
    data_futura: DATA_FUTURA, antes_do_inicio: ANTES_DO_INICIO,
  },
  casa_editar: {
    salvo: () => ok('Alterações salvas.'), mudou: (r, c) => quemMudou(r.atual, c, 'Salvar o seu assim mesmo?'),
    mes_fechado: JA_FECHADO, data_futura: DATA_FUTURA, antes_do_inicio: ANTES_DO_INICIO,
    e_conta: () => nao('Este gasto é de uma conta que se repete e fica no mês dela. Escolha uma data do mesmo mês.'),
    apagado: () => velho('Este lançamento foi apagado.'), sumiu: SAIU,
  },
  casa_apagar: { apagado: () => ok('Lançamento apagado.'), mudou: (r, c) => quemMudou(r.atual, c, 'Apagar assim mesmo?'), mes_fechado: JA_FECHADO, sumiu: SAIU },
  casa_resolver_item: {
    lancado: () => ok('Lançado. Falta fechar o mês de novo.'), descartado: () => ok('Gasto descartado.'),
    sumiu: () => feito('Este gasto já tinha sido resolvido.'), so_quem_lancou: () => nao('Só quem lançou pode descartar este gasto.'),
  },
  casa_mover_para_casa: {
    movido: () => ok('O gasto agora é da Casa.'), pedido_antigo: () => velho('Este gasto voltou para o Meu depois desse pedido. Tente de novo.'),
    sumiu: () => velho('Este lançamento não está mais no Meu.'), nao_pode: () => nao('Só um gasto do seu ciclo de agora pode ir para a Casa.'),
    valor_alto: () => nao('Esse valor é alto demais para a Casa.'),
    antes_do_inicio: () => nao('Este gasto é de antes do começo da Casa.'), mes_fechado: JA_FECHADO,
  },
  casa_mover_para_meu: {
    movido: () => ok('O gasto agora é só seu.'), nao_pagou: () => nao('Só quem pagou pode mudar este gasto para o Meu.'), e_conta: E_CONTA,
    mes_fechado: JA_FECHADO, mudou: (r, c) => quemMudou(r.atual, c, 'Mudar para Meu assim mesmo?'), sumiu: SAIU,
    sem_ciclo: () => nao('Você não tem um ciclo aberto no Meu para receber este gasto.'),
  },
  casa_fechar: {
    quites: (r, c) => ok(`${c.nome} fechado. ${c.semAcerto ? 'Ninguém passa nada.' : 'Vocês estão quites.'}`), fechado: mesFechado,
    ja_fechado: (r, c) => feito(`${c.nome} já foi fechado.`), sumiu: MES_SUMIU,
    cedo: (r, c) => nao(c.mes ? `Dá para fechar a partir de ${diaPorExtenso(somarDias(c.mes.fim, 1))}.` : 'O mês ainda não terminou.'),
    falta_pessoa: () => velho('Dá para fechar quando a outra pessoa entrar na Casa.'),
    falta_preencher: r => velho(r.contas?.length ? `Falta preencher: ${emLista(r.contas)}.` : 'Falta preencher uma conta.'),
    pagador_de_fora: () => velho('Há um gasto de quem não está mais na Casa. Mude quem pagou e tente de novo.'),
    mudou: (r, c) => velho(`${c.nome} mudou agora há pouco. Confira os valores e toque de novo.`),
    escolher: () => velho('Escolha entre dividir ao meio e encerrar sem acerto.'),
    nao_pode: () => velho('Este mês não pode ser encerrado sem acerto. Divida ao meio.'),
  },
  casa_pagar: {
    pago: () => ok('Pagamento registrado. Vocês estão quites.'),
    registrado: pagamentoRegistrado,
    ja_pago: (r, c) => feito(`${c.nome} já estava pago.`), nao_fechado: NAO_FECHADO, sumiu: MES_SUMIU,
    mudou: () => velho('O valor mudou agora há pouco. Confira e registre de novo.'),
    id_em_uso: () => nao('Não deu para registrar. Tente de novo.'),
  },
  casa_reabrir: {
    reaberto: (r, c) => ok(`${c.nome} foi reaberto. Falta fechar de novo.`), ja_aberto: (r, c) => feito(`${c.nome} já estava aberto.`), sumiu: MES_SUMIU,
    mudou: (r, c) => velho(`${c.nome} mudou agora há pouco. Confira e tente de novo.`),
  },
  casa_desfazer_pagamento: {
    desfeito: (r, c) => ok(r.falta ? `Pagamento desfeito. ${c.nome} está a pagar.` : 'Pagamento desfeito.'),
    nao_pago: () => feito('Este pagamento já tinha sido desfeito.'), nao_fechado: NAO_FECHADO, sumiu: MES_SUMIU,
    mudou: (r, c) => velho(`${c.nome} mudou agora há pouco. Confira e tente de novo.`),
  },
  casa_conta_criar: {
    criada: contaCriada, ja_existe: contaCriada, dados_invalidos: DADOS,
    outra_casa: () => velho('Esta conta era de outra Casa. Confira e salve de novo.'),
    id_em_uso: () => nao('Não deu para salvar a conta. Tente de novo.'),
  },
  casa_conta_mudar: {
    salvo: (r, c) => ok('Conta salva.', oQueFicou(r.ficaram ?? [], c)), nao_cabe: () => nao('Esse valor não cabe nas parcelas que faltam. Nada mudou.'),
    dados_invalidos: DADOS, mes_fechado: JA_FECHADO, mudou: CONTA_MUDOU, sumiu: CONTA_SUMIU,
  },
  casa_conta_encerrar: { salvo: contaEncerrada, dados_invalidos: DADOS, mes_fechado: JA_FECHADO, mudou: CONTA_MUDOU, sumiu: CONTA_SUMIU },
  casa_preencher: {
    preenchida: () => ok('Conta preenchida.'), ja_preenchida: jaPreenchida, mes_fechado: JA_FECHADO, mudou: CONTA_MUDOU,
    data_futura: DATA_FUTURA, sumiu: CONTA_SUMIU,
  },
};

function textoDoErro(erro) {
  const code = String(erro?.code ?? '');
  if (code === '42501') return 'Esta conta não tem acesso a esta Casa.';
  if (code === '23505') return 'Este gasto já está na Casa.';
  if (/^2[23]/.test(code)) return 'Algum dado não foi aceito. Confira o valor e a data.';
  if (code === 'PGRST202') return 'A Casa ainda não está disponível. Tente mais tarde.';
  return SEM_CONFIRMACAO;
}

// `acao` é o nome da função do banco, e `r`, o que `casaSync.executar` devolve. `mes`, com as pessoas dele, é o da ação;
// `eu`, o id de quem olha; `alcance`, em `casa_conta_encerrar`, o que foi pedido (`soEste`: o mesmo que `alcance` 'este').
// `faltaAntes`, em `casa_pagar`: a `falta` enviada. Para dizer o mês do que ficou (`casa_conta_mudar`, `casa_conta_encerrar`):
// `contaId`, e `ocorrencias` e `meses` do retrato.
export function textoDaResposta(acao, r, { eu, membros = [], mes = null, soEste = false, alcance, semAcerto = false, faltaAntes, contaId, ocorrencias = [], meses = [] } = {}) {
  const situacao = r?.situacao;
  if (situacao === 'sem_rede') {
    return nao(DIGITAM.includes(acao) ? 'Sem internet agora. O que você digitou continua aqui.' : 'Sem internet agora. Tente de novo quando ela voltar.');
  }
  if (situacao === 'erro') return nao(textoDoErro(r.erro));
  if (situacao === 'sem_casa') return velho('Você não está em uma Casa agora.');
  const daAcao = Object.hasOwn(RESPOSTAS, acao) ? RESPOSTAS[acao] : {};
  if (!situacao || !Object.hasOwn(daAcao, situacao)) return nao(SEM_CONFIRMACAO);
  const outra = membrosAtuais(membros).find(m => m.pessoa !== eu)?.pessoa;
  return daAcao[situacao](r, {
    eu, mes, soEste, alcance, semAcerto, faltaAntes, nome: mes ? nomeDoMes(mes) : 'Este mês', quem: pessoa => quem(pessoa, { membros, eu }),
    mesDaVez: competencia => {
      const vez = ocorrencias.find(o => o.conta_id === contaId && o.competencia === competencia);
      return vez && meses.find(m => m.id === vez.mes_id);
    },
    acerto: (falta, transferido = 0) => fraseDoAcerto({ falta: mes ? falta ?? 0 : 0, transferido, eu: eu === mes?.pessoa_1 ? 1 : 2, outro: nomeDe(outra, membros), momento: 'fechado' }),
  });
}

// ─── À espera, de fora e recusados ──────────────────────────────────────────
// `pendentes`: quantos lançamentos ainda não chegaram ao banco.
export function avisoDaFila({ pendentes, conectado, outro }) {
  if (!pendentes && conectado) return null;
  const um = pendentes === 1;
  const espera = um ? '1 lançamento espera envio' : `${pendentes} lançamentos esperam envio`;
  const contam = `Os valores daqui já contam com ${um ? 'ele' : 'eles'}`;
  if (conectado) return { titulo: espera, texto: `${contam}. O app tenta de novo sozinho.` };
  if (!pendentes) return { titulo: 'Sem internet', texto: 'Dá para lançar, e o envio fica para depois. Editar e fechar o mês esperam a conexão.' };
  return { titulo: `Sem internet: ${espera}`, texto: `${contam}${outro ? `, e ${outro} vê quando a internet voltar` : ''}. Editar e fechar o mês esperam a conexão.` };
}

const gastoComValor = (descricao, rotulo, valor) => `${descricao || rotulo || 'Gasto'}, ${reais(valor)}`;

// Um item de `retrato.resolver`: chegou depois de o mês dele ser fechado. `mes` é o da data dele, e `rotulo`, o nome da
// categoria. Em `acoes`, a última é a principal.
export function avisoParaResolver({ item, rotulo, mes, membros, eu }) {
  const nome = nomeMinusculo(mes);
  const inicio = `${gastoComValor(item.descricao, rotulo, item.valor_centavos)}, de ${diaPorExtenso(diaDoLancamento(item))}, lançado por ${quem(item.criado_por, { membros, eu })}`;
  const titulo = `Um gasto de ${nome} ficou de fora`;
  if (item.aguardando) return { titulo, texto: contrair(`${inicio}. ${nomeDoMes(mes)} já está fechado, e o lançamento aguarda envio.`), acoes: [] };
  const descarta = item.criado_por === eu || !membrosAtuais(membros).some(m => m.pessoa === item.criado_por);
  return {
    titulo, texto: contrair(`${inicio} sem internet. Quando chegou, ${nome} já estava fechado.`),
    acoes: [...(descarta ? ['Descartar'] : []), mes.estado === 'aberto' ? 'Lançar' : 'Reabrir e lançar'],
  };
}

// Um item da fila que o banco não aceitou. Ele continua no aparelho até a pessoa decidir.
export function avisoDoRecusado(op, { rotulo, semCasa = false } = {}) {
  const dia = diaPorExtenso(diaDeBrasilia(op.data));
  const [texto, ...acoes] = semCasa ? ['Você não está em uma Casa agora.', 'Lançar no Meu'] : {
    data_futura: [`A data, ${dia}, ainda não tinha chegado.`, 'Mudar a data'],
    antes_do_inicio: [`A data, ${dia}, é de antes do começo da Casa.`, 'Lançar no Meu', 'Mudar a data'],
    outra_casa: ['Ele foi lançado em outra Casa.', 'Lançar no Meu'],
  }[op.recusado] ?? ['O lançamento não foi aceito. Confira os dados e tente de novo.', 'Lançar no Meu', 'Corrigir'];
  return { titulo: 'Um gasto não entrou na Casa', texto: `${gastoComValor(op.descricao, rotulo, op.valor)}. ${texto}`, acoes: ['Descartar', ...acoes] };
}

// Ao lançar com a data de um mês já fechado, antes de salvar.
export function avisoDoMesFechado({ mes, falta, transferido, eu, outro, semAcerto = false }) {
  const nome = nomeDoMes(mes);
  const autor = (transferido > 0) === (eu === 1) ? 'você' : outro;
  return {
    titulo: `${nome} já foi fechado`, etiqueta: `${nome} ${mes.estado === 'pago' ? 'pago' : 'a pagar'}`,
    situacao: linhaDoMes({ mes, falta, transferido, eu, outro, semAcerto }),
    texto: `${transferido ? `O que ${autor} passou continua valendo. Só a diferença aparece` : 'O valor a passar é refeito'}, e ${outro} vê que você reabriu.`,
    principal: `Reabrir ${nome.toLowerCase()} e lançar`, outra: 'Voltar e mudar a data',
  };
}

// O cartão "Beto fechou abril", para quem não fechou, enquanto falta pagar.
export function avisoDeQuemFechou({ mes, membros, eu, falta, transferido = 0 }) {
  if (mes.estado !== 'fechado' || mes.fechado_por === eu) return null;
  const outra = eu === mes.pessoa_1 ? mes.pessoa_2 : mes.pessoa_1;
  const { antes, valor, depois } = fraseDoAcerto({ falta, transferido, eu: eu === mes.pessoa_1 ? 1 : 2, outro: nomeDe(outra, membros), momento: 'fechado' });
  const nome = nomeMinusculo(mes);
  return { titulo: `${maiuscula(quem(mes.fechado_por, { membros, eu }))} fechou ${nome}`, quando: maiuscula(emQueDia(mes.fechado_em)), antes, valor, depois, acao: `Ver ${nome}` };
}

// Ao recuperar uma cópia ou trazer os dados do aparelho.
export const textoDosQueJaEstao = n => (!n ? null : n === 1 ? '1 lançamento já está na Casa e ficou de fora.' : `${n} lançamentos já estão na Casa e ficaram de fora.`);

// ─── As telas do mês ────────────────────────────────────────────────────────
// Tudo o que a tela de um mês usa, na visão de quem olha (`eu`, o id). No fechado ou pago os valores são os guardados no
// fechamento: não mudam, e aparecem mesmo antes de os lançamentos serem lidos. `null` quando a conta não fecha, porque há
// um gasto ou um pagamento de quem não está mais no mês.
export function visaoDoMes({ mes, membros, eu, hoje, ocorrencias, lancamentos, transferencias }) {
  const doMes = { ...mes, ...pessoasDoMes(mes, membros) };
  const lado = eu === doMes.pessoa_1 ? 1 : 2;
  const outra = (lado === 1 ? doMes.pessoa_2 : doMes.pessoa_1) ?? null;
  try {
    const { pago1, pago2 } = mes.estado === 'aberto' ? contaDaCasa({ mes: doMes, hoje, ocorrencias, lancamentos })
      : { pago1: mes.pago_1_centavos, pago2: mes.pago_2_centavos };
    return { mes: doMes, eu: lado, outra, outro: outra && nomeDe(outra, membros), pago1, pago2, total: pago1 + pago2,
      acerto: acertoDaCasa({ mes: doMes, pago1, pago2, transferencias }) };
  } catch { return null; }
}

// As contas de cada pessoa pelo nome, em ordem de dia, e as outras compras numa linha só. `mes` já com as pessoas dele.
export function oQueCadaUmPagou({ mes, ocorrencias, lancamentos, contas = [] }) {
  const daConta = new Map(ocorrencias.map(o => [o.id, o]));
  const doMes = lancamentos.filter(l => l.mes_id == null || l.mes_id === mes.id);
  return [mes.pessoa_1, mes.pessoa_2].map((pessoa, i) => ({ pessoa, posicao: i + 1 })).filter(p => p.pessoa).map(p => {
    const { lancamentos: dela, soma: total } = gastosDe(doMes, p.pessoa);
    const compras = dela.filter(l => !daConta.has(l.ocorrencia_id));
    const linhas = dela.filter(l => daConta.has(l.ocorrencia_id)).sort((a, b) => (diaDoLancamento(a) < diaDoLancamento(b) ? -1 : 1))
      .map(l => ({ id: l.id, categoria: l.categoria, rotulo: nomeDoLancamento(l, { ocorrencias, contas }), valor: l.valor_centavos }));
    return { ...p, total, linhas: [...linhas, ...(compras.length ? [{ id: 'compras', categoria: null, rotulo: 'Compras do dia a dia', valor: somar(compras, valorDe) }] : [])] };
  });
}

// `grupoDe(categoria)`: 'essencial', 'desejos' ou nada, que conta em "Outros".
export function paraOndeFoi(lancamentos, grupoDe) {
  const categorias = [...new Set(lancamentos.map(l => l.categoria))].map(id => ({ id, valor: somar(lancamentos.filter(l => l.categoria === id), valorDe) }))
    .sort((a, b) => b.valor - a.valor);
  const doGrupo = grupo => somar(categorias.filter(c => (grupoDe(c.id) ?? 'outros') === grupo), c => c.valor);
  return { total: somar(categorias, c => c.valor), categorias, grupos: { essencial: doGrupo('essencial'), desejos: doGrupo('desejos'), outros: doGrupo('outros') } };
}

// No máximo `quantas` linhas: a última junta o resto, com `id` nulo ("Outras categorias").
export function maioresEOutras(categorias, quantas) {
  if (categorias.length <= quantas) return categorias;
  const resto = categorias.slice(quantas - 1), junto = campo => somar(resto, c => c[campo]);
  return [...categorias.slice(0, quantas - 1), { id: null, valor: junto('valor'), ...('antes' in resto[0] && { antes: junto('antes'), diferenca: junto('diferenca') }) }];
}

// A segunda linha de cada mês em "Escolher o mês". `visao` é a de `visaoDoMes`.
export function linhaParaEscolher({ mes, hoje, visao, membros, eu }) {
  if (mes.estado === 'aberto' && hoje <= mes.fim) return cabecalhoDoMes({ mes, hoje, membros: membros ?? [], eu }).linha;
  if (mes.estado === 'aberto') {
    return mes.reaberto_em ? contrair(`Reaberto por ${mes.reaberto_por === visao?.outra ? visao.outro : 'você'} ${emQueDia(mes.reaberto_em)}`) : `Terminou em ${diaPorExtenso(mes.fim)}`;
  }
  if (!visao || mes.estado === 'pago') return `${reais(mes.pago_1_centavos + mes.pago_2_centavos)} no total`;
  const { antes, valor } = fraseDoAcerto({ ...visao.acerto, eu: visao.eu, outro: visao.outro, momento: 'fechado' });
  if (valor === null) return antes;
  return `${antes} ${reais(valor)}${!mes.pagar_ate ? '' : hoje > mes.pagar_ate ? `. O dia ${partes(mes.pagar_ate)[2]} já passou` : ` até ${diaPorExtenso(mes.pagar_ate)}`}`;
}

// "O que mudou", com o que `oQueMudou` devolve. `null` sem nada a dizer: nunca reaberto, ou reaberto e ainda igual.
export function textosDoQueMudou({ mudou, membros, eu, rotuloDe }) {
  if (!mudou) return null;
  const linha = complemento => l => ({
    id: l.id, categoria: l.categoria, titulo: `${l.descricao || rotuloDe(l.categoria)}, ${diaPorExtenso(diaDoLancamento(l))}`,
    pessoa: l.pago_por, nome: maiuscula(quem(l.pago_por, { membros, eu })), complemento, valor: -l.valor_centavos,
  });
  const linhas = [...mudou.entraram.map(linha('entrou depois')), ...mudou.alterados.map(linha('mudou depois'))];
  const nota = mudou.saiu ? `Um gasto saiu do mês. O total era ${reais(mudou.antes.pago1 + mudou.antes.pago2)}.` : null;
  return linhas.length || nota ? { linhas, nota } : null;
}

// O que acontece com o mês se este pagamento não aconteceu. `eu`: 1 ou 2. `mes` já com as pessoas dele.
export function textoDeDesfazer({ mes, falta, transferencia, eu, outro }) {
  const transferido = transferencia.de === mes.pessoa_1 ? transferencia.valor_centavos : -transferencia.valor_centavos;
  return textosDeReabrir({ mes, falta, transferido, pagamentos: 1, eu, outro }).opcoes.find(o => o.id === 'desfazer').texto;
}

const ESPERAM = {
  casa_fechar: 'Fechar o mês', casa_pagar: 'Registrar o pagamento', casa_reabrir: 'Reabrir o mês', casa_desfazer_pagamento: 'Desfazer o pagamento',
  casa_preencher: 'Preencher a conta', casa_conta_criar: 'Salvar a conta', casa_conta_mudar: 'Mudar a conta', casa_conta_encerrar: 'Encerrar a conta',
  casa_planejar: 'Salvar o planejado', casa_apagar: 'Excluir o lançamento',
};
export const textoSemInternet = acao => `Sem internet. ${ESPERAM[acao]} espera a conexão.`;

// ─── As telas das contas ────────────────────────────────────────────────────
// O alto da tela: o que ainda entra, ou, quando não falta nenhuma, o que já entrou. `valor` nulo: a frase é a mensagem.
export function altoDasContas({ mes, aEntrar, entraram }) {
  const nome = nomeMinusculo(mes);
  if (mes.estado === 'aberto' && aEntrar > 0) return { rotulo: `Ainda entram em ${nome} (previsto)`, valor: aEntrar };
  if (entraram.length) return { rotulo: `${mes.estado === 'aberto' ? 'Já entraram' : 'Contas que entraram'} em ${nome}`, valor: somar(entraram, o => o.lancamento.valor_centavos) };
  return { rotulo: `Nenhuma conta em ${nome}`, valor: null };
}

// As contas que ainda têm o que entrar, do mês de agora em diante, pelo dia. `proxima` é a primeira vez a partir de `mes`.
export function contasAtivas({ contas, mes }) {
  const [ano, m] = partes(mes.inicio);
  return contas.map(conta => ({ conta, proxima: ocorrenciasNoPeriodo(conta, { inicio: mes.inicio, fim: montar(ano, m + 13, 0) })[0] }))
    .filter(c => c.proxima).sort((a, b) => a.conta.dia - b.conta.dia || (a.conta.descricao < b.conta.descricao ? -1 : 1))
    .map(c => ({ ...c, linha: `Dia ${c.conta.dia}${c.proxima.parcela ? `, parcela ${c.proxima.parcela} de ${c.conta.parcelas}` : c.conta.variavel ? ', muda todo mês' : ''}` }));
}

// Conta nova: em que vez ela começa. `passou` pede a escolha "Já entra em abril?". Sem escolher, começa no mês de agora.
export function comecoDaConta({ dia, mes, hoje, jaEntra = true }) {
  const vez = ({ inicio, fim }) => {
    const [de, ate] = [partes(inicio), partes(fim)];
    for (let n = numeroDoMes(de[0], de[1]); n <= numeroDoMes(ate[0], ate[1]); n++) {
      const d = montar(Math.floor(n / 12), n % 12 + 1, Math.min(dia, ultimoDia(Math.floor(n / 12), n % 12 + 1)));
      if (d >= inicio && d <= fim) return d;
    }
    return inicio; // mês de transição sem esse dia
  };
  const seguinte = proximoMes(mes.fim, partes(mes.inicio)[2]);
  const nesta = vez(mes), passou = nesta < hoje;
  const primeiro = passou && !jaEntra ? vez(seguinte) : nesta;
  return { passou, competencia: primeiro.slice(0, 7), pergunta: `Já entra em ${nomeMinusculo(mes)}?`, sim: `Sim, dia ${partes(nesta)[2]}`, nao: `Só em ${nomeMinusculo(seguinte)}` };
}

const COM_A = ['luz', 'agua', 'internet', 'faxina'];
const deConta = t => (COM_A.includes(semAcento(t)) ? `da ${noMeio(t)}` : semAcento(t) === 'aluguel' ? 'do aluguel' : `de ${noMeio(t)}`);

// O pé do formulário: o que o app vai fazer com a conta.
export function fraseDaConta({ descricao, dia, variavel, parcelada }) {
  const quando = `Todo dia ${dia}`;
  const curto = dia > 28 ? ` Em mês mais curto, no último dia.` : '';
  if (variavel && !parcelada) return `${quando}, o app pede o valor${descricao.trim() ? ` ${deConta(descricao.trim())}` : ''}.${curto}`;
  return `${quando}, ${parcelada ? 'a parcela' : 'ela'} entra sozinha na conta do mês.${curto}`;
}

// O que falta no formulário, no primeiro campo com problema. `null`: dá para salvar. Os limites são os do banco.
export function faltaNaConta({ categoria, descricao, parcelada, valor, total, parcelas, inicial, editando = false }) {
  if (!categoria) return { campo: 'categoria', texto: 'Escolha o que é.' };
  if (!descricao.trim()) return { campo: 'descricao', texto: 'Dê um nome para a conta.' };
  if (!parcelada || editando) return valor > 0 ? null : { campo: 'valor', texto: 'Digite o valor.' };
  if (!(total > 0)) return { campo: 'total', texto: 'Digite o valor total da compra.' };
  return resumoDaParcela({ total, parcelas, inicial, primeiraCompetencia: '2000-01', dia: 1 }) ? null : { campo: 'total', texto: `Esse total não dá para dividir em ${parcelas} parcelas.` };
}

// O que vai para `casa_conta_criar`.
export function dadosDaConta({ categoria, descricao, dia, quemPaga, parcelada, variavel, valor, total, parcelas, inicial, competencia }) {
  const comum = { descricao: descricao.trim(), categoria, dia, quem_paga: quemPaga, primeira_competencia: competencia };
  return parcelada ? { ...comum, total_centavos: total, parcelas, parcela_inicial: inicial } : { ...comum, valor_centavos: valor, variavel };
}

// Como a conta está, para o formulário de edição. No mês em que ela já entrou, vale o que entrou.
export const valoresDaConta = ({ conta, ocorrencia = null, lancamento = null }) => ({
  categoria: (ocorrencia ?? conta).categoria, descricao: (ocorrencia ?? conta).descricao, dia: conta.dia, quemPaga: lancamento?.pago_por ?? (ocorrencia ?? conta).quem_paga,
  valor: lancamento?.valor_centavos ?? ocorrencia?.previsto_centavos ?? conta.valor_centavos,
});

const DO_BANCO = { categoria: 'categoria', descricao: 'descricao', dia: 'dia', quemPaga: 'quem_paga', valor: 'valor_centavos' };
// Só o que mudou, com os nomes de `casa_conta_mudar`. O dia vale só para "este e os próximos".
export function mudancasDaConta(antes, agora) {
  const dados = {};
  for (const [campo, coluna] of Object.entries(DO_BANCO)) {
    const novo = typeof agora[campo] === 'string' ? agora[campo].trim() : agora[campo];
    if (novo !== antes[campo]) dados[coluna] = novo;
  }
  return { dados, mudou: Object.keys(dados).length > 0, soODia: Object.keys(dados).join() === 'dia', comDia: 'dia' in dados };
}

const MUDAM = { valor_centavos: 'o valor', descricao: 'o nome', categoria: 'a categoria', quem_paga: 'quem paga', dia: 'o dia' };

// "Quando vale a mudança?", para qualquer mudança. `mes` é o da vez aberta; `preenchida`, a de valor variável que já entrou;
// `ultimo`, o último mês que já existe: o dia novo só vale depois dele.
export function textosDeQuandoVale({ dados, antes, mes, parcelada = false, variavel = false, preenchida = false, fechado = null, ultimo = mes }) {
  const outros = Object.keys(MUDAM).filter(c => c !== 'valor_centavos' && c in dados).map(c => MUDAM[c]);
  const nome = nomeMinusculo(mes), seguinte = proximoNome(mes);
  const nota = fechado && `${nomeDoMes(fechado)} já está fechado e não muda.`;
  const comValor = 'valor_centavos' in dados;
  const base = comValor && textosDaMudanca({ de: antes.valor, para: dados.valor_centavos, mes, parcelada, fechado });
  const titulo = [base?.titulo, outros.length > 0 && `${base ? 'Muda também' : 'Muda'} ${emLista(outros)}`].filter(Boolean).join('. ');
  const semDia = 'O dia só muda nos próximos meses.';
  let soEste = parcelada ? 'As outras parcelas continuam como estão.' : `Em ${seguinte} volta a ser como antes.`;
  let proximos = parcelada ? 'Vale também para as próximas parcelas.' : `Vale também de ${seguinte} em diante.`;
  if (comValor && variavel) {
    const novo = reais(dados.valor_centavos);
    soEste = preenchida ? `Corrige só o valor de ${nome}.` : `Só o previsto de ${nome} muda.`;
    proximos = preenchida ? `O previsto passa a ser ${novo} a partir de ${seguinte}. Em ${nome} continua ${reais(antes.valor)}.` : `O previsto passa a ser ${novo} todo mês.`;
  } else if (comValor && !outros.length) ({ soEste, proximos } = base);
  return { titulo, soEste: 'dia' in dados ? semDia : soEste, soEstePode: !('dia' in dados), proximos: 'dia' in dados ? `${proximos} O dia ${dados.dia} vale a partir de ${proximoNome(ultimo)}.` : proximos, fechado: nota };
}

// Mudar só o dia não pergunta nada, e o formulário diz quando vale. O dia nunca muda num mês que já existe.
export function textoDoDiaNovo({ meses }) {
  const ultimo = ultimoMes(meses);
  return `Vale a partir de ${proximoNome(ultimo)}. ${nomeDoMes(ultimo)} continua como está.`;
}
export const ultimoMes = meses => [...meses].sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0];

// O que sai dos meses seguintes ao encerrar a conta: o que já entrou em mês aberto, menos o que alguém ajustou só naquele mês, que fica.
export function saemDepois({ ocorrencia, ocorrencias, lancamentos, meses }) {
  if (!ocorrencia) return [];
  return ocorrencias.filter(o => o.conta_id === ocorrencia.conta_id && o.competencia > ocorrencia.competencia && !o.dispensada && !o.ajustados?.length)
    .map(o => ({ mes: meses.find(m => m.id === o.mes_id && m.estado === 'aberto'), valor: lancamentos.find(l => l.ocorrencia_id === o.id)?.valor_centavos }))
    .filter(x => x.mes && x.valor !== undefined);
}

// Encerrar uma conta. `entrou`: o valor que já está na conta do mês; `depois`: o que sai dos seguintes (`saemDepois`).
// `ultima`: não há mais vezes depois desta; `semVez`: a conta não tem vez em mês aberto.
export function textosDeEncerrar({ descricao, mes, parcelada = false, ultima = false, semVez = false, entrou = null, depois = [], fechado = null }) {
  const nome = nomeMinusculo(mes), seguinte = proximoNome(mes);
  const saem = depois.map(d => ` Saem os ${reais(d.valor)} que já entraram em ${nomeMinusculo(d.mes)}.`).join('');
  const resto = `${parcelada && !ultima ? ' As próximas parcelas não entram.' : ''}${saem}`;
  const opcoes = semVez ? [{ alcance: 'proximos', nome: 'Daqui em diante', texto: 'Não entra em nenhum dos próximos meses.' }] : [
    ...(ultima ? [] : [{ alcance: 'depois', nome: `A partir de ${seguinte}`, texto: `${nomeDoMes(mes)} continua como está.${resto}` }]),
    { alcance: 'proximos', nome: 'Este e os próximos', texto: `Sai de ${nome} também${entrou === null ? '' : `, com os ${reais(entrou)} que já entraram`}.${resto}` },
    { alcance: 'este', nome: 'Só este mês', texto: `${entrou === null ? `Não entra em ${nome}.` : `Os ${reais(entrou)} saem da conta de ${nome}.`} ${parcelada ? 'As outras parcelas continuam.' : `Em ${seguinte} volta.`}` },
  ];
  return { titulo: `Encerrar ${noMeio(descricao)}?`, opcoes, fechado: fechado && `${nomeDoMes(fechado)} já está fechado e não muda.` };
}

// Quanto das contas do mês é de cada pessoa: o que entrou, de quem pagou; o que falta, de quem costuma pagar.
// `null` quando há conta de alguém fora de `pessoas`: a soma não seria a do mês.
export function contasPorPessoa({ ocorrencias, lancamentos, pessoas }) {
  const doItem = new Map(lancamentos.filter(l => l.ocorrencia_id).map(l => [l.ocorrencia_id, l]));
  const linhas = ocorrencias.filter(o => !o.dispensada).map(o => ({ pessoa: doItem.get(o.id)?.pago_por ?? o.quem_paga, valor: doItem.get(o.id)?.valor_centavos ?? o.previsto_centavos, entrou: doItem.has(o.id) }));
  if (linhas.some(l => !pessoas.includes(l.pessoa))) return null;
  return pessoas.map(pessoa => {
    const dela = linhas.filter(l => l.pessoa === pessoa);
    return { pessoa, total: somar(dela, l => l.valor), falta: somar(dela.filter(l => !l.entrou), l => l.valor) };
  });
}

// O mês, dia a dia, com as contas de cada um. `falado`: a mesma coisa para o leitor de tela.
export function contasNosDias({ mes, ocorrencias, lancamentos, hoje }) {
  const doItem = new Map(lancamentos.filter(l => l.ocorrencia_id).map(l => [l.ocorrencia_id, l]));
  const ativas = ocorrencias.filter(o => !o.dispensada).sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  const valorDela = o => doItem.get(o.id)?.valor_centavos ?? o.previsto_centavos;
  const dias = [];
  for (let data = mes.inicio; data <= mes.fim; data = somarDias(data, 1)) {
    const dela = ativas.filter(o => o.dia === data);
    dias.push({ data, dia: partes(data)[2], hoje: data === hoje, valor: somar(dela, valorDela), contas: dela.map(o => ({ id: o.id, categoria: o.categoria, valor: valorDela(o), entrou: doItem.has(o.id) })) });
  }
  return { dias, falado: ativas.map(o => `Dia ${partes(o.dia)[2]}: ${o.descricao}, ${reais(valorDela(o))}${doItem.has(o.id) ? ', já entrou' : ''}.`).join(' ') };
}

// "Não teve este mês", na janela de preencher.
export const textosDeNaoTeve = ({ descricao, mes, previsto }) => ({
  titulo: `Não teve ${noMeio(descricao)} em ${nomeMinusculo(mes)}?`, texto: `Os ${reais(previsto)} previstos saem da conta do mês. Em ${proximoNome(mes)} ela volta.`,
});
