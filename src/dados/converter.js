// Conversão entre o estado do app (dinheiro em reais) e as linhas das tabelas
// `ciclos` e `lancamentos` (centavos inteiros). Funções puras.
// As colunas `dono`, `criado_em` e `atualizado_em` são preenchidas pelo banco.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ehUuid = texto => typeof texto === 'string' && UUID.test(texto);

// Troca o que `fn` alterar; devolve a própria lista quando nada muda.
function mapear(lista, fn) {
  const nova = lista.map(fn);
  return nova.some((item, i) => item !== lista[i]) ? nova : lista;
}

const comId = item => ehUuid(item.id) ? item : { ...item, id: crypto.randomUUID() };

// Os ids novos são aleatórios: quem chama precisa guardar o estado devolvido.
export function garantirIds(state) {
  const novo = { ...state };
  if (state.configurado && !ehUuid(state.cicloId)) novo.cicloId = crypto.randomUUID();
  if (state.transacoes) novo.transacoes = mapear(state.transacoes, comId);
  if (state.ciclosAnteriores) {
    novo.ciclosAnteriores = mapear(state.ciclosAnteriores, ciclo => {
      const c = comId(ciclo);
      if (!ciclo.transacoes) return c;
      const transacoes = mapear(ciclo.transacoes, comId);
      return transacoes === ciclo.transacoes ? c : { ...c, transacoes };
    });
  }
  const mudou = Object.keys(novo).some(chave => novo[chave] !== state[chave]);
  return mudou ? novo : state;
}

const centavos = reais => reais == null ? null : Math.round(reais * 100);
const reais = cent => cent / 100;

const linhaLancamento = (t, cicloId) => ({
  id: t.id,
  ciclo_id: cicloId,
  tipo: t.tipo,
  valor_centavos: centavos(t.valor),
  categoria: t.categoria ?? null,
  descricao: t.descricao ?? '',
  data: t.data,
  origem: t.origem ?? 'tela',
});

const linhaCiclo = (id, ciclo, encerradoEm) => ({
  id,
  // `inicio` é obrigatório no banco; sem data, o app já trata o ciclo como começando hoje.
  inicio: ciclo.dataInicio || encerradoEm || new Date().toISOString(),
  dias: ciclo.diasDoMes,
  valor_livre_centavos: centavos(ciclo.valorMensal),
  encerrado_em: encerradoEm,
  total_gastos_centavos: centavos(ciclo.totalGastos),
  total_entradas_centavos: centavos(ciclo.totalEntradas),
  saldo_final_centavos: centavos(ciclo.saldoFinal),
});

// Espera um estado que já passou por garantirIds.
export function estadoParaLinhas(state) {
  const ciclos = [];
  const lancamentos = [];
  const juntar = (linha, transacoes) => {
    ciclos.push(linha);
    for (const t of transacoes || []) lancamentos.push(linhaLancamento(t, linha.id));
  };

  for (const c of state.ciclosAnteriores || []) {
    // Arquivado nunca pode ir sem `encerrado_em`: voltaria como o ciclo atual.
    const fim = c.dataFim || c.dataInicio || new Date().toISOString();
    juntar(linhaCiclo(c.id, c, fim), c.transacoes);
  }
  if (state.configurado) {
    juntar(linhaCiclo(state.cicloId, state, null), state.transacoes);
  }

  // Num ciclo em andamento o saldo anterior já está somado em valorMensal.
  const saldoPendenteCentavos = state.configurado ? 0 : centavos(state.saldoAnterior || 0);
  return { ciclos, lancamentos, saldoPendenteCentavos };
}

// O Postgres devolve timestamptz como "+00:00"; o app guarda e compara o texto com "Z".
const iso = data => new Date(data).toISOString();
const instante = data => new Date(data).getTime();

function lancamento(l) {
  const t = { id: l.id, tipo: l.tipo, valor: reais(l.valor_centavos), descricao: l.descricao, data: iso(l.data) };
  if (l.categoria != null) t.categoria = l.categoria;
  if (l.origem && l.origem !== 'tela') t.origem = l.origem;
  return t;
}

// Ciclo sem data de encerramento que não é o mais recente: os totais nunca foram gravados.
function fecharAbertoAntigo(linha, transacoes) {
  const somar = tipo => transacoes.filter(t => t.tipo === tipo).reduce((s, t) => s + centavos(t.valor), 0);
  const totalGastos = somar('gasto');
  const totalEntradas = somar('extra');
  return {
    dataFim: iso(linha.inicio),
    totalGastos: reais(totalGastos),
    totalEntradas: reais(totalEntradas),
    saldoFinal: reais(linha.valor_livre_centavos + totalEntradas - totalGastos),
  };
}

function cicloArquivado(linha, transacoes) {
  const c = {
    id: linha.id,
    dataInicio: iso(linha.inicio),
    diasDoMes: linha.dias,
    valorMensal: reais(linha.valor_livre_centavos),
    transacoes,
  };
  if (!linha.encerrado_em) return { ...c, ...fecharAbertoAntigo(linha, transacoes) };
  c.dataFim = iso(linha.encerrado_em);
  if (linha.total_gastos_centavos != null) c.totalGastos = reais(linha.total_gastos_centavos);
  if (linha.total_entradas_centavos != null) c.totalEntradas = reais(linha.total_entradas_centavos);
  if (linha.saldo_final_centavos != null) c.saldoFinal = reais(linha.saldo_final_centavos);
  return c;
}

export function linhasParaEstado({ ciclos, lancamentos, saldoPendenteCentavos }) {
  // O banco não guarda a ordem da lista: mais novo primeiro, como o app grava.
  const porCiclo = new Map(ciclos.map(c => [c.id, []]));
  for (const l of [...lancamentos].sort((a, b) => instante(b.data) - instante(a.data))) {
    porCiclo.get(l.ciclo_id)?.push(lancamento(l));
  }

  const ordenados = [...ciclos].sort((a, b) => instante(a.inicio) - instante(b.inicio));
  const atual = ordenados.findLast(c => !c.encerrado_em);
  const ciclosAnteriores = ordenados
    .filter(c => c !== atual)
    .map(c => cicloArquivado(c, porCiclo.get(c.id)));

  if (!atual) {
    return {
      configurado: false, valorMensal: 0, diasDoMes: 30, dataInicio: null, transacoes: [],
      saldoAnterior: reais(saldoPendenteCentavos || 0), ciclosAnteriores,
    };
  }
  return {
    configurado: true,
    cicloId: atual.id,
    valorMensal: reais(atual.valor_livre_centavos),
    diasDoMes: atual.dias,
    dataInicio: iso(atual.inicio),
    transacoes: porCiclo.get(atual.id),
    ciclosAnteriores,
  };
}
