// O que a pessoa resolve logo depois de entrar: trazer ou não os dados que já estão no aparelho, e o
// modo de uso. Sem React.
import { dadosDaConta } from './api.js';
import { chaveImportacao, chaveImportando, chaveModo } from './cache.js';
import { preferenciasDoEstado, preferenciasDoPerfil } from './converter.js';
import { foiRecusada, idDoCicloAtual, idsNaConta, importarLocal, prepararImportacao, resumoLocal, trocarIds } from './sincronizar.js';

// ─── Dados do aparelho ───────────────────────────────────────────────────────
// Resposta da pessoa: 'feita', 'pulada' ou 'desistida' (parou no meio e não vai terminar).

// Respostas que não couberam no aparelho, por armazenamento: valem até o app fechar, para a pessoa não
// ficar presa na tela.
const semGravar = new WeakMap();

function lerResposta(armazenamento, uid) {
  const gravada = armazenamento.getItem(chaveImportacao(uid));
  return gravada === 'feita' ? gravada : semGravar.get(armazenamento)?.get(uid) ?? gravada;
}

// Devolve se a resposta ficou gravada.
function responder(armazenamento, uid, resposta) {
  try {
    armazenamento.setItem(chaveImportacao(uid), resposta);
    semGravar.get(armazenamento)?.delete(uid);
    return true;
  } catch {
    if (!semGravar.has(armazenamento)) semGravar.set(armazenamento, new Map());
    semGravar.get(armazenamento).set(uid, resposta);
    return false;
  }
}

// Qualquer resposta, "Começar sem eles" inclusive: o aparelho é usado por mais de uma pessoa.
function outraPessoaRespondeu(armazenamento, uid) {
  for (let i = 0; i < armazenamento.length; i++) {
    const chave = armazenamento.key(i);
    if ([chaveImportacao, chaveImportando].some(de => chave.startsWith(de('')) && chave !== de(uid))) return true;
  }
  return [...(semGravar.get(armazenamento)?.keys() ?? [])].some(outra => outra !== uid);
}

// Também conta quem começou e parou no meio: os dados já são de alguém.
function outraPessoaTrouxe(armazenamento, uid) {
  for (let i = 0; i < armazenamento.length; i++) {
    const chave = armazenamento.key(i);
    if (chave.startsWith(chaveImportacao('')) && chave !== chaveImportacao(uid) && armazenamento.getItem(chave) === 'feita') return true;
    if (chave.startsWith(chaveImportando('')) && chave !== chaveImportando(uid)) return true;
  }
  return false;
}

// Preparo de uma importação começada e não concluída, ou null.
function lerPreparo(armazenamento, uid) {
  try {
    return JSON.parse(armazenamento.getItem(chaveImportando(uid)));
  } catch {
    return null;
  }
}

function guardarPreparo(armazenamento, uid, preparo) {
  try {
    armazenamento.setItem(chaveImportando(uid), JSON.stringify(preparo));
  } catch (erro) {
    throw Object.assign(new Error('Sem espaço no aparelho', { cause: erro }), { semEspaco: true });
  }
  return preparo;
}

// O que há para trazer, ou null se não há nada ou se esta pessoa já trouxe.
//   estado        o que será importado: o preparo guardado, se uma tentativa parou no meio
//   interrompida  se é esse o caso: a conta pode ter só uma parte, e o painel lembra disso até terminar.
//                 Quem desistiu não precisa terminar, mas o preparo continua valendo se tentar de novo
//   automatica    a tela aparece sozinha; senão, só pelo menu: a pessoa já respondeu, ou outra respondeu neste aparelho
//   confirmar     perguntar se os dados são dela antes de mostrar qualquer coisa deles: podem ser da outra pessoa
export function lerOferta(armazenamento, uid, lerCopia) {
  const resposta = lerResposta(armazenamento, uid);
  if (resposta === 'feita') return null;
  const preparo = lerPreparo(armazenamento, uid);
  const confirmar = !preparo && outraPessoaRespondeu(armazenamento, uid); // quem parou no meio precisa poder terminar
  const estado = preparo ?? lerCopia();
  if (!estado) return null;
  const { lancamentos, ciclos, periodo } = resumoLocal(estado);
  if (!lancamentos && !ciclos) return null;
  return {
    estado,
    resumo: { lancamentos, ciclosAnteriores: ciclos - (estado.configurado ? 1 : 0), periodo },
    interrompida: Boolean(preparo) && resposta !== 'desistida',
    automatica: !resposta && !confirmar,
    confirmar,
  };
}

const mesmoId = (a, b) => String(a).toLowerCase() === String(b).toLowerCase(); // como o banco compara uuid

// A conta só pode ter um ciclo aberto: o do aparelho entra encerrado, a não ser que ela já o tenha.
// `conta`: o estado da pessoa neste aparelho, ou null.
export function cicloAtualSeraEncerrado(estado, conta, uid) {
  if (!estado.configurado || !conta?.configurado) return false;
  const ciclos = new Set([conta.cicloId, ...(conta.ciclosAnteriores || []).map(c => c.id)].map(id => String(id).toLowerCase()));
  return !ciclos.has(idDoCicloAtual(estado, ciclos, uid).toLowerCase());
}

