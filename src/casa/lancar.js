// Lançar, editar, apagar e mudar de área um gasto, com a Casa ligada: o que a tela mostra e a ordem do que é gravado. Sem tela.
// As regras de dinheiro e as frases são de regrasCasa.js. Valores em centavos, dias "AAAA-MM-DD".
import { retratoComFila } from '../dados/casaSync.js';
import { ehUuid, estadoParaLinhas, novoUuid } from '../dados/converter.js';
import { idFixo } from '../dados/idFixo.js';
import {
  acertoDaCasa, avisoDeRepetido, avisoDoMesFechado, diaDeBrasilia, diaPorExtenso, instanteDoDia, metades, nomesDaCasa, pessoasDoMes, possivelRepetido, reais, textoDaResposta,
} from '../dados/regrasCasa.js';

export const OS_DOIS = 'os_dois';

// ─── O que a tela mostra ────────────────────────────────────────────────────
export const NO_COMPUTADOR = ['mercado', 'comer_fora', 'transporte', 'saude', 'luz', 'agua', 'lazer', 'pets', 'manutencao', 'assinaturas', 'vestuario'];
// As categorias à vista, antes de "Ver todas". A escolhida nunca fica escondida: entra no lugar da última.
export function categoriasAVista({ todas, ids, primeiras, escolhida }) {
  if (todas) return ids;
  return primeiras.includes(escolhida) ? primeiras : [...primeiras.slice(0, -1), escolhida];
}

// Por que "Meu" não pode ser escolhido, ou null. `ciclo`: 'aberto', 'terminou' ou null, sem ciclo. `item`: o gasto em edição.
export function porQueNaoMeu({ item, uid, ciclo }) {
  if (item?.lado === 'meu') return null;
  if (!ciclo) return 'Para usar o Meu, comece um ciclo antes.';
  if (!item) return ciclo === 'terminou' ? 'Seu ciclo terminou. Para lançar no Meu, comece o próximo.' : null;
  if (item.ocorrencia_id) return 'Este gasto é de uma conta que se repete, e fica na Casa.';
  return item.pago_por === uid ? null : 'Só quem pagou pode mudar este gasto para o Meu.';
}

// O botão que desbloqueia o Meu, ou null: só quando o que falta é o ciclo.
export function paraUsarOMeu({ item, uid, ciclo }) {
  if (!porQueNaoMeu({ item, uid, ciclo }) || porQueNaoMeu({ item, uid, ciclo: 'aberto' })) return null;
  return ciclo === 'terminou' ? 'Começar o próximo ciclo' : 'Começar meu ciclo';
}

// A última área que a pessoa escolheu em cada categoria.
export function lerAprendidas(armazenamento, chave) {
  try {
    const lido = JSON.parse(armazenamento.getItem(chave));
    return lido && typeof lido === 'object' && !Array.isArray(lido) ? lido : {};
  } catch { return {}; }
}
export function aprenderArea(armazenamento, chave, categoria, area) {
  try { armazenamento.setItem(chave, JSON.stringify({ ...lerAprendidas(armazenamento, chave), [categoria]: area })); } catch { /* a sugestão fica a de antes */ }
}

// Um lançamento do retrato, como o formulário o recebe.
export const itemDaCasa = l => ({
  lado: 'casa', id: l.id, versao: l.versao ?? 1, valor: l.valor_centavos, categoria: l.categoria, descricao: l.descricao ?? '', data: l.data,
  pago_por: l.pago_por, ocorrencia_id: l.ocorrencia_id ?? null, mes_id: l.mes_id,
});
// Um do Pessoal, que guarda reais.
export const itemMeu = t => ({ lado: 'meu', id: t.id, valor: Math.round(t.valor * 100), categoria: t.categoria, descricao: t.descricao ?? '', data: t.data });

// ─── Estado do Pessoal ──────────────────────────────────────────────────────
export const semOItem = id => estado => (estado.transacoes?.some(t => t.id === id) ? { ...estado, transacoes: estado.transacoes.filter(t => t.id !== id) } : estado);
// Só no ciclo para onde o banco o levou.
export const comOItem = (item, ciclo) => estado => (estado.cicloId !== ciclo || estado.transacoes.some(t => t.id === item.id) ? estado : {
  ...estado,
  transacoes: [...estado.transacoes, { id: item.id, tipo: 'gasto', valor: item.valor / 100, descricao: item.descricao, categoria: item.categoria, data: item.data }]
    .sort((a, b) => new Date(b.data) - new Date(a.data)),
});

