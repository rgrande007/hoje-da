// Dois aparelhos podem encerrar o mesmo ciclo, ou lançar num que o outro já encerrou. Aqui as linhas da conta voltam a
// ter um ciclo aberto só, com cada lançamento contado uma vez. Puro: o mesmo download dá o mesmo resultado em qualquer
// aparelho e fuso, e repetir não muda mais nada.
import { linhaDeCicloJuntado, ORDEM_DOS_CICLOS } from './converter.js';
import { idFixo } from './idFixo.js';

const UM_DIA = 86400000, UMA_HORA = 3600000;
const ESPERA = 2 * 60000;
const MAX_INTEIRO = 2147483647;

// O ciclo seguinte tem o mesmo id em qualquer aparelho: encerrar duas vezes não cria dois. O id também diz se o saldo
// foi levado, porque a conta não guarda isso, e um gasto atrasado precisa saber se mexe no ciclo seguinte.
// `vez`: a partir da segunda quando o anterior já teve um seguinte (foi reaberto e encerrado de novo).
export const idDoProximo = (uid, id, levou, vez = 1) =>
  idFixo(uid, ['proximo', String(id).toLowerCase(), Boolean(levou), ...(vez > 1 ? [vez] : [])]);

// O primeiro destes ids que `existe` não reconhece.
export function idLivreDoProximo(uid, id, levou, existe) {
  let vez = 1;
  while (existe(idDoProximo(uid, id, levou, vez))) vez++;
  return idDoProximo(uid, id, levou, vez);
}

// De quem cada ciclo é o seguinte: id -> { pai, levou }.
export function origens(uid, ciclos) {
  const existem = new Set(ciclos.map(c => c.id)), mapa = new Map();
  for (const { id: pai } of ciclos) {
    for (const levou of [true, false]) {
      for (let vez = 1; existem.has(idDoProximo(uid, pai, levou, vez)); vez++) mapa.set(idDoProximo(uid, pai, levou, vez), { pai, levou });
    }
  }
  return mapa;
}

const instante = data => new Date(data).getTime();
// Meia-noite de Brasília do primeiro dia, como em `inicioDoCiclo` (main.jsx), sem depender do fuso do aparelho.
function comeco({ inicio }) {
  const t = instante(inicio);
  return t % UMA_HORA === 0 && [3, 4, 5].includes(new Date(t).getUTCHours())
    ? t : Math.floor((t - 3 * UMA_HORA) / UM_DIA) * UM_DIA + 3 * UMA_HORA;
}
const fimDoDia = (c, quando) => comeco(c) + (Math.floor((quando - comeco(c)) / UM_DIA) + 1) * UM_DIA;
const limitar = n => Math.min(MAX_INTEIRO, Math.max(0, n));

