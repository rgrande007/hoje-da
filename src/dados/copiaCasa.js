// A Casa dentro da cópia ("Guardar uma cópia"). Ela fica ao lado de `dados`, nunca dentro: `sanitizeState` guarda os campos que
// não conhece, e a Casa entraria no estado do Pessoal e, dele, na conta. Só serve para ler e guardar: recuperar uma cópia nunca
// muda a Casa, que é de duas pessoas.
import { chaveCasa } from './casaChaves.js';
import { criarFilaDaCasa } from './casaFila.js';
import { retratoComFila } from './casaSync.js';

const APP = 'Hoje Dá', VERSAO = 'v6';
const ESPERA = 4000; // pelos meses antigos, somando todos: depois disso, a cópia sai sem eles e diz isso

// Cada coluna que vai para o arquivo está escrita aqui: uma nova no banco não entra sozinha. O convite, a foto, e os números que
// só servem para sincronizar ficam de fora.
const COLUNAS = {
  membros: ['pessoa', 'nome', 'posicao', 'entrou_em', 'saiu_em'],
  meses: ['id', 'inicio', 'fim', 'estado', 'meta_centavos', 'escolha', 'pessoa_1', 'pessoa_2', 'pago_1_centavos', 'pago_2_centavos', 'planejado_categorias', 'grupos_categorias',
    'pagar_ate', 'fechado_por', 'fechado_em', 'pago_por', 'pago_em', 'reaberto_por', 'reaberto_em', 'aguardando'],
  contas: ['id', 'descricao', 'categoria', 'dia', 'quem_paga', 'variavel', 'valor_centavos', 'total_centavos', 'parcelas', 'parcela_inicial', 'primeira_competencia', 'ultima_competencia'],
  ocorrencias: ['id', 'mes_id', 'conta_id', 'competencia', 'dia', 'descricao', 'categoria', 'quem_paga', 'variavel', 'previsto_centavos', 'parcela', 'no_dia_a_dia', 'dispensada'],
  lancamentos: ['id', 'mes_id', 'valor_centavos', 'categoria', 'descricao', 'data', 'dia', 'pago_por', 'criado_por', 'ocorrencia_id', 'aguardando'],
  transferencias: ['id', 'mes_id', 'de', 'para', 'valor_centavos', 'marcado_por', 'em'],
  resolver: ['id', 'valor_centavos', 'categoria', 'descricao', 'data', 'pago_por', 'criado_por', 'chegou_em', 'aguardando'],
};
const AJUSTES = ['dia_inicio', 'dia_acerto', 'meta_centavos', 'planejado_categorias', 'grupos_categorias', 'criado_em'];
const so = (linha, colunas) => Object.fromEntries(colunas.filter(c => linha[c] !== undefined).map(c => [c, linha[c]]));

// O retrato traz os lançamentos dos meses abertos e dos três últimos (ver casa_ler); os provisórios não contam.
function mesesQueFaltam(retrato) {
  const ultimos = retrato.meses.filter(m => !m.aguardando).sort((a, b) => (a.inicio < b.inicio ? 1 : -1)).slice(0, 3);
  return retrato.meses.filter(m => m.estado !== 'aberto' && !ultimos.includes(m));
}