// O lado do Pessoal, para `criarLancador`. `ler` e `mostrar`: o estado do app agora; `sincronizar` devolve o erro, se houve;
// `aplicarEdicao`: a do App, que recebe reais.
export function criarLadoDoMeu({ sinc, ler, mostrar, sincronizar, aplicarEdicao }) {
  const gravar = novo => { if (!sinc.guardar(novo)) return false; mostrar(novo); return true; };
  return {
    ciclo: () => (ler().configurado ? ler().cicloId : null),
    editar(id, c) {
      const { achou, estado } = aplicarEdicao(ler(), id, { valor: c.valor / 100, descricao: c.descricao, categoria: c.categoria, dataLancamento: c.dia });
      return !achou ? 'sumiu' : gravar(estado) ? 'salvo' : 'recusado';
    },
    // Como a conta o guarda
    linha: id => estadoParaLinhas(ler()).lancamentos.find(l => l.id === id) ?? null,
    async enviar() {
      const erro = await sincronizar();
      const { pendentes, adiadas, bloqueada } = sinc.situacao();
      return !erro && !bloqueada && pendentes <= adiadas;
    },
    mudar(fn) {
      const novo = sinc.mudarSemEnviar(ler(), fn);
      if (!novo) return gravar(fn(ler())); // há algo não anotado: vai como mudança comum, que no banco não acha o que mudar
      mostrar(novo);
      return true;
    },
    conferir() { sincronizar(); },
    usarACasa: sinc.usarACasa,
  };
}

// Os gastos que o aparelho ainda tem no Pessoal e já são da Casa: outra aba ou outro aparelho moveu, ou a resposta se perdeu.
export function jaSaoDaCasa(estado, retrato) {
  const daCasa = new Set([...(retrato?.lancamentos ?? []), ...(retrato?.resolver ?? [])].map(l => l.id));
  return (estado.transacoes ?? []).filter(t => daCasa.has(t.id)).map(t => t.id);
}

// ─── Recuperar uma cópia, ou trazer os dados do aparelho ────────────────────
// O que já é ou foi da Casa não entra de novo no Pessoal. `preparar`: dá a cada um o id com que entraria. Devolve
// `{ estado, ficaram }`, ou `{ falhou }` se o banco não respondeu: sem saber, nada entra.
export async function semOsDaCasa(estado, { perguntar, preparar = e => e }) {
  const ciclos = e => [e, ...(e.ciclosAnteriores ?? [])];
  const pares = []; // o id da cópia e o de depois de preparada, na mesma ordem
  const pronto = ciclos(preparar(estado));
  ciclos(estado).forEach((c, i) => (c.transacoes ?? []).forEach((t, j) => pares.push([t, t.id, pronto[i]?.transacoes?.[j]?.id])));
  const ids = [...new Set(pares.flatMap(([, a, b]) => [a, b]).filter(ehUuid).map(id => id.toLowerCase()))];
  if (!ids.length) return { estado, ficaram: 0 };
  const resposta = await perguntar(ids);
  if (resposta?.erro?.code === 'PGRST202') return { estado, ficaram: 0 }; // o banco ainda não tem a Casa: nada é dela
  if (!Array.isArray(resposta)) return { falhou: resposta ?? { situacao: 'erro' } };
  const daCasa = new Set(resposta.map(id => id.toLowerCase()));
  const fora = new Set(pares.filter(([, a, b]) => [a, b].some(id => typeof id === 'string' && daCasa.has(id.toLowerCase()))).map(([t]) => t));
  if (!fora.size) return { estado, ficaram: 0 };
  const limpar = c => ({ ...c, transacoes: (c.transacoes ?? []).filter(t => !fora.has(t)) });
  return { estado: { ...limpar(estado), ...(estado.ciclosAnteriores && { ciclosAnteriores: estado.ciclosAnteriores.map(limpar) }) }, ficaram: fora.size };
}

