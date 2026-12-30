// Ajustes no estado do aparelho em relação ao do banco. Funções puras; os estados já têm ids.
import { estadoParaLinhas, linhasParaEstado } from './converter.js';

// Ciclo que não existe mais no banco, só com os lançamentos que nunca foram para lá.
function cicloSoLocal(ciclo, transacoes) {
  const somar = tipo => transacoes.filter(t => t.tipo === tipo).reduce((soma, t) => soma + t.valor, 0);
  const totalGastos = somar('gasto');
  const totalEntradas = somar('extra');
  return { ...ciclo, transacoes, totalGastos, totalEntradas, saldoFinal: ciclo.valorMensal + totalEntradas - totalGastos };
}

// O que o banco recusaria só existe no aparelho: passa para o estado baixado, no mesmo ciclo. Se o
// ciclo foi apagado em outro aparelho, fica como encerrado, para nada sumir sem a pessoa pedir.
export function manterIgnorados(local, baixado) {
  const ignorados = local ? new Set(estadoParaLinhas(local).ignorados) : new Set();
  if (!ignorados.size) return baixado;

  const { cicloId: id, dataInicio, diasDoMes, valorMensal } = local;
  const atual = local.configurado
    ? [{ id, dataInicio, dataFim: new Date().toISOString(), diasDoMes, valorMensal, transacoes: local.transacoes }]
    : [];
  const comIgnorados = [...(local.ciclosAnteriores || []), ...atual]
    .map(c => [c, (c.transacoes || []).filter(t => ignorados.has(t))])
    .filter(([, transacoes]) => transacoes.length);
  const porCiclo = new Map(comIgnorados.map(([c, transacoes]) => [c.id, transacoes]));
  const juntar = (id, transacoes) => {
    const locais = porCiclo.get(id);
    if (!locais) return transacoes;
    const ids = new Set(locais.map(t => t.id));
    return [...locais, ...transacoes.filter(t => !ids.has(t.id))].sort((a, b) => new Date(b.data) - new Date(a.data));
  };

  const noBanco = new Set(baixado.ciclosAnteriores.map(c => c.id));
  if (baixado.configurado) noBanco.add(baixado.cicloId);
  const semCiclo = comIgnorados.filter(([c]) => !noBanco.has(c.id)).map(([c, transacoes]) => cicloSoLocal(c, transacoes));
  const anteriores = baixado.ciclosAnteriores.map(c => ({ ...c, transacoes: juntar(c.id, c.transacoes) }));
  return {
    ...baixado,
    transacoes: baixado.configurado ? juntar(baixado.cicloId, baixado.transacoes) : baixado.transacoes,
    ciclosAnteriores: semCiclo.length
      ? [...anteriores, ...semCiclo].sort((a, b) => new Date(a.dataInicio) - new Date(b.dataInicio))
      : anteriores,
  };
}

const idDe = op => op.id ?? op.linha?.id;

// Nunca chegou à conta: `antes` é a linha que a operação substituiria (ver registrarMudanca).
export const ehItemNovo = op => op.tipo === 'salvar' && op.tabela !== 'perfis' && !op.antes;

// Quantos lançamentos saem do aparelho junto com a operação, se ela for descartada.
export function lancamentosJunto(estado, op) {
  if (op.tabela !== 'ciclos' || !ehItemNovo(op)) return 0;
  const id = idDe(op);
  const ciclo = estado.configurado && estado.cicloId === id ? estado : (estado.ciclosAnteriores || []).find(c => c.id === id);
  return ciclo?.transacoes?.length ?? 0;
}

// Desiste da primeira operação da fila. O item novo sai do estado; o que já estava na conta volta ao
// que era. Saem da fila também as operações seguintes do mesmo item e as que dependem dele: os
// lançamentos de um ciclo novo e, com qualquer ciclo, o saldo que passaria de um para o outro.
// Devolve { estado, ops }.
export function descartarPrimeira(estado, ops) {
  const [op] = ops;
  const id = idDe(op);
  const novo = ehItemNovo(op);
  const { ciclos, lancamentos, saldoPendenteCentavos } = estadoParaLinhas(estado);

  const cicloNovo = novo && op.tabela === 'ciclos';
  const doCiclo = new Set(cicloNovo
    ? [...lancamentos, ...ops.filter(o => o.tabela === 'lancamentos' && o.linha).map(o => o.linha)]
      .filter(l => l.ciclo_id === id).map(l => l.id)
    : []);
  const sai = o => (o.tabela === op.tabela && idDe(o) === id)
    || (o.tabela === 'lancamentos' && doCiclo.has(idDe(o)))
    || (o.tabela === 'perfis' && op.tabela === 'ciclos');

  const devolver = linhas => {
    if (!op.antes) return linhas.filter(l => l.id !== id);
    return linhas.some(l => l.id === id) ? linhas.map(l => l.id === id ? op.antes : l) : [...linhas, op.antes];
  };
  const saldo = ops.find(o => o.tabela === 'perfis' && sai(o));
  const linhas = {
    ciclos: op.tabela === 'ciclos' ? devolver(ciclos) : ciclos,
    // `seq`: sem ele, lançamentos do mesmo horário mudariam de ordem na tela.
    lancamentos: (op.tabela === 'lancamentos' ? devolver(lancamentos) : lancamentos)
      .filter(l => !doCiclo.has(l.id)).map((l, seq) => ({ ...l, seq })),
    saldoPendenteCentavos: saldo ? saldo.antes?.saldo_pendente_centavos ?? 0 : saldoPendenteCentavos,
  };

  // Com o ciclo novo vão também os lançamentos dele que o banco não aceitaria.
  const local = !cicloNovo ? estado : {
    ...estado,
    configurado: estado.configurado && estado.cicloId !== id,
    ciclosAnteriores: (estado.ciclosAnteriores || []).filter(c => c.id !== id),
  };
  return { estado: manterIgnorados(local, linhasParaEstado(linhas)), ops: ops.filter(o => !sai(o)) };
}
