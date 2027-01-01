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
import { chaveBase, chaveConserto, chaveEstado, chaveFila, chaveIgnorados } from './cache.js';
import { idLivreDoProximo } from './consertar.js';
import { ehUuid, estadoParaLinhas, garantirIds, novoUuid, preferenciasDoEstado } from './converter.js';
import { aplicarFila, colunaDoPerfil, descartarPrimeira, doMesmoCiclo, ehItemNovo, ehMudancaInteira, ehPreferencia, lancamentosJunto, manterIgnorados, manterPreferencias } from './estadoLocal.js';
import { calcularOperacoes, contarIgnorados, criarFila } from './fila.js';
import { baixarConta, comIdTrocado, enviarFila, espiarConta, foiRecusada, SEM_CICLO } from './sincronizar.js';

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

// O ciclo novo ganha o id que qualquer outro aparelho daria a ele (ver idDoProximo). `base`: o estado de antes, à espera
// deste ciclo, que diz se o saldo do anterior foi levado. O id de um ciclo que a fila (`ops`) encerra já tem dono.
function comIdDoProximo(estado, base, uid, ops) {
  const anteriores = estado.ciclosAnteriores || [], fim = c => Date.parse(c.dataFim) || 0;
  const anterior = anteriores.reduce((a, c) => a && fim(a) > fim(c) ? a : c, null); // o último a encerrar: a lista vai pelo começo
  if (!estado.configurado || ehUuid(estado.cicloId) || !ehUuid(anterior?.id)) return estado;
  const levou = !base?.configurado && Boolean(base?.saldoAnterior);
  return { ...estado, cicloId: idLivreDoProximo(uid, anterior.id, levou, id => anteriores.some(c => c.id === id) || ops.some(op => op.tabela === 'ciclos' && op.linha?.id === id && op.linha.encerrado_em)) };
}

// O ciclo novo diz à conta quanto do valor dele veio do anterior, que pode ter outro saldo lá (ver consertar.js).
const comSaldoLevado = (ops, base) => ops.map(op => {
  if (base?.configurado || !base?.saldoAnterior || op.tabela !== 'ciclos' || op.antes || !op.linha || op.linha.encerrado_em) return op;
  return { ...op, linha: { ...op.linha, saldo_final_centavos: Math.round(base.saldoAnterior * 100) } };
});