// O planejado e os grupos do aparelho, cada um só se a conta não tem nenhum.
function preferenciasQueFaltam(preparo, conta) {
  const temNaConta = preferenciasDoEstado(conta);
  const doAparelho = Object.entries(preferenciasDoEstado(preparo))
    .filter(([coluna, mapa]) => Object.keys(mapa).length && !Object.keys(temNaConta[coluna] ?? {}).length);
  return preferenciasDoPerfil(Object.fromEntries(doAparelho));
}

// Leva os dados para a conta e deixa o aparelho igual a ela. Repetir depois de uma falha, ou de o app
// fechar no meio, não duplica nada: vale sempre o preparo guardado antes da primeira chamada.
// Se outra conta já tem estes ids (ver trocarIds), eles são trocados: antes de começar, quando este
// aparelho sabe disso; senão, quando o banco recusa, e a importação é repetida uma vez.
//   estado     o da oferta, usado só se ainda não houver preparo
//   lerEstado  o estado da pessoa guardado neste aparelho
//   comTrava   roda uma por vez entre as abas: as duas gravariam o mesmo preparo e a mesma resposta
//   semOsDaCasa  com a Casa à vista: tira o que já foi para ela (ver casa/lancar.js). Antes de cada envio, porque o banco recusa
//                esses ids, e a recusa faria trocá-los: o gasto voltaria ao Pessoal com outro id. `naCasa`: quantos ficaram de fora
// Devolve o que mostrar, ou null se outra aba já trouxe. Lança se não der.
export function trazerDados({ api, sinc, armazenamento, uid, estado, lerEstado, comTrava = fn => fn(), semOsDaCasa }) {
  const limpar = async preparo => {
    if (!semOsDaCasa) return preparo;
    const { falhou, estado: limpo, ficaram } = await semOsDaCasa(preparo);
    if (falhou) throw falhou.erro ?? Object.assign(new Error('A Casa não respondeu'), { semRede: true });
    return ficaram ? guardarPreparo(armazenamento, uid, { ...limpo, naCasa: (preparo.naCasa ?? 0) + ficaram }) : preparo;
  };
  return comTrava(async () => {
    const resposta = lerResposta(armazenamento, uid);
    if (resposta === 'feita') {
      await sinc.abrir(lerEstado());
      return null;
    }
    // Um ciclo aberto que ainda está na fila precisa estar na conta, ou ela ficaria com dois abertos.
    if (sinc.situacao().pendentes) await sinc.abrir(lerEstado());
    const anterior = lerPreparo(armazenamento, uid);
    let preparo = anterior;
    if (!preparo) {
      preparo = prepararImportacao(estado, uid);
      const naConta = outraPessoaTrouxe(armazenamento, uid) && await idsNaConta(api);
      // O id da cópia é o que a Casa conhece: a pergunta vem antes de trocá-lo.
      preparo = guardarPreparo(armazenamento, uid, naConta ? trocarIds(await limpar(preparo), naConta, uid) : preparo);
    }
    let gravou = false;
    const marcar = metodo => (...args) => {
      // Quem tinha desistido começou de novo: volta a precisar terminar.
      if (!gravou && resposta === 'desistida') responder(armazenamento, uid, 'pulada');
      gravou = true;
      return api[metodo](...args);
    };
    const importar = () => importarLocal({ ...api, salvar: marcar('salvar'), salvarPerfil: marcar('salvarPerfil') }, preparo, uid);
    let importado;
    try {
      preparo = await limpar(preparo);
      importado = await importar().catch(async recusa => {
        const naConta = foiRecusada(recusa) && !preparo.idsTrocados && await idsNaConta(api);
        if (!naConta) throw recusa;
        preparo = await limpar(guardarPreparo(armazenamento, uid, trocarIds(preparo, naConta, uid)));
        const repetida = await importar();
        // Na repetição, o saldo que a primeira tentativa gravou parece ser da conta.
        return recusa.saldoPendente === 'gravado' ? { ...repetida, saldoPendente: 'gravado' } : repetida;
      });
    } catch (erro) {
      // Nada chegou a ser enviado: não há importação pela metade.
      if (!anterior && !gravou) armazenamento.removeItem(chaveImportando(uid));
      // O que já chegou à conta diz se há um ciclo aberto para mostrar. Sem conseguir baixar, vale que não há.
      else await sinc.abrir(lerEstado()).catch(() => {});
      throw erro;
    }
    const { lancamentos, ciclos, ignorados, saldoPendente, estadoComIds } = importado;
    // As linhas já estão na conta: elas voltam como download, sem passar pela fila.
    await sinc.abrir(lerEstado());
    // Já o planejado e os grupos passam pela fila, que sabe esperar por uma conta sem as colunas deles.
    const faltam = preferenciasQueFaltam(preparo, lerEstado());
    if (Object.keys(faltam).length) sinc.registrarMudanca({ ...lerEstado(), ...faltam });
    // Sem a resposta gravada o preparo fica: a tela volta quando o app reabrir, e repetir é seguro.
    if (responder(armazenamento, uid, 'feita')) armazenamento.removeItem(chaveImportando(uid));
    const segueAberto = preparo.configurado && mesmoId(lerEstado().cicloId, estadoComIds.cicloId);
    return { lancamentos, ciclosAnteriores: ciclos - (segueAberto ? 1 : 0), ignorados, saldoPendente, ...(preparo.naCasa && { naCasa: preparo.naCasa }) };
  });
}

