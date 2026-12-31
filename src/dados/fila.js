// Diferença entre dois estados do app e a fila local das operações a enviar ao banco.
// Lógica pura: sem rede e sem React.
import { estadoParaLinhas, mudancasDoMapa, preferenciasDoEstado } from './converter.js';

const VAZIO = { ciclos: [], lancamentos: [], saldoPendenteCentavos: 0 };

// Compara as linhas, não o estado: nelas o dinheiro já está em centavos inteiros.
function alteradas(antigas, novas) {
  const porId = new Map(antigas.map(l => [l.id, l]));
  return novas.filter(nova => {
    const antiga = porId.get(nova.id);
    return !antiga || Object.keys(nova).some(coluna => nova[coluna] !== antiga[coluna]);
  });
}

function removidas(antigas, novas) {
  const ids = new Set(novas.map(l => l.id));
  return antigas.filter(l => !ids.has(l.id));
}

// Uma operação por coluna, separada do saldo: cada uma pode ser recusada, adiada ou descartada sozinha. Ela leva
// só as categorias que mudaram (null remove), e o envio as junta ao que estiver na conta.
function preferenciasAlteradas(antes, depois) {
  const a = preferenciasDoEstado(antes);
  return Object.entries(preferenciasDoEstado(depois))
    .map(([coluna, mapa]) => [coluna, mudancasDoMapa(a[coluna] ?? {}, mapa)])
    .filter(([, mudancas]) => Object.keys(mudancas).length)
    .map(([coluna, mudancas]) => ({ [coluna]: mudancas }));
}

const salvar = (tabela, linha) => ({ tipo: 'salvar', tabela, linha });
const apagar = (tabela, { id }) => ({ tipo: 'apagar', tabela, id });

// Os dois estados já devem ter passado por garantirIds. `antes` nulo: tudo é novo.
export function calcularOperacoes(antes, depois) {
  const a = antes ? estadoParaLinhas(antes) : VAZIO;
  const d = estadoParaLinhas(depois);
  // O que o banco recusaria continua no aparelho: não é remoção, então não apaga.
  const presentes = [...d.lancamentos, ...d.ignorados];

  return [
    ...alteradas(a.ciclos, d.ciclos).map(l => salvar('ciclos', l)),
    ...alteradas(a.lancamentos, d.lancamentos).map(l => salvar('lancamentos', l)),
    ...(a.saldoPendenteCentavos !== d.saldoPendenteCentavos
      ? [salvar('perfis', { saldo_pendente_centavos: d.saldoPendenteCentavos })]
      : []),
    ...removidas(a.lancamentos, presentes).map(l => apagar('lancamentos', l)),
    ...removidas(a.ciclos, d.ciclos).map(l => apagar('ciclos', l)),
    // Por último: um planejado que não passa nunca segura os lançamentos da mesma mudança.
    ...preferenciasAlteradas(antes, depois).map(l => salvar('perfis', l)),
  ];
}

// Quantos lançamentos ficam de fora das operações, para avisar a pessoa.
export const contarIgnorados = state => estadoParaLinhas(state).ignorados.length;

