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

// A gravação recusada é de uma mudança que também apaga (restaurar um backup): sem ela, apagar o resto
// deixaria a conta sem o antigo e sem o novo. Então a mudança é descartada inteira. Operação sem
// `mudanca` foi anotada por uma versão anterior e vale sozinha.
export function ehMudancaInteira(ops) {
  const [op] = ops;
  return Boolean(op?.mudanca) && op.tipo === 'salvar' && ops.some(o => o.mudanca === op.mudanca && o.tipo === 'apagar');
}

const itemDe = op => op.tabela + ':' + idDe(op);

// Desiste da primeira operação da fila (ou da mudança inteira dela, ver acima). O item novo sai do
// estado; o que já estava na conta volta ao que era. Saem da fila também as operações seguintes dos
// mesmos itens e as que dependem deles: os lançamentos de um ciclo novo e, com qualquer ciclo, o saldo
// que passaria de um para o outro. Devolve { estado, ops }.
export function descartarPrimeira(estado, ops) {
  const alvos = ehMudancaInteira(ops) ? ops.filter(o => o.mudanca === ops[0].mudanca) : ops.slice(0, 1);
  const itens = new Set(alvos.map(itemDe));
  const ciclosNovos = new Set(alvos.filter(o => o.tabela === 'ciclos' && ehItemNovo(o)).map(idDe));
  const linhas = estadoParaLinhas(estado);
  const doCicloNovo = new Set([...linhas.lancamentos, ...ops.filter(o => o.tabela === 'lancamentos' && o.linha).map(o => o.linha)]
    .filter(l => ciclosNovos.has(l.ciclo_id)).map(l => l.id));
  const sai = o => itens.has(itemDe(o))
    || (o.tabela === 'lancamentos' && doCicloNovo.has(idDe(o)))
    || (o.tabela === 'perfis' && alvos.some(a => a.tabela === 'ciclos'));

  // De cada item vale o `antes` da primeira operação que sai: é o que está na conta.
  const salvas = new Map();
  for (const op of ops) if (sai(op) && !salvas.has(itemDe(op))) salvas.set(itemDe(op), op);
  const devolver = tabela => {
    const atuais = new Set(linhas[tabela].map(l => l.id));
    const voltam = [...salvas.values()].filter(op => op.tabela === tabela && op.antes);
    return [
      ...linhas[tabela].map(l => { const op = salvas.get(tabela + ':' + l.id); return op ? op.antes : l; }).filter(Boolean),
      ...voltam.filter(op => !atuais.has(idDe(op))).map(op => op.antes),
    ];
  };
  const saldo = [...salvas.values()].find(op => op.tabela === 'perfis');
  const salvo = linhasParaEstado({
    ciclos: devolver('ciclos'),
    // `seq`: sem ele, lançamentos do mesmo horário mudariam de ordem na tela.
    lancamentos: devolver('lancamentos').map((l, seq) => ({ ...l, seq })),
    saldoPendenteCentavos: saldo ? saldo.antes?.saldo_pendente_centavos ?? 0 : linhas.saldoPendenteCentavos,
  });

  // Com um ciclo novo vão também os lançamentos dele que o banco não aceitaria.
  const local = {
    ...estado,
    configurado: estado.configurado && !ciclosNovos.has(estado.cicloId),
    ciclosAnteriores: (estado.ciclosAnteriores || []).filter(c => !ciclosNovos.has(c.id)),
  };
  return { estado: manterIgnorados(local, salvo), ops: ops.filter(o => !sai(o)) };
}
