// O segundo toque de um toque duplo cai no que acabou de abrir embaixo do dedo. Aqui está a regra que o ignora; quem a usa é `guarda.jsx`.
import { CASA_LIGADA } from '../dados/recursos.js';

export const PERTO = 48, LOGO = 500, AINDA = 1000; // px e ms

// `toque`: { tecla, x, y }, agora; `abriu`: { em, por }, quando abriu e o toque de antes. Dois acionamentos pelo teclado estão sempre "perto".
// `naPagina`: não é uma janela, e quem acabou de chegar à tela pode tocar em outro lugar na mesma hora: só vale o que é perto.
export function toqueDeSobra({ toque, agora, abriu, naPagina = false }) {
  const passou = agora - abriu.em;
  if (passou < LOGO && !naPagina) return true;
  if (passou >= AINDA || !abriu.por) return false;
  if (toque.tecla || abriu.por.tecla) return Boolean(toque.tecla && abriu.por.tecla);
  return Math.hypot(toque.x - abriu.por.x, toque.y - abriu.por.y) <= PERTO;
}

// O clique que vem do Enter, do espaço ou do leitor de tela tem `detail` 0.
export const toqueDe = e => (e.type === 'keydown' || e.detail === 0 ? { tecla: true } : { tecla: false, x: e.clientX, y: e.clientY });

let ultimo = null;
export const ultimoToque = () => ultimo;
if (CASA_LIGADA && typeof document !== 'undefined') {
  const anotar = e => { if (e.type === 'click' || e.key === 'Enter') ultimo = toqueDe(e); };
  for (const tipo of ['click', 'keydown']) document.addEventListener(tipo, anotar, true);
}
