// Sincronização de uma pessoa com sessão: transforma cada mudança do estado em operações na fila,
// envia, e traz o estado do banco. Sem React; uma instância por pessoa.
//
// O que garante que nada se perde nem se duplica:
// - `base` é o último estado cujas mudanças já estão na fila ou no banco. Ela também fica no
//   aparelho: se o app fechar entre salvar o estado e anotar a mudança, a próxima abertura
//   encontra a diferença.
// - Ordem de gravação: estado, fila, base. Parar no meio só repete operações, e repeti-las não muda
//   nada. A ordem inversa faria a próxima abertura entender o que falta no estado como apagado.
// - O estado do banco só é oferecido com a fila vazia e se nada mudou durante o download. Ele vira
//   `base` ao ser aplicado, então não gera operações.
import { chaveBase, chaveEstado, chaveFila } from './cache.js';
import { estadoParaLinhas, garantirIds } from './converter.js';
import { calcularOperacoes, contarIgnorados, criarFila } from './fila.js';
import { baixarEstado, enviarFila } from './sincronizar.js';

const SEM_PERMISSAO = '42501';

// O que o banco recusaria só existe no aparelho: passa para o estado baixado, no mesmo ciclo.
function manterIgnorados(local, baixado) {
  const ignorados = local ? new Set(estadoParaLinhas(local).ignorados) : new Set();
  if (!ignorados.size) return baixado;

  const porCiclo = new Map([[local.cicloId, local.transacoes], ...(local.ciclosAnteriores || []).map(c => [c.id, c.transacoes])]
    .map(([id, transacoes]) => [id, (transacoes || []).filter(t => ignorados.has(t))]));
  const juntar = (id, transacoes) => {
    const locais = porCiclo.get(id);
    if (!locais?.length) return transacoes;
    const ids = new Set(locais.map(t => t.id));
    return [...locais, ...transacoes.filter(t => !ids.has(t.id))].sort((a, b) => new Date(b.data) - new Date(a.data));
  };
  return {
    ...baixado,
    transacoes: baixado.configurado ? juntar(baixado.cicloId, baixado.transacoes) : baixado.transacoes,
    ciclosAnteriores: baixado.ciclosAnteriores.map(c => ({ ...c, transacoes: juntar(c.id, c.transacoes) })),
  };
}

