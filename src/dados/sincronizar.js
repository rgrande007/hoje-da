// Envio da fila local, download do estado e importação do que já está no aparelho.
// O acesso ao banco vem injetado em `api`:
//   salvar(tabela, linhas)  insere ou atualiza pelo id
//   apagar(tabela, ids)     apagar um ciclo leva junto os lançamentos dele
//   listar(tabela)          todas as linhas da conta
//   lerPerfil() / salvarPerfil(campos)
// Falhas são lançadas; `erro.semRede === true` quando for falta de conexão.
import { estadoParaLinhas, garantirIds, linhasParaEstado } from './converter.js';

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

// Para na primeira falha: seguir adiante poderia, por exemplo, apagar um ciclo (e em cascata os
// lançamentos) sem que o salvar anterior tivesse chegado ao banco.
async function esvaziar(api, fila) {
  let enviadas = 0;
  try {
    for (let ops = fila.ler(); ops.length; ops = fila.ler()) {
      const lote = proximoLote(ops);
      await enviarLote(api, lote);
      enviadas += lote.length;
      fila.retirar(lote.length);
    }
  } catch (erro) {
    return { enviadas, pendentes: fila.tamanho(), erro };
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

export function resumoLocal(estadoLocal) {
  const { ciclos, lancamentos } = estadoParaLinhas(estadoLocal);
  return { lancamentos: lancamentos.length, ciclos: ciclos.length };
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

// Contrato para não duplicar: os ids que faltam no aparelho são sorteados aqui, então repetir a
// importação só é seguro com o mesmo estado com ids. Ele volta em `estadoComIds`, no resultado ou
// no erro lançado, e é ele que deve ir na próxima chamada. Para resistir ao app fechar no meio,
// grave `garantirIds(estado)` antes de chamar (fora da cópia antiga, que não se altera).
// Só entra o que a conta ainda não tem: repetir não desfaz o que já foi editado no banco.
// `lancamentos` e `ciclos` contam o que o aparelho tem e agora está na conta; `ignorados`, os
// lançamentos que o banco recusaria.
export async function importarLocal(api, estadoLocal) {
  const estadoComIds = garantirIds(structuredClone(estadoLocal));
  const { ciclos, lancamentos, saldoPendenteCentavos, ignorados } = estadoParaLinhas(estadoComIds);
  try {
    const [ciclosDaConta, lancamentosDaConta, perfil] = await Promise.all(
      [api.listar('ciclos'), api.listar('lancamentos'), api.lerPerfil()]);
    const jaTem = new Set([...ciclosDaConta, ...lancamentosDaConta].map(l => l.id));
    const temAberto = ciclosDaConta.some(c => !c.encerrado_em);

    const novosCiclos = ciclos
      .filter(c => !jaTem.has(c.id))
      .map(c => temAberto && !c.encerrado_em ? encerrar(c, lancamentos) : c);
    // Na ordem de estadoParaLinhas (mais antigo primeiro): é a ordem do `seq` no banco.
    const novosLancamentos = lancamentos
      .filter(l => !jaTem.has(l.id))
      .map(l => ({ ...l, origem: 'importado' }));

    if (novosCiclos.length) await api.salvar('ciclos', novosCiclos);
    if (novosLancamentos.length) await api.salvar('lancamentos', novosLancamentos);
    if (saldoPendenteCentavos && !perfil?.saldo_pendente_centavos) {
      await api.salvarPerfil({ saldo_pendente_centavos: saldoPendenteCentavos });
    }
  } catch (erro) {
    erro.estadoComIds = estadoComIds;
    throw erro;
  }
  return { lancamentos: lancamentos.length, ciclos: ciclos.length, ignorados: ignorados.length, estadoComIds };
}
