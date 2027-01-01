// Cores, tamanhos e letras do app: a constante `T` e o que só depende dela. Sem JSX, para os testes e src/casa/ também lerem.
// ─── Design tokens ────────────────────────────────────────────────────────────
export const T = {
  // superfícies e texto. `fundo` fica atrás de tudo e não rola: o papel, com o gradiente claro no alto. A folha é lisa.
  // `ceu`: a cor lisa do primeiro pixel do fundo, a mesma da barra do sistema, da abertura e do app instalado.
  // No celular o fundo começa nela e só então abre no gradiente (`--alto`, em estilos.css): não há risco entre a barra e a tela
  bg: '#F5F0EF', ceu: '#C3C6F6', bgAlt: '#F1EBEC', bgSuave: '#FBF8F8', card: '#FFFFFF', sep: '#EAE3E2', borda: '#DDD2D2', trilhoDaBarra: '#E4DEE4', trilhoDaChave: '#E3E2F0',
  text: '#1E2247', textSec: '#5F5B70', textTer: '#5F5B70', campo: '#8D8799', // `campo`: contorno de campo e chão de gráfico
  // marca: ação principal, item ativo, links, foco
  marca: '#5464CE', marcaTexto: '#4250B4', marcaClara: '#EEF0FF', marcaMedia: '#838CE0', tinta: '#29327B',
  acento: '#D36C73', avisoFundo: '#1E2247', // `acento`: só o que passou da cota ou do planejado, num gráfico
  lancar: '#D09A1C', lancarTexto: '#241800',
  // dinheiro: verde entrou ou sobra, vermelho saiu, vinho faltou. Quem escolhe é corDoDinheiro ou corDoSaldo
  greenText: '#1F7A4D', redText: '#C23B4B', vinho: '#A61E2E',
  // estado, sempre com ícone e palavra (EtiquetaDeEstado). Verde, amarelo e vermelho são preenchimento; texto usa o tom "Text"
  noPlano: '#4250B4', green: '#509F74', greenLight: '#E6F4EC', yellow: '#DFB965', yellowLight: '#FFEBD3', yellowText: '#8A4A00', red: '#D36C73', redLight: '#FDECEF',
  // a margem dos dias anteriores: a faixa e a parte dela na barra
  margem: '#FFE6A0', margemTexto: '#3F3100', margemBorda: '#A47E12',
  margemUsada: 'repeating-linear-gradient(135deg, #FFE6A0 0 4px, #D9B23C 4px 6px)',
  // Casa. As duas pessoas: a cor de cada uma, e a da letra sobre ela; nunca sem a letra ou a foto
  pessoaA: '#2F3A8F', pessoaATexto: '#FFFFFF', pessoaB: '#BC70D0', pessoaBTexto: '#2A0833',
  // o estado do mês da Casa: quem usa é só estadoDoMes (src/casa/), que junta a cor ao rótulo e ao ícone
  mesAndamento: { fundo: '#E6E9FF', borda: '#BFC5FA', texto: '#4250B4' },
  mesAPagar: { fundo: '#FFE4D0', borda: '#F2B78F', texto: '#8A4514' },
  mesPago: { fundo: '#D6F1E4', borda: '#98D3B6', texto: '#17664A' },
  // gradientes: tokens à parte, nunca recebem transparência colada
  fundo: 'var(--alto), radial-gradient(80% 640px at 0% 0, rgba(112,138,252,0.66) 0%, rgba(112,138,252,0) 100%), radial-gradient(80% 600px at 100% 0, rgba(186,132,244,0.56) 0%, rgba(186,132,244,0) 100%), #F5F0EF url(/papel.webp) 0 0 / 240px 240px',
  fundoCheio: 'var(--alto), radial-gradient(80% 95% at 0% 0, rgba(118,142,250,0.62) 0%, rgba(118,142,250,0) 100%), radial-gradient(80% 95% at 100% 100%, rgba(186,132,244,0.55) 0%, rgba(186,132,244,0) 100%), #F5F0EF url(/papel.webp) 0 0 / 240px 240px', // telas de entrada
  linkNoFundo: '#29327B', secNoFundo: '#1E2247', // texto direto sobre o fundo: `marcaTexto` e `textSec` não chegam a 4,5:1 ali
  // atrás do número principal da tela, e só dele: o de todo dia e o de quando o dinheiro acabou. Texto branco sólido
  gradFolha: 'radial-gradient(60% 90% at 100% 0%, rgba(255,170,190,0.12) 0%, rgba(255,170,190,0) 100%), linear-gradient(118deg, #3757CC 0%, #5A5AD4 50%, #814DC8 100%)',
  gradFalta: 'linear-gradient(118deg, #7A1B45 0%, #A3234A 55%, #B5415A 100%)',
  brilhoTopo: 'radial-gradient(44% 62% at 60% 0%, rgba(255,150,140,0.18) 0%, rgba(255,150,140,0) 100%)',
  linhaNaCor: 'inset 0 -1px 0 rgba(255,255,255,0.22)',
  contornoNaCor: 'inset 0 0 0 1px rgba(255,255,255,0.56)',
  picoteDaLista: 'radial-gradient(circle, #D6C9CC 1.9px, transparent 2.4px) 0 50% / 10px 6px round', // entre um dia e outro
  // escala
  rP: 12, rM: 16, rG: 20, rPilula: 999, rBarra: 7, rColuna: 6, rQuadro: 4, rEmenda: 2,
  sombra: '0 0 0 1px rgba(60,50,110,0.07), 0 10px 24px -14px rgba(52,44,110,0.28)', sombraFolha: '0 0 0 1px rgba(60,50,110,0.07), 0 24px 40px -18px rgba(66,56,170,0.50)', // `sombraFolha`: só a folha principal
  sombraAlta: '0 14px 36px rgba(15,23,42,0.20)',
  contorno: 'inset 0 0 0 2px #4250B4', contornoDaBarra: 'inset 0 0 0 1.5px #5464CE', // botão secundário e escolhido
  sombraLancar: '0 6px 12px -4px rgba(110,74,0,0.45)',
  fNav: 13, fPeq: 14, fTexto: 16, fForte: 16, fTitulo: 18, fTela: 24, fNumero: 48, fMensagem: 64, pesoValor: 600, toque: 44, // `fMensagem`: a frase das telas de entrada no computador
  // números grandes (NumeroGrande): o máximo de cada lugar; valor longo diminui até caber
  nDia: 80, nDiaLargo: 96, nFechamento: 80, nPrevisao: 72, nPrevisaoLargo: 60, nPainel: 144, nValor: 56, nJanela: 52, nTotal: 44, nCabecalho: 36, nLista: 24,
  nMoeda: '0.42em', nCentavos: '0.58em', // em parte do número: "R$" e o sinal; a vírgula e os centavos
  font: "'Sofia Sans', 'Sofia Reserva', system-ui, sans-serif",
  fonteNumero: "'Sofia Sans Condensed', 'Sofia Reserva Condensed', 'Sofia Sans', system-ui, sans-serif",
  border: '1px solid #EAE3E2',
};

// Cor de preenchimento da marca → cor equivalente legível para texto.
const COR_DE_TEXTO = {
  [T.green]: T.greenText,
  [T.red]: T.redText,
  [T.yellow]: T.yellowText,
  [T.marca]: T.marcaTexto,
};
export const textoCor = c => COR_DE_TEXTO[c] || c;

// Cor com transparência: em #RRGGBB o alfa vai colado; em oklch() vai dentro dos parênteses
export function comAlfa(cor, alfaHex) {
  if (/^#[0-9a-f]{6}$/i.test(cor)) return cor + alfaHex;
  if (/^oklch\([^)/]+\)$/.test(cor)) return `${cor.slice(0, -1)} / ${Math.round(parseInt(alfaHex, 16) / 255 * 100) / 100})`;
  return cor;
}
