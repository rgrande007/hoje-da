// O que a tela da Casa mostra de um mês, e onde cada cartão fica no computador. Funções puras, sobre as contas e as frases de
// regrasCasa.js. Dinheiro em centavos.
import {
  acertoDaCasa, avisoDaFila, avisoDeQuemFechou, avisoDoMesTerminado, avisoDoRecusado, avisoParaResolver, contaDaCasa, diaDeBrasilia, diaPorExtenso,
  fraseDoAcerto, nomeDoMes, nomesDaCasa, iniciaisDaCasa, pessoasDoMes,
} from '../dados/regrasCasa.js';

const somar = (lista, valor) => lista.reduce((s, item) => s + valor(item), 0);
export const diaDe = l => l.dia ?? diaDeBrasilia(l.data);

// ─── Meses ──────────────────────────────────────────────────────────────────
// O mês de hoje, ou o último que existe: na virada, o mês novo chega com a próxima leitura.
export function mesDeAgora(meses, hoje) {
  return meses.find(m => m.inicio <= hoje && hoje <= m.fim) ?? [...meses].sort((a, b) => (a.inicio < b.inicio ? 1 : -1))[0] ?? null;
}

// O escolhido nas setas, ou o de agora: um id que não existe mais não prende a tela.
export const mesNaTela = (meses, id, hoje) => meses.find(m => m.id === id) ?? mesDeAgora(meses, hoje);

export function vizinhos(meses, id) {
  const emOrdem = [...meses].sort((a, b) => (a.inicio < b.inicio ? -1 : 1));
  const i = emOrdem.findIndex(m => m.id === id);
  return { anterior: emOrdem[i - 1] ?? null, proximo: i < 0 ? null : emOrdem[i + 1] ?? null };
}

// O retrato traz as listas dos meses abertos e dos três últimos; as dos outros vêm de `lerMes`. Os provisórios não contam.
export function vemNoRetrato(meses, mes) {
  if (mes.estado === 'aberto') return true;
  return meses.filter(m => !m.aguardando).sort((a, b) => (a.inicio < b.inicio ? 1 : -1)).slice(0, 3).some(m => m.id === mes.id);
}

// ─── Um mês, na visão de quem olha ──────────────────────────────────────────
// `listas`: `{ lancamentos, ocorrencias }` do mês, ou `null` enquanto não chegam: fechado, as somas guardadas bastam para o acerto.
// `quem`: 1 passa para 2, 2 passa para 1, ou `null`. Sem saber quem é quem, só o total: nunca um acerto errado.
// `casa`: com ela, o mês em que a Casa começou só conta os dias desde o começo (ver `contaDaCasa`).
export function visaoDoMesDaCasa({ mes, membros, eu, hoje, listas, transferencias, casa = null }) {
  const completo = { ...mes, ...pessoasDoMes(mes, membros) };
  const doMes = lista => (lista ?? []).filter(x => x.mes_id === mes.id);
  const lancamentos = doMes(listas?.lancamentos), ocorrencias = doMes(listas?.ocorrencias);
  const lado = eu === completo.pessoa_1 ? 1 : eu === completo.pessoa_2 ? 2 : null;
  const outra = (lado === 1 ? completo.pessoa_2 : lado === 2 ? completo.pessoa_1 : null) ?? null;
  const base = { mes: completo, lado, outra, lancamentos, ocorrencias, acontece: hoje >= mes.inicio && hoje <= mes.fim };
  try {
    const conta = contaDaCasa({ mes: completo, hoje, ocorrencias, lancamentos, desde: casa?.criado_em ? diaDeBrasilia(casa.criado_em) : null });
    if (mes.estado !== 'aberto') Object.assign(conta, { pago1: mes.pago_1_centavos ?? 0, pago2: mes.pago_2_centavos ?? 0, total: (mes.pago_1_centavos ?? 0) + (mes.pago_2_centavos ?? 0) });
    if (!lado) return { ...base, conta, frase: null, quem: null };
    const semAcerto = mes.escolha === 'sem_acerto';
    const acerto = acertoDaCasa({ mes: completo, pago1: conta.pago1, pago2: conta.pago2, transferencias });
    const { falta, transferido } = acerto;
    const momento = mes.estado !== 'aberto' ? mes.estado : hoje > mes.fim ? 'conferir' : 'aberto';
    const frase = fraseDoAcerto({ falta, transferido, eu: lado, outro: outra && nomeDaPessoa(outra, membros), momento, semAcerto });
    const saldo = falta || (momento === 'pago' ? transferido : 0);
    return { ...base, conta, frase, quem: frase.valor === null || !saldo ? null : saldo > 0 ? 1 : 2, acerto, falta, transferido, semAcerto, momento };
  } catch {
    const total = somar(lancamentos, l => l.valor_centavos);
    return { ...base, conta: { total, pago1: null, pago2: null, hojeDa: null, cota: null, livre: null, margem: null }, frase: null, quem: null };
  }
}

