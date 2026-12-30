// Envio da fila local, download do estado e importação do que já está no aparelho.
// O acesso ao banco vem injetado em `api`:
//   salvar(tabela, linhas)  insere ou atualiza pelo id
//   apagar(tabela, ids)     apagar um ciclo leva junto os lançamentos dele
//   listar(tabela)          todas as linhas da conta
//   lerPerfil() / salvarPerfil(campos)
// Falhas são lançadas; `erro.semRede === true` quando for falta de conexão.
import { estadoParaLinhas, garantirIds, linhasParaEstado, novoUuid } from './converter.js';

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

// Para na primeira falha: seguir adiante poderia, por exemplo, apagar um ciclo (e em cascata os
// lançamentos) sem que o salvar anterior tivesse chegado ao banco.
async function esvaziar(api, fila) {
  let enviadas = 0;
  let maximo = Infinity;
  try {
    for (let ops = fila.ler(); ops.length; ops = fila.ler()) {
      const lote = proximoLote(ops).slice(0, maximo);
      try {
        await enviarLote(api, lote);
      } catch (erro) {
        // Uma linha ruim faz o banco recusar o lote todo: divide até ela ficar sozinha na frente.
        if (lote.length === 1 || !foiRecusada(erro)) throw erro;
        maximo = Math.ceil(lote.length / 2);
        continue;
      }
      enviadas += lote.length;
      fila.retirar(lote.length);
    }
  } catch (erro) {
    // Se foi o próprio armazenamento que falhou, contar a fila falha de novo.
    let pendentes = null;
    try {
      pendentes = fila.tamanho();
    } catch { /* fica null */ }
    return { enviadas, pendentes, erro };
  }
  return { enviadas, pendentes: 0 };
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
  return linhasParaEstado({ ciclos, lancamentos, saldoPendenteCentavos: perfil?.saldo_pendente_centavos ?? 0 });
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

// Ids repetidos (um backup juntado à mão, por exemplo) fariam o banco recusar o upsert toda vez:
// a primeira ocorrência fica com o id e as outras ganham um novo, para nada se perder.
function semIdsRepetidos(state) {
  const filtro = () => {
    const vistos = new Set();
    return item => {
      const id = String(item.id).toLowerCase(); // para o banco, maiúsculas não diferenciam uuid
      if (vistos.has(id)) return { ...item, id: undefined };
      vistos.add(id);
      return item;
    };
  };
  const ciclo = filtro();
  const lancamento = filtro();
  const novo = { ...state };
  if (state.configurado) ciclo({ id: state.cicloId }); // o ciclo atual tem preferência
  if (state.transacoes) novo.transacoes = state.transacoes.map(lancamento);
  if (state.ciclosAnteriores) {
    novo.ciclosAnteriores = state.ciclosAnteriores.map(c => {
      const unico = ciclo(c);
      return c.transacoes ? { ...unico, transacoes: c.transacoes.map(lancamento) } : unico;
    });
  }
  return garantirIds(novo); // dá id a quem ficou sem
}

// Cópia do estado pronta para importar: todos com id e sem id repetido. Não altera o recebido e
// aplicada de novo devolve o mesmo.
export const prepararImportacao = estadoLocal => semIdsRepetidos(garantirIds(structuredClone(estadoLocal)));

// Ids do que já está na conta, em minúsculas, ou null se ela não responde como de quem tem acesso: sem
// acesso o banco devolve listas vazias, e tudo pareceria faltar. Por isso o perfil é lido por último.
export async function idsNaConta(api) {
  const linhas = [...await api.listar('ciclos'), ...await api.listar('lancamentos')];
  return await api.lerPerfil() ? new Set(linhas.map(l => l.id.toLowerCase())) : null;
}

// Os ids são únicos no banco inteiro: se outra conta já trouxe a mesma cópia, as linhas dela têm estes
// ids e o banco recusa as nossas. Aqui, o que ainda não está na conta (`naConta`) ganha um id novo; os
// lançamentos ficam dentro do ciclo deles, então seguem o id dele. Uma vez basta, porque id sorteado não
// se repete: a marca faz a próxima chamada devolver o mesmo.
export function trocarIds(preparo, naConta) {
  if (preparo.idsTrocados) return preparo;
  const trocar = id => naConta.has(String(id).toLowerCase()) ? id : novoUuid();
  const lista = itens => itens.map(item => ({ ...item, id: trocar(item.id), ...(item.transacoes && { transacoes: lista(item.transacoes) }) }));
  return {
    ...preparo,
    idsTrocados: true,
    ...(preparo.configurado && { cicloId: trocar(preparo.cicloId) }),
    ...(preparo.transacoes && { transacoes: lista(preparo.transacoes) }),
    ...(preparo.ciclosAnteriores && { ciclosAnteriores: lista(preparo.ciclosAnteriores) }),
  };
}

// Contrato para não duplicar: os ids que faltam (ou se repetem) são sorteados no preparo. Quem
// chama grava `prepararImportacao(estado)` ANTES da primeira chamada (fora da cópia antiga, que
// não se altera) e passa sempre esse estado salvo, sem relê-lo do aparelho: assim repetir é
// seguro mesmo que o app feche no meio. O estado salvo não pode ser editado entre as tentativas:
// o que mudar no aparelho não é reenviado, e encerrar um ciclo deixa a conta errada.
// O estado usado também volta em `estadoComIds`, no resultado ou no erro lançado; o erro traz ainda
// `saldoPendente`, como estava quando a importação parou.
// Só entra o que a conta ainda não tem: repetir não desfaz o que já foi editado no banco.
// `lancamentos` e `ciclos` contam o que o aparelho tem e agora está na conta; `ignorados`, os
// lançamentos que o banco recusaria. `saldoPendente`: 'gravado'; 'mantido_da_conta' (a conta já
// tinha saldo ou histórico e ficou como estava — não quer dizer que o valor do aparelho foi
// recusado: numa repetição, pode ser o que esta importação gravou); ou 'nenhum' (o aparelho não
// tinha). Só é gravado em conta sem nenhum ciclo e com saldo zero; fora disso, poderia contar de
// novo um dinheiro já usado.
export async function importarLocal(api, estadoLocal) {
  const estadoComIds = prepararImportacao(estadoLocal);
  const { ciclos, lancamentos, saldoPendenteCentavos, ignorados } = estadoParaLinhas(estadoComIds);
  let saldoPendente = 'nenhum';
  try {
    const [ciclosDaConta, lancamentosDaConta, perfil] = await Promise.all(
      [api.listar('ciclos'), api.listar('lancamentos'), api.lerPerfil()]);
    const naConta = new Set([...ciclosDaConta, ...lancamentosDaConta].map(l => l.id.toLowerCase()));
    const jaTem = linha => naConta.has(linha.id.toLowerCase()); // como o banco compara uuid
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
  } catch (erro) {
    erro.estadoComIds = estadoComIds;
    erro.saldoPendente = saldoPendente;
    throw erro;
  }
  return { lancamentos: lancamentos.length, ciclos: ciclos.length, ignorados: ignorados.length, saldoPendente, estadoComIds };
}
