// Envio da fila local, download do estado e importação do que já está no aparelho.
// O acesso ao banco vem injetado em `api`:
//   salvar(tabela, linhas)  insere ou atualiza pelo id
//   inserir(tabela, linhas) só as que ainda não existem; devolve os ids que entraram
//   atualizar(tabela, ids, campos, { se })  só estas colunas, só do que existe e ainda tem os valores de `se`; devolve os ids achados
//   apagar(tabela, ids)     apagar um ciclo leva junto os lançamentos dele
//   listar(tabela, { ciclo }) todas as linhas da conta, ou só os lançamentos de um ciclo
//   lerPerfil() / salvarPerfil(campos)
// Falhas são lançadas; `erro.semRede === true` quando for falta de conexão.
import { consertar, idLivreDoProximo, origens } from './consertar.js';
import { aplicarMudancas, ehUuid, estadoParaLinhas, garantirIds, linhaDeCicloJuntado, linhasParaEstado, mapaDaConta, preferenciasDoPerfil } from './converter.js';
import { colunaDoPerfil, ehItemNovo, ehPreferencia } from './estadoLocal.js';
import { ehIdFixo, idFixo } from './idFixo.js';

// O que a operação faz na conta. Um item novo só entra se ainda não está lá, e uma mudança leva só as colunas que a
// pessoa mudou (`antes` é a linha que ela via): um aparelho atrasado não desfaz o que outro mudou nem traz de volta o
// que ele apagou. Sem `antes`, a operação foi anotada por uma versão antiga e vai inteira.
function gravacaoDe({ tipo, tabela, linha, antes }) {
  if (tipo === 'apagar') return { modo: 'apagar' };
  if (antes === undefined) return { modo: 'salvar' };
  if (antes === null) return { modo: 'inserir' };
  return {
    modo: 'atualizar', campos: Object.fromEntries(Object.entries(linha).filter(([coluna, v]) => v !== antes[coluna])),
    // Um ciclo que outro aparelho encerrou não muda nem reabre aqui.
    ...(tabela === 'ciclos' && { se: { encerrado_em: antes.encerrado_em } }),
  };
}

