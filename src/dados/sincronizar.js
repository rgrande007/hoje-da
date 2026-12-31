// Envio da fila local, download do estado e importação do que já está no aparelho.
// O acesso ao banco vem injetado em `api`:
//   salvar(tabela, linhas)  insere ou atualiza pelo id
//   apagar(tabela, ids)     apagar um ciclo leva junto os lançamentos dele
//   listar(tabela)          todas as linhas da conta
//   lerPerfil() / salvarPerfil(campos)
// Falhas são lançadas; `erro.semRede === true` quando for falta de conexão.
import { aplicarMudancas, ehUuid, estadoParaLinhas, garantirIds, linhasParaEstado, mapaDaConta, preferenciasDoPerfil } from './converter.js';
import { colunaDoPerfil, ehPreferencia } from './estadoLocal.js';
import { ehIdFixo, idFixo } from './idFixo.js';

// Operações do começo da fila que cabem numa só chamada: vizinhas, da mesma tabela e tipo, sem
// repetir id (o banco recusa mexer duas vezes na mesma linha num único upsert).
function proximoLote(ops) {
  const [{ tipo, tabela }] = ops;
  if (tabela === 'perfis') return ops.slice(0, 1);
  const ids = new Set();
  for (const op of ops) {
    const id = op.linha?.id ?? op.id;
    if (op.tipo !== tipo || op.tabela !== tabela || ids.has(id)) break;
    ids.add(id);
  }
  return ops.slice(0, ids.size);
}

// A operação do planejado ou dos grupos traz só as categorias que mudaram: lê o mapa da conta e devolve o mapa
// inteiro para gravar. As outras categorias ficam como estão, inclusive as que este app não conhece, e repetir dá no
// mesmo. Sem uma leitura completa não há `linha`: `falta` diz que a conta não tem a coluna, e `erro`, que a leitura falhou.
async function juntarAConta(api, op) {
  const coluna = colunaDoPerfil(op);
  try {
    const perfil = await api.lerPerfil();
    if (!perfil) return { erro: Object.assign(new Error('Conta sem perfil'), { code: '42501' }) }; // sem acesso
    const mapa = mapaDaConta(perfil, coluna);
    return mapa ? { linha: { [coluna]: aplicarMudancas(mapa, op.linha[coluna]) } } : { falta: true };
  } catch (erro) {
    return { erro };
  }
}

function enviarLote(api, lote) {
  const [{ tipo, tabela, linha }] = lote;
  if (tabela === 'perfis') return api.salvarPerfil(linha);
  return tipo === 'salvar'
    ? api.salvar(tabela, lote.map(op => op.linha))
    : api.apagar(tabela, lote.map(op => op.id));
}

// O banco recusou os dados (códigos do Postgres: 22 valor inválido, 23 restrição, 42 permissão). Falta
// de rede, servidor fora do ar e sessão encerrada não são recusa: a mesma operação pode passar depois.
export const foiRecusada = erro => Boolean(erro) && !erro.semRede && /^(22|23|42)\w{3}$/.test(erro.code);

// A conta ainda não tem a coluna: PGRST204 é a API dizendo isso, 42703 é o Postgres.
const faltaColuna = erro => ['PGRST204', '42703'].includes(erro.code);

// Leva as operações destas colunas para o fim da fila, na ordem em que estavam. Elas não dependem de nada
// que vem depois, e nada depende delas. `semColuna`: as que esperam a conta ter onde guardar.
function adiar(fila, paradas, semColuna) {
  const espera = op => paradas.has(colunaDoPerfil(op));
  const ops = fila.ler();
  fila.trocar([...ops.filter(op => !espera(op)), ...ops.filter(espera).map(op => semColuna.has(colunaDoPerfil(op)) ? { ...op, adiada: true } : op)]);
}

