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

// `armazenamento` tem a interface do localStorage. Se a gravação falhar, o erro sobe
// para quem chamou saber que as operações não foram guardadas.
export function criarFila(armazenamento, chave) {
  const interpretar = texto => {
    try {
      const ops = JSON.parse(texto);
      return Array.isArray(ops) ? ops : null;
    } catch {
      return null;
    }
  };
  const ler = () => interpretar(armazenamento.getItem(chave)) ?? [];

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
  function gravar(ops) {
    preservarCorrompida();
    armazenamento.setItem(chave, JSON.stringify(ops));
  }

  return {
    ler,
    acrescentar: ops => gravar([...ler(), ...ops]),
    retirar: n => gravar(ler().slice(n)),
    trocar: gravar,
    tamanho: () => ler().length,
  };
}