// Operações do começo da fila que cabem numa só chamada: vizinhas, da mesma tabela e com a mesma gravação, sem
// repetir id (o banco recusa mexer duas vezes na mesma linha num único upsert).
function proximoLote(ops) {
  const [{ tabela }] = ops;
  if (tabela === 'perfis') return ops.slice(0, 1);
  const gravacao = JSON.stringify(gravacaoDe(ops[0]));
  const ids = new Set();
  for (const op of ops) {
    const id = op.linha?.id ?? op.id;
    if (op.tabela !== tabela || ids.has(id) || JSON.stringify(gravacaoDe(op)) !== gravacao) break;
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

// Devolve as operações do lote que não tiveram efeito: o item já não está na conta, ou (num ciclo) já está.
async function enviarLote(api, lote, uid) {
  const [{ tabela, linha, antes }] = lote;
  if (tabela === 'perfis') { await api.salvarPerfil(linha); return []; }
  const { modo, campos, se } = gravacaoDe(lote[0]);
  const ids = lote.map(op => op.linha?.id ?? op.id);
  if (uid && tabela === 'ciclos' && linha && antes && Boolean(linha.encerrado_em) !== Boolean(antes.encerrado_em)) {
    const ciclos = await api.listar('ciclos'), origem = origens(uid, ciclos), { pai } = origem.get(linha.id) ?? {};
    // Cancelar o encerramento não vale mais se o ciclo seguinte já foi iniciado em outro aparelho.
    if (!linha.encerrado_em && ciclos.some(c => origem.get(c.id)?.pai === linha.id && !linhaDeCicloJuntado(c))) return lote;
    // Encerrar apaga quanto ele levou do anterior: se o anterior tem outro saldo na conta, um dos dois é acertado agora.
    const atual = ciclos.find(c => c.id === linha.id), anterior = ciclos.find(c => c.id === pai), levado = atual?.saldo_final_centavos;
    if (linha.encerrado_em && atual && !atual.encerrado_em && levado != null && anterior && anterior.saldo_final_centavos !== levado) {
      if (atual.valor_livre_centavos !== antes.valor_livre_centavos) {
        // Outro aparelho está no meio de um conserto: o valor já mudou e o anterior ainda não.
        await api.atualizar('ciclos', [pai], { saldo_final_centavos: levado }, { se: { saldo_final_centavos: anterior.saldo_final_centavos, encerrado_em: anterior.encerrado_em } });
      } else {
        const valor = Math.max(0, atual.valor_livre_centavos + anterior.saldo_final_centavos - levado);
        campos.valor_livre_centavos = valor;
        campos.saldo_final_centavos = valor + linha.total_entradas_centavos - linha.total_gastos_centavos;
      }
    }
  }
  if (modo === 'apagar') { await api.apagar(tabela, ids); return []; }
  if (modo === 'salvar') { await api.salvar(tabela, lote.map(op => op.linha)); return []; }
  const achados = new Set((modo === 'inserir' ? await api.inserir(tabela, lote.map(op => op.linha))
    : Object.keys(campos).length ? await api.atualizar(tabela, ids, campos, { se }) : ids).map(minusculo));
  if (modo === 'inserir' && tabela === 'lancamentos') return []; // já estava: era um reenvio
  return lote.filter((op, i) => !achados.has(minusculo(ids[i])));
}

// As mesmas operações com o id de um ciclo trocado, nele e nos lançamentos dele.
export const comIdTrocado = (ops, { de, para }) => JSON.parse(JSON.stringify(ops).replaceAll(`"${de}"`, `"${para}"`));

const ehSaldo = op => colunaDoPerfil(op) === 'saldo_pendente_centavos';
const mesmoInstante = (a, b) => new Date(a).getTime() === new Date(b).getTime();

// Os lançamentos destas operações que são ou foram da Casa. Só quem tem uma casa dá `perguntarACasa`.
async function quaisDaCasa(perguntarACasa, ops) {
  const daCasa = await perguntarACasa?.([...new Set(ops.map(op => op.id ?? op.linha.id))]);
  return new Set((daCasa ?? []).map(minusculo));
}

// O que dizer das operações sem efeito: { tipo: 'apagado' | 'na_casa' | 'encerrado' | 'iniciado', tabela, linha }. `semSaldo`: as
// mudanças que tentaram encerrar ou reabrir um ciclo que outro aparelho encerrou, cujo saldo não vale. `trocar`: o ciclo
// novo da pessoa tinha o id de um que já acabou, e a conta está sem nenhum aberto: entra com outro id. Lança se foi o
// acesso que acabou: sem ele o banco também não acha linha nenhuma, e a mudança continua na fila.
// Sem o saldo levado, se a linha o diz (ver consertar.js).
const digitado = c => c.valor_livre_centavos - (!c.encerrado_em && c.saldo_final_centavos || 0);
async function explicar(api, semEfeito, uid, ops, perguntarACasa) {
  if (!semEfeito.length) return { avisos: [], semSaldo: [] };
  if (!await api.lerPerfil()) throw Object.assign(new Error('Conta sem perfil'), { code: '42501' });
  const naConta = new Map(semEfeito[0].tabela === 'ciclos' ? (await api.listar('ciclos')).map(c => [minusculo(c.id), c]) : []);
  const avisos = [], semSaldo = [];
  const daCasa = semEfeito[0].tabela === 'lancamentos' ? await quaisDaCasa(perguntarACasa, semEfeito) : new Set();
  for (const { tabela, linha, antes, mudanca } of semEfeito) {
    const atual = naConta.get(minusculo(linha.id));
    const encerrando = tabela === 'ciclos' && antes && !antes.encerrado_em && linha.encerrado_em;
    if (encerrando) {
      // O mesmo instante: foi este aparelho, e a resposta é que se perdeu.
      if (atual && mesmoInstante(atual.encerrado_em, linha.encerrado_em)) continue;
      semSaldo.push(mudanca);
    } else if (tabela === 'ciclos' && !antes) {
      const igual = atual && mesmoInstante(atual.inicio, linha.inicio) && atual.dias === linha.dias && digitado(atual) === digitado(linha);
      if (igual) continue;
      const jaAcabou = ops.findLast(op => op.tabela === 'ciclos' && op.linha?.id === linha.id).linha.encerrado_em; // aqui também
      if (uid && !jaAcabou && atual && [...naConta.values()].every(c => c.encerrado_em)) {
        const ciclos = [...naConta.values()], { pai, levou } = origens(uid, ciclos).get(atual.id) ?? { pai: atual.id, levou: false };
        return { avisos: [], semSaldo: [], trocar: { de: linha.id, para: idLivreDoProximo(uid, pai, levou, id => naConta.has(id)) } };
      }
      avisos.push({ tipo: 'iniciado', tabela, linha });
    } else {
      if (tabela === 'ciclos') semSaldo.push(mudanca);
      avisos.push({ tipo: atual ? 'encerrado' : daCasa.has(minusculo(linha.id)) ? 'na_casa' : 'apagado', tabela, linha });
    }
  }
  return { avisos, semSaldo };
}

// O banco recusou os dados (códigos do Postgres: 22 valor inválido, 23 restrição, 42 permissão). Falta
// de rede, servidor fora do ar e sessão encerrada não são recusa: a mesma operação pode passar depois.
export const foiRecusada = erro => Boolean(erro) && !erro.semRede && /^(22|23|42)\w{3}$/.test(erro.code);

// O ciclo do lançamento já não está na conta. É o código da chave estrangeira, mas com a pessoa o banco responde pela
// regra de acesso, igual à recusa por falta de acesso: só perguntando à conta dá para saber.
export const SEM_CICLO = '23503';
const JA_EXISTE = '23505';
async function comMotivo(api, { tipo, tabela, linha }, erro) {
  if (tipo !== 'salvar' || tabela !== 'lancamentos' || !['42501', SEM_CICLO].includes(erro.code)) return erro;
  try {
    if (!await api.lerPerfil() || (await api.listar('ciclos')).some(c => minusculo(c.id) === minusculo(linha.ciclo_id))) return erro;
    return Object.assign(new Error('O ciclo do lançamento não está na conta', { cause: erro }), { code: SEM_CICLO });
  } catch {
    return erro;
  }
}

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
async function esvaziar(api, fila, uid, perguntarACasa) {
  let enviadas = 0;
  let maximo = Infinity;
  let ops;
  let erroDeLeitura = null;
  const avisos = [], trocados = [], foram = [];
  const resto = () => ({ ...(avisos.length && { avisos }), ...(trocados.length && { trocados }), ...(foram.length && { foram }) });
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
      let resultado;
      try {
        resultado = await explicar(api, await enviarLote(api, lote, uid), uid, ops, perguntarACasa);
      } catch (erro) {
        if (coluna && faltaColuna(erro)) {
          paradas.add(coluna);
          semColuna.add(coluna);
          adiar(fila, paradas, semColuna);
          continue;
        }
        // Uma linha ruim faz o banco recusar o lote todo: divide até ela ficar sozinha na frente.
        if (lote.length === 1 || !foiRecusada(erro)) {
          // O gasto novo já tinha chegado, a resposta é que se perdeu, e outro aparelho o levou para a Casa: aqui ele não é mais nada.
          const novos = erro.code === JA_EXISTE && lote[0].tabela === 'lancamentos' ? ops.filter(op => op.tabela === 'lancamentos' && ehItemNovo(op)) : [];
          const daCasa = novos.length ? await quaisDaCasa(perguntarACasa, novos) : new Set();
          if (!daCasa.has(minusculo(lote[0].linha?.id))) throw await comMotivo(api, lote[0], erro);
          const saem = ops.filter(op => op.tabela === 'lancamentos' && daCasa.has(minusculo(op.id ?? op.linha.id)));
          fila.retirar(saem);
          foram.push(...new Set(saem.map(op => op.id ?? op.linha.id)));
          for (const id of daCasa) {
            const editado = saem.findLast(op => op.antes && op.linha && minusculo(op.linha.id) === id);
            if (editado) avisos.push({ tipo: 'na_casa', tabela: 'lancamentos', linha: editado.linha });
          }
          maximo = Infinity;
          continue;
        }
        maximo = Math.ceil(lote.length / 2);
        continue;
      }
      if (resultado.trocar) {
        trocados.push(resultado.trocar);
        fila.trocar(comIdTrocado(fila.ler(), resultado.trocar));
        continue;
      }
      enviadas += lote.length;
      fila.retirar(ops.slice(0, lote.length));
      avisos.push(...resultado.avisos);
      if (resultado.semSaldo.length) fila.trocar(fila.ler().filter(op => !ehSaldo(op) || !resultado.semSaldo.includes(op.mudanca)));
    }
    if (erroDeLeitura) throw erroDeLeitura;
  } catch (erro) {
    // Se foi o próprio armazenamento que falhou, contar a fila falha de novo.
    let pendentes = null;
    try {
      pendentes = fila.tamanho();
    } catch { /* fica null */ }
    return { enviadas, pendentes, erro, ...resto() };
  }
  return { enviadas, pendentes: ops.length, ...resto() }; // só o que foi adiado
}