// O planejado e os grupos nunca seguram o resto. Enquanto a conta não tem as colunas deles, ou se o perfil não pôde
// ser lido, esperam no fim da fila, e cada envio tenta de novo; a falha de leitura é devolvida depois de o resto passar.
// No mais, para na primeira falha: seguir adiante poderia, por exemplo, apagar um ciclo (e em cascata os
// lançamentos) sem que o salvar anterior tivesse chegado ao banco.
async function esvaziar(api, fila) {
  let enviadas = 0;
  let maximo = Infinity;
  let ops;
  let erroDeLeitura = null;
  const semColuna = new Set();
  const paradas = new Set(); // as de `semColuna` e as que não puderam ser lidas
  try {
    for (ops = fila.ler(); !ops.every(op => paradas.has(colunaDoPerfil(op))); ops = fila.ler()) {
      if (paradas.has(colunaDoPerfil(ops[0]))) { adiar(fila, paradas, semColuna); continue; }
      let lote = proximoLote(ops).slice(0, maximo);
      const coluna = ehPreferencia(ops[0]) ? colunaDoPerfil(ops[0]) : null;
      if (coluna) {
        const { linha, falta, erro } = await juntarAConta(api, ops[0]);
        if (!linha) {
          paradas.add(coluna);
          if (falta) semColuna.add(coluna);
          else erroDeLeitura ??= erro;
          adiar(fila, paradas, semColuna);
          continue;
        }
        lote = [{ ...ops[0], linha }];
      }
      try {
        await enviarLote(api, lote);
      } catch (erro) {
        if (coluna && faltaColuna(erro)) {
          paradas.add(coluna);
          semColuna.add(coluna);
          adiar(fila, paradas, semColuna);
          continue;
        }
        // Uma linha ruim faz o banco recusar o lote todo: divide até ela ficar sozinha na frente.
        if (lote.length === 1 || !foiRecusada(erro)) throw erro;
        maximo = Math.ceil(lote.length / 2);
        continue;
      }
      enviadas += lote.length;
      fila.retirar(lote.length);
    }
    if (erroDeLeitura) throw erroDeLeitura;
  } catch (erro) {
    // Se foi o próprio armazenamento que falhou, contar a fila falha de novo.
    let pendentes = null;
    try {
      pendentes = fila.tamanho();
    } catch { /* fica null */ }
    return { enviadas, pendentes, erro };
  }
  return { enviadas, pendentes: ops.length }; // só o que foi adiado
}

const emAndamento = new WeakMap();

// Nunca lança. Chamada durante um envio da mesma fila devolve o envio em andamento: dois ao
// mesmo tempo retirariam da fila operações que não foram enviadas.
export function enviarFila(api, fila) {
  let envio = emAndamento.get(fila);
  if (!envio) {
    envio = esvaziar(api, fila).finally(() => emAndamento.delete(fila));
    emAndamento.set(fila, envio);
  }
  return envio;
}

export async function baixarEstado(api) {
  const [ciclos, lancamentos, perfil] = await Promise.all(
    [api.listar('ciclos'), api.listar('lancamentos'), api.lerPerfil()]);
  return {
    ...linhasParaEstado({ ciclos, lancamentos, saldoPendenteCentavos: perfil?.saldo_pendente_centavos ?? 0 }),
    ...preferenciasDoPerfil(perfil),
  };
}

// `periodo`: datas do primeiro e do último lançamento, ou null se não há nenhum.
export function resumoLocal(estadoLocal) {
  const { ciclos, lancamentos } = estadoParaLinhas(estadoLocal);
  const datas = lancamentos.map(l => l.data).sort((a, b) => new Date(a) - new Date(b));
  return { lancamentos: lancamentos.length, ciclos: ciclos.length, periodo: datas.length ? [datas[0], datas.at(-1)] : null };
}

// O ciclo atual do aparelho entra como encerrado quando a conta já tem um aberto.
function encerrar(ciclo, lancamentos) {
  const somar = tipo => lancamentos
    .filter(l => l.ciclo_id === ciclo.id && l.tipo === tipo)
    .reduce((soma, l) => soma + l.valor_centavos, 0);
  const gastos = somar('gasto');
  const entradas = somar('extra');
  return {
    ...ciclo,
    encerrado_em: new Date().toISOString(),
    total_gastos_centavos: gastos,
    total_entradas_centavos: entradas,
    saldo_final_centavos: ciclo.valor_livre_centavos + entradas - gastos,
  };
}

const minusculo = id => String(id).toLowerCase(); // para o banco, maiúsculas não diferenciam uuid
const instante = data => data ? new Date(data).getTime() : null; // data inválida vira null no JSON
const centavos = valor => Math.round(Number(valor) * 100);

