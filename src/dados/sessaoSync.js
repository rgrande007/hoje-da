// Sincronização de uma pessoa com sessão: transforma cada mudança do estado em operações na fila,
// envia, e traz o estado do banco. Sem React; uma instância por pessoa.
//
// O que garante que nada se perde nem se duplica:
// - `base` é o último estado cujas mudanças já estão na fila ou no banco. Ela também fica no
//   aparelho: se o app fechar entre salvar o estado e anotar a mudança, a próxima abertura
//   encontra a diferença.
// - Ordem de gravação: estado, fila, base. Parar no meio só repete operações, e repeti-las não muda
//   nada. A ordem inversa faria a próxima abertura entender o que falta no estado como apagado.
// - O estado do banco só é oferecido com a fila vazia (fora as adiadas) e se nada mudou durante o download. Ele vira
//   `base` ao ser aplicado, então não gera operações.
import { chaveBase, chaveEstado, chaveFila, chaveIgnorados } from './cache.js';
import { estadoParaLinhas, garantirIds, novoUuid, preferenciasDoEstado } from './converter.js';
import { colunaDoPerfil, descartarPrimeira, ehItemNovo, ehMudancaInteira, ehPreferencia, lancamentosJunto, manterIgnorados, manterPreferencias } from './estadoLocal.js';
import { calcularOperacoes, contarIgnorados, criarFila } from './fila.js';
import { baixarEstado, enviarFila, foiRecusada } from './sincronizar.js';

const SEM_PERMISSAO = '42501';

// Cada operação leva a linha que ela substitui (`antes`; null se o item é novo): é o que permite
// desfazê-la se o banco recusar. `mudanca` é o mesmo em todas as que nasceram juntas.
function comOrigem(ops, base) {
  if (!ops.length) return ops;
  const linhas = base ? estadoParaLinhas(base) : { ciclos: [], lancamentos: [], saldoPendenteCentavos: 0 };
  const porId = {
    ciclos: new Map(linhas.ciclos.map(l => [l.id, l])),
    lancamentos: new Map(linhas.lancamentos.map(l => [l.id, l])),
  };
  const perfil = { saldo_pendente_centavos: linhas.saldoPendenteCentavos, ...preferenciasDoEstado(base) };
  const em = Date.now();
  const mudanca = novoUuid();
  const noPerfil = op => {
    const coluna = colunaDoPerfil(op);
    if (!ehPreferencia(op)) return { [coluna]: perfil[coluna] };
    // Como na operação: só as categorias que mudaram, com null nas que não tinham valor.
    return { [coluna]: Object.fromEntries(Object.keys(op.linha[coluna]).map(id => [id, perfil[coluna]?.[id] ?? null])) };
  };
  return ops.map(op => ({
    ...op, em, mudanca,
    antes: op.tabela === 'perfis' ? noPerfil(op) : porId[op.tabela].get(op.id ?? op.linha.id) ?? null,
  }));
}