const emAndamento = new WeakMap();

// Nunca lança. Chamada durante um envio da mesma fila devolve o envio em andamento: dois ao
// mesmo tempo retirariam da fila operações que não foram enviadas.
// `trocados`, no resultado: os ciclos novos que entraram com outro id (ver explicar). Só com `uid`.
// `perguntarACasa(ids)`: os que são da Casa, ou nulo; `foram`, no resultado: os que saíram da fila por isso, e saem do aparelho.
export function enviarFila(api, fila, uid = null, perguntarACasa = null) {
  let envio = emAndamento.get(fila);
  if (!envio) {
    envio = esvaziar(api, fila, uid, perguntarACasa).finally(() => emAndamento.delete(fila));
    emAndamento.set(fila, envio);
  }
  return envio;
}

// O que mudar em cada ciclo e, em `se`, o que a conta tinha nessas colunas quando foi lida.
const gravacoesDoConserto = (ciclos, lidos) => ciclos.map(c => {
  const lido = lidos.find(l => l.id === c.id), colunas = Object.keys(c).filter(coluna => c[coluna] !== lido[coluna]);
  const de = linha => Object.fromEntries(colunas.map(coluna => [coluna, linha[coluna] ?? null]));
  return { id: c.id, encerrado: Boolean(c.encerrado_em), campos: de(c), se: { ...de(lido), ...(colunas.includes('saldo_final_centavos') && { encerrado_em: lido.encerrado_em ?? null }) } };
}).sort((a, b) => a.encerrado - b.encerrado); // o atual antes: ele diz quanto já levou (ver consertar.js)

