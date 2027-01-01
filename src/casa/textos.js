// Frases das telas da Casa que juntam vários pedaços. Funções puras, sem gênero e sem artigo antes de nome.
import { nomesDaCasa, reais } from '../dados/regrasCasa.js';

const juntar = lista => (lista.length < 2 ? lista.join('') : `${lista.slice(0, -1).join(', ')} e ${lista.at(-1)}`);
const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

// O que há na casa que seria apagada. `itens` já conta as contas que se repetem.
export function oQueTemNaCasa({ itens = 0, contas = 0, meta_centavos: meta = null, dias = false, planejado = false, na_fila: naFila = 0 }) {
  const lancamentos = itens - contas;
  return juntar([
    lancamentos > 0 && contar(lancamentos, 'lançamento', 'lançamentos'),
    naFila > 0 && contar(naFila, 'lançamento que ainda não foi enviado', 'lançamentos que ainda não foram enviados'),
    contas > 0 && contar(contas, 'conta que se repete', 'contas que se repetem'),
    meta && `a meta de ${reais(meta)}`,
    dias && 'os dias do mês e do acerto que você escolheu',
    planejado && 'o que você planejou para as categorias',
  ].filter(Boolean));
}

// Os dois mudaram os ajustes: quem mudou o quê, e para quanto. `base`: os ajustes que esta pessoa via.
export function textoDosAjustesMudados({ base, atual, membros, eu }) {
  const quem = atual.alterada_por === eu ? 'Você, em outro aparelho,' : nomesDaCasa(membros.map(m => m.nome))[membros.findIndex(m => m.pessoa === atual.alterada_por)];
  const mudou = campo => atual[campo] !== base[campo];
  const dias = juntar([
    mudou('dia_inicio') && `o começo do mês para o dia ${atual.dia_inicio}`,
    mudou('dia_acerto') && `o acerto para o dia ${atual.dia_acerto}`,
  ].filter(Boolean));
  const meta = mudou('meta_centavos') && (atual.meta_centavos ? `a meta para ${reais(atual.meta_centavos)}` : null);
  const partes = [mudou('meta_centavos') && !meta && 'tirou a meta', (meta || dias) && `mudou ${juntar([meta, dias].filter(Boolean))}`].filter(Boolean);
  if (!partes.length) return 'Os ajustes mudaram agora há pouco. Confira e salve de novo.';
  return `${quem ?? 'A outra pessoa'} ${juntar(partes)}. O que você mudou continua aqui: confira e salve de novo.`;
}