// "Começar sem eles" ou "Terminar depois". Devolve true se houve uma tentativa: a conta pode ter recebido uma parte, e
// precisa ser baixada de novo. O preparo fica, para o caso de a pessoa trazer os dados depois.
export function pularImportacao(armazenamento, uid) {
  // Outra aba já trouxe, ou a pessoa já tinha desistido e só voltou da tela.
  if (['feita', 'desistida'].includes(lerResposta(armazenamento, uid))) return false;
  responder(armazenamento, uid, 'pulada');
  return lerPreparo(armazenamento, uid) !== null;
}

// A saída de quem não consegue terminar: a conta recusou mesmo com os ids trocados, e repetir não
// adianta. `oferta`: lida depois da falha. `bloqueada`: a recusa foi de um item da fila.
export const podeDesistir = (erro, oferta, bloqueada = false) =>
  Boolean(foiRecusada(erro) && !bloqueada && oferta?.interrompida && oferta.estado.idsTrocados);

// Só por escolha da pessoa. O preparo fica guardado: se a cópia mudar até a pessoa trazer de novo pelo
// menu, vale o que já começou a entrar.
export function desistirDeTrazer(armazenamento, uid) {
  if (lerResposta(armazenamento, uid) !== 'feita') responder(armazenamento, uid, 'desistida'); // senão, outra aba já trouxe
}

// Encerrar ou apagar um ciclo sem parte dos lançamentos gravaria totais errados. `oferta`: ver lerOferta.
// Devolve o texto da recusa, ou null se pode seguir.
export const avisoAntesDeTrocarCiclo = oferta =>
  oferta?.interrompida ? 'Termine de trazer seus dados antes de começar um novo ciclo.' : null;

// Restaurar um backup troca tudo o que está na conta, e o resto da importação entraria por cima dele.
// `daParaDesistir`: a última tentativa terminou numa recusa que dá a opção de desistir (ver podeDesistir).
export const avisoAntesDeImportarBackup = (oferta, daParaDesistir = false) =>
  oferta?.interrompida ? `Termine de trazer seus dados${daParaDesistir ? ', ou desista de trazer,' : ''} antes de recuperar uma cópia.` : null;

const contar = (n, um, varios) => n === 1 ? `1 ${um}` : `${n} ${varios}`;

export function textoDoResumo({ lancamentos, ciclosAnteriores }) {
  return [
    lancamentos && contar(lancamentos, 'lançamento', 'lançamentos'),
    ciclosAnteriores && contar(ciclosAnteriores, 'ciclo anterior', 'ciclos anteriores'),
  ].filter(Boolean).join(' · ') || 'Seu ciclo atual';
}

// `periodo`: datas do primeiro e do último lançamento, ou null.
export function textoDoPeriodo(periodo) {
  if (!periodo) return null;
  const [de, ate] = periodo.map(d => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }));
  return de === ate ? `Em ${de}` : `De ${de} a ${ate}`;
}

// `bloqueada`: a conta recusou um item da fila, e nada passa antes de ele ser resolvido.
// `daParaDesistir`: ver podeDesistir.
export function textoDoErro(erro, bloqueada, daParaDesistir = false) {
  if (erro.semEspaco) return 'Falta espaço neste aparelho para trazer os dados. Libere um pouco e tente de novo.';
  if (bloqueada) return 'Um item não pôde ser salvo na sua conta. Resolva-o no painel antes de trazer os dados.';
  if (daParaDesistir) return 'A sua conta não aceitou parte destes dados. Tentar de novo não deve resolver.';
  return 'Não deu para trazer agora. Tente de novo.';
}

// ─── Modo de uso ─────────────────────────────────────────────────────────────
// 'so_eu', 'com_outra_pessoa', 'nenhum' (a conta ainda não tem) ou 'desconhecido' (ainda não foi lido).

export function modoLembrado(armazenamento, uid) {
  try { return armazenamento.getItem(chaveModo(uid)) || 'desconhecido'; } catch { return 'desconhecido'; }
}

// Guarda o modo lido da conta, para as próximas aberturas não esperarem por ela, e o devolve.
export function lembrarModo(armazenamento, uid, modo) {
  try {
    if (modo) armazenamento.setItem(chaveModo(uid), modo);
    else armazenamento.removeItem(chaveModo(uid));
  } catch { /* é lido de novo na próxima abertura */ }
  return modo || 'nenhum';
}

export async function salvarModo({ api, armazenamento, usuario }, modo) {
  await api.salvarPerfil({ modo, ...dadosDaConta(usuario) });
  return lembrarModo(armazenamento, usuario.id, modo);
}
