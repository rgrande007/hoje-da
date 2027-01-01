// Sincronização da Casa de uma pessoa: o retrato que veio do banco, a fila dos lançamentos novos e as outras ações, que
// só acontecem com internet. Sem React; uma instância por pessoa em cada aba.
//
// O que garante que nenhum lançamento se perde nem se repete:
// - O id nasce no aparelho e vai para a fila antes de qualquer pedido. Enquanto a resposta não chega, o mesmo id vai de
//   novo, e o banco responde o que houve com ele.
// - Só sai da fila com uma resposta que diz o destino dele. O que o banco recusa fica no aparelho, marcado.
// - As abas dividem a fila, e cada lançamento tem a chave dele (casaFila.js): uma nunca grava por cima da outra.
// - Enviado, entra no retrato guardado antes de sair da fila, e nenhuma aba o perde até a leitura seguinte.
import { chaveCasa, chaveSaiu, entrarNaCasa, estadoDaSaida } from './casaChaves.js';
import { criarFilaDaCasa } from './casaFila.js';
import { novoUuid } from './converter.js';
import { idFixo } from './idFixo.js';
import { diaDeBrasilia, hojeDaCasa, instanteDoDia, proximoMes } from './regrasCasa.js';

const SEM_PERMISSAO = '42501';
const SEM_FUNCAO = 'PGRST202'; // o banco ainda não tem a Casa
const ENTROU = ['lancado', 'ja_lancado', 'para_resolver'];
const RECUSADO = ['outra_casa', 'data_futura', 'antes_do_inicio', 'id_em_uso'];
const TROCAM_DE_CASA = { casa_criar: 'criada', casa_aceitar: 'aceito' };
const DISPENSAM_CASA = [...Object.keys(TROCAM_DE_CASA), 'casa_ver_convite', 'casa_quais'];
const LISTAS = ['membros', 'meses', 'contas', 'ocorrencias', 'lancamentos', 'transferencias', 'resolver'];
const FORA = 'fora'; // `mes_id` de quem não é de mês nenhum: nulo contaria em todos (ver contaDaCasa)
const TETO = 99999999;
const LIDOS = 200; // quantos ids de `lidos` ficam guardados
const SEM_RESPOSTA = 30000;      // depois disto, um pedido conta como resposta perdida
const LEITURA_VALE = 5 * 60000;  // por quanto tempo a versão igual basta para não ler a casa de novo

// O banco respondeu com um erro do Postgres, e nada mudou. Ficam de fora os que podem passar numa nova tentativa: conexão
// (08), conflito entre transações (25, 40, 55), falta de recursos (53), interrupção (57), sistema (58) e defeito interno (XX).
const doBanco = falha => !falha.semRede && /^[0-9A-Z]{5}$/.test(falha.code) && !/^(08|25|40|53|55|57|58|XX)/.test(falha.code);
// 42 é permissão, ou função e coluna que faltam: vale para todos, e não é culpa de um lançamento.
const recusaDoItem = falha => doBanco(falha) && !falha.code.startsWith('42');
const nadaMudou = falha => doBanco(falha) || (!falha.semRede && /^PGRST[12]/.test(falha.code)); // PGRST1 e 2: nem rodou

const naCasa = m => !m.saiu_em;
const ehRetrato = r => Boolean(r) && LISTAS.every(l => Array.isArray(r[l])) && (!r.casa || Boolean(r.casa.id));
// Quem lê uma casa está nela. Se não está, a resposta ou a cópia é de outra pessoa.
const ehDe = (retrato, uid) => !retrato.casa || retrato.membros.some(m => m.pessoa === uid && naCasa(m));
const porData = (a, b) => Date.parse(a.data) - Date.parse(b.data) || (a.id < b.id ? -1 : 1);