// aoRecusar  o banco negou permissão: quem chama confere o acesso de novo
// comTrava   roda uma função por vez entre as abas (elas dividem a mesma fila)
export function criarSincronizador({ api, armazenamento, uid, aoRecusar = () => {}, comTrava = fn => fn() }) {
  const fila = criarFila(armazenamento, chaveFila(uid));
  const ouvintes = new Set();
  let base = lerBase();
  let naoAnotado = null; // estado cujas operações não couberam na fila
  let baixado = null;    // último estado do banco oferecido por sincronizarAgora
  let baixou = false;
  let erroDeEnvio = null;
  let emCurso = null;
  let retrato = null;

  // Sem o estado no aparelho, comparar com a base faria tudo parecer apagado.
  function lerBase() {
    try {
      const guardada = JSON.parse(armazenamento.getItem(chaveBase(uid)));
      return armazenamento.getItem(chaveEstado(uid)) !== null && guardada?.transacoes ? guardada : null;
    } catch {
      return null;
    }
  }

  function gravar(chave, estado) {
    try {
      armazenamento.setItem(chave, JSON.stringify(estado));
      return true;
    } catch {
      return false; // armazenamento cheio; o app avisa ao salvar o estado
    }
  }

  // A base nunca fica gravada à frente do estado.
  function assumir(estado) {
    const gravou = gravar(chaveEstado(uid), estado);
    base = estado;
    if (gravou) gravar(chaveBase(uid), estado);
    return gravou;
  }

  function calcularSituacao() {
    const ops = fila.ler();
    const lancamentos = new Set(ops.filter(op => op.tabela === 'lancamentos').map(op => op.id ?? op.linha.id));
    const estado = naoAnotado ?? base;
    return {
      pendentes: ops.length + (naoAnotado ? 1 : 0),
      lancamentosPendentes: lancamentos.size,
      desde: ops[0]?.em ?? 0, // quando entrou a operação mais antiga
      ultimoErro: erroDeEnvio,
      ignorados: estado ? contarIgnorados(estado) : 0,
    };
  }
  function avisar() {
    retrato = calcularSituacao();
    for (const fn of ouvintes) fn(retrato);
  }

  // Devolve o erro, ou null se a fila esvaziou.
  async function enviar({ silencioso } = {}) {
    try {
      erroDeEnvio = (await comTrava(() => enviarFila(api, fila))).erro ?? null;
    } catch (erro) {
      erroDeEnvio = erro;
    }
    avisar();
    if (!silencioso && erroDeEnvio?.code === SEM_PERMISSAO) aoRecusar();
    return erroDeEnvio;
  }

  // Quem perdeu o acesso lê zero linhas, sem erro: tomado como "conta vazia", apagaria a cópia do
  // aparelho. Quem tem acesso sempre tem perfil (verificarAcesso o cria).
  const apiComPerfil = {
    listar: tabela => api.listar(tabela),
    async lerPerfil() {
      const perfil = await api.lerPerfil();
      if (!perfil) throw Object.assign(new Error('Conta sem perfil'), { code: SEM_PERMISSAO });
      return perfil;
    },
  };

  async function rodar(silencioso) {
    if (naoAnotado) registrarMudanca(naoAnotado);
    if (naoAnotado) return { estado: null, erro: erroDeEnvio };
    const erro = await enviar({ silencioso });
    if (erro) return { estado: null, erro };

    const antes = base;
    let novo;
    try {
      novo = manterIgnorados(antes, await baixarEstado(apiComPerfil));
    } catch (erro) {
      if (!silencioso && erro.code === SEM_PERMISSAO) aoRecusar();
      return { estado: null, erro };
    }
    if (base !== antes || naoAnotado || fila.tamanho()) return { estado: null };
    baixou = true;
    if (antes && !calcularOperacoes(antes, novo).length) return { estado: null };
    baixado = novo;
    return { estado: novo };
  }

  // Envia a fila e, só com ela vazia, baixa. Nunca lança. `estado`: o do banco, quando for
  // diferente do local; quem chama o aplica e o devolve por registrarMudanca.
  function sincronizarAgora(silencioso = false) {
    emCurso ??= rodar(silencioso).finally(() => { emCurso = null; });
    return emCurso;
  }

  // Chamada a cada estado novo do app. Devolve o estado com os ids completos, que passa a ser o do
  // app. Repetir com o mesmo estado não faz nada.
  function registrarMudanca(estado) {
    if (estado === base) return estado;
    if (estado === baixado) {
      assumir(estado);
      naoAnotado = null;
      avisar();
      return estado;
    }
    const pronto = garantirIds(estado);
    // Antes da fila: os ids sorteados precisam ser os mesmos se o app fechar aqui.
    gravar(chaveEstado(uid), pronto);
    const ops = calcularOperacoes(base, pronto);
    try {
      if (ops.length) fila.acrescentar(ops.map(op => ({ ...op, em: Date.now() })));
    } catch (erro) {
      naoAnotado = pronto;
      erroDeEnvio = erro;
      avisar();
      return pronto;
    }
    naoAnotado = null;
    assumir(pronto);
    avisar();
    if (ops.length) enviar();
    return pronto;
  }

  return {
    registrarMudanca,
    sincronizarAgora: () => sincronizarAgora(),

    // Primeira abertura num aparelho sem dados da pessoa: baixa e guarda antes de o app aparecer.
    // Lança se não der; sem os dados, o app pareceria vazio.
    // Com o app já aberto não faz nada: trocar a base sem trocar o estado dele faria a próxima mudança
    // apagar o que só está no banco.
    async abrir() {
      if (ouvintes.size) return;
      base = null;
      const { estado, erro } = await sincronizarAgora(true);
      if (!estado) throw erro ?? new Error('Os dados ainda não puderam ser baixados');
      if (!assumir(estado)) {
        base = null;
        throw new Error('Sem espaço no aparelho');
      }
      avisar();
    },

    // O estado do banco só pode entrar no lugar de um estado já anotado.
    podeSubstituir: estado => estado === base && !naoAnotado,
    jaBaixou: () => baixou,
    situacao: () => (retrato ??= calcularSituacao()),
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}

const UM_MINUTO = 60000;

// Aviso do painel sobre a fila, ou null. `tipo`: 'erro' (recusado, a pessoa pode tentar de novo) ou
// 'espera'. Sem rede não é erro: o envio volta sozinho com a conexão.
export function avisoDeEnvio({ pendentes, lancamentosPendentes: n, desde, ultimoErro }, agora) {
  if (!pendentes) return null;
  if (ultimoErro && !ultimoErro.semRede) {
    return { tipo: 'erro', texto: 'Não foi possível enviar um lançamento. Toque para tentar de novo.' };
  }
  if (agora - desde < UM_MINUTO) return null;
  return {
    tipo: 'espera',
    texto: n === 0 ? 'Alterações aguardando envio' : n === 1 ? '1 lançamento aguardando envio' : `${n} lançamentos aguardando envio`,
  };
}

export const avisoDeIgnorados = n => n === 1
  ? '⚠️ 1 lançamento fica só neste aparelho: o valor ou o tipo dele não é aceito online.'
  : `⚠️ ${n} lançamentos ficam só neste aparelho: o valor ou o tipo deles não é aceito online.`;
