// Ajustes no estado do aparelho em relação ao do banco. Funções puras; os estados já têm ids.
import { aplicarMudancas, CAMPO_DA_COLUNA, estadoParaLinhas, linhasParaEstado, preferenciasDoEstado, preferenciasDoPerfil } from './converter.js';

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

// Uma operação em `perfis` grava uma coluna só: o saldo do ciclo anterior, o planejado ou os grupos.
export const colunaDoPerfil = op => op.tabela === 'perfis' ? Object.keys(op.linha)[0] : null;
export const ehPreferencia = op => colunaDoPerfil(op) in CAMPO_DA_COLUNA;

// Troca nas preferências de um estado as categorias de cada `{ coluna: { categoria: valor ou null } }`, na ordem.
function comMudancas(estado, mudancas) {
  const mapas = preferenciasDoEstado(estado);
  for (const mudanca of mudancas) {
    for (const [coluna, mapa] of Object.entries(mudanca)) mapas[coluna] = aplicarMudancas(mapas[coluna] ?? {}, mapa);
  }
  return preferenciasDoPerfil(mapas);
}

// O planejado e os grupos que valem depois de um download: os da conta, com o que ainda está na fila (`ops`) por
// cima; o que a conta não informa (ela ainda não tem as colunas) fica como está no aparelho.
export function manterPreferencias(local, baixado, ops) {
  const campos = {};
  for (const campo of Object.values(CAMPO_DA_COLUNA)) campos[campo] = baixado[campo] ?? local?.[campo];
  return { ...baixado, ...comMudancas(campos, ops.filter(ehPreferencia).map(op => op.linha)) };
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

const itemDe = op => op.tabela + ':' + (colunaDoPerfil(op) ?? idDe(op));
const ehSaldo = op => colunaDoPerfil(op) === 'saldo_pendente_centavos';

// O planejado e os grupos, categoria por categoria. Sai o que as operações descartadas (`alvos`) mudaram, e as
// mudanças seguintes nas mesmas categorias; o que já esperava antes delas não é da mudança e fica, e as outras
// categorias também. `voltam`: o que havia em cada categoria que sai. Devolve { ops, voltam }.
function semPreferencias(ops, alvos) {
  const chaves = new Set(), voltam = [], visto = new Set();
  const mantidas = [];
  for (const op of ops) {
    if (!ehPreferencia(op)) { mantidas.push(op); continue; }
    const coluna = colunaDoPerfil(op);
    const chave = id => coluna + ':' + id;
    if (alvos.includes(op)) for (const id of Object.keys(op.linha[coluna])) chaves.add(chave(id));
    const separar = (mapa, sai) => Object.fromEntries(Object.entries(mapa ?? {}).filter(([id]) => chaves.has(chave(id)) === sai));
    const doAntes = Object.entries(separar(op.antes?.[coluna], true)).filter(([id]) => !visto.has(chave(id)));
    for (const [id] of doAntes) visto.add(chave(id)); // vale o `antes` da primeira que sai
    if (doAntes.length) voltam.push({ [coluna]: Object.fromEntries(doAntes) });
    const fica = separar(op.linha[coluna], false);
    if (Object.keys(fica).length) mantidas.push({ ...op, linha: { [coluna]: fica }, antes: { [coluna]: separar(op.antes?.[coluna], false) } });
  }
  return { ops: mantidas, voltam };
}

// Os totais de um ciclo encerrado, somados dos lançamentos dele, do primeiro dia ao do encerramento (como em calcStats).
// `inicio` é a meia-noite de Brasília do primeiro dia.
function comTotais(ciclo, lancamentos) {
  const dia = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const i = new Date(ciclo.inicio), deBrasilia = i % 3600000 === 0 && [3, 4, 5].includes(i.getUTCHours());
  const inicio = deBrasilia ? new Date(i.getUTCFullYear(), i.getUTCMonth(), i.getUTCDate()).getTime() : dia(i);
  const fim = dia(new Date(ciclo.encerrado_em));
  const soma = tipo => lancamentos.reduce((s, l) => {
    const d = dia(new Date(l.data));
    return s + (l.ciclo_id === ciclo.id && l.tipo === tipo && d >= inicio && d <= fim ? l.valor_centavos : 0);
  }, 0);
  const gastos = soma('gasto'), entradas = soma('extra');
  return { ...ciclo, total_gastos_centavos: gastos, total_entradas_centavos: entradas, saldo_final_centavos: ciclo.valor_livre_centavos + entradas - gastos };
}

// Desiste da primeira operação da fila (ou da mudança inteira dela, ver acima). O item novo sai do
// estado; o que já estava na conta volta ao que era. Saem da fila também as operações seguintes dos
// mesmos itens e as que dependem deles: os lançamentos de um ciclo novo e, com qualquer ciclo, o saldo
// que passaria de um para o outro. Devolve { estado, ops }.
export function descartarPrimeira(estado, ops) {
  const alvos = ehMudancaInteira(ops) ? ops.filter(o => o.mudanca === ops[0].mudanca) : ops.slice(0, 1);
  const itens = new Set(alvos.filter(o => !ehPreferencia(o)).map(itemDe)); // os do planejado e dos grupos: semPreferencias
  const ciclosNovos = new Set(alvos.filter(o => o.tabela === 'ciclos' && ehItemNovo(o)).map(idDe));
  const linhas = estadoParaLinhas(estado);
  const doCicloNovo = new Set([...linhas.lancamentos, ...ops.filter(o => o.tabela === 'lancamentos' && o.linha).map(o => o.linha)]
    .filter(l => ciclosNovos.has(l.ciclo_id)).map(l => l.id));
  const sai = o => itens.has(itemDe(o))
    || (o.tabela === 'lancamentos' && doCicloNovo.has(idDe(o)))
    || (ehSaldo(o) && alvos.some(a => a.tabela === 'ciclos'));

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
  const saldo = [...salvas.values()].find(ehSaldo);
  // O que tinha passado de um ciclo encerrado para o novo volta para ele. Os totais dele já estão na conta sem esses
  // lançamentos: a correção vai para o fim da fila.
  const lancamentos = devolver('lancamentos');
  const recebem = new Set([...salvas.values()].filter(o => o.tabela === 'lancamentos' && o.antes && doCicloNovo.has(idDe(o))).map(o => o.antes.ciclo_id));
  const correcoes = [];
  const ciclos = devolver('ciclos').map(c => {
    if (!recebem.has(c.id) || !c.encerrado_em) return c;
    const certo = comTotais(c, lancamentos);
    if (['total_gastos_centavos', 'total_entradas_centavos', 'saldo_final_centavos'].every(k => certo[k] === c[k])) return c;
    correcoes.push({ tipo: 'salvar', tabela: 'ciclos', linha: certo, antes: c, em: ops[0].em });
    return certo;
  });
  const salvo = linhasParaEstado({
    ciclos,
    // `seq`: sem ele, lançamentos do mesmo horário mudariam de ordem na tela.
    lancamentos: lancamentos.map((l, seq) => ({ ...l, seq })),
    saldoPendenteCentavos: saldo ? saldo.antes?.saldo_pendente_centavos ?? 0 : linhas.saldoPendenteCentavos,
  });

  // Com um ciclo novo vão também os lançamentos dele que o banco não aceitaria.
  const local = {
    ...estado,
    configurado: estado.configurado && !ciclosNovos.has(estado.cicloId),
    ciclosAnteriores: (estado.ciclosAnteriores || []).filter(c => !ciclosNovos.has(c.id)),
  };
  const { ops: mantidas, voltam } = semPreferencias(ops.filter(o => !sai(o)), alvos);
  return { estado: { ...manterIgnorados(local, salvo), ...comMudancas(estado, voltam) }, ops: [...mantidas, ...correcoes] };
}