// Um bloco por mudança, cada um na sua chave: `chave:ordem:aba`. Abas da mesma pessoa dividem a fila, e o que uma grava
// leva dezenas de milissegundos para chegar à outra: numa chave só, a segunda gravaria por cima da primeira. Assim,
// acrescentar é um `setItem` numa chave que ninguém mais usa, e um bloco pronto só é mexido por quem tem a vez de enviar
// (`comTrava`, em sessaoSync.js). `chave` sozinha é a fila das versões anteriores: vem antes de tudo e só diminui.
//
// `armazenamento` tem a interface do localStorage. Se a gravação falhar, o erro sobe
// para quem chamou saber que as operações não foram guardadas.
export function criarFila(armazenamento, chave) {
  const aba = Math.random().toString(36).slice(2, 10);
  const prefixo = chave + ':';
  const origem = new WeakMap(); // operação lida -> { bloco, texto }
  const antigas = new Set();    // o que já foi visto na fila das versões anteriores
  let vista = [];               // os blocos da última leitura
  let ordem = 0, mexiEm = -Infinity, outraAbaEm = -Infinity;

  const interpretar = texto => {
    try {
      const ops = JSON.parse(texto);
      return Array.isArray(ops) ? ops : null;
    } catch {
      return null;
    }
  };
  function blocos() {
    const chaves = [];
    for (let i = 0; i < armazenamento.length; i++) {
      const k = armazenamento.key(i);
      if (k?.startsWith(prefixo)) chaves.push(k);
    }
    return chaves.sort();
  }
  const doBloco = bloco => interpretar(armazenamento.getItem(bloco)) ?? [];

  function ler() {
    vista = [chave, ...blocos()].filter(bloco => armazenamento.getItem(bloco) !== null);
    return vista.flatMap(bloco => doBloco(bloco).map(op => {
      const texto = JSON.stringify(op);
      origem.set(op, { bloco, texto });
      if (bloco === chave) antigas.add(texto);
      return op;
    }));
  }

  // Antes de gravar por cima de um conteúdo ilegível, guarda o primeiro que aparecer:
  // podem ser operações que ainda não foram enviadas.
  function preservarCorrompida() {
    try {
      const texto = armazenamento.getItem(chave);
      const copia = chave + '_corrompida';
      if (texto !== null && !interpretar(texto) && armazenamento.getItem(copia) === null) {
        armazenamento.setItem(copia, texto);
      }
    } catch {
      // A cópia é só uma garantia: se falhar, a fila continua funcionando.
    }
  }
  function gravar(bloco, ops) {
    if (bloco === chave) { preservarCorrompida(); mexiEm = Date.now(); }
    if (ops.length) armazenamento.setItem(bloco, JSON.stringify(ops));
    else armazenamento.removeItem(bloco);
  }

  // Depois de tudo o que esta aba já viu, mesmo que o relógio do aparelho volte.
  function novoBloco() {
    const ultima = Number(blocos().at(-1)?.slice(prefixo.length).split(':')[0]) || 0;
    ordem = Math.max(Date.now() * 1000, ordem + 1, ultima + 1);
    return prefixo + String(ordem).padStart(16, '0') + ':' + aba;
  }

  // Tira de cada bloco só estas operações: o que outra aba acrescentou nesse meio-tempo fica.
  function retirar(ops) {
    const saem = new Map();
    for (const op of ops) {
      const { bloco, texto } = origem.get(op) ?? {};
      if (bloco) saem.set(bloco, [...(saem.get(bloco) ?? []), texto]);
    }
    for (const [bloco, textos] of saem) {
      gravar(bloco, doBloco(bloco).filter(op => {
        const i = textos.indexOf(JSON.stringify(op));
        if (i >= 0) textos.splice(i, 1);
        return i < 0;
      }));
    }
  }

  return {
    ler,
    acrescentar(ops) { if (ops.length) gravar(novoBloco(), ops); },
    // As operações lidas por `ler`, ou quantas do começo.
    retirar: ops => retirar(typeof ops === 'number' ? ler().slice(0, ops) : ops),
    // No lugar do que `ler` devolveu por último. Primeiro grava tudo num bloco, depois tira os outros: parar no meio repete, não perde.
    trocar(ops) {
      const lidos = vista, destino = lidos.findLast(bloco => bloco !== chave) ?? novoBloco();
      const daAntiga = lidos.includes(chave) ? doBloco(chave) : [];
      gravar(destino, ops);
      for (const bloco of lidos) if (bloco !== destino && bloco !== chave) armazenamento.removeItem(bloco);
      if (!daAntiga.length) return;
      for (const op of daAntiga) origem.set(op, { bloco: chave, texto: JSON.stringify(op) });
      retirar(daAntiga);
    },
    tamanho: () => ler().length,
    // Com outra aba em uso, espera o que ela acabou de retirar aparecer aqui, para não enviar de novo.
    assentar: () => Date.now() - outraAbaEm < 60000 ? new Promise(r => setTimeout(r, 150)) : null,
    // Outra aba mudou o armazenamento (evento `storage`): verdadeiro se há operações novas. Uma aba com a versão anterior
    // grava a fila antiga inteira, e o que ela acrescentou enquanto esta retirava algo ficaria de fora: volta num bloco.
    mudouFora({ key, newValue }) {
      if (key !== chave && !key?.startsWith(prefixo)) return false;
      outraAbaEm = Date.now();
      if (!newValue) return false;
      if (key !== chave) return true;
      const agora = new Set(doBloco(chave).map(op => JSON.stringify(op)));
      const perdidas = Date.now() - mexiEm > 2000 ? [] : (interpretar(newValue) ?? []).filter(op => { const t = JSON.stringify(op); return !agora.has(t) && !antigas.has(t); });
      if (perdidas.length) gravar(novoBloco(), perdidas);
      for (const op of perdidas) antigas.add(JSON.stringify(op));
      return true;
    },
  };
}

// Apaga a fila inteira.
export function apagarFila(armazenamento, chave) {
  const chaves = Array.from({ length: armazenamento.length ?? 0 }, (_, i) => armazenamento.key(i)).filter(k => k?.startsWith(chave + ':'));
  for (const k of [chave, chave + '_corrompida', ...chaves]) armazenamento.removeItem(k);
}