// O que identifica cada item na conta do id (ver idFixo).
const partesDoCiclo = ({ id, dataInicio, dataFim, diasDoMes, valorMensal }) =>
  ['ciclo', instante(dataInicio), instante(dataFim), Math.round(Number(diasDoMes)), centavos(valorMensal), id ? minusculo(id) : null];
const partesDoLancamento = ({ id, tipo, valor, descricao, data }) =>
  id ? ['lancamento', minusculo(id)] : ['lancamento', null, tipo, centavos(valor), descricao, instante(data)];

// O estado com todos os ids em uuid e sem repetidos. Fica com o id que tem quem já tem um uuid, a não ser
// que `trocar(id, calculado)` diga para usar o calculado. Num id repetido (um backup juntado à mão, por
// exemplo, que o banco recusaria toda vez) a primeira ocorrência fica com ele, e as outras ganham o seu.
function comIdsFixos(state, uid, trocar = () => false) {
  const criarFiltro = partesDe => {
    const vistos = new Set();
    return item => {
      const partes = partesDe(item);
      const calculado = idFixo(uid, partes);
      let id = ehUuid(item.id) && !trocar(item.id, calculado) ? item.id : calculado;
      for (let vez = 2; vistos.has(minusculo(id)); vez++) id = idFixo(uid, [...partes, vez]);
      vistos.add(minusculo(id));
      return id;
    };
  };
  const idDoCiclo = criarFiltro(partesDoCiclo);
  const idDoLancamento = criarFiltro(partesDoLancamento);
  const lancamentos = lista => lista.map(t => ({ ...t, id: idDoLancamento(t) }));
  const novo = { ...state };
  // O ciclo atual vem antes: num id repetido, tem preferência.
  if (state.configurado) novo.cicloId = idDoCiclo({ ...state, id: state.cicloId, dataFim: null });
  if (state.transacoes) novo.transacoes = lancamentos(state.transacoes);
  if (state.ciclosAnteriores) {
    novo.ciclosAnteriores = state.ciclosAnteriores.map(c =>
      ({ ...c, id: idDoCiclo(c), ...(c.transacoes && { transacoes: lancamentos(c.transacoes) }) }));
  }
  return novo;
}

// Cópia do estado pronta para importar: todos com id e sem id repetido. Não altera o recebido, aplicada
// de novo devolve o mesmo, e a mesma cópia em outro aparelho da pessoa `uid` ganha os mesmos ids.
export const prepararImportacao = (estadoLocal, uid) => garantirIds(comIdsFixos(structuredClone(estadoLocal), uid));

// O que a conta (`naConta`) já tem com o id calculado para esta pessoa, por ter vindo de um backup ou de uma
// troca de ids, passa a usar esse id.
const reconhecer = (preparo, naConta, uid) =>
  comIdsFixos(preparo, uid, (id, calculado) => !naConta.has(minusculo(id)) && naConta.has(calculado));

// Id com que o ciclo atual do aparelho entraria na conta que tem os ids `naConta`.
export const idDoCicloAtual = (estado, naConta, uid) =>
  reconhecer(prepararImportacao({ ...estado, transacoes: [], ciclosAnteriores: [] }, uid), naConta, uid).cicloId;

// Só o que não está na conta e não foi calculado para esta pessoa pode ser de outra.
const podeSerDeOutra = (naConta, uid) => id => !naConta.has(minusculo(id)) && !ehIdFixo(id, uid);

// Backup pronto para entrar no lugar de `atual`, o estado da pessoa neste aparelho. O que ela já tem mantém
// o id; o resto pode ser de outra conta, que recusaria as linhas, e ganha o calculado.
export function prepararRestauracao(backup, atual, uid) {
  const { idsTrocados, ...preparo } = prepararImportacao(backup, uid);
  const anteriores = atual.ciclosAnteriores || [];
  const meus = new Set([atual.cicloId, ...anteriores.map(c => c.id), ...[atual, ...anteriores].flatMap(c => (c.transacoes || []).map(t => t.id))]
    .filter(Boolean).map(minusculo));
  return comIdsFixos(preparo, uid, podeSerDeOutra(meus, uid));
}

// Ids do que já está na conta, em minúsculas, ou null se ela não responde como de quem tem acesso: sem
// acesso o banco devolve listas vazias, e tudo pareceria faltar. Por isso o perfil é lido por último.
export async function idsNaConta(api) {
  const linhas = [...await api.listar('ciclos'), ...await api.listar('lancamentos')];
  return await api.lerPerfil() ? new Set(linhas.map(l => minusculo(l.id))) : null;
}