// O retrato com os lançamentos que esperam envio, marcados com `aguardando`. Cada um entra no mês da data dele; o de mês
// fechado vai para `resolver`, como o banco fará. Sem internet na virada, o mês novo ainda não existe: entra um
// provisório, também com `aguardando`, e sem as contas dele.
export function retratoComFila(retrato, ops) {
  if (!retrato?.casa) return retrato;
  const { casa } = retrato;
  // A resposta pode ter se perdido depois de gravar: aí ele já está no retrato e continua na fila.
  const jaTem = new Set([...retrato.lancamentos, ...retrato.resolver].map(l => l.id));
  const novos = ops.filter(op => !op.recusado && op.casa === casa.id && !jaTem.has(op.id));
  if (!novos.length) return retrato;
  const meses = [...retrato.meses], lancamentos = [], resolver = [];
  for (const op of novos) {
    const dia = diaDeBrasilia(op.data);
    for (let n = 0; n < 24 && meses.length && meses.at(-1).fim < dia; n++) {
      const datas = proximoMes(meses.at(-1).fim, casa.dia_inicio);
      meses.push({ ...datas, id: `aguardando-${datas.inicio}`, casa_id: casa.id, meta_centavos: casa.meta_centavos, estado: 'aberto', aguardando: true });
    }
    const mes = meses.find(m => dia >= m.inicio && dia <= m.fim);
    const linha = {
      id: op.id, casa_id: casa.id, valor_centavos: op.valor, categoria: op.categoria, descricao: op.descricao, data: op.data,
      pago_por: op.pagoPor, criado_por: op.por, aguardando: true,
    };
    if (mes && mes.estado !== 'aberto') { resolver.push(linha); continue; }
    const pagou = retrato.membros.some(m => m.pessoa === op.pagoPor && naCasa(m)); // senão, a conta do mês não fecha
    lancamentos.push({ ...linha, dia, mes_id: mes && pagou ? mes.id : FORA, ocorrencia_id: null, origem: 'tela', versao: 1 });
  }
  return {
    ...retrato, meses, resolver: [...retrato.resolver, ...resolver],
    lancamentos: lancamentos.length ? [...retrato.lancamentos, ...lancamentos].sort(porData) : retrato.lancamentos,
  };
}

const semLancamento = (retrato, id) => (retrato?.lancamentos.some(l => l.id === id) ? { ...retrato, lancamentos: retrato.lancamentos.filter(l => l.id !== id) } : retrato);

// O retrato com um lançamento que acabou de entrar no banco. Vale até a próxima leitura.
function comEnviado(retrato, op, situacao) {
  const junto = retratoComFila(retrato, [op]);
  if (junto === retrato) return retrato;
  const { aguardando, ...linha } = [...junto.lancamentos, ...junto.resolver].find(l => l.id === op.id);
  if (situacao === 'para_resolver') return { ...retrato, resolver: [...retrato.resolver, linha] };
  return { ...junto, resolver: junto.resolver.map(l => (l.id === op.id ? linha : l)), lancamentos: junto.lancamentos.map(l => (l.id === op.id ? linha : l)) };
}

// Só o dia vira meio-dia de Brasília: lido como instante, seria a véspera.
function instante(data) {
  const lido = new Date(/^\d{4}-\d{2}-\d{2}$/.test(data) ? instanteDoDia(data) : data);
  if (Number.isNaN(lido.getTime())) throw new Error('Data inválida');
  return lido.toISOString();
}

const ouvirJanela = fn => {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
};

