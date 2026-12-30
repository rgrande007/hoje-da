// O que a pessoa resolve logo depois de entrar: trazer ou não os dados que já estão no aparelho, e o
// modo de uso. Sem React.
import { dadosDaConta } from './api.js';
import { chaveImportacao, chaveImportando, chaveModo } from './cache.js';
import { importarLocal, prepararImportacao, resumoLocal } from './sincronizar.js';

// ─── Dados do aparelho ───────────────────────────────────────────────────────

// Preparo de uma importação começada e não concluída, ou null.
function lerPreparo(armazenamento, uid) {
  try {
    return JSON.parse(armazenamento.getItem(chaveImportando(uid)));
  } catch {
    return null;
  }
}

function guardarPreparo(armazenamento, uid, estado) {
  const preparo = prepararImportacao(estado);
  try {
    armazenamento.setItem(chaveImportando(uid), JSON.stringify(preparo));
  } catch (erro) {
    throw Object.assign(new Error('Sem espaço no aparelho', { cause: erro }), { semEspaco: true });
  }
  return preparo;
}

// O que há para trazer, ou null se não há nada ou se esta pessoa já trouxe.
//   estado        o que será importado: o preparo guardado, se uma tentativa parou no meio
//   interrompida  se é esse o caso
//   pulada        a pessoa preferiu começar sem eles; o menu ainda oferece
export function lerOferta(armazenamento, uid, lerCopia) {
  const resposta = armazenamento.getItem(chaveImportacao(uid));
  if (resposta === 'feita') return null;
  const preparo = lerPreparo(armazenamento, uid);
  const estado = preparo ?? lerCopia();
  if (!estado) return null;
  const { lancamentos, ciclos } = resumoLocal(estado);
  if (!lancamentos && !ciclos) return null;
  return {
    estado,
    resumo: { lancamentos, ciclosAnteriores: ciclos - (estado.configurado ? 1 : 0) },
    interrompida: Boolean(preparo),
    pulada: resposta === 'pulada',
  };
}

// Leva os dados para a conta e deixa o aparelho igual a ela. Repetir depois de uma falha, ou de o app
// fechar no meio, não duplica nada: vale sempre o preparo guardado antes da primeira chamada.
//   estado     o da oferta, usado só se ainda não houver preparo
//   lerEstado  o estado da pessoa guardado neste aparelho
//   comTrava   roda uma por vez entre as abas: cada uma sortearia ids diferentes para a mesma cópia
// Devolve o que mostrar, ou null se outra aba já trouxe. Lança se não der.
export function trazerDados({ api, sinc, armazenamento, uid, estado, lerEstado, comTrava = fn => fn() }) {
  return comTrava(async () => {
    if (armazenamento.getItem(chaveImportacao(uid)) === 'feita') {
      await sinc.abrir(lerEstado());
      return null;
    }
    // Um ciclo aberto que ainda está na fila precisa estar na conta, ou ela ficaria com dois abertos.
    if (sinc.situacao().pendentes) await sinc.abrir(lerEstado());
    const preparo = lerPreparo(armazenamento, uid) ?? guardarPreparo(armazenamento, uid, estado);
    const { lancamentos, ciclos, ignorados, saldoPendente } = await importarLocal(api, preparo);
    // As linhas já estão na conta: elas voltam como download, sem passar pela fila.
    await sinc.abrir(lerEstado());
    try {
      armazenamento.setItem(chaveImportacao(uid), 'feita');
      armazenamento.removeItem(chaveImportando(uid)); // só com a resposta gravada
    } catch { /* sem espaço: a tela volta na próxima abertura, e repetir é seguro */ }
    return { lancamentos, ciclosAnteriores: ciclos - (preparo.configurado ? 1 : 0), ignorados, saldoPendente };
  });
}

// "Começar sem eles". Devolve true se houve uma tentativa: a conta pode ter recebido uma parte, e
// precisa ser baixada de novo. O preparo fica, para o caso de a pessoa trazer os dados depois.
export function pularImportacao(armazenamento, uid) {
  if (armazenamento.getItem(chaveImportacao(uid)) === 'feita') return false; // outra aba já trouxe
  try { armazenamento.setItem(chaveImportacao(uid), 'pulada'); } catch { /* pergunta de novo na próxima abertura */ }
  return lerPreparo(armazenamento, uid) !== null;
}

const contar = (n, um, varios) => n === 1 ? `1 ${um}` : `${n} ${varios}`;

export function textoDoResumo({ lancamentos, ciclosAnteriores }) {
  return [
    lancamentos && contar(lancamentos, 'lançamento', 'lançamentos'),
    ciclosAnteriores && contar(ciclosAnteriores, 'ciclo anterior', 'ciclos anteriores'),
  ].filter(Boolean).join(' · ') || 'Seu ciclo atual';
}

// `bloqueada`: a conta recusou um item da fila, e nada passa antes de ele ser resolvido.
export function textoDoErro(erro, bloqueada) {
  if (erro.semEspaco) return 'Falta espaço neste aparelho para trazer os dados. Libere um pouco e tente de novo.';
  if (bloqueada) return 'Um item não pôde ser salvo na sua conta. Resolva-o no painel antes de trazer os dados.';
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
