// A fila dos lançamentos da Casa de uma pessoa. As abas dividem o armazenamento, e ele não tem "ler e gravar" de uma vez só:
// numa lista única, duas abas lançando apagam o que a outra acabou de pôr. Por isso cada lançamento tem a chave dele, que é
// gravada uma vez e removida uma vez. "Os dois" são dois lançamentos numa chave só: o app que fecha no meio deixa os dois ou
// nenhum, nunca a metade. Essa é regravada uma vez, quando o primeiro sai; se outra aba a regravar junto, o pior é um id ir de
// novo ao banco, que não o repete. O motivo da recusa fica noutra chave: marcar um lançamento
// que outra aba acabou de tirar não o traz de volta.
import { apagarCopiaDaCasa, chavesCom, chaveFilaCasa, chaveRecusaCasa, desmarcarSaida, marcarSaindo } from './casaChaves.js';

export function criarFilaDaCasa(armazenamento, uid) {
  const daFila = chaveFilaCasa(uid) + '_', daRecusa = chaveRecusaCasa(uid) + '_';
  // Os lançamentos de uma chave: um, ou a lista dos que entraram juntos.
  const interpretar = chave => {
    try {
      const guardado = JSON.parse(armazenamento.getItem(chave)), primeiro = chave.slice(daFila.length);
      return Array.isArray(guardado) ? guardado.filter(op => op?.id) : guardado?.id === primeiro ? [guardado] : [];
    } catch {
      return []; // ilegível: fica onde está, e não segura os outros
    }
  };
  const chaveDe = id => (armazenamento.getItem(daFila + id) !== null && !interpretar(daFila + id).length ? daFila + id
    : chavesCom(armazenamento, daFila).find(chave => interpretar(chave).some(op => op.id === id)) ?? null);
  function tirar(id) {
    const chave = chaveDe(id), ficam = chave ? interpretar(chave).filter(op => op.id !== id) : [];
    if (ficam.length) armazenamento.setItem(chave, JSON.stringify(ficam));
    else if (chave) armazenamento.removeItem(chave);
    armazenamento.removeItem(daRecusa + id);
  }
  return {
    // Na ordem em que foram lançados, que é a do envio. `recusado`: o motivo, se o banco recusou.
    // `noLugarDe`: o recusado que este corrige. O app pode fechar entre guardar um e tirar o outro: aí só vale a correção.
    ler() {
      const ops = chavesCom(armazenamento, daFila).flatMap(interpretar);
      const corrigidos = new Set(ops.map(op => op.noLugarDe));
      return ops
        .filter(op => !corrigidos.has(op.id))
        .map(op => {
          const recusado = armazenamento.getItem(daRecusa + op.id);
          return recusado === null ? op : { ...op, recusado };
        })
        .sort((a, b) => a.em - b.em || (a.id < b.id ? -1 : 1));
    },
    // Um, ou os que só valem juntos. Lança se o aparelho recusar.
    acrescentar: (...ops) => armazenamento.setItem(daFila + ops[0].id, JSON.stringify(ops.length > 1 ? ops : ops[0])),
    // O que ele corrigiu sai antes: se ficasse, voltaria como recusado, e corrigi-lo de novo não teria efeito no banco.
    retirar(id) {
      const chave = chaveDe(id), { noLugarDe } = (chave && interpretar(chave).find(op => op.id === id)) || {};
      if (noLugarDe) tirar(noLugarDe);
      tirar(id);
    },
    // Desfaz um `acrescentar`: o que ele corrigia continua recusado.
    desfazer: tirar,
    recusar(id, motivo) {
      if (chaveDe(id)) armazenamento.setItem(daRecusa + id, motivo);
    },
    ehDaqui: chave => chave.startsWith(daFila) || chave.startsWith(daRecusa),
  };
}

// Para "Sair" e "Só eu", mesmo com a Casa desligada: o que só existe neste aparelho.
export function contarFilaDaCasa(armazenamento, uid) {
  const ops = criarFilaDaCasa(armazenamento, uid).ler();
  const recusados = ops.filter(op => op.recusado).length;
  return { esperando: ops.length - recusados, recusados, ids: ops.map(op => op.id) };
}

// A pessoa confirmou que quer sair (ou passar para "Só eu") e perder os lançamentos `vistos`, os `ids` de contarFilaDaCasa que
// a pergunta mostrou. Outra aba pode ter lançado com a pergunta aberta: aí nada é apagado, e a resposta traz a contagem nova.
//   { situacao: 'mudou', esperando, recusados, ids }   perguntar de novo; se a pessoa desistir, não há nada a desfazer
//   { situacao: 'saiu' }                               apagado; falta `sync.parar()` e encerrar a sessão
// Uma aba vê com atraso o que a outra gravou. Por isso a marca vem primeiro, para nenhuma lançar mais, e só depois de uma
// espera a fila é conferida de vez. Com a marca retirada, as abas que pararam voltam sozinhas.
export async function sairDaCasa(armazenamento, uid, { vistos = [], espera = 100 } = {}) {
  const conferir = () => {
    const contagem = contarFilaDaCasa(armazenamento, uid);
    return contagem.ids.every(id => vistos.includes(id)) ? null : { situacao: 'mudou', ...contagem };
  };
  const antes = conferir();
  if (antes) return antes;
  try { marcarSaindo(armazenamento, uid); } catch { /* sem espaço para a marca: a conferência depois da espera continua valendo */ }
  await new Promise(r => setTimeout(r, espera));
  const depois = conferir();
  if (depois) {
    desmarcarSaida(armazenamento, uid);
    return depois;
  }
  apagarCopiaDaCasa(armazenamento, uid);
  return { situacao: 'saiu' };
}