const temIsto = (linha, campos) => Object.entries(campos).every(([c, v]) => linha[c] === v || (typeof v === 'string' && mesmoInstante(linha[c], v)));

// Um ciclo por vez, só o que existe e ainda está como foi lido: o que outra pessoa mudou nesse meio-tempo fica. Falso se
// algo já não estava assim. O que falta fica em `guardado` até o fim: entre dois ciclos encerrados, parar depois do total
// de um e antes do saldo do outro perderia a diferença, porque o próximo download já acharia o total certo.
async function gravarCiclos(api, gravacoes, guardado) {
  if (gravacoes.some(({ encerrado, campos }) => encerrado && campos.valor_livre_centavos)) guardado.gravar(gravacoes);
  try {
    for (const { id, campos, se } of gravacoes) {
      if ((await api.atualizar('ciclos', [id], campos, { se })).length) continue;
      const linha = (await api.listar('ciclos')).find(c => c.id === id);
      if (linha && temIsto(linha, campos)) continue; // já tinha chegado; a resposta é que se perdeu
      guardado.gravar(null);
      return false;
    }
  } catch (erro) {
    if (foiRecusada(erro)) guardado.gravar(null);
    throw erro;
  }
  guardado.gravar(null);
  return true;
}

// Grava o conserto direto, sem passar pela fila: guardado, ele seria aplicado depois por cima de dados mais novos.
async function gravarConserto(api, { ciclos, mover }, lidos, guardado) {
  for (const { de, para, ids } of mover) {
    if ((await api.atualizar('lancamentos', ids, { ciclo_id: para }, { se: { ciclo_id: de } })).length < ids.length) return false;
  }
  return !ciclos.length || gravarCiclos(api, gravacoesDoConserto(ciclos, lidos), guardado);
}