// `agora`: um ciclo aberto recém-criado pode ser uma cópia sendo recuperada, que ainda vai apagar o antigo.
// Devolve { ciclos, lancamentos, mudancas }; `mudancas` é o que gravar na conta, ou null.
export function consertar({ ciclos, lancamentos }, uid, agora = Date.now()) {
  const novos = ciclos.map(c => ({ ...c }));
  const linhas = lancamentos.map(l => ({ ...l }));
  const origem = origens(uid, novos);
  const paiDe = c => origem.get(c.id)?.pai;
  const juntado = c => linhaDeCicloJuntado(c);
  const doCiclo = c => linhas.filter(l => l.ciclo_id === c.id);
  // Quanto do saldo do anterior está no valor de cada ciclo. Enquanto ele está aberto, a coluna do saldo final dele, sem
  // outro uso, guarda isso: os dois números mudam numa gravação só, e parar no meio não perde nem repete uma diferença.
  const levados = new Map(novos.filter(c => !c.encerrado_em && c.saldo_final_centavos != null).map(c => [c.id, c.saldo_final_centavos]));

  // ── Gêmeos: o mesmo ciclo seguinte, criado duas vezes ──
  const recente = novos.some(c => !c.encerrado_em && agora - instante(c.criado_em) < ESPERA);
  const saoGemeos = (a, b) => {
    if (paiDe(a) && paiDe(a) === paiDe(b)) return !a.encerrado_em || !b.encerrado_em || juntado(a) || juntado(b);
    if (recente || comeco(a) !== comeco(b) || paiDe(a) === b.id || paiDe(b) === a.id) return false;
    return juntado(a) || juntado(b) || (!a.encerrado_em && !b.encerrado_em);
  };
  // Fica o que já encerrou; entre abertos, o último criado.
  const ordem = c => juntado(c) ? 2 : c.encerrado_em ? 0 : 1;
  const ficam = [];
  let abertos = novos.filter(c => !c.encerrado_em).length;
  for (const c of [...novos].sort((a, b) => ordem(a) - ordem(b) || (instante(b.criado_em) || 0) - (instante(a.criado_em) || 0) || (a.id < b.id ? -1 : 1))) {
    // O único aberto nunca é juntado a um encerrado: a pessoa ficaria sem ciclo.
    const outro = ficam.find(k => saoGemeos(k, c) && !(k.encerrado_em && !c.encerrado_em && abertos === 1));
    if (outro && !c.encerrado_em) abertos--;
    if (!outro) { if (!juntado(c)) ficam.push(c); continue; }
    const dele = doCiclo(c);
    if (dele.some(l => instante(l.data) >= comeco(c) && instante(l.data) < comeco(outro))) {
      outro.dias += Math.round((comeco(outro) - comeco(c)) / UM_DIA); // começa antes e termina no mesmo dia
      outro.inicio = c.inicio;
    }
    for (const l of dele) l.ciclo_id = outro.id;
    // Vazio e encerrado, em vez de apagado: apagar levaria junto um lançamento que chegasse agora.
    if (!juntado(c)) Object.assign(c, { encerrado_em: c.inicio, valor_livre_centavos: 0, total_gastos_centavos: 0, total_entradas_centavos: 0, saldo_final_centavos: 0 });
  }

  // ── Um aberto só: o de início mais recente ──
  ficam.sort(ORDEM_DOS_CICLOS);
  const atual = ficam.findLast(c => !c.encerrado_em);
  const antecede = (a, b) => { const pai = ficam.find(k => k.id === paiDe(b)); return Boolean(pai) && (pai === a || antecede(a, pai)); };
  if (!recente) {
    for (const [i, c] of ficam.entries()) {
      if (c.encerrado_em || c === atual) continue;
      c.encerrado_em = (ficam.find((k, j) => j > i && !antecede(k, c)) ?? atual).inicio;
    }
  }

  // ── Totais, com os lançamentos que chegaram depois do encerramento ──
  // Só onde dá para saber para onde foi o saldo: os outros ciclos ficam com os totais que sempre mostraram.
  let mudou = true;
  const mudar = (linha, campos) => { for (const [k, v] of Object.entries(campos)) if (linha[k] !== v) { linha[k] = v; mudou = true; } };
  for (let vez = 0; mudou && vez <= ficam.length; vez++) { // o que muda num ciclo pode mudar o seguinte, em qualquer ordem
    mudou = false;
    for (const c of ficam) {
      if (!c.encerrado_em) continue;
      const filho = ficam.find(k => paiDe(k) === c.id), levou = Boolean(filho) && origem.get(filho.id).levou;
      // Encerrado aqui, agora ou antes: termina no instante em que o outro começa, e nenhum saldo foi levado.
      const seguinte = filho ?? ficam.findLast(k => k !== c && instante(k.inicio) === instante(c.encerrado_em) && !antecede(k, c));
      // Sem o próximo ciclo, espera por ele: alguém pode estar na tela do valor, já com o saldo de antes, e a diferença só
      // pode ser descontada uma vez.
      if (!seguinte) continue;
      const limite = fimDoDia(c, instante(c.encerrado_em));
      const planejado = comeco(c) + c.dias * UM_DIA;
      for (const l of doCiclo(c)) {
        const t = instante(l.data);
        // Sem saldo levado, o que é de um dia do ciclo seguinte é dele (ver comLancamentosDepoisDoFim, em main.jsx).
        if (t >= comeco(seguinte) && (t >= limite || (filho && !levou && t >= planejado))) mudar(l, { ciclo_id: seguinte.id });
      }
      const contam = doCiclo(c).filter(l => instante(l.data) >= comeco(c) && instante(l.data) < limite);
      const somar = tipo => contam.reduce((s, l) => s + (l.tipo === tipo ? l.valor_centavos : 0), 0);
      const gastos = somar('gasto'), entradas = somar('extra'), final = c.valor_livre_centavos + entradas - gastos;
      const antes = c.saldo_final_centavos;
      mudar(c, { total_gastos_centavos: gastos, total_entradas_centavos: entradas, saldo_final_centavos: final });
      for (const k of ficam) { // dois aparelhos podem ter iniciado um cada um
        if (paiDe(k) !== c.id || !origem.get(k.id).levou) continue;
        const levado = levados.get(k.id) ?? antes;
        if (levado == null || levado === final) continue;
        mudar(k, { valor_livre_centavos: limitar(k.valor_livre_centavos + final - levado) });
        levados.set(k.id, final);
        if (!k.encerrado_em) mudar(k, { saldo_final_centavos: final });
      }
    }
  }

  const mudaram = novos.filter((c, i) => Object.keys(c).some(coluna => c[coluna] !== ciclos[i][coluna]));
  const mover = new Map(); // por ciclo de onde sai e para onde vai
  linhas.forEach(({ id, ciclo_id: para }, i) => {
    const de = lancamentos[i].ciclo_id;
    if (para === de) return;
    if (!mover.has(de + para)) mover.set(de + para, { de, para, ids: [] });
    mover.get(de + para).ids.push(id);
  });
  return { ciclos: novos, lancamentos: linhas, mudancas: mudaram.length || mover.size ? { ciclos: mudaram, mover: [...mover.values()] } : null };
}