// O que da Casa vai para a cópia, ou null sem uma casa. `situacao`: a de casaSync. `antigos`: { id do mês: o que `lerMes` deu }.
// O que ainda espera envio vai com `aguardando`, e o que o banco recusou, em `recusados`: os dois só existem neste aparelho.
// `meses_sem_lancamentos`: dos que não deu para ler ficam só os totais.
export function casaParaCopia({ retrato, pendentes = [], recusados = [] }, antigos = {}) {
  if (!retrato?.casa) return null;
  const tudo = retratoComFila(retrato, pendentes);
  const faltam = mesesQueFaltam(retrato), lidos = faltam.filter(m => Array.isArray(antigos[m.id]?.lancamentos)).map(m => antigos[m.id]);
  const juntar = lista => [...new Map([...lidos.flatMap(l => l[lista] ?? []), ...tudo[lista]].map(x => [x.id, x])).values()];
  const linhas = { ...tudo, lancamentos: juntar('lancamentos'), ocorrencias: juntar('ocorrencias'), transferencias: juntar('transferencias') };
  return {
    ajustes: so(retrato.casa, AJUSTES),
    ...Object.fromEntries(Object.entries(COLUNAS).map(([lista, colunas]) => [lista, linhas[lista].map(l => so(l, colunas))])),
    recusados: recusados.map(op => ({ id: op.id, valor_centavos: op.valor, categoria: op.categoria, descricao: op.descricao, data: op.data, pago_por: op.pagoPor, motivo: op.recusado })),
    meses_sem_lancamentos: faltam.filter(m => !Array.isArray(antigos[m.id]?.lancamentos)).map(m => m.inicio),
  };
}

// O mesmo, pedindo antes os meses antigos à conta. Nunca lança: sem internet, ou com ela lenta, vai o que está no aparelho.
// `casa`: a sincronização da Casa (casaSync), ou nada.
export async function lerCasaParaCopia(casa, { espera = ESPERA } = {}) {
  const retrato = casa?.situacao().retrato;
  if (!retrato?.casa) return null;
  const antigos = {};
  let relogio;
  const pedidos = mesesQueFaltam(retrato).map(async m => { try { antigos[m.id] = await casa.lerMes(m.id); } catch { /* fica sem ele */ } });
  await Promise.race([Promise.all(pedidos), new Promise(r => { relogio = setTimeout(r, espera); })]);
  clearTimeout(relogio);
  return casaParaCopia(casa.situacao(), { ...antigos });
}

// Para a tela de erro, em que não há sincronização: o que está guardado no aparelho. Nunca lança.
export function casaGuardada(armazenamento, uid) {
  try {
    const { retrato } = JSON.parse(armazenamento.getItem(chaveCasa(uid))) ?? {};
    const ops = criarFilaDaCasa(armazenamento, uid).ler();
    return casaParaCopia({ retrato, pendentes: ops.filter(op => !op.recusado), recusados: ops.filter(op => op.recusado) });
  } catch {
    return null;
  }
}

// O arquivo. Sem a Casa, é igual ao de sempre.
export const montarCopia = ({ dados, casa = null, agora = new Date() }) =>
  ({ exportadoEm: agora.toISOString(), app: APP, versao: VERSAO, dados, ...(casa && { casa }) });

// Os dados do Pessoal de um arquivo, já limpos por `limpar` (sanitizeState), ou null. A Casa nunca vem junto, nem de um arquivo
// mexido em que ela esteja dentro de `dados`.
export function dadosDaCopia(json, limpar) {
  if (json?.app !== APP) return null;
  const { dados } = json;
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return limpar(dados);
  const { casa, ...meus } = dados;
  return limpar(meus);
}

// Dito antes de recuperar. `comCasa`: a pessoa usa a Casa agora. Null quando não há o que dizer.
export function textoDaCasaNaCopia(json, comCasa = false) {
  const temCasa = Boolean(json?.casa) && typeof json.casa === 'object';
  if (temCasa) return `A cópia também guarda a Casa, só para consulta. Recuperar traz de volta só o que é seu${comCasa ? ', e a Casa continua como está' : ''}.`;
  return comCasa ? 'A Casa continua como está.' : null;
}

// O aviso depois de guardar. Um mês antigo que ficou sem os lançamentos é dito: a pessoa pode guardar outra cópia com internet.
export function textoDaCopiaGuardada(casa = null) {
  const n = casa?.meses_sem_lancamentos.length ?? 0;
  if (!n) return 'Cópia guardada nos seus downloads';
  return `Cópia guardada nos seus downloads. Sem resposta agora, ${n === 1 ? '1 mês antigo da Casa foi só com o total' : `${n} meses antigos da Casa foram só com os totais`}.`;
}