// `uid`: também conserta, na conta, o que dois aparelhos deixaram em conflito (ver consertar.js).
export const baixarEstado = async (api, uid = null) => (await baixarConta(api, uid)).estado;

const montarEstado = ({ ciclos, lancamentos }, perfil) => ({
  ...linhasParaEstado({ ciclos, lancamentos, saldoPendenteCentavos: perfil?.saldo_pendente_centavos ?? 0 }),
  ...preferenciasDoPerfil(perfil),
});

// Leitura leve, para saber se algo mudou: os ciclos, o perfil e os lançamentos do ciclo aberto do aparelho; os dos
// encerrados são os que o aparelho já tem. Serve só para comparar: havendo diferença, quem mostra é o download completo,
// que não confunde um lançamento que trocou de ciclo com um apagado. Null se há o que consertar na conta.
export async function espiarConta(api, uid, local) {
  const aberto = local.configurado ? local.cicloId : null;
  const [ciclos, doAberto, perfil] = await Promise.all([api.listar('ciclos'), aberto ? api.listar('lancamentos', { ciclo: aberto }) : [], api.lerPerfil()]);
  const arquivados = estadoParaLinhas(local).lancamentos.filter(l => l.ciclo_id !== aberto);
  const linhas = { ciclos, lancamentos: [...arquivados, ...doAberto] };
  return consertar(linhas, uid).mudancas ? null : montarEstado(linhas, perfil);
}

const SEM_GUARDAR = { ler: () => null, gravar() {} };

// { estado, juntados }: os ids dos ciclos repetidos que foram juntados a outro. `guardado`: { ler, gravar } do que faltar
// gravar de um conserto, no aparelho.
export async function baixarConta(api, uid = null, guardado = SEM_GUARDAR) {
  const falta = uid ? guardado.ler() : null;
  if (falta) await gravarCiclos(api, falta, guardado);
  let linhas, perfil;
  for (let vez = 1; vez <= 3; vez++) { // alguém mudou a conta durante o conserto: lê de novo
    let ciclos, lancamentos;
    [ciclos, lancamentos, perfil] = await Promise.all([api.listar('ciclos'), api.listar('lancamentos'), api.lerPerfil()]);
    linhas = { ciclos, lancamentos };
    const conserto = uid ? consertar(linhas, uid) : null;
    if (!conserto?.mudancas) break;
    try {
      if (!await gravarConserto(api, conserto.mudancas, ciclos, guardado)) continue;
      linhas = conserto;
    } catch { /* mostra a conta como está; o próximo download tenta de novo */ }
    break;
  }
  return { estado: montarEstado(linhas, perfil), juntados: new Set(linhas.ciclos.filter(linhaDeCicloJuntado).map(c => c.id)) };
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