const nomeDaPessoa = (id, membros) => nomesDaCasa(membros.map(m => m.nome))[membros.findIndex(m => m.pessoa === id)] ?? 'a outra pessoa';

// Quem pagou, mesmo que já não esteja na Casa. `pessoas`: as de agora, de `pessoasDaCasa`.
export function acharPessoa(id, { pessoas, membros, eu }) {
  const deAgora = pessoas.find(p => p.pessoa === id);
  if (deAgora) return deAgora;
  const antiga = membros.find(m => m.pessoa === id);
  if (!antiga) return { pessoa: id, posicao: 2, nome: '', curto: 'Outra pessoa', inicial: '?', eu: false };
  return { ...antiga, curto: nomesDaCasa([antiga.nome])[0], inicial: iniciaisDaCasa([antiga.nome])[0], eu: antiga.pessoa === eu };
}

// ─── Como chegamos aqui ─────────────────────────────────────────────────────
// As linhas somam sempre o "Hoje ainda dá". `margemNaFaixa`: a faixa amarela já mostra a margem.
export function linhasDeHoje({ hojeDa, livre, cota, margem, comprasHoje }, margemNaFaixa = false) {
  if (hojeDa == null) return [];
  const compras = { id: 'compras', rotulo: 'Compras de hoje', valor: -comprasHoje + 0 };
  if (livre < 0) return [{ id: 'resto', rotulo: 'O que já tinha passado da meta', valor: margem }, compras]; // sem cota por dia
  return [
    ...(margem && !margemNaFaixa ? [{ id: 'margem', rotulo: margem > 0 ? 'Margem dos dias anteriores' : 'O que passou nos dias anteriores', valor: margem }] : []),
    { id: 'cota', rotulo: 'Cota de hoje da casa', valor: cota },
    compras,
  ];
}

// A conta inteira, da meta até o "Hoje ainda dá", para a janela que abre no número. `acao`: o que a linha abre para mudar.
export function contaInteira({ conta, mes }) {
  const { livre, cota, contas, dias, comprasHoje, hojeDa, contados = conta.dia } = conta, nome = nomeDoMes(mes).toLowerCase();
  if (hojeDa == null) return null;
  const teveCompra = comprasHoje !== 0 || conta.total !== 0;
  return {
    porDia: [
      { id: 'meta', rotulo: `Meta de ${nome}`, valor: mes.meta_centavos, acao: 'Mudar a meta' },
      { id: 'contas', rotulo: 'Contas e parcelas do mês', valor: -contas + 0, acao: contas ? 'Ver e mudar as contas' : 'Ver as contas' },
      livre < 0 ? { id: 'acima', rotulo: 'As contas passam da meta', valor: livre, forte: true } : { id: 'livre', rotulo: 'Fica para as compras', valor: livre, forte: true },
      ...(livre < 0 ? [] : [{ id: 'cota', rotulo: `Por dia, em ${dias} dias`, valor: cota, forte: true }]),
    ],
    hoje: linhasDeHoje(conta).map(l => (l.id === 'margem' ? { ...l, apoio: `${contados === 2 ? 'A cota de ontem' : `As cotas de ${contados - 1} dias`}, menos as compras até ontem` }
      : l.id === 'compras' && teveCompra ? { ...l, acao: 'Ver os lançamentos' } : l)),
  };
}

// ─── Rolagem ────────────────────────────────────────────────────────────────
// O que fica parado quando algo entra acima do que a pessoa lê. `antes`: os cartões e as linhas da lista, com `topo` e `fim` a partir do
// alto da janela; `ficaram`: os ids que continuam na tela. Lendo a lista (o cartão dela começa acima da janela), é a primeira linha à vista.
export function queFicaNoLugar({ cartoes, linhas }, ficaram) {
  const aVista = itens => itens.filter(c => c.fim > 0 && ficaram.includes(c.id)).sort((a, b) => a.topo - b.topo)[0];
  const lista = cartoes.find(c => c.id === 'lista');
  return (lista && lista.topo < 0 && lista.fim > 0 && aVista(linhas)) || aVista(cartoes) || null;
}

