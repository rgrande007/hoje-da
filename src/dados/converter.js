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

// crypto.randomUUID só existe em HTTPS/localhost (ver `novoId` em main.jsx). Aqui o fallback
// também precisa ser um UUID v4, porque as colunas `id` do banco são `uuid`.
export function novoUuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map(n => n.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const comId = item => ehUuid(item.id) ? item : { ...item, id: novoUuid() };

// Data aproveitável como texto ISO, ou null. Um backup editado à mão pode trazer número.
function dataValida(data) {
  if (!data || !(typeof data === 'string' || typeof data === 'number' || data instanceof Date)) return null;
  const d = new Date(data);
  if (isNaN(d.getTime())) return null;
  return typeof data === 'string' ? data : d.toISOString();
}

// Ciclo arquivado sem data aproveitável recebe a outra data dele ou, sem nenhuma, a de agora.
function comDatas(ciclo) {
  const inicio = dataValida(ciclo.dataInicio);
  const fim = dataValida(ciclo.dataFim);
  if (inicio && fim) return ciclo;
  const reserva = fim || inicio || new Date().toISOString();
  return { ...ciclo, dataInicio: inicio ? ciclo.dataInicio : reserva, dataFim: fim ? ciclo.dataFim : reserva };
}

// Completa ids e datas de ciclo que faltam. Os valores novos saem do acaso e do relógio:
// quem chama precisa guardar o estado devolvido.
export function garantirIds(state) {
  const novo = { ...state };
  if (state.configurado && !ehUuid(state.cicloId)) novo.cicloId = novoUuid();
  if (state.configurado && !dataValida(state.dataInicio)) novo.dataInicio = new Date().toISOString();
  if (state.transacoes) novo.transacoes = mapear(state.transacoes, comId);
  if (state.ciclosAnteriores) {
    novo.ciclosAnteriores = mapear(state.ciclosAnteriores, ciclo => {
      const c = comDatas(comId(ciclo));
      if (!ciclo.transacoes) return c;
      const transacoes = mapear(ciclo.transacoes, comId);
      return transacoes === ciclo.transacoes ? c : { ...c, transacoes };
    });
  }
  const mudou = Object.keys(novo).some(chave => novo[chave] !== state[chave]);
  return mudou ? novo : state;
}

const MAX_INTEIRO = 2147483647; // limite das colunas `integer`
const limitar = (n, min) => Math.min(MAX_INTEIRO, Math.max(min, n));

// Devolve null para o que não cabe numa coluna `integer` (ausente, texto, infinito).
function centavos(valor) {
  const c = Math.round(Number(valor) * 100);
  return valor != null && Math.abs(c) <= MAX_INTEIRO ? c : null;
}
const reais = cent => cent / 100;

// ─── Planejado por categoria e grupos (colunas de `perfis`) ─────────────────
// Campo do estado de cada coluna. No banco o planejado é em centavos inteiros.
export const CAMPO_DA_COLUNA = { planejado_categorias: 'planejadoCategorias', grupos_categorias: 'gruposCategorias' };
const GRUPOS = ['essencial', 'desejos'];
const ehObjeto = v => typeof v === 'object' && v !== null && !Array.isArray(v);

const converterMapa = (mapa, converter) =>
  Object.fromEntries(Object.entries(mapa).map(([id, v]) => [id, converter(v)]).filter(([, v]) => v !== null));
const grupoValido = g => GRUPOS.includes(g) ? g : null;
const centavosPlanejados = valor => { const c = centavos(valor); return c > 0 ? c : null; }; // sem valor, sem planejado
const reaisPlanejados = c => Number.isInteger(c) && c > 0 ? reais(c) : null;

// As duas pulam o que falta: um cache antigo ou uma conta sem as colunas não dizem que não há planejado,
// e tomar a ausência como vazio apagaria o que existe do outro lado. Categoria que o app não conhece fica.
export const preferenciasDoEstado = estado => ({
  ...(ehObjeto(estado?.planejadoCategorias) && { planejado_categorias: converterMapa(estado.planejadoCategorias, centavosPlanejados) }),
  ...(ehObjeto(estado?.gruposCategorias) && { grupos_categorias: converterMapa(estado.gruposCategorias, grupoValido) }),
});
export const preferenciasDoPerfil = perfil => ({
  ...(ehObjeto(perfil?.planejado_categorias) && { planejadoCategorias: converterMapa(perfil.planejado_categorias, reaisPlanejados) }),
  ...(ehObjeto(perfil?.grupos_categorias) && { gruposCategorias: converterMapa(perfil.grupos_categorias, grupoValido) }),
});

// Mudanças de uma coluna, por categoria: o valor novo, ou null para remover. O que outro
// aparelho mudou em outra categoria não se perde, porque só estas chaves são trocadas.
export const mudancasDoMapa = (antes, depois) => Object.fromEntries([...new Set([...Object.keys(antes), ...Object.keys(depois)])]
  .filter(id => antes[id] !== depois[id]).map(id => [id, depois[id] ?? null]));
export const aplicarMudancas = (mapa, mudancas) =>
  Object.fromEntries(Object.entries({ ...mapa, ...mudancas }).filter(([id, v]) => !(id in mudancas) || v !== null));

// O mapa de uma coluna como está na conta, ou null se o perfil não o traz: sobre isso não se grava nada.
export const mapaDaConta = (perfil, coluna) => ehObjeto(perfil?.[coluna]) ? perfil[coluna] : null;

// O sanitizeState já garante valor > 0, data válida, algum `tipo` e descrição em texto; falta
// o valor que arredonda para 0 centavos (ou estoura a coluna) e o tipo desconhecido.
const aceitoPeloBanco = t =>
  (t.tipo === 'gasto' || t.tipo === 'extra') && centavos(t.valor) > 0 && dataValida(t.data) !== null;

const ORIGENS = ['tela', 'ia', 'conta_fixa', 'importado'];

const linhaLancamento = (t, cicloId) => ({
  id: t.id,
  ciclo_id: cicloId,
  tipo: t.tipo,
  valor_centavos: centavos(t.valor),
  categoria: t.categoria ?? null,
  descricao: t.descricao ?? '',
  data: dataValida(t.data),
  origem: ORIGENS.includes(t.origem) ? t.origem : 'tela',
});

// Usada só se quem chama pulou o garantirIds. É fixa para as linhas não mudarem a cada leitura.
const SEM_DATA = '1970-01-01T00:00:00.000Z';

// O sanitizeState não conserta ciclos arquivados: um backup antigo ou editado à mão não pode
// gerar uma linha recusada, ou o ciclo e os lançamentos dele se perderiam.
const linhaCiclo = (id, ciclo, encerradoEm) => ({
  id,
  // `inicio` é obrigatório no banco.
  inicio: dataValida(ciclo.dataInicio) || encerradoEm || SEM_DATA,
  dias: limitar(Math.round(Number(ciclo.diasDoMes)) || 1, 1),
  valor_livre_centavos: limitar(centavos(ciclo.valorMensal) ?? 0, 0),
  encerrado_em: encerradoEm,
  total_gastos_centavos: centavos(ciclo.totalGastos),
  total_entradas_centavos: centavos(ciclo.totalEntradas),
  saldo_final_centavos: centavos(ciclo.saldoFinal),
});

// Espera um estado que já passou por garantirIds. Não lê o relógio.
export function estadoParaLinhas(state) {
  const ciclos = [];
  const lancamentos = [];
  const ignorados = [];
  // Do mais antigo para o mais novo (o app guarda o inverso): assim o `seq` que o banco dá
  // cresce na ordem de registro, tanto na carga inicial quanto a cada lançamento novo.
  const juntar = (linha, transacoes) => {
    ciclos.push(linha);
    for (const t of [...(transacoes || [])].reverse()) {
      if (aceitoPeloBanco(t)) lancamentos.push(linhaLancamento(t, linha.id));
      else ignorados.unshift(t);
    }
  };

  for (const c of state.ciclosAnteriores || []) {
    // Arquivado nunca pode ir sem `encerrado_em`: voltaria como o ciclo atual.
    const fim = dataValida(c.dataFim) || dataValida(c.dataInicio) || SEM_DATA;
    juntar(linhaCiclo(c.id, c, fim), c.transacoes);
  }
  if (state.configurado) {
    juntar(linhaCiclo(state.cicloId, state, null), state.transacoes);
  }

  // Num ciclo em andamento o saldo anterior já está somado em valorMensal.
  const saldoPendenteCentavos = state.configurado ? 0 : centavos(state.saldoAnterior || 0) ?? 0;
  // `ignorados`: lançamentos que o banco recusaria; quem chama decide o que fazer com eles.
  return { ciclos, lancamentos, saldoPendenteCentavos, ignorados };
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

const porId = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

// Mais novo primeiro, como o app grava. No mesmo horário (dias passados ficam todos ao meio-dia)
// vale `seq`; sem ele, o id. Comparações que dão NaN (ambos sem `seq`) caem no critério seguinte.
const ordemLancamentos = (a, b) =>
  instante(b.data) - instante(a.data) || (b.seq ?? Infinity) - (a.seq ?? Infinity) || porId(a, b);

// Do início mais antigo para o mais recente; no empate, o ciclo aberto fica por último.
const fim = c => c.encerrado_em ? instante(c.encerrado_em) : Infinity;
export const ORDEM_DOS_CICLOS = (a, b) => instante(a.inicio) - instante(b.inicio) || fim(a) - fim(b) || porId(a, b);

// Ciclo repetido que já foi juntado a outro (ver consertar.js): encerrado no instante em que começou, sem valor.
export const linhaDeCicloJuntado = c =>
  Boolean(c.encerrado_em) && c.valor_livre_centavos === 0 && instante(c.encerrado_em) === instante(c.inicio);

export function linhasParaEstado({ ciclos: todos, lancamentos, saldoPendenteCentavos }) {
  const comLancamentos = new Set(lancamentos.map(l => l.ciclo_id));
  const ciclos = todos.filter(c => !linhaDeCicloJuntado(c) || comLancamentos.has(c.id));
  const porCiclo = new Map(ciclos.map(c => [c.id, []]));
  for (const l of [...lancamentos].sort(ordemLancamentos)) {
    porCiclo.get(l.ciclo_id)?.push(lancamento(l));
  }

  const ordenados = [...ciclos].sort(ORDEM_DOS_CICLOS);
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