// Os ids são únicos no banco inteiro: se outra conta já trouxe a mesma cópia, as linhas dela têm estes
// ids e o banco recusa as nossas. Aqui, o que ainda não está na conta (`naConta`) ganha o id calculado para
// esta pessoa; os lançamentos ficam dentro do ciclo deles, então seguem o id dele. Uma vez basta, porque
// nenhuma outra conta tem um id calculado para esta: a marca faz a próxima chamada devolver o mesmo.
export const trocarIds = (preparo, naConta, uid) =>
  preparo.idsTrocados ? preparo : { ...comIdsFixos(preparo, uid, podeSerDeOutra(naConta, uid)), idsTrocados: true };

// Contrato para não duplicar: os ids que faltam (ou se repetem) são calculados no preparo, sempre os
// mesmos para a mesma cópia. Quem chama grava `prepararImportacao(estado, uid)` ANTES da primeira chamada
// (fora da cópia antiga, que não se altera) e passa sempre esse estado salvo, sem relê-lo do aparelho:
// assim repetir é seguro mesmo que o app feche no meio e a cópia mude. O estado salvo não pode ser
// editado entre as tentativas: o que mudar no aparelho não é reenviado, e encerrar um ciclo deixa a
// conta errada.
// O estado usado também volta em `estadoComIds`, no resultado ou no erro lançado; o erro traz ainda
// `saldoPendente`, como estava quando a importação parou.
// Só entra o que a conta ainda não tem: repetir não desfaz o que já foi editado no banco.
// `lancamentos` e `ciclos` contam o que o aparelho tem e agora está na conta; `ignorados`, os
// lançamentos que o banco recusaria. `saldoPendente`: 'gravado'; 'mantido_da_conta' (a conta já
// tinha saldo ou histórico e ficou como estava — não quer dizer que o valor do aparelho foi
// recusado: numa repetição, pode ser o que esta importação gravou); ou 'nenhum' (o aparelho não
// tinha). Só é gravado em conta sem nenhum ciclo e com saldo zero; fora disso, poderia contar de
// novo um dinheiro já usado.
export async function importarLocal(api, estadoLocal, uid) {
  let estadoComIds = prepararImportacao(estadoLocal, uid);
  let saldoPendente = 'nenhum';
  try {
    const [ciclosDaConta, lancamentosDaConta, perfil] = await Promise.all(
      [api.listar('ciclos'), api.listar('lancamentos'), api.lerPerfil()]);
    const naConta = new Set([...ciclosDaConta, ...lancamentosDaConta].map(l => minusculo(l.id)));
    estadoComIds = reconhecer(estadoComIds, naConta, uid);
    const { ciclos, lancamentos, saldoPendenteCentavos, ignorados } = estadoParaLinhas(estadoComIds);
    const jaTem = linha => naConta.has(minusculo(linha.id));
    const temAberto = ciclosDaConta.some(c => !c.encerrado_em);

    const novosCiclos = ciclos
      .filter(c => !jaTem(c))
      .map(c => temAberto && !c.encerrado_em ? encerrar(c, lancamentos) : c);
    // Na ordem de estadoParaLinhas (mais antigo primeiro): é a ordem do `seq` no banco.
    const novosLancamentos = lancamentos
      .filter(l => !jaTem(l))
      .map(l => ({ ...l, origem: 'importado' }));

    // Antes dos ciclos: se a importação parar no meio, repetir veria a conta já com ciclos.
    if (saldoPendenteCentavos) {
      const contaNova = !ciclosDaConta.length && !perfil?.saldo_pendente_centavos;
      if (contaNova) await api.salvarPerfil({ saldo_pendente_centavos: saldoPendenteCentavos });
      saldoPendente = contaNova ? 'gravado' : 'mantido_da_conta';
    }
    if (novosCiclos.length) await api.salvar('ciclos', novosCiclos);
    if (novosLancamentos.length) await api.salvar('lancamentos', novosLancamentos);
    return { lancamentos: lancamentos.length, ciclos: ciclos.length, ignorados: ignorados.length, saldoPendente, estadoComIds };
  } catch (erro) {
    erro.estadoComIds = estadoComIds;
    erro.saldoPendente = saldoPendente;
    throw erro;
  }
}