// ─── Gravar ─────────────────────────────────────────────────────────────────
// Cada formulário aberto tem um `pedido`, que esta parte altera: { item, noLugarDe } e o que ainda não foi confirmado. É por ele que,
// depois de uma resposta perdida, o próximo toque corrige o mesmo registro em vez de criar outro.
//   campos    { valor, categoria, descricao, dia, pagoPor, area }; `pagoPor` é o id de quem pagou ou OS_DOIS
//   escolha   o que a pessoa respondeu: { repetido: 'preencher' | 'lancar', reabrir, confirmado, versao }
// As respostas:
//   { fim: 'feito', texto }                              gravado: o formulário fecha
//   { fim: 'nao', texto }                                nada gravado, ou não se sabe: o formulário fica como está
//   { fim: 'perguntar', texto, sim, escolha }            a pessoa confirma, e a escolha volta com a resposta
//   { fim: 'repetido', aviso, achado, escolha }          "Este gasto já está na Casa?"
//   { fim: 'fechado', aviso, mes, escolha }              o mês da data já foi fechado
// `meu`: o lado do Pessoal, que é do App:
//   ciclo()              o id do ciclo aberto, ou null
//   editar(id, campos)   grava a edição no aparelho: 'salvo', 'sumiu' ou 'recusado'
//   linha(id)            o lançamento como a conta o guarda, ou null
//   enviar()             envia o que espera; verdadeiro só se tudo chegou à conta
//   mudar(fn)            aplica o que a conta já fez (ver mudarSemEnviar); falso se o aparelho recusar
//   conferir()           baixa a conta de novo, sem esperar
//   usarACasa(fn)        com quem o envio do Pessoal confere se um gasto já é da Casa (ver sessaoSync.js)
export function criarLancador({ casa, uid, meu }) {
  const executar = (nome, args) => casa.executar(nome, args);
  meu.usarACasa(ids => casa.quais(ids));
  const retrato = () => { const { retrato: lido, pendentes } = casa.situacao(); return retratoComFila(lido, pendentes); };
  const membros = () => retrato()?.membros ?? [];
  const mesDoDia = dia => retrato()?.meses.find(m => dia >= m.inicio && dia <= m.fim) ?? null;
  const mesDoId = id => retrato()?.meses.find(m => m.id === id) ?? null;
  const naCasa = id => retrato()?.lancamentos.find(l => l.id === id) ?? null;
  const dizer = (acao, r, mes = null) => textoDaResposta(acao, r, { eu: uid, membros: membros(), mes });
  const incerto = r => r?.situacao === 'sem_rede' || r?.situacao === 'erro' && !r.definitivo;
  const nao = texto => ({ fim: 'nao', texto });
  const feito = texto => ({ fim: 'feito', texto: `✅ ${texto}` });
  const outra = () => membros().find(m => !m.saiu_em && m.pessoa !== uid) ?? null;
  function nomeDaOutra() {
    const daqui = membros().filter(m => !m.saiu_em), i = daqui.findIndex(m => m.pessoa !== uid);
    return i < 0 ? 'a outra pessoa' : nomesDaCasa(daqui.map(m => m.nome ?? ''))[i];
  }

  const dataDe = (dia, original) => (original && diaDeBrasilia(original) === dia ? original
    : dia === casa.hoje() ? new Date(casa.agora()).toISOString() : instanteDoDia(dia));
  // Um clique duplo, ou um segundo toque com o primeiro a caminho, não grava duas vezes.
  async function umaPorVez(pedido, fn) {
    if (pedido.ocupado || pedido.acabou) return null;
    pedido.ocupado = true;
    try {
      const r = await fn();
      if (r.fim === 'feito') pedido.acabou = true;
      return r;
    } finally { pedido.ocupado = false; }
  }

  // Antes de gravar na Casa: a data serve? O mês só falta no retrato antes do começo da Casa, ou enquanto o novo não chega.
  function conferirData(dia) {
    if (dia > casa.hoje()) return nao(dizer('casa_lancar', { situacao: 'data_futura' }).texto);
    const primeiro = (retrato()?.meses ?? []).map(m => m.inicio).sort()[0];
    return primeiro && dia < primeiro ? nao(dizer('casa_lancar', { situacao: 'antes_do_inicio' }).texto) : null;
  }

  async function lancar(pedido, c, escolha) {
    if (pedido.preenchendo) return preencher(pedido, c, pedido.preenchendo);
    const ruim = conferirData(c.dia);
    if (ruim) return ruim;
    const mes = mesDoDia(c.dia);
    const fechado = Boolean(mes) && mes.estado !== 'aberto';
    if (fechado && !escolha.reabrir) return { fim: 'fechado', mes, aviso: avisoDoFechado(mes), escolha: { ...escolha, reabrir: true } };
    if (!escolha.repetido && mes) {
      const listas = fechado ? await casa.lerMes(mes.id) : retrato();
      if (!Array.isArray(listas?.lancamentos)) return nao(dizer('casa_reabrir', listas, mes).texto);
      const deste = lista => lista.filter(x => x.mes_id === mes.id);
      const achado = possivelRepetido({ valor: c.valor, categoria: c.categoria, descricao: c.descricao, data: c.dia }, { ocorrencias: deste(listas.ocorrencias ?? []), lancamentos: deste(listas.lancamentos) });
      if (achado) return { fim: 'repetido', achado, aviso: avisoDeRepetido(achado, mes), escolha: { ...escolha, conta: achado.tipo === 'preencher' ? achado.item : undefined } };
    }
    if (escolha.repetido === 'preencher') return preencher(pedido, c, escolha.conta);
    if (fechado) {
      // Perdida a resposta, o próximo toque acha o mês já aberto, e segue
      const r = await executar('casa_reabrir', { p_mes: mes.id, p_versao: mes.versao });
      if (!['reaberto', 'ja_aberto'].includes(r.situacao)) return nao(dizer('casa_reabrir', r, mes).texto);
    }
    const base = { categoria: c.categoria, descricao: c.descricao, data: dataDe(c.dia, pedido.data) };
    const meia = c.pagoPor === OS_DOIS && metades(c.valor);
    const partes = meia ? [{ ...base, valor: meia.meu, pagoPor: uid }, { ...base, valor: meia.outro, pagoPor: outra()?.pessoa }] : [{ ...base, valor: c.valor, pagoPor: c.pagoPor === OS_DOIS ? uid : c.pagoPor }];
    if (partes.some(p => !membros().some(m => !m.saiu_em && m.pessoa === p.pagoPor))) return nao('Quem pagou não está mais na Casa. Escolha de novo.');
    try {
      const noLugar = { noLugarDe: pedido.noLugarDe };
      if ((meia ? casa.lancarPartes(partes, noLugar) : casa.lancar(partes[0], noLugar)) === null) return nao('Este gasto já foi resolvido em outra janela. Nada foi lançado agora.');
    } catch { return nao('Não foi possível salvar neste aparelho. O que você digitou continua aqui.'); }
    return feito(`Gasto de ${reais(c.valor)} lançado na Casa`);
  }

  function avisoDoFechado(mes) {
    const completo = { ...mes, ...pessoasDoMes(mes, membros()) };
    const { falta, transferido } = acertoDaCasa({ mes: completo, pago1: mes.pago_1_centavos ?? 0, pago2: mes.pago_2_centavos ?? 0, transferencias: retrato().transferencias });
    const outro = nomeDaOutra();
    return avisoDoMesFechado({ mes: completo, falta, transferido, eu: uid === completo.pessoa_1 ? 1 : 2, outro, semAcerto: mes.escolha === 'sem_acerto' });
  }

  // Uma conta tem um lançamento só. Perdida a resposta, ela pode já estar preenchida com o que foi enviado antes.
  async function preencher(pedido, c, conta) {
    if (c.pagoPor === OS_DOIS) return nao('Uma conta fica com uma pessoa só. Escolha quem pagou.');
    const mes = mesDoId(conta.mes_id);
    const agora = retrato()?.ocorrencias.find(o => o.id === conta.id) ?? conta;
    const r = await executar('casa_preencher', { p_ocorrencia: conta.id, p_versao: agora.versao, p_valor: c.valor, p_pago_por: c.pagoPor, p_data: dataDe(c.dia) });
    if (incerto(r)) { pedido.preenchendo = conta; return nao(dizer('casa_preencher', r, mes).texto); }
    if (r.situacao === 'preenchida') return feito(`${conta.descricao || 'Conta'}: ${reais(c.valor)} na Casa`);
    if (r.situacao === 'ja_preenchida' && pedido.preenchendo && r.lancamento?.criado_por === uid) {
      const l = r.lancamento;
      pedido.preenchendo = null;
      pedido.item = { ...itemDaCasa(l), descricao: l.descricao };
      const resposta = await editar(pedido, { ...c, descricao: c.descricao || l.descricao }, {});
      return resposta.fim === 'feito' ? feito(`${conta.descricao || 'Conta'}: ${reais(c.valor)} na Casa`) : resposta;
    }
    if (pedido.preenchendo && !incerto(r)) pedido.preenchendo = null;
    return nao(dizer('casa_preencher', r, mes).texto);
  }

  const iguais = (a, b) => a.valor_centavos === b.p_valor && a.categoria === b.p_categoria && a.descricao === b.p_descricao
    && Date.parse(a.data) === Date.parse(b.p_data) && a.pago_por === b.p_pago_por;
  // A versão mudou porque uma edição desta pessoa chegou e a resposta se perdeu: não é "outra pessoa mudou".
  const foiEu = (pedido, atual) => atual?.alterado_por === uid && (pedido.semResposta ?? []).some(e => iguais(atual, e));
  // Chama com a versão conhecida e, se a diferença é só uma edição nossa sem resposta, chama de novo com a de agora.
  async function comVersao(pedido, nome, args, escolha) {
    let p_versao = escolha.versao ?? pedido.item.versao;
    let r = await executar(nome, { ...args, p_versao });
    for (let n = 0; n < 2 && r.situacao === 'mudou' && foiEu(pedido, r.atual); n++) {
      pedido.item = itemDaCasa(r.atual);
      p_versao = r.atual.versao;
      r = await executar(nome, { ...args, p_versao });
    }
    return r;
  }
  const perguntarDeNovo = (acao, r, sim, escolha) => ({ fim: 'perguntar', texto: dizer(acao, r).texto, sim, escolha: { ...escolha, versao: r.atual.versao, atual: r.atual } });

  async function editar(pedido, c, escolha) {
    const { item } = pedido;
    const ruim = conferirData(c.dia);
    if (ruim) return ruim;
    const enviado = { p_id: item.id, p_valor: c.valor, p_categoria: c.categoria, p_descricao: c.descricao, p_data: dataDe(c.dia, item.data), p_pago_por: c.pagoPor };
    const r = await comVersao(pedido, 'casa_editar', enviado, escolha);
    if (incerto(r)) {
      pedido.semResposta = [...(pedido.semResposta ?? []), enviado];
      return nao(dizer('casa_editar', r).texto);
    }
    if (r.situacao === 'salvo') return feito('Lançamento atualizado');
    if (r.situacao === 'mudou') return perguntarDeNovo('casa_editar', r, 'Salvar o meu', escolha);
    const destino = mesDoDia(c.dia), deAntes = mesDoId(item.mes_id);
    return nao(dizer('casa_editar', r, deAntes && deAntes.estado !== 'aberto' ? deAntes : destino).texto);
  }

  // Depois de uma mudança sem resposta: de que lado o gasto está? Devolve null se não deu para saber.
  async function conferirLado(pedido) {
    const { item } = pedido;
    const r = await executar('casa_quais', { p_ids: [item.id] });
    if (!Array.isArray(r)) return nao(dizer('casa_mover_para_casa', r).texto);
    if (r.includes(item.id)) {
      if (item.lado === 'meu' && !chegouNaCasa(pedido)) return nao('Não foi possível salvar neste aparelho.');
    } else if (item.lado === 'casa' && !chegouNoMeu(pedido)) return nao('Não foi possível salvar neste aparelho.');
    pedido.mudando = false;
    return null;
  }
  function chegouNaCasa(pedido) {
    const { item } = pedido;
    if (!meu.mudar(semOItem(item.id))) return false;
    meu.conferir();
    pedido.item = itemDaCasa(naCasa(item.id) ?? { ...item, valor_centavos: item.valor, pago_por: uid, versao: 1 });
    pedido.pedidoDeMudanca = null;
    return true;
  }
  function chegouNoMeu(pedido) {
    const { item } = pedido;
    if (!meu.mudar(comOItem(item, pedido.ciclo))) return false;
    casa.tirar(item.id);
    meu.conferir();
    pedido.item = { lado: 'meu', id: item.id, valor: item.valor, categoria: item.categoria, descricao: item.descricao, data: item.data };
    pedido.pedidoDeMudanca = null;
    return true;
  }

  // Do Meu para a Casa. O que foi editado é salvo antes, ainda no Meu: o texto antigo nunca chega a aparecer para a outra pessoa.
  async function paraCasa(pedido, c, escolha) {
    const { item } = pedido;
    const ruim = conferirData(c.dia);
    if (ruim) return ruim;
    const mes = mesDoDia(c.dia);
    if (mes && mes.estado !== 'aberto') return nao(dizer('casa_mover_para_casa', { situacao: 'mes_fechado' }, mes).texto);
    if (outra() && !escolha.confirmado) return { fim: 'perguntar', texto: `${inicial(nomeDaOutra())} vai ver este gasto.`, sim: 'Mudar para Casa', escolha: { ...escolha, confirmado: true } };
    const salvo = meu.editar(item.id, c);
    if (salvo === 'recusado') return nao('Não foi possível salvar neste aparelho. O gasto continua no Meu.');
    if (salvo === 'sumiu') return nao(dizer('casa_mover_para_casa', { situacao: 'sumiu' }).texto);
    // O que a pessoa viu, antes de o envio trazer o que outro aparelho dela tenha mudado: o banco só move se ainda for isso.
    const visto = meu.linha(item.id);
    if (!visto) return nao(dizer('casa_mover_para_casa', { situacao: 'nao_pode' }).texto);
    if (!await meu.enviar()) return nao('Sem resposta da sua conta agora. O gasto continua no Meu, e a mudança para a Casa precisa de internet.');
    pedido.pedidoDeMudanca ??= novoUuid();
    const r = await executar('casa_mover_para_casa', {
      p_id: item.id, p_pedido: pedido.pedidoDeMudanca, p_valor: visto.valor_centavos, p_categoria: visto.categoria ?? null, p_descricao: visto.descricao, p_data: visto.data,
    });
    if (incerto(r)) {
      pedido.mudando = true;
      return nao('Sem resposta agora. Não dá para saber se o gasto já foi para a Casa: toque de novo quando a internet voltar.');
    }
    if (r.situacao !== 'movido') {
      pedido.pedidoDeMudanca = null;
      if (r.situacao === 'mudou') {
        await meu.enviar(); // traz o que o outro aparelho gravou: o "sim" salva por cima disso, e só então move
        return { fim: 'perguntar', texto: `${oQueMudou(visto, r.atual)} Mudar para Casa como está aqui?`, sim: 'Mudar para Casa', escolha: { ...escolha, confirmado: true } };
      }
      return nao(dizer('casa_mover_para_casa', r, mes).texto);
    }
    pedido.item = { ...item, ...comoItem(c, item) };
    if (!chegouNaCasa(pedido)) return nao('O gasto já é da Casa, mas este aparelho não conseguiu salvar. Libere espaço e toque de novo.');
    return terminarNaCasa(pedido, c);
  }
  // Já na Casa: falta o que o Meu não guarda (quem pagou), ou o que foi digitado depois de uma resposta perdida.
  async function terminarNaCasa(pedido, c) {
    const { item } = pedido;
    const falta = item.pago_por !== c.pagoPor || item.valor !== c.valor || item.categoria !== c.categoria || item.descricao !== c.descricao || diaDeBrasilia(item.data) !== c.dia;
    if (!falta) return feito('O gasto agora é da Casa');
    const r = await editar(pedido, c, {});
    return r.fim === 'feito' ? feito('O gasto agora é da Casa') : { ...r, texto: `O gasto já é da Casa, mas falta salvar a mudança. ${r.texto}` };
  }
  const comoItem = (c, item) => ({ valor: c.valor, categoria: c.categoria, descricao: c.descricao, data: dataDe(c.dia, item.data) });

  // Da Casa para o Meu. Aqui a ordem é a contrária: primeiro volta, e o que foi digitado só é salvo depois, onde só a pessoa vê.
  async function paraMeu(pedido, c, escolha) {
    const { item } = pedido;
    const motivo = porQueNaoMeu({ item, uid, ciclo: meu.ciclo() && 'aberto' });
    if (motivo) return nao(motivo);
    if (outra() && !escolha.confirmado) return { fim: 'perguntar', texto: `Ele some para ${nomeDaOutra()}.`, sim: 'Mudar para Meu', escolha: { ...escolha, confirmado: true } };
    pedido.ciclo = meu.ciclo();
    if (escolha.atual) pedido.item = itemDaCasa(escolha.atual);
    const r = await comVersao(pedido, 'casa_mover_para_meu', { p_id: item.id, p_ciclo: pedido.ciclo }, escolha);
    if (incerto(r)) {
      pedido.mudando = true;
      return nao('Sem resposta agora. Não dá para saber se o gasto já voltou para o Meu: toque de novo quando a internet voltar.');
    }
    if (r.situacao === 'mudou') return perguntarDeNovo('casa_mover_para_meu', r, 'Mudar para Meu', escolha);
    if (r.situacao !== 'movido') return nao(dizer('casa_mover_para_meu', r, mesDoId(item.mes_id)).texto);
    if (!chegouNoMeu(pedido)) return nao('O gasto já é só seu, mas este aparelho não conseguiu salvar. Libere espaço e toque de novo.');
    return terminarNoMeu(pedido, c);
  }
  function terminarNoMeu(pedido, c) {
    const r = meu.editar(pedido.item.id, c);
    return r === 'salvo' ? feito('O gasto agora é só seu') : nao('O gasto já é só seu, mas falta salvar o que você mudou.');
  }

  return {
    // Decide pelo lado em que o gasto está e pelo escolhido.
    salvar: (pedido, campos, escolha = {}) => umaPorVez(pedido, async () => {
      const c = { ...campos, descricao: campos.descricao.trim() };
      if (!pedido.item && pedido.preenchendo && c.area === 'meu') return nao('Não dá para saber se a conta já foi preenchida na Casa. Deixe em Casa e toque de novo.');
      if (!pedido.item) return lancar(pedido, c, escolha);
      const mudava = pedido.mudando;
      if (mudava) {
        const semResposta = await conferirLado(pedido);
        if (semResposta) return semResposta;
      }
      const { lado } = pedido.item;
      if (lado === 'casa') return c.area === 'meu' ? paraMeu(pedido, c, escolha) : mudava ? terminarNaCasa(pedido, c) : editar(pedido, c, escolha);
      return c.area === 'casa' ? paraCasa(pedido, c, { ...escolha, confirmado: escolha.confirmado || mudava }) : terminarNoMeu(pedido, c);
    }),

    // `pedido.item` é o lançamento da Casa. Quem chama já perguntou, sempre, e não há "Desfazer": o gasto voltaria
    // com outro id, em dobro se a outra pessoa também desfizesse ou já o tivesse levado para o Meu dela.
    apagar: (pedido, escolha = {}) => umaPorVez(pedido, async () => {
      const r = await comVersao(pedido, 'casa_apagar', { p_id: pedido.item.id }, escolha);
      if (r.situacao === 'mudou') return perguntarDeNovo('casa_apagar', r, 'Apagar', escolha);
      if (r.situacao !== 'apagado') return nao(dizer('casa_apagar', r, mesDoId(pedido.item.mes_id)).texto);
      return { fim: 'feito', texto: 'Lançamento apagado' };
    }),

    jaSaoDaCasa: estado => jaSaoDaCasa(estado, casa.situacao().retrato),
    // O id com que um recusado entra no Meu: o mesmo em todas as abas e aparelhos, para não entrar duas vezes.
    idNoMeu: recusado => idFixo(uid, ['no meu', recusado]),
  };
}

const inicial = t => t.charAt(0).toUpperCase() + t.slice(1);

// O que outro aparelho da mesma pessoa mudou num gasto do Meu, só com o que é diferente do que ela viu aqui.
function oQueMudou(visto, atual) {
  const curto = atual.descricao.length > 30 ? `${atual.descricao.slice(0, 30).trim()}…` : atual.descricao, dia = diaDeBrasilia(atual.data);
  const novo = [
    atual.descricao !== visto.descricao && (curto ? `“${curto}”` : 'sem descrição'),
    atual.valor_centavos !== visto.valor_centavos && reais(atual.valor_centavos),
    dia !== diaDeBrasilia(visto.data) && diaPorExtenso(dia),
  ].filter(Boolean).join(', ');
  return novo ? `Em outro aparelho, este gasto agora é: ${novo}.` : `Este gasto mudou ${(atual.categoria ?? null) !== (visto.categoria ?? null) ? 'de categoria' : 'de horário'} em outro aparelho.`;
}