// Só com a sessão desta pessoa ativa: criar a sincronização é entrar, e limpa o que tenha sobrado de uma saída.
//
// ouvirSinal(casa, avisar) → soltar   avisa quando algo mudou na casa, com a versão nova se souber (ver ouvirSinalDe)
// ouvirAbas(fn) → soltar              fn(evento) quando outra aba muda o armazenamento
// comTrava   roda uma função por vez entre as abas, para não enviarem o mesmo lançamento juntas
// aoRecusar  o banco negou permissão: quem chama confere o acesso de novo
export function criarCasaSync({
  api, armazenamento, uid, ouvirSinal = () => () => {}, ouvirAbas = ouvirJanela, comTrava = fn => fn(), aoRecusar = () => {},
  relogio = Date.now, limite = SEM_RESPOSTA,
}) {
  entrarNaCasa(armazenamento, uid);
  const fila = criarFilaDaCasa(armazenamento, uid);
  const ouvintes = new Set();
  let retrato = null;
  let diferenca = 0;
  let recentes = [];    // [lançamento, situação] do que entrou no banco depois de a última leitura ter sido pedida: ela pode não trazer
  let tirados = [];     // os ids que saíram da Casa para o Meu depois de a última leitura ter sido pedida: ela ainda pode trazê-los
  let lidos = [];       // os ids que saíram de `recentes` porque uma leitura pedida depois deles chegou, em qualquer aba
  let epoca = '';       // muda quando a pessoa pode ter trocado de casa, em qualquer aba: o que foi pedido antes não vale mais
  let texto = null;     // o que estava guardado na última vez que esta aba olhou
  let lido = null;      // { em, dia, epoca } da última leitura desta aba
  let precisaLer = false; // a versão igual não basta: algo mudou sem sinal, como um convite
  let indisponivel = false;
  let erro = null;      // da última sincronização
  let envio = null;
  let emCurso = null;
  let deNovo = false;
  let executando = 0;
  let sinalVisto = 0;   // a maior versão que o tempo real avisou e ainda não foi conferida
  let ultimo = 0;
  let parado = false;
  let pausado = false;  // outra aba está saindo da conta, e a pessoa ainda pode desistir
  let trazidas = 0;     // quantas vezes esta aba trocou o retrato dela pelo de outra
  let foto = null;
  let canal = { casa: null, soltar: () => {} };

  // ─── O que está no aparelho ───────────────────────────────────────────────
  // Traz para esta aba o que outra guardou.
  function reler() {
    let agora = null;
    try { agora = armazenamento.getItem(chaveCasa(uid)); } catch { /* vale o que está na memória */ }
    if (agora === texto) return;
    texto = agora;
    let guardado;
    try { guardado = JSON.parse(agora); } catch { return; }
    if (!guardado || !(guardado.retrato === null || ehRetrato(guardado.retrato) && ehDe(guardado.retrato, uid))) return;
    const trocou = (guardado.epoca ?? '') !== epoca;
    const mesma = retrato?.casa && guardado.retrato?.casa?.id === retrato.casa.id;
    if (!trocou && !guardado.retrato) return;
    if (!trocou && mesma && guardado.retrato.versao < retrato.versao) {
      precisaLer = true; // ou é atrasada, ou o banco voltou a uma cópia antiga: quem diz é o banco
      return;
    }
    trazidas++;
    lidos = Array.isArray(guardado.lidos) ? guardado.lidos : [];
    // Um dos meus que falta lá: ou a outra aba já leu a casa depois dele, e o que ela leu vale (pode ter sido apagado), ou as
    // duas gravaram juntas e ele se perdeu da cópia.
    const meus = trocou ? [] : recentes.filter(([op]) => !lidos.includes(op.id));
    ({ retrato, epoca = '' } = guardado);
    diferenca = Number(guardado.diferenca) || 0;
    recentes = Array.isArray(guardado.recentes) ? guardado.recentes : [];
    tirados = Array.isArray(guardado.tirados) ? guardado.tirados : [];
    for (const [op, situacao] of meus) {
      if (!recentes.some(([outro]) => outro.id === op.id)) recentes = [...recentes, [op, situacao]];
      retrato = comEnviado(retrato, op, situacao);
    }
  }
  // Sem espaço, vale o que está na memória, e a próxima abertura lê do banco.
  function guardar() {
    if (encerrado()) return;
    try {
      const novo = JSON.stringify({ retrato, diferenca, epoca, recentes, lidos, ...(tirados.length && { tirados }) });
      armazenamento.setItem(chaveCasa(uid), novo);
      texto = novo;
    } catch { /* idem */ }
  }
  // Depois de sair da conta, em qualquer aba, nada mais é gravado. Enquanto outra aba está saindo, também não, mas isso passa.
  function encerrado() {
    if (parado) return true;
    const saida = estadoDaSaida(armazenamento, uid);
    if (saida === 'saiu') parar();
    if (pausado && !saida) precisaLer = true; // uma resposta pode ter chegado na pausa e não foi anotada
    pausado = saida === 'saindo';
    return saida !== null;
  }

  function calcular() {
    const ops = fila.ler();
    const pendentes = ops.filter(op => !op.recusado);
    return {
      retrato, carregado: Boolean(retrato), indisponivel, diferenca, erro, pendentes, recusados: ops.filter(op => op.recusado),
      semDestino: retrato && !retrato.casa ? pendentes : [],
    };
  }
  function avisar() {
    if (encerrado()) return;
    reler();
    foto = calcular();
    for (const fn of [...ouvintes]) fn(foto);
  }
  const soltarAbas = ouvirAbas(({ key, newValue }) => {
    if (parado) return;
    if (key === chaveSaiu(uid)) {
      if (newValue === '1') return parar(); // pelo evento: a pessoa pode já ter entrado de novo
      if (newValue !== null) return void encerrado();
      avisar();
      sincronizar(); // a pessoa desistiu de sair
    } else if (key === null || key === chaveCasa(uid) || fila.ehDaqui(key)) {
      const antes = epoca;
      avisar();
      if (epoca !== antes || precisaLer) sincronizar(); // a outra aba trocou de casa, ou guardou uma versão menor
    }
  });
  function parar() {
    if (parado) return;
    parado = true;
    foto ??= calcular();
    ouvintes.clear();
    canal.soltar();
    soltarAbas();
  }

  // Um pedido que nunca responde seguraria a trava das abas para sempre. Passado o limite, não se sabe se ele chegou: é o
  // mesmo que a resposta se perder.
  const pedir = (nome, args) => new Promise((responder, falhar) => {
    const espera = setTimeout(() => falhar(Object.assign(new Error('Sem resposta'), { semRede: true })), limite);
    api.chamar(nome, args).then(responder, falhar).finally(() => clearTimeout(espera));
  });

  // ─── Envio ────────────────────────────────────────────────────────────────
  // Devolve { erro } se parou, { semCasa: true } se a pessoa não tem casa, ou {} com a fila vazia. Depois de `parar`, a
  // resposta não é anotada: o aparelho pode já ter sido limpo, e o mesmo id vai de novo na próxima vez.
  async function esvaziar() {
    for (;;) {
      if (encerrado()) return { erro: new Error('Sincronização encerrada') };
      const op = fila.ler().find(o => !o.recusado);
      if (!op) return {};
      let situacao, motivo;
      try {
        const resposta = await pedir('casa_lancar', {
          p_casa: op.casa, p_id: op.id, p_valor: op.valor, p_categoria: op.categoria, p_descricao: op.descricao, p_data: op.data, p_pago_por: op.pagoPor,
        });
        situacao = resposta?.situacao;
      } catch (falha) {
        if (!recusaDoItem(falha)) return { erro: falha };
        motivo = falha.code;
      }
      if (encerrado()) continue;
      if (situacao === 'sem_casa') return { semCasa: true };
      if (RECUSADO.includes(situacao)) motivo = situacao;
      if (motivo) {
        fila.recusar(op.id, motivo);
      } else if (ENTROU.includes(situacao)) {
        reler();
        retrato = comEnviado(retrato, op, situacao);
        recentes = [...recentes, [op, situacao]];
        guardar();
        fila.retirar(op.id);
      } else if (situacao === 'apagado') {
        fila.retirar(op.id);
      } else {
        return { erro: new Error('Resposta desconhecida') };
      }
      avisar();
    }
  }
  // Nunca lança. Quem chama durante um envio espera o mesmo.
  function enviar() {
    envio ??= (async () => {
      let fim;
      try { fim = await comTrava(esvaziar); } catch (falha) { fim = { erro: falha }; }
      envio = null;
      conferir(fim.erro);
      return fim;
    })();
    return envio;
  }
  function conferir(falha) {
    if (falha?.code === SEM_PERMISSAO && !encerrado()) aoRecusar();
  }

  // ─── Leitura ──────────────────────────────────────────────────────────────
  const agora = () => relogio() + diferenca;
  const hoje = () => hojeDaCasa(relogio(), diferenca);

  // Se a casa e a versão que `casa_abrir` respondeu já são as daqui, no mesmo dia. A leitura também vence, para o relógio
  // do aparelho ser conferido de vez em quando.
  function emDia(aberta) {
    if (precisaLer || !retrato || lido?.epoca !== epoca || lido.dia !== hoje()) return false;
    const idade = relogio() - lido.em;
    if (idade < 0 || idade >= LEITURA_VALE) return false;
    if (!retrato.casa) return aberta?.situacao === 'sem_casa';
    return aberta?.situacao === 'pronta' && aberta.versao === retrato.versao && aberta.casa === retrato.casa.id;
  }

  // Uma versão menor vale: as leituras desta aba vêm uma depois da outra, então o banco voltou a uma cópia antiga. Só não vale se
  // outra aba trouxe uma maior enquanto esta estava no caminho.
  const ehAtrasada = (novo, antes) => trazidas !== antes && Boolean(retrato?.casa) && novo?.casa?.id === retrato.casa.id && novo.versao < retrato.versao;

  function receber(novo, aberta, meio, antigos, jaTirados) {
    if (!ehRetrato(novo)) throw new Error('Resposta desconhecida');
    if (!ehDe(novo, uid)) throw new Error('Resposta de outra pessoa');
    // Quem perde a autorização lê tudo vazio, sem erro. `casa_abrir` acabou de achar a casa: vazio agora não é "sem casa".
    if (!novo.casa && aberta?.situacao !== 'sem_casa') throw new Error('A casa não pôde ser lida');
    const doServidor = Date.parse(novo.agora);
    if (doServidor) diferenca = Math.round(doServidor - meio);
    retrato = novo;
    recentes = recentes.filter(([op]) => !antigos.has(op.id));
    lidos = [...new Set([...lidos, ...antigos])].slice(-LIDOS);
    for (const [op, situacao] of recentes) retrato = comEnviado(retrato, op, situacao);
    tirados = tirados.filter(id => !jaTirados.has(id));
    for (const id of tirados) {
      const sem = semLancamento(retrato, id);
      if (sem !== retrato) precisaLer = true; // ou a leitura é antiga, ou ele já foi para a Casa de novo: a próxima diz
      retrato = sem;
    }
    lido = { em: relogio(), dia: hoje(), epoca };
    guardar();
    ouvir(retrato.casa?.id ?? null);
  }
  function ouvir(casa) {
    if (casa === canal.casa) return;
    canal.soltar();
    canal = { casa, soltar: () => {} };
    sinalVisto = 0;
    if (!casa) return;
    try { canal.soltar = ouvirSinal(casa, aoSinal); } catch { canal.casa = null; /* sem tempo real, a próxima leitura tenta de novo */ }
  }
  // O sinal da própria mudança chega junto com a resposta dela. Com a versão, dá para saber que a leitura já a trouxe.
  function aoSinal(versao) {
    if (!(Number(versao) > 0)) return void sincronizar();
    sinalVisto = Math.max(sinalVisto, Number(versao));
    if (!emCurso && !executando && faltaSinal()) sincronizar();
  }
  function faltaSinal() {
    const falta = Boolean(retrato?.casa) && retrato.casa.id === canal.casa && sinalVisto > retrato.versao;
    sinalVisto = 0;
    return falta;
  }

  async function rodar() {
    const { erro: doEnvio } = await enviar();
    if (encerrado()) return;
    let falha = doEnvio;
    // Um lançamento que não passa não impede de ver a casa; sem rede, sem acesso ou sem as funções, não há o que ler.
    if (!doEnvio || !(doEnvio.semRede || [SEM_PERMISSAO, SEM_FUNCAO].includes(doEnvio.code))) {
      try {
        const aberta = await pedir('casa_abrir');
        if (encerrado()) return;
        // Antes da 0005, `casa_abrir` não diz a casa: o banco parou no meio das migrações, e vale como não ter a Casa.
        if (aberta && !('casa' in aberta)) throw Object.assign(new Error('O banco ainda não tem a Casa inteira'), { code: SEM_FUNCAO });
        reler();
        if (!emDia(aberta)) {
          const antes = relogio(), minha = epoca, tinha = trazidas, antigos = new Set(recentes.map(([op]) => op.id)), jaTirados = new Set(tirados);
          precisaLer = false;
          try {
            const novo = await pedir('casa_ler');
            if (encerrado()) return;
            reler();
            if (minha === epoca && !ehAtrasada(novo, tinha)) receber(novo, aberta, (antes + relogio()) / 2, antigos, jaTirados);
            else deNovo = precisaLer = true;
          } catch (daLeitura) {
            precisaLer = true;
            throw daLeitura;
          }
        }
        indisponivel = false;
      } catch (daLeitura) {
        conferir(daLeitura);
        falha = daLeitura;
      }
    }
    if (parado) return;
    if (falha?.code === SEM_FUNCAO) indisponivel = true;
    erro = falha && falha.code !== SEM_FUNCAO ? falha : null;
    avisar();
  }

  // Envia a fila e lê a casa. Nunca lança. Chamada durante uma sincronização, por mais vezes que seja, provoca mais uma.
  function sincronizar() {
    if (encerrado()) return Promise.resolve();
    if (emCurso) { deNovo = true; return emCurso; }
    emCurso = (async () => {
      try {
        do { deNovo = false; await rodar(); } while ((faltaSinal() && !erro || deNovo) && !encerrado());
      } catch { /* só um ouvinte que falhou: a próxima sincronização segue */ } finally { emCurso = null; }
    })();
    return emCurso;
  }

  const comoResposta = falha => (falha.semRede ? { situacao: 'sem_rede' } : { situacao: 'erro', erro: falha, definitivo: nadaMudou(falha) });

  async function rodarAcao(nome, args) {
    const { erro: doEnvio, semCasa } = await enviar();
    if (encerrado()) return comoResposta(new Error('Sincronização encerrada'));
    if (doEnvio) return comoResposta(doEnvio);
    if (semCasa && !DISPENSAM_CASA.includes(nome)) {
      sincronizar();
      return { situacao: 'sem_casa' };
    }
    let resposta;
    try {
      resposta = await pedir(nome, args);
    } catch (falha) {
      conferir(falha);
      if (nome in TROCAM_DE_CASA) { epoca = novoUuid(); guardar(); }
      precisaLer = true;
      sincronizar(); // pode ter gravado
      return comoResposta(falha);
    }
    if (nome in TROCAM_DE_CASA && resposta?.situacao === TROCAM_DE_CASA[nome]) {
      epoca = novoUuid();
      retrato = null;
      recentes = [];
      tirados = [];
      guardar();
      avisar();
    }
    precisaLer = true;
    await sincronizar();
    return resposta;
  }

  // Ver `lancar`. Nada é enviado antes de todos estarem guardados.
  function guardarTodos(novos, noLugarDe) {
    if (encerrado()) throw new Error('Sincronização encerrada');
    const ops = fila.ler();
    if (noLugarDe !== undefined && !ops.some(op => op.recusado && op.id === noLugarDe)) {
      avisar(); // a tela que ofereceu a correção está atrasada
      return null;
    }
    if (!retrato?.casa) throw new Error('Casa não carregada');
    const prontos = novos.map(({ valor, categoria, descricao = '', data, pagoPor }, i) => {
      if (!Number.isInteger(valor) || valor < 1 || valor > TETO) throw new Error('Valor inválido');
      if (typeof categoria !== 'string' || !categoria.trim() || categoria.length > 60) throw new Error('Categoria inválida');
      if (!retrato.membros.some(m => m.pessoa === pagoPor && naCasa(m))) throw new Error('Quem pagou não está na casa');
      ultimo = Math.max(relogio(), ultimo + 1, (ops.at(-1)?.em ?? 0) + 1); // a ordem do envio, mesmo com o relógio atrasado
      return {
        id: noLugarDe === undefined ? novoUuid() : idFixo(uid, ['no lugar de', noLugarDe, ...(i ? [i] : [])]), casa: retrato.casa.id, valor, categoria,
        descricao: String(descricao ?? '').slice(0, 200), data: instante(data ?? agora()), pagoPor, por: uid, em: ultimo, noLugarDe,
      };
    });
    const guardados = prontos.map(op => op.id);
    try {
      fila.acrescentar(...prontos);
      if (encerrado()) throw new Error('Sincronização encerrada'); // a saída começou agora: não dizer que foi guardado
    } catch (falha) {
      for (const id of guardados) fila.desfazer(id);
      throw falha;
    }
    if (noLugarDe !== undefined) fila.retirar(noLugarDe);
    avisar();
    sincronizar();
    return guardados;
  }

  reler();

  return {
    uid,
    sincronizar,
    parar, // para sempre: depois disto nada mais é gravado no aparelho, mesmo que uma resposta chegue atrasada
    situacao: () => (foto ??= calcular()),
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
    agora, // em ms, pelo relógio do banco
    hoje,  // o dia em Brasília, mesmo com o relógio do aparelho errado

    // Guarda um lançamento novo, em centavos, e o envia quando der. Devolve o id. Lança, sem guardar nada, se o aparelho
    // recusar ou se um dado não servir.
    // `noLugarDe`: o id de um recusado, que sai. Se ele já não é um recusado, porque foi um segundo toque ou outra aba já
    // o lançou, nada é guardado e a resposta é nula. O id novo sai do antigo: duas abas no mesmo instante dão o mesmo.
    lancar(novo, { noLugarDe } = {}) {
      const ids = guardarTodos([novo], noLugarDe);
      return ids && ids[0];
    },
    // "Os dois" pagaram: as partes entram juntas, ou nenhuma. Devolve os ids.
    lancarPartes: (partes, { noLugarDe } = {}) => guardarTodos(partes, noLugarDe),

    // Tira do aparelho um lançamento que o banco recusou, ou um que espera e não tem para onde ir (`semDestino`).
    // Falso se não é um desses: o que ainda vai ser enviado não é descartado por aqui.
    descartar(id) {
      if (encerrado()) return false;
      const { recusados, semDestino } = calcular();
      if (![...recusados, ...semDestino].some(op => op.id === id)) return false;
      fila.retirar(id);
      avisar();
      return true;
    },

    // Lida na hora: conta também o que outra aba anotou. Recarregar com isto verdadeiro cortaria um pedido, ou o que ainda vai sair.
    porEnviar: () => executando > 0 || fila.ler().some(op => !op.recusado),

    // As outras ações, que exigem internet e nunca entram na fila. Antes vai a fila: a ação pode ser sobre um lançamento
    // que ainda está nela. Nunca lança; devolve a resposta da função do banco, já com o retrato novo, ou:
    //   { situacao: 'sem_rede' }                     não se sabe se o pedido chegou
    //   { situacao: 'erro', erro, definitivo }       `definitivo`: o banco recusou, e nada mudou
    // Um id de pedido que nasceu no aparelho só vai de novo depois de `sem_rede` ou de um erro não definitivo.
    async executar(nome, args) {
      executando++;
      try { return await rodarAcao(nome, args); } finally {
        executando--;
        if (!emCurso && !executando && faltaSinal()) sincronizar();
      }
    },

    // O banco disse que este voltou para o Meu: sai do que está guardado aqui, sem esperar a leitura, que pode não chegar. Senão o
    // app, aberto de novo sem internet, o mostraria na Casa e o tiraria do Meu.
    tirar(id) {
      if (encerrado()) return;
      reler();
      retrato = semLancamento(retrato, id);
      recentes = recentes.filter(([op]) => op.id !== id);
      tirados = [...tirados.filter(x => x !== id), id].slice(-LIDOS);
      guardar();
      avisar();
    },

    // Dos ids, os que são ou foram da Casa, para o envio do Pessoal (ver usarACasa, em sessaoSync.js). Nulo se a pessoa não tem casa,
    // e aí nada é pedido, ou se o banco não sabe dizer. Lança o que pode passar depois, como a falta de internet.
    async quais(ids) {
      if (!retrato) await emCurso;
      if (!retrato?.casa || encerrado()) return null;
      try { return await pedir('casa_quais', { p_ids: ids }); } catch (falha) {
        if (!nadaMudou(falha)) throw falha;
        return null;
      }
    },

    // Lançamentos, ocorrências e transferências de um mês que não vem no retrato. Não fica guardado no aparelho.
    async lerMes(id) {
      try {
        return await pedir('casa_ler_mes', { p_mes: id });
      } catch (falha) {
        conferir(falha);
        return comoResposta(falha);
      }
    },
  };
}