// ─── Listas ─────────────────────────────────────────────────────────────────
// O mais novo em cima; no mesmo instante, o que foi guardado por último.
export const maisNovosAntes = lancamentos => [...lancamentos].sort((a, b) =>
  (diaDe(a) === diaDe(b) ? 0 : diaDe(a) < diaDe(b) ? 1 : -1) || Date.parse(b.data) - Date.parse(a.data) || Date.parse(b.criado_em ?? b.data) - Date.parse(a.criado_em ?? a.data));

const HORA = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const vespera = dia => new Date(Date.parse(`${dia}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);

// "hoje, 10:15", "ontem", "dia 10", "28 de março". O meio-dia em ponto é de quem escolheu só o dia: não é uma hora.
export function quandoFoi(l, hoje) {
  const dia = diaDe(l), hora = HORA.format(new Date(l.data));
  const comHora = hora === '12:00' || l.origem === 'conta_fixa' ? '' : `, ${hora}`;
  if (dia === hoje) return `hoje${comHora}`;
  if (dia === vespera(hoje)) return `ontem${comHora}`;
  return dia.slice(0, 7) === hoje.slice(0, 7) ? `dia ${Number(dia.slice(8))}` : diaPorExtenso(dia);
}

// As maiores categorias; passando de `quantas`, a última linha junta o resto, com `id` nulo ("Outras categorias").
export function maioresCategorias(lancamentos, quantas = 4) {
  const somas = new Map();
  for (const l of lancamentos) somas.set(l.categoria, (somas.get(l.categoria) ?? 0) + l.valor_centavos);
  const lista = [...somas].map(([id, valor]) => ({ id, valor })).sort((a, b) => b.valor - a.valor);
  return lista.length <= quantas ? lista : [...lista.slice(0, quantas - 1), { id: null, valor: somar(lista.slice(quantas - 1), c => c.valor) }];
}

// ─── Avisos acima da folha ──────────────────────────────────────────────────
// Primeiro o que ficou de fora das contas, depois o envio, por último os meses a fechar ou a pagar. O mês que já está na tela não
// ganha cartão: a folha dele diz o mesmo. `faltouRede`: o último envio falhou. `adiados`: os que receberam "Agora não".
export function avisosDaCasa({ retrato, recusados = [], pendentes = 0, conectado = true, falhou = false, hoje, eu, mesId = null, adiados = [], rotuloDe }) {
  const { membros, meses, resolver, transferencias } = retrato;
  const mesDoDia = dia => meses.find(m => m.inicio <= dia && dia <= m.fim);
  const outra = membros.find(m => !m.saiu_em && m.pessoa !== eu);
  const lista = recusados.map(op => ({ tipo: 'recusado', id: op.id, op, ...avisoDoRecusado(op, { rotulo: rotuloDe(op.categoria) }) }));
  for (const item of resolver) {
    const mes = mesDoDia(diaDe(item));
    if (mes) lista.push({ tipo: 'resolver', id: item.id, item, mes, ...avisoParaResolver({ item, rotulo: rotuloDe(item.categoria), mes, membros, eu }) });
  }
  // Com internet, o envio leva um instante: só vira aviso se falhou
  if (!conectado || falhou) {
    const envio = avisoDaFila({ pendentes, conectado, outro: outra ? nomeDaPessoa(outra.pessoa, membros) : null });
    if (envio) lista.push({ tipo: 'envio', id: 'envio', acoes: [], ...envio });
  }
  const terminado = [...meses].sort((a, b) => (a.inicio < b.inicio ? -1 : 1)).find(m => m.id !== mesId && avisoDoMesTerminado({ mes: m, hoje, membros, eu }));
  if (terminado) lista.push({ tipo: 'terminou', id: terminado.id, mes: terminado, ...avisoDoMesTerminado({ mes: terminado, hoje, membros, eu }) });
  for (const mes of meses) {
    if (mes.estado !== 'fechado' || mes.id === mesId || adiados.includes(`${mes.id}:${mes.versao}`) || ![mes.pessoa_1, mes.pessoa_2].includes(eu)) continue;
    const { falta, transferido } = visaoDoMesDaCasa({ mes, membros, eu, hoje, listas: null, transferencias });
    const aviso = falta === undefined ? null : avisoDeQuemFechou({ mes, membros, eu, falta, transferido });
    if (aviso) lista.push({ tipo: 'fechou', id: mes.id, mes, ...aviso });
  }
  return lista;
}

// ─── Computador: onde cada cartão fica ──────────────────────────────────────
// Um cartão nunca é esticado em branco: só as linhas das listas crescem, até um limite. Por isso a altura de cada coluna tem um mínimo
// e um máximo, e o arranjo escolhido é o que deixa as colunas terminarem mais perto umas das outras. Com pouco conteúdo, são duas
// colunas ao centro. A folha é sempre a primeira, a meta vem no alto da segunda e a lista fecha a última (ou a segunda,
// quando as contas enchem a última).
export const LINHA = { folha: [40, 72], lista: [60, 84], contas: [60, 84], onde: [44, 64] };
export const LINHA_ALTA = { folha: [40, 96], lista: [60, 104], contas: [60, 96], onde: [44, 80] }; // num monitor alto, quase as do painel
const ALTA = 748, COM_AVISOS = 680; // do título ao pé numa janela de 860 px, e o que um aviso pode deixar
const TITULO = 60, ESPACO = 24, ULTIMOS = 4, MAIS = 56; // `MAIS`: o botão que mostra a lista inteira

// `alturas`: a da meta, da lista vazia e, na folha e nas contas, a parte que não é linha (contas 0: sem o cartão). `linhas`: quantas
// cada cartão tem. `arco`: quanto o desenho da meta ainda pode crescer. Num monitor alto (`ALTA`) as linhas e o arco crescem mais, as contas
// também podem ficar embaixo da folha, e conta contra o arranjo cada lançamento que ele esconde e a altura que deixa vazia. Ali as categorias
// podem ser três (`onde`), o cartão das contas pode mostrar uma a menos (`contasMin`), e a folha, sozinha na coluna dela, pode terminar antes das outras: é melhor do que a tela toda terminar cedo.
// `avisos`: quanto os avisos do alto já tiraram de `chao`. Eles não fazem um monitor alto virar baixo, enquanto sobra lugar para as colunas;
// ali, terminar cedo com lançamentos escondidos custa mais, e a coluna do meio pode ficar mais curta.
// `ondeOpcional`: com compras parceladas, "Para onde foi" (que a Análise também tem) sai se empurrar a tela para baixo.
export function arranjoDaCasa({ alturas, linhas: pedidas, chao, colunasMax = 3, arco = 0, avisos = 0, ondeOpcional = false }) {
  const alta = colunasMax === 3 && chao + avisos >= ALTA && chao >= COM_AVISOS, ate = (n, menos) => (alta && menos < n ? [n, menos] : [n]);
  const opcoes = ate(pedidas.contas, pedidas.contasMin ?? pedidas.contas).flatMap(contas => [...ate(pedidas.onde, 3), ...(ondeOpcional && pedidas.onde ? [0] : [])].map(onde => ({ ...pedidas, contas, onde })));
  return opcoes.map(linhas => umArranjo({ alturas, linhas, chao, colunasMax, arco, alta, avisos, a_menos: 12 * (pedidas.contas - linhas.contas) + (pedidas.onde && !linhas.onde ? 60 : 0) })).reduce((a, b) => (b.nota < a.nota ? b : a));
}
function umArranjo({ alturas, linhas, chao, colunasMax, arco, alta, avisos, a_menos }) {
  const LIMITE = alta ? LINHA_ALTA : LINHA, cresceArco = alta ? arco : 0, naLista = alta ? TITULO + 8 : TITULO;
  const doCartao = { ...alturas, onde: TITULO + 16 };
  const daLista = n => naLista + n * LINHA.lista[0] + (n < linhas.lista ? MAIS : 0);
  const poucos = Math.min(linhas.lista, ULTIMOS);
  const faixa = id => {
    if (id === 'lista') return linhas.lista ? [daLista(poucos), naLista + linhas.lista * LIMITE.lista[1]] : [alturas.listaVazia, alturas.listaVazia];
    if (id === 'meta') return [alturas.meta, alturas.meta + cresceArco];
    return LIMITE[id].map(l => doCartao[id] + (linhas[id] ?? 0) * l);
  };
  const medir = ids => ids.map(faixa).reduce(([a, b], [c, d]) => [a + c, b + d], [ESPACO * (ids.length - 1), ESPACO * (ids.length - 1)]);
  const cabemEm = (ids, alvo) => {
    let quantos = poucos;
    while (quantos < linhas.lista && medir(ids)[0] - daLista(poucos) + daLista(quantos + 1) <= alvo) quantos++;
    return quantos;
  };
  let melhor = null;
  for (const n of colunasMax === 3 ? [3, 2] : [2]) {
    for (const onde of linhas.onde ? [0, 1, 2].slice(0, n) : [null]) {
      for (const contas of alturas.contas ? (n === 3 ? (alta ? [1, 2, 0] : [1, 2]) : [0, 1]) : [null]) { // com três, embaixo da meta, com poucos lançamentos ao lado ou, num monitor alto, embaixo da folha
        const colunas = Array.from({ length: n }, () => []);
        colunas[0].push('folha');
        colunas[1].push('meta');
        if (contas !== null) colunas[contas].push('contas');
        if (onde !== null) colunas[onde].push('onde');
        colunas[contas === 2 ? 1 : n - 1].push('lista');
        const medidas = colunas.map(medir);
        const minimo = Math.max(...medidas.map(m => m[0])), daColunaDaLista = colunas.find(c => c.includes('lista'));
        const juntas = Math.max(minimo, Math.min(chao, ...medidas.map(m => m[1])));
        for (const alvo of alta && n === 3 ? new Set([juntas, ...medidas.map(m => Math.max(minimo, Math.min(chao, m[1])))]) : [juntas]) {
          const sobras = medidas.map(m => Math.max(0, alvo - m[1]));
          const desnivel = Math.max(...sobras.map((s, i) => (alta && i === 0 && colunas[0].length === 1 ? s * 0.35 : s)));
          const cabem = cabemEm(daColunaDaLista, alvo);
          const nota = desnivel + Math.max(0, alvo - chao) * (alta ? 4 : 0.5) + (n === 2 ? (alta ? 80 : 40) : 0) // empatando, a janela inteira
            + (alta ? 12 * Math.min(8, Math.min(linhas.lista, 12) - Math.min(12, cabem)) + (n === 3 ? Math.max(0, chao - alvo) / (alta && avisos && cabem < linhas.lista ? 1 : 4) : 0) : 0);
          if (!melhor || nota < melhor.nota) melhor = { nota, alvo, colunas, sobras };
        }
      }
    }
  }
  const { alvo, colunas, sobras } = melhor;
  const alturaDaLinha = {}, cheias = sobras.map(s => s <= ESPACO);
  let ultimos = poucos, arcoMaior = 0;
  for (const ids of colunas) {
    if (ids.includes('lista')) ultimos = cabemEm(ids, alvo);
    // o que falta para a coluna chegar ao alvo, dividido entre as linhas dela
    const crescem = ids.filter(id => LINHA[id] && linhas[id] > 0);
    const quantas = id => (id === 'lista' ? ultimos : linhas[id]);
    const minimo = medir(ids)[0] + (ids.includes('lista') && linhas.lista ? daLista(ultimos) - daLista(poucos) : 0);
    let falta = Math.max(0, alvo - minimo), abertas = crescem;
    for (const id of crescem) alturaDaLinha[id] = LIMITE[id][0];
    while (falta >= 1 && abertas.length) { // quem chega ao limite deixa o resto para as outras
      const porLinha = falta / (somar(abertas, quantas) || 1);
      for (const id of abertas) { const nova = Math.min(LIMITE[id][1], alturaDaLinha[id] + porLinha); falta -= (nova - alturaDaLinha[id]) * quantas(id); alturaDaLinha[id] = nova; }
      abertas = abertas.filter(id => alturaDaLinha[id] < LIMITE[id][1]);
    }
    for (const id of crescem) alturaDaLinha[id] = Math.floor(alturaDaLinha[id]);
    if (ids.includes('meta')) arcoMaior = Math.floor(Math.min(cresceArco, falta));
  }
  return { nota: melhor.nota + a_menos, contas: linhas.contas, colunas, alvo, cheias, ultimos, alturaDaLinha, arco: arcoMaior, onde: linhas.onde };
}