// aoRecusar  o banco negou permissão: quem chama confere o acesso de novo
// comTrava   roda uma função por vez entre as abas (elas dividem a mesma fila)
export function criarSincronizador({ api, armazenamento, uid, aoRecusar = () => {}, comTrava = fn => fn() }) {
  const fila = criarFila(armazenamento, chaveFila(uid));
  const ouvintes = new Set();
  let vez = null;        // da última gravação desta aba: o estado e a base guardados são um par (ver lerBase)
  let base = lerBase();
  let doApp = base;      // o último estado que veio do app: à `base` pode já ter se juntado o que outra aba anotou
  let naoAnotado = null; // estado cujas operações não couberam na fila
  let baixado = null;    // estado do banco oferecido por sincronizarAgora e ainda não aplicado
  let deOutraAba = false; // `baixado` veio da fila, com o que outra aba anotou, e não da conta
  let baixou = false;
  let perdido = false;   // o último download não serviu: algo mudou enquanto ele vinha
  let erroDeEnvio = null;
  let emCurso = null;
  let envio = null; // último envio iniciado nesta aba
  let retrato = null;
  let ignoradosAvisados = null;
  let avisos = [];       // o que outro aparelho mudou antes e a pessoa ainda não soube (ver explicar, em sincronizar.js)
  let ultimo = null;     // { de, para }: o último estado registrado e o que ele virou
  let trocados = [];     // ciclos que entraram na conta com outro id, até o download trazer esse id
  let foram = [];        // os que já são da Casa, até o aparelho deixar de mostrá-los
  let perguntarACasa = null; // ver usarACasa
  const jaVistos = new Set(); // os ciclos que o app já mostrou nesta aba
  let baixadoEm = -Infinity; // quando a conta foi conferida pela última vez

  // Sem o estado no aparelho, comparar com a base faria tudo parecer apagado. Se cada um é de uma aba, também: o que só uma
  // delas tem pareceria apagado pela outra. Aí vale o estado, e o que falta nele vem da fila (ver aplicarFila).
  function lerBase() {
    try {
      const guardada = JSON.parse(armazenamento.getItem(chaveBase(uid)));
      const estado = JSON.parse(armazenamento.getItem(chaveEstado(uid)));
      if (!estado || !guardada?.transacoes) return null;
      vez = guardada.vez;
      return estado.vez === guardada.vez ? guardada : estado;
    } catch {
      return null;
    }
  }

  function gravar(chave, estado, par = vez) {
    try {
      armazenamento.setItem(chave, JSON.stringify({ ...estado, vez: par ?? undefined }));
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
    const par = novoUuid();
    const gravou = gravar(chaveEstado(uid), estado, par);
    base = doApp = estado;
    if (gravou && gravar(chaveBase(uid), estado, par)) vez = par;
    return gravou;
  }

  // O que a cópia do aparelho, gravada por outra aba, sabe e `estado` não, como operações: ciclos novos e encerramentos. A
  // fila não basta: o que já foi enviado saiu dela, e o aviso do navegador pode não ter chegado. Só acrescenta e encerra: o
  // que falta na cópia não foi apagado, e um ciclo que o app já mostrou e não tem mais foi apagado aqui.
  function opsDaCopia(estado) {
    let copia = null;
    try { copia = JSON.parse(armazenamento.getItem(chaveEstado(uid))); } catch { /* ilegível: fica só a fila */ }
    if (!copia?.transacoes) return [];
    const bons = lista => Array.isArray(lista) ? lista.filter(item => ehUuid(item?.id)) : []; // um item estragado não para a ação
    const la = estadoParaLinhas({
      ...copia, configurado: copia.configurado && ehUuid(copia.cicloId), transacoes: bons(copia.transacoes),
      ciclosAnteriores: bons(copia.ciclosAnteriores).map(c => ({ ...c, transacoes: bons(c.transacoes) })),
    });
    const aqui = new Map(estadoParaLinhas(estado).ciclos.map(c => [c.id, c]));
    const encerrados = la.ciclos.filter(c => c.encerrado_em && aqui.has(c.id) && !aqui.get(c.id).encerrado_em);
    const temAberto = [...aqui.values()].some(c => !c.encerrado_em && !encerrados.some(e => e.id === c.id));
    const novos = la.ciclos.filter(c => !aqui.has(c.id) && !jaVistos.has(c.id) && (c.encerrado_em || !temAberto));
    if (!encerrados.length && !novos.length) return [];
    const salvar = (tabela, linha, antes = null) => ({ tipo: 'salvar', tabela, linha, antes });
    return [
      ...encerrados.map(c => salvar('ciclos', c, aqui.get(c.id))),
      ...novos.map(c => salvar('ciclos', c)),
      ...la.lancamentos.filter(l => novos.some(c => c.id === l.ciclo_id)).map(l => salvar('lancamentos', l)),
      salvar('perfis', { saldo_pendente_centavos: la.saldoPendenteCentavos }),
    ];
  }

  const esperandoCiclo = ([op]) => erroDeEnvio?.code === SEM_CICLO && op?.tabela === 'lancamentos' && ehItemNovo(op);

  function calcularSituacao() {
    const ops = fila.ler();
    const lancamentos = new Set(ops.filter(op => op.tabela === 'lancamentos').map(op => op.id ?? op.linha.id));
    const estado = naoAnotado ?? base;
    const adiadas = ops.filter(op => op.adiada).length;
    const bloqueada = (foiRecusada(erroDeEnvio) && ops[0]) || null;
    const mudancaInteira = Boolean(bloqueada) && ehMudancaInteira(ops);
    return {
      pendentes: ops.length + (naoAnotado ? 1 : 0),
      lancamentosPendentes: lancamentos.size,
      adiadas, // esperam a conta ter onde guardar (ver esvaziar); não travam nada
      desde: (ops.find(op => !op.adiada) ?? ops[0])?.em ?? 0, // quando entrou a operação mais antiga
      ultimoErro: erroDeEnvio,
      bloqueada, // operação que o banco recusou
      lancamentosDoBloqueio: bloqueada && estado ? lancamentosJunto(estado, bloqueada) : 0, // saem com ela
      mudancaInteira, // sai tudo o que nasceu com ela
      // O ciclo dela foi apagado em outro aparelho: as linhas dos lançamentos que esperam por ele, ou null.
      semCiclo: esperandoCiclo(ops) && !mudancaInteira ? doMesmoCiclo(ops, ops[0]).map(op => op.linha) : null,
      ignorados: estado ? contarIgnorados(estado) : 0,
      avisos: avisos.length,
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
      envio = comTrava(async () => { await fila.assentar(); return enviarFila(api, fila, uid, perguntarACasa); });
      const { erro, avisos: novos, trocados: outros, foram: daCasa } = await envio;
      erroDeEnvio = erro ?? null;
      if (outros) { trocados = [...trocados, ...outros]; perdido = true; }
      if (daCasa) { foram = [...foram, ...daCasa]; perdido = true; }
      if (novos) { avisos = [...avisos, ...novos]; perdido = true; } // o aparelho está atrasado: baixa de novo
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
    listar: (...args) => api.listar(...args),
    salvar: (...args) => api.salvar(...args),
    atualizar: (...args) => api.atualizar(...args),
    salvarPerfil: campos => api.salvarPerfil(campos),
    async lerPerfil() {
      const perfil = await api.lerPerfil();
      if (!perfil) throw Object.assign(new Error('Conta sem perfil'), { code: SEM_PERMISSAO });
      return perfil;
    },
  };

  const consertoGuardado = {
    ler: () => { try { return JSON.parse(lembrado(chaveConserto(uid))); } catch { return null; } },
    gravar(lista) {
      if (lista) lembrar(chaveConserto(uid), JSON.stringify(lista));
      else try { armazenamento.removeItem(chaveConserto(uid)); } catch { /* repetir não muda nada */ }
    },
  };

  // Leitura leve (ver espiarConta): verdadeiro se a conta tem o mesmo que o aparelho.
  async function nadaMudou() {
    const antes = base;
    const daConta = await espiarConta(apiComPerfil, uid, antes);
    if (!daConta) return false;
    const agora = manterPreferencias(antes, manterIgnorados(antes, daConta), fila.ler());
    return !calcularOperacoes(antes, agora).length;
  }

  // Sem o download: o que já dá para mostrar. O que outra aba anotou, e sem o que já é da Casa.
  function semBaixar(erro) {
    const junto = naoAnotado || (baixado && !deOutraAba) ? base : aplicarFila(semOsQueForam(base), fila.ler(), uid);
    if (junto === base) return { estado: null, erro };
    baixado = junto;
    deOutraAba = true;
    return { estado: junto, erro };
  }
  const semOsQueForam = estado => (estado?.transacoes?.some(t => foram.includes(t.id)) ? { ...estado, transacoes: estado.transacoes.filter(t => !foram.includes(t.id)) } : estado);

  async function rodar(silencioso, leve) {
    if (naoAnotado) registrar(naoAnotado);
    if (naoAnotado) return { estado: null, erro: erroDeEnvio };
    leve &&= Boolean(base) && baixou && !perdido && !consertoGuardado.ler();
    perdido = false; // se o envio ou o download falhar, não insiste sozinho
    const erro = await enviar({ silencioso });
    if (erro) return semBaixar(erro);
    if (leve && !perdido) {
      try {
        const antes = base;
        // Uma mudança feita no meio da leitura ainda pode estar saindo: baixar agora a apagaria do aparelho.
        if (await nadaMudou() || base !== antes || naoAnotado || fila.ler().some(op => !op.adiada)) return { estado: null };
      } catch (erro) {
        if (erro.code === SEM_PERMISSAO) aoRecusar();
        return { estado: null, erro };
      }
    }
    perdido = false;

    const antes = base;
    let novo, juntados;
    try {
      const { estado: daConta, juntados: repetidos } = await baixarConta(apiComPerfil, uid, consertoGuardado);
      baixadoEm = Date.now();
      juntados = repetidos;
      novo = manterPreferencias(antes, manterIgnorados(antes, daConta), fila.ler());
    } catch (erro) {
      if (!silencioso && erro.code === SEM_PERMISSAO) aoRecusar();
      return foram.length ? semBaixar(erro) : { estado: null, erro };
    }
    if (base !== antes || naoAnotado || fila.ler().some(op => !op.adiada)) { perdido = true; return { estado: null }; }
    if (antes?.configurado && juntados.has(antes.cicloId)) avisos = [...avisos, { tipo: 'iniciado', tabela: 'ciclos', linha: { id: antes.cicloId } }];
    foram = [];
    if (antes && !calcularOperacoes(antes, novo).length) { baixou = true; return { estado: null }; }
    baixado = novo;
    deOutraAba = false;
    return { estado: novo };
  }

  // Envia a fila e, só com ela vazia (fora as adiadas), baixa. Nunca lança. `estado`: o do banco, quando for
  // diferente do local; quem chama o aplica e o devolve por registrarMudanca.
  // `leve`: a conferência de tempos em tempos, que só baixa tudo se algo mudou. Quem pede a completa no meio dela espera a sua.
  let emCursoLeve = false;
  function sincronizarAgora({ silencioso = false, leve = false } = {}) {
    if (emCurso && emCursoLeve && !leve) return emCurso.then(r => r.estado || r.erro ? r : sincronizarAgora({ silencioso }));
    if (!emCurso) emCursoLeve = leve;
    emCurso ??= rodar(silencioso, leve).finally(() => { emCurso = null; if (perdido) avisar(); });
    return emCurso;
  }

  // Chamada a cada estado novo do app. Devolve o estado com os ids completos, que passa a ser o do
  // app. Repetir com o mesmo estado não faz nada.
  function registrarMudanca(estado) {
    if (ultimo?.de === estado && ultimo.para === (naoAnotado ?? base)) return ultimo.para;
    const para = registrar(estado);
    ultimo = { de: estado, para };
    return para;
  }
  function registrar(estado) {
    for (const { id } of [{ id: estado.cicloId }, ...(estado.ciclosAnteriores || [])]) jaVistos.add(id);
    if (estado === base) {
      doApp = estado;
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
      if (!deOutraAba) { trocados = []; baixou = true; }
      assumir(estado);
      naoAnotado = null;
      avisar();
      return estado;
    }
    if (baixado) { baixado = null; perdido = true; } // oferecido, mas a pessoa mudou algo antes de ele entrar
    const pronto = garantirIds(comIdDoProximo(estado, doApp, uid, fila.ler()));
    // Antes da fila: os ids sorteados precisam ser os mesmos se o app fechar aqui.
    gravar(chaveEstado(uid), pronto);
    // Contra o que o app mostrava, e não contra a base: o que ele ainda não viu não foi apagado por ninguém.
    const ops = calcularOperacoes(doApp, pronto);
    try {
      if (ops.length) fila.acrescentar(trocados.reduce(comIdTrocado, comSaldoLevado(comOrigem(ops, doApp), doApp)));
    } catch (erro) {
      naoAnotado = pronto;
      erroDeEnvio = erro;
      avisar();
      return pronto;
    }
    naoAnotado = null;
    const junto = aplicarFila(pronto, fila.ler(), uid);
    if (junto !== pronto) perdido = true; // outra aba anotou algo: o download confere
    assumir(junto);
    doApp = pronto;
    avisar();
    if (ops.length) enviar();
    return junto;
  }

  return {
    uid,
    registrarMudanca,
    // Grava e já anota, sem esperar o próximo desenho: outra aba pode gravar nesse meio-tempo. Falso se o aparelho recusar.
    guardar(estado) {
      if (!gravar(chaveEstado(uid), estado)) return false;
      registrarMudanca(estado);
      return true;
    },
    sincronizarAgora: ({ leve } = {}) => sincronizarAgora({ leve }),

    // Primeira abertura num aparelho sem dados da pessoa: baixa e guarda antes de o app aparecer.
    // Lança se não der; sem os dados, o app pareceria vazio.
    // Com o app já aberto não faz nada: trocar a base sem trocar o estado dele faria a próxima mudança
    // apagar o que só está no banco.
    // `local`: a cópia do aparelho, se houver; o que ela tem de novo é enviado antes.
    async abrir(local = null) {
      await emCurso; // registrar a cópia no meio de um download faria o resultado dele ser descartado
      if (ouvintes.size) return;
      if (local) registrarMudanca(local);
      else base = doApp = null;
      const { estado, erro } = await sincronizarAgora({ silencioso: true });
      if (!estado && !erro && local && baixou) return; // a conta tem o mesmo que o aparelho
      if (erro || !estado) throw erro ?? new Error('Os dados ainda não puderam ser baixados');
      if (!assumir(estado)) {
        base = doApp = null;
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
        const depois = descartarPrimeira(antes, ops, esperandoCiclo(ops) && !ehMudancaInteira(ops), uid);
        fila.trocar(depois.ops);
        erroDeEnvio = null;
        base = doApp = depois.estado;
        // Ao contrário do normal, a base vai antes: se o app fechar no meio, a mudança volta para a
        // fila em vez de parecer uma nova (uma exclusão, por exemplo, que apagaria o que está na conta).
        const par = novoUuid();
        if (gravar(chaveBase(uid), base, par) && gravar(chaveEstado(uid), base, par)) vez = par;
        avisar();
        return { antes, depois: base };
      });
    },

    // O estado do app com o que outra aba já anotou ou gravou, para uma ação que parte do ciclo inteiro. Se vier outro objeto, ele já é o
    // estado do app para a sincronização: quem chama precisa mostrá-lo.
    comAFila(estado) {
      const junto = naoAnotado || (estado !== doApp && estado !== base) ? estado : aplicarFila(estado, [...opsDaCopia(estado), ...fila.ler()], uid);
      if (junto === estado) return estado;
      baixado = null;
      perdido = true; // o download confere
      assumir(junto);
      avisar();
      return junto;
    },
    // A conta já mudou por outro caminho: um gasto foi para a Casa, ou voltou dela. `mudar` faz o mesmo aqui sem virar operação,
    // que chegaria atrasada e desfaria o que outro aparelho fez depois. Devolve o estado novo, que quem chama precisa mostrar,
    // ou null se `estado` ainda não foi anotado.
    mudarSemEnviar(estado, mudar) {
      if (naoAnotado || (estado !== doApp && estado !== base)) return null;
      const novo = mudar(base);
      if (novo === base) return base;
      foram = foram.filter(id => !novo.transacoes?.some(t => t.id === id)); // voltou para o Meu
      baixado = null;
      perdido = true; // o download confere
      assumir(novo);
      avisar();
      return novo;
    },
    // `fn(ids)`: dos lançamentos, os que são ou foram da Casa, ou nulo se a pessoa não tem casa (`quais`, em casaSync.js). Só é chamada
    // quando o banco recusa um gasto novo por já existir, ou quando uma edição não acha o lançamento.
    usarACasa(fn) { perguntarACasa = fn; },
    // O estado do banco só pode entrar no lugar de um estado já anotado.
    podeSubstituir: estado => estado === base && !naoAnotado,
    // Evento `storage`: verdadeiro se outra aba anotou algo na fila.
    mudouFora: evento => fila.mudouFora(evento),
    jaBaixou: () => baixou, // desde que o app abriu, e com o resultado já aplicado
    conferidaHa: () => Date.now() - baixadoEm, // em milissegundos
    // O que dizer do que outro aparelho mudou antes, uma vez só, ou null.
    novosAvisos() {
      const texto = avisoDoOutroAparelho(avisos);
      avisos = [];
      return texto;
    },
    // A conta mudou por fora da fila (uma importação que parou no meio): precisa ser baixada de novo.
    esquecerDownload() { baixou = false; },
    // Quantos lançamentos ficam só no aparelho, se a pessoa ainda não foi avisada deste número; senão, 0. Só informa: quem mostra o
    // aviso chama `ignoradosVistos(n)` quando ele termina. Fechado antes disso, ele volta.
    ignoradosPorDizer() {
      const { ignorados } = calcularSituacao();
      if (ignorados === (ignoradosAvisados ?? (Number(lembrado(chaveIgnorados(uid))) || 0))) return 0;
      if (!ignorados) this.ignoradosVistos(0); // nada a dizer, e se voltarem a existir é aviso novo
      return ignorados;
    },
    ignoradosVistos(n) {
      ignoradosAvisados = n;
      lembrar(chaveIgnorados(uid), String(n));
    },
    // Os dois de uma vez, como o App ainda usa: o aviso conta como visto antes de aparecer.
    novosIgnorados() {
      const n = this.ignoradosPorDizer();
      if (n) this.ignoradosVistos(n);
      return n;
    },
    situacao: () => (retrato ??= calcularSituacao()),
    porEnviar: () => Boolean(naoAnotado) || fila.ler().some(op => !op.adiada), // lida na hora: conta também o que outra aba acabou de anotar
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}

const UM_MINUTO = 60000;

// Aviso do painel sobre a fila, ou null. `tipo`: 'erro' (o toque mostra o item recusado ou tenta de novo) ou
// 'espera'. Sem rede não é erro: o envio volta sozinho com a conexão.
export function avisoDeEnvio({ pendentes, lancamentosPendentes: n, desde, ultimoErro, bloqueada, adiadas, semCiclo }, agora) {
  if (!pendentes) return null;
  if (pendentes === adiadas && (!ultimoErro || ultimoErro.semRede)) return null; // nada que a pessoa possa fazer
  if (ultimoErro && !ultimoErro.semRede) {
    return { tipo: 'erro', texto: semCiclo ? 'O ciclo foi apagado em outro aparelho. Toque para ver.' : bloqueada ? 'Um item não pôde ser salvo. Toque para ver.' : 'Ainda não deu para salvar na sua conta. Toque para tentar de novo.' };
  }
  if (agora - desde < UM_MINUTO) return null;
  return {
    tipo: 'espera',
    texto: n === 0 ? 'Alterações aguardando envio' : n === 1 ? '1 lançamento aguardando envio' : `${n} lançamentos aguardando envio`,
  };
}

// Uma explicação e uma ação para todos os lançamentos cujo ciclo foi apagado em outro aparelho.
function textoSemCiclo(linhas, dinheiro) {
  const nome = l => `${l.descricao ? `“${l.descricao}”` : l.tipo === 'gasto' ? 'Gasto' : 'Entrada'} (${dinheiro(l.valor_centavos / 100)})`;
  const um = linhas.length === 1, resto = linhas.length - 3;
  return {
    titulo: 'O ciclo foi apagado',
    motivo: `O ciclo em que você estava foi apagado em outro aparelho. ${um ? 'Este lançamento, feito' : `Estes ${linhas.length} lançamentos, feitos`} aqui, não ${um ? 'chegou' : 'chegaram'} à sua conta:`,
    item: linhas.slice(0, 3).map(nome).join(', ') + (resto > 0 ? ` e mais ${resto}` : ''),
    botao: um ? 'Tirar deste aparelho' : `Tirar os ${linhas.length} deste aparelho`,
    consequencia: `${um ? 'Ele sai' : 'Eles saem'} deste aparelho, que passa a mostrar o que está na sua conta.`,
  };
}

// O que mostrar sobre a operação recusada. `dinheiro` (em reais) e `dia` formatam para a tela;
// `junto` é quantos lançamentos saem com um ciclo e `mudancaInteira`, se sai tudo o que nasceu com ela
// (ver situacao). `semCiclo`: também de lá; só aí vêm `titulo` e `motivo`.
export function textoDoBloqueio(op, { dinheiro, dia }, { junto = 0, mudancaInteira = false, semCiclo = null } = {}) {
  const { tipo, tabela, linha, antes } = op;
  if (semCiclo) return textoSemCiclo(semCiclo, dinheiro);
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

// `avisos`: ver explicar, em sincronizar.js. Um texto só, ou null.
export function avisoDoOutroAparelho(avisos) {
  const deLancamentos = tipo => new Map(avisos.filter(a => a.tabela === 'lancamentos' && a.tipo === tipo).map(a => [a.linha.id, a.linha]));
  const apagados = deLancamentos('apagado'), naCasa = deLancamentos('na_casa');
  const doCiclo = tipo => avisos.some(a => a.tabela === 'ciclos' && a.tipo === tipo);
  const [{ descricao } = {}] = apagados.values(), [{ descricao: daCasa } = {}] = naCasa.values();
  return [
    naCasa.size === 1 && `${daCasa ? `“${daCasa}”` : 'Este gasto'} já tinha ido para a Casa em outro aparelho. A sua mudança não foi salva.`,
    naCasa.size > 1 && `${naCasa.size} gastos já tinham ido para a Casa em outro aparelho. As suas mudanças neles não foram salvas.`,
    apagados.size === 1 && `${descricao ? `“${descricao}”` : 'Este lançamento'} já tinha sido apagado em outro aparelho. A sua mudança não foi salva.`,
    apagados.size > 1 && `${apagados.size} lançamentos já tinham sido apagados em outro aparelho. As suas mudanças neles não foram salvas.`,
    doCiclo('encerrado') && 'Este ciclo já tinha sido encerrado em outro aparelho. A sua mudança nele não foi salva.',
    doCiclo('apagado') && 'Este ciclo já tinha sido apagado em outro aparelho. A sua mudança nele não foi salva.',
    doCiclo('iniciado') && 'O ciclo já tinha sido iniciado em outro aparelho, com outro valor ou outras datas. Vale o que está na sua conta.',
  ].filter(Boolean).join(' ') || null;
}

const MINUTO = 60000;
// De quanto em quanto tempo a conta é conferida com o app à vista. `semUso`: há quanto tempo ninguém toca nele;
// `falhas`: quantas conferências falharam seguidas; `sorteio`, de 0 a 1, espalha os pedidos dos aparelhos.
export function esperaDaConferencia({ semUso = 0, falhas = 0, sorteio = Math.random() }) {
  const normal = semUso < 5 * MINUTO ? MINUTO * 0.75 : 5 * MINUTO;
  return Math.round(Math.max(normal, Math.min(10 * MINUTO, MINUTO * 0.75 * 2 ** falhas)) * (0.8 + 0.4 * sorteio));
}

// Confere a conta de tempos em tempos enquanto o app está à vista e com internet. `conferir` devolve o erro, se houver.
// Devolve { usou, avaliar, parar }: `usou` a cada toque (depois de um tempo parado, confere na hora), e `avaliar` quando
// a tela aparece ou some.
export function conferirDeTemposEmTempos({ conferir, podeConferir, agora = Date.now, esperar = setTimeout, cancelar = clearTimeout, sorteio }) {
  let relogio = null, falhas = 0, usoEm = agora(), rodando = false, parado = false;
  function agendar() {
    cancelar(relogio);
    relogio = !parado && podeConferir() ? esperar(rodar, esperaDaConferencia({ semUso: agora() - usoEm, falhas, ...(sorteio !== undefined && { sorteio }) })) : null;
  }
  async function rodar() {
    if (rodando || parado || !podeConferir()) return;
    rodando = true;
    falhas = await conferir() ? falhas + 1 : 0;
    rodando = false;
    agendar();
  }
  agendar();
  return {
    usou() {
      const voltou = agora() - usoEm >= 5 * MINUTO;
      usoEm = agora();
      if (voltou) rodar();
    },
    avaliar: agendar,
    parar() { parado = true; cancelar(relogio); },
  };
}
