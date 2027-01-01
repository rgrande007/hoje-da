// Chaves do aparelho que são da Casa, separadas por pessoa: o que uma guardou nunca é lido pela outra.
// O retrato da casa e a diferença entre o relógio do banco e o do aparelho.
export const chaveCasa = uid => 'hd_casa_' + uid;
// Lançamentos que esperam envio: uma chave para cada um, terminada em `_<id>` (ver casaFila.js).
export const chaveFilaCasa = uid => 'hd_casa_fila_' + uid;
// O motivo de cada recusado, também terminada em `_<id>`.
export const chaveRecusaCasa = uid => 'hd_casa_recusa_' + uid;
// Meu ou Casa, a última escolha em cada categoria.
export const chaveAreas = uid => 'hd_areas_' + uid;
// O link de convite que este aparelho criou: o código só sai do banco uma vez.
export const chaveConviteCriado = uid => 'hd_convite_criado_' + uid;
// O convite recebido, guardado antes do login: não é de ninguém ainda, e não sai em apagarCopiaDaCasa.
export const CHAVE_CONVITE = 'hd_convite';

// A marca de que esta pessoa saiu ("1") ou está saindo ("saindo <ms>", ver sairDaCasa). Enquanto valer, nenhuma aba grava
// nada da Casa dela. Só diz o id da pessoa.
const SAIU = 'hd_casa_saiu_';
const SAIDA_VALE = 10000; // se a aba fechar no meio da saída, as outras não ficam presas
export const chaveSaiu = uid => SAIU + uid;
// 'saiu', 'saindo' ou null
export function estadoDaSaida(armazenamento, uid) {
  const marca = armazenamento.getItem(chaveSaiu(uid));
  if (marca === null) return null;
  const desde = /^saindo (\d+)$/.exec(marca)?.[1];
  if (desde === undefined) return 'saiu';
  return Math.abs(Date.now() - desde) < SAIDA_VALE ? 'saindo' : null;
}
export const saiuDaCasa = (armazenamento, uid) => estadoDaSaida(armazenamento, uid) !== null;
export const marcarSaindo = (armazenamento, uid) => armazenamento.setItem(chaveSaiu(uid), `saindo ${Date.now()}`);
export const desmarcarSaida = (armazenamento, uid) => armazenamento.removeItem(chaveSaiu(uid));

export function chavesCom(armazenamento, prefixo) {
  const chaves = [];
  for (let i = 0; i < armazenamento.length; i++) {
    const chave = armazenamento.key(i);
    if (chave?.startsWith(prefixo)) chaves.push(chave);
  }
  return chaves;
}

function limpar(armazenamento, uid) {
  for (const prefixo of [chaveFilaCasa(uid), chaveRecusaCasa(uid)]) {
    for (const chave of chavesCom(armazenamento, prefixo + '_')) armazenamento.removeItem(chave);
  }
  for (const chave of [chaveCasa(uid), chaveAreas(uid), chaveConviteCriado(uid)]) armazenamento.removeItem(chave);
}

// Apaga deste aparelho o que é da Casa desta pessoa, inclusive o que ainda não foi enviado, e deixa a marca. Não pergunta nem
// confere: para sair ou passar para "Só eu", o caminho é sairDaCasa (casaFila.js).
// A marca vai antes, para outra aba com uma leitura no caminho não gravar de novo o que está sendo apagado.
export function apagarCopiaDaCasa(armazenamento, uid) {
  const marcar = () => armazenamento.setItem(chaveSaiu(uid), '1');
  let marcada = true;
  try { marcar(); } catch { marcada = false; }
  limpar(armazenamento, uid);
  if (!marcada) try { marcar(); } catch { /* sem a marca, as outras abas ainda param ao saber da saída */ }
}

// Ao abrir sem sessão: apaga de novo o que for de quem saiu. Uma aba pode ter gravado no mesmo instante da saída, antes de
// ver a marca. Só mexe em quem tem a marca: sem internet a sessão também vem vazia, e aí nada pode ser apagado.
export function limparCasaDeQuemSaiu(armazenamento) {
  for (const chave of chavesCom(armazenamento, SAIU)) {
    if (!armazenamento.getItem(chave)?.startsWith('saindo')) limpar(armazenamento, chave.slice(SAIU.length));
  }
}

// A pessoa entrou de novo: começa sem sobras da outra vez. Uma saída que ficou no meio não apagou nada, e nada é apagado.
export function entrarNaCasa(armazenamento, uid) {
  const marca = armazenamento.getItem(chaveSaiu(uid));
  if (marca === null) return;
  if (!marca.startsWith('saindo')) limpar(armazenamento, uid);
  desmarcarSaida(armazenamento, uid);
}

// Outra conta entrou neste aparelho sem que a anterior tocasse em "Sair": a cópia da Casa dela, que só serve para ler, sai. O que ela
// não enviou fica guardado, sem aparecer, até ela voltar: só existe aqui.
export function tirarCopiasDeOutros(armazenamento, uid) {
  for (const prefixo of [chaveCasa(''), chaveAreas(''), chaveConviteCriado('')]) {
    for (const chave of chavesCom(armazenamento, prefixo)) {
      const dono = chave.slice(prefixo.length);
      if (/^[0-9a-f-]{36}$/.test(dono) && dono !== uid) armazenamento.removeItem(chave);
    }
  }
}

// O link criado aqui sai quando o convite não é mais o aberto: usado, cancelado, trocado ou com a casa apagada. Uma leitura de
// antes de ele existir não diz nada sobre ele. `vence_em`: 7 dias depois de criado.
export function soltarConviteCriado(armazenamento, uid, retrato) {
  if (!retrato) return;
  let criado;
  try { criado = JSON.parse(armazenamento.getItem(chaveConviteCriado(uid))); } catch { /* ilegível: sai */ }
  if (criado === null || (criado && retrato.convite?.id === criado.id)) return;
  if (criado?.vence_em && Date.parse(retrato.agora) < Date.parse(criado.vence_em) - 7 * 864e5) return;
  armazenamento.removeItem(chaveConviteCriado(uid));
}