// aoRecusar  o banco negou permissão: quem chama confere o acesso de novo
// comTrava   roda uma função por vez entre as abas (elas dividem a mesma fila)
export function criarSincronizador({ api, armazenamento, uid, aoRecusar = () => {}, comTrava = fn => fn() }) {
  const fila = criarFila(armazenamento, chaveFila(uid));
  const ouvintes = new Set();
  let base = lerBase();
  let naoAnotado = null; // estado cujas operações não couberam na fila
  let baixado = null;    // estado do banco oferecido por sincronizarAgora e ainda não aplicado
  let baixou = false;
  let perdido = false;   // o último download não serviu: algo mudou enquanto ele vinha
  let erroDeEnvio = null;
  let emCurso = null;
  let envio = null; // último envio iniciado nesta aba
  let retrato = null;
  let ignoradosAvisados = null;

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

  const lembrado = chave => { try { return armazenamento.getItem(chave); } catch { return null; } };
  function lembrar(chave, texto) {
    try { armazenamento.setItem(chave, texto); } catch { /* vale só até o app fechar */ }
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
    const adiadas = ops.filter(op => op.adiada).length;
    const bloqueada = (foiRecusada(erroDeEnvio) && ops[0]) || null;
    return {
      pendentes: ops.length + (naoAnotado ? 1 : 0),
      lancamentosPendentes: lancamentos.size,
      adiadas, // esperam a conta ter onde guardar (ver esvaziar); não travam nada
      desde: (ops.find(op => !op.adiada) ?? ops[0])?.em ?? 0, // quando entrou a operação mais antiga
      ultimoErro: erroDeEnvio,
      bloqueada, // operação que o banco recusou
      lancamentosDoBloqueio: bloqueada && estado ? lancamentosJunto(estado, bloqueada) : 0, // saem com ela
      mudancaInteira: Boolean(bloqueada) && ehMudancaInteira(ops), // sai tudo o que nasceu com ela
      ignorados: estado ? contarIgnorados(estado) : 0,
      refazer: perdido && ops.length === adiadas && !naoAnotado && !emCurso, // quem chama deve sincronizar de novo
    };
  }
  function avisar() {
    retrato = calcularSituacao();
    for (const fn of ouvintes) fn(retrato);
  }

  // Devolve o erro, ou null se a fila esvaziou (ou só tem operações adiadas).
  async function enviar({ silencioso } = {}) {
    try {
      envio = comTrava(() => enviarFila(api, fila));
      erroDeEnvio = (await envio).erro ?? null;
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
    perdido = false; // se o envio ou o download falhar, não insiste sozinho
    const erro = await enviar({ silencioso });
    if (erro) return { estado: null, erro };

    const antes = base;
    let novo;
    try {
      const daConta = await baixarEstado(apiComPerfil);
      novo = manterPreferencias(antes, manterIgnorados(antes, daConta), fila.ler());
    } catch (erro) {
      if (!silencioso && erro.code === SEM_PERMISSAO) aoRecusar();
      return { estado: null, erro };
    }
    if (base !== antes || naoAnotado || fila.ler().some(op => !op.adiada)) { perdido = true; return { estado: null }; }
    if (antes && !calcularOperacoes(antes, novo).length) { baixou = true; return { estado: null }; }
    baixado = novo;
    return { estado: novo };
  }

  // Envia a fila e, só com ela vazia (fora as adiadas), baixa. Nunca lança. `estado`: o do banco, quando for
  // diferente do local; quem chama o aplica e o devolve por registrarMudanca.
  function sincronizarAgora(silencioso = false) {
    emCurso ??= rodar(silencioso).finally(() => { emCurso = null; if (perdido) avisar(); });
    return emCurso;
  }

  // Chamada a cada estado novo do app. Devolve o estado com os ids completos, que passa a ser o do
  // app. Repetir com o mesmo estado não faz nada.
  function registrarMudanca(estado) {
    if (estado === base) {
      if (naoAnotado) { // a pessoa voltou atrás antes de a mudança caber na fila
        naoAnotado = null;
        erroDeEnvio = null;
        gravar(chaveEstado(uid), estado);
        avisar();
        if (fila.tamanho()) enviar();
      }
      return estado;
    }
    if (estado === baixado) {
      // Só vale uma vez: o app pode voltar a este mesmo objeto (cancelar "Novo ciclo"), e aí é mudança.
      baixado = null;
      baixou = true;
      assumir(estado);
      naoAnotado = null;
      avisar();
      return estado;
    }
    if (baixado) { baixado = null; perdido = true; } // oferecido, mas a pessoa mudou algo antes de ele entrar
    const pronto = garantirIds(estado);
    // Antes da fila: os ids sorteados precisam ser os mesmos se o app fechar aqui.
    gravar(chaveEstado(uid), pronto);
    const ops = calcularOperacoes(base, pronto);
    try {
      if (ops.length) fila.acrescentar(comOrigem(ops, base));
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
    uid,
    registrarMudanca,
    sincronizarAgora: () => sincronizarAgora(),

    // Primeira abertura num aparelho sem dados da pessoa: baixa e guarda antes de o app aparecer.
    // Lança se não der; sem os dados, o app pareceria vazio.
    // Com o app já aberto não faz nada: trocar a base sem trocar o estado dele faria a próxima mudança
    // apagar o que só está no banco.
    // `local`: a cópia do aparelho, se houver; o que ela tem de novo é enviado antes.
    async abrir(local = null) {
      await emCurso; // registrar a cópia no meio de um download faria o resultado dele ser descartado
      if (ouvintes.size) return;
      if (local) registrarMudanca(local);
      else base = null;
      const { estado, erro } = await sincronizarAgora(true);
      if (!estado && !erro && local && baixou) return; // a conta tem o mesmo que o aparelho
      if (!estado) throw erro ?? new Error('Os dados ainda não puderam ser baixados');
      if (!assumir(estado)) {
        base = null;
        throw new Error('Sem espaço no aparelho');
      }
      baixou = true;
      avisar();
    },

    // Desiste da operação recusada que a pessoa viu e do que depende dela (ver descartarPrimeira), sem
    // gerar outra operação. Devolve { antes, depois }: quem chama só troca o estado se ainda for
    // `antes`, para não desfazer uma mudança feita nesse meio-tempo. Null se ela já não é a que trava.
    async descartarBloqueada(mostrada) {
      await envio?.catch(() => {}); // um envio em andamento ainda vai retirar o que enviou
      return comTrava(() => {
        const ops = fila.ler();
        const [primeira] = ops;
        if (!base || naoAnotado || !foiRecusada(erroDeEnvio) || !primeira || JSON.stringify(primeira) !== JSON.stringify(mostrada)) return null;
        const antes = base;
        const depois = descartarPrimeira(antes, ops);
        fila.trocar(depois.ops);
        erroDeEnvio = null;
        base = depois.estado;
        // Ao contrário do normal, a base vai antes: se o app fechar no meio, a mudança volta para a
        // fila em vez de parecer uma nova (uma exclusão, por exemplo, que apagaria o que está na conta).
        if (gravar(chaveBase(uid), base)) gravar(chaveEstado(uid), base);
        avisar();
        return { antes, depois: base };
      });
    },

    // O estado do banco só pode entrar no lugar de um estado já anotado.
    podeSubstituir: estado => estado === base && !naoAnotado,
    jaBaixou: () => baixou, // desde que o app abriu, e com o resultado já aplicado
    // A conta mudou por fora da fila (uma importação que parou no meio): precisa ser baixada de novo.
    esquecerDownload() { baixou = false; },
    // Quantos lançamentos ficam só no aparelho, se a pessoa ainda não foi avisada deste número; senão, 0.
    novosIgnorados() {
      const { ignorados } = calcularSituacao();
      if (ignorados === (ignoradosAvisados ?? (Number(lembrado(chaveIgnorados(uid))) || 0))) return 0;
      ignoradosAvisados = ignorados;
      lembrar(chaveIgnorados(uid), String(ignorados));
      return ignorados;
    },
    situacao: () => (retrato ??= calcularSituacao()),
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}

const UM_MINUTO = 60000;

// Aviso do painel sobre a fila, ou null. `tipo`: 'erro' (o toque mostra o item recusado ou tenta de novo) ou
// 'espera'. Sem rede não é erro: o envio volta sozinho com a conexão.
export function avisoDeEnvio({ pendentes, lancamentosPendentes: n, desde, ultimoErro, bloqueada, adiadas }, agora) {
  if (!pendentes) return null;
  if (pendentes === adiadas && (!ultimoErro || ultimoErro.semRede)) return null; // nada que a pessoa possa fazer
  if (ultimoErro && !ultimoErro.semRede) {
    return { tipo: 'erro', texto: bloqueada ? 'Um item não pôde ser salvo. Toque para ver.' : 'Ainda não deu para salvar na sua conta. Toque para tentar de novo.' };
  }
  if (agora - desde < UM_MINUTO) return null;
  return {
    tipo: 'espera',
    texto: n === 0 ? 'Alterações aguardando envio' : n === 1 ? '1 lançamento aguardando envio' : `${n} lançamentos aguardando envio`,
  };
}

// O que mostrar sobre a operação recusada. `dinheiro` (em reais) e `dia` formatam para a tela;
// `junto` é quantos lançamentos saem com um ciclo e `mudancaInteira`, se sai tudo o que nasceu com ela
// (ver situacao).
export function textoDoBloqueio(op, { dinheiro, dia }, { junto = 0, mudancaInteira = false } = {}) {
  const { tipo, tabela, linha, antes } = op;
  if (mudancaInteira) {
    const nome = tabela === 'perfis' ? 'alteração' : 'recuperação';
    return {
      item: tabela === 'perfis' ? 'O saldo do ciclo anterior' : 'A cópia recuperada', botao: `Descartar esta ${nome}`,
      consequencia: `Esta ${nome} não pôde ser salva. Ao descartar, este aparelho volta ao que está salvo na sua conta.`,
    };
  }
  if (ehPreferencia(op)) {
    const planejado = colunaDoPerfil(op) === 'planejado_categorias';
    return {
      item: planejado ? 'O planejado por categoria' : 'Os grupos das categorias', botao: 'Descartar esta alteração',
      consequencia: planejado ? 'A alteração é desfeita e o planejado volta ao que estava salvo.' : 'A alteração é desfeita e os grupos voltam ao que estava salvo.',
    };
  }
  if (tabela === 'perfis') {
    return { item: 'O saldo do ciclo anterior', botao: 'Descartar esta alteração', consequencia: 'A alteração é desfeita e o saldo volta ao que estava salvo.' };
  }
  const ciclo = tabela === 'ciclos';
  const coisa = ciclo ? 'ciclo' : 'lançamento';
  const nomear = l => `${l.tipo === 'gasto' ? 'Gasto' : 'Entrada'} ${l.descricao ? `“${l.descricao}”` : 'sem descrição'}, ${dinheiro(l.valor_centavos / 100)}, ${dia(l.data)}`;
  const noMeio = l => nomear(l).replace(/^./, letra => letra.toLowerCase());
  if (tipo === 'apagar') {
    return {
      item: ciclo || !antes ? `A exclusão de um ${coisa}` : `Exclusão de ${noMeio(antes)}`, botao: 'Descartar esta exclusão',
      consequencia: `A exclusão é desfeita e o ${coisa} volta ao que estava salvo.`,
    };
  }
  if (!ehItemNovo(op)) {
    return {
      item: `Alteração em ${ciclo ? 'um ciclo' : noMeio(linha)}`, botao: 'Descartar esta alteração',
      consequencia: `A alteração é desfeita e o ${coisa} volta ao que estava salvo.`,
    };
  }
  if (!ciclo) {
    return { item: nomear(linha), botao: 'Descartar este lançamento', consequencia: 'Ele sai deste aparelho e não será salvo na sua conta.' };
  }
  return {
    item: 'Um ciclo', botao: 'Descartar este ciclo',
    consequencia: junto
      ? `Este ciclo e ${junto === 1 ? 'o lançamento' : `os ${junto} lançamentos`} dele saem deste aparelho e não serão salvos na sua conta.`
      : 'Este ciclo sai deste aparelho e não será salvo na sua conta.',
  };
}

export const avisoDeIgnorados = n => n === 1
  ? '⚠️ 1 lançamento fica só neste aparelho: o valor ou o tipo dele não é aceito na sua conta.'
  : `⚠️ ${n} lançamentos ficam só neste aparelho: o valor ou o tipo deles não é aceito na sua conta.`;