// O tempo real do Supabase, para `ouvirSinal`. O sinal só traz a versão; os dados vêm por `casa_ler`. SUBSCRIBED chega ao
// ligar e a cada reconexão, e o que mudou enquanto o canal esteve fora não é reenviado: também avisa.
let canais = 0;
export const ouvirSinalDe = supabase => (casa, avisar) => {
  const canal = supabase.channel(`casa-${casa}-${++canais}`) // nome novo: o canal anterior pode ainda estar fechando
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'casa_sinais', filter: `casa_id=eq.${casa}` }, mudou => avisar(mudou?.new?.versao))
    .subscribe(estado => { if (estado === 'SUBSCRIBED') avisar(); });
  return () => { supabase.removeChannel(canal); };
};

const UM_MINUTO = 60000;

// Sincroniza agora, ao voltar à tela, ao reconectar e a cada minuto com a tela à vista, caso o tempo real falhe.
// Devolve a função que para de acompanhar.
export function acompanhar({ sincronizar }, janela = window) {
  const { document: pagina } = janela;
  const seVisivel = () => { if (pagina.visibilityState === 'visible') sincronizar(); };
  const aoReconectar = () => sincronizar();
  janela.addEventListener('online', aoReconectar);
  pagina.addEventListener('visibilitychange', seVisivel);
  const relogio = janela.setInterval(seVisivel, UM_MINUTO);
  sincronizar();
  return () => {
    janela.removeEventListener('online', aoReconectar);
    pagina.removeEventListener('visibilitychange', seVisivel);
    janela.clearInterval(relogio);
  };
}
