// Quantas linhas e quais colunas o Histórico e a Análise da Casa mostram no computador. Só medidas, em px: nada de dinheiro.

// Análise no `largo`. Três colunas que terminam juntas, quando as linhas das categorias chegam ao pé das outras. Com poucas, o cartão
// delas ficaria esticado em branco: `poucas` pede duas colunas ao centro, cada cartão do tamanho do que tem.
// `maiores`: quantas linhas tem "Maiores compras", ou 0 sem o cartão. `onde`: a coluna em que ele fica. `comGrupos`: a barra dos grupos aparece
// no alto das categorias.
export function arranjoDaAnalise({ altura, livre, comparacao, categorias, meses, maiores, comGrupos = true }) {
  const folha = comparacao ? 256 : 190, linha = comparacao ? 64 : 52;
  const dasCategorias = l => (comparacao ? 196 : 156) - (comGrupos ? 0 : 75) + categorias * l, dosMeses = (n, l) => 84 + n * l, dasMaiores = maiores ? 64 + maiores * 60 + 24 : 0;
  const teto = Math.max(folha + 24 + dosMeses(1, 168), dasCategorias(104));
  const alvo = Math.max(dasCategorias(linha), Math.min(livre, teto), 480);
  const sobra = alvo - dasCategorias(104), cabem = maiores > 0 && Math.abs(sobra - dasMaiores) <= 24; // "Maiores compras" enche o que sobra
  if (sobra > 24 && !cabem) {
    // `alvo` é o mínimo da coluna do gráfico, que cresce até ele; o que não couber rola
    return { poucas: true, alvo: Math.min(livre, 324 + dasCategorias(linha) + dasMaiores), onde: null, quantosMeses: entre(1, Math.floor((livre - folha - 24 - 84) / 130), Math.min(meses, 3)) };
  }
  const quantosMeses = entre(1, Math.floor((alvo - folha - 24 - 84) / 140), Math.min(meses, altura > 1000 || alvo > livre + 80 ? 4 : 3));
  const sobra1 = alvo - folha - 24 - dosMeses(quantosMeses, 168);
  return { poucas: false, alvo, quantosMeses, onde: !maiores ? null : cabem ? 2 : sobra1 >= dasMaiores - 24 ? 1 : 3 };
}

// Histórico com poucos lançamentos: os meses ficam embaixo da lista, quantos couberem sem rolar.
export const mesesEmbaixoDaLista = ({ livre, lancamentos, meses }) =>
  entre(1, Math.floor((livre - (lancamentos ? 176 + lancamentos * 56 : 264) - 24 - 76) / 130), Math.min(meses, 3));

// A tabela do Histórico: a descrição fica com a largura que sobra. Os nomes não são cortados. Sem lugar para ela, a categoria e a hora
// vão para a linha de baixo (`categoria` nula). `largura`: a da tabela. `fixas`: as colunas de data, hora, valor e ações.
const LETRA = 8, AO_LADO = 48, CONFORTO = 200; // uma letra, em média; o emoji e os espaços da descrição; o menor texto com a categoria ao lado
export function colunasDaTabela({ largura, fixas, nomes, categorias }) {
  const maior = lista => Math.max(0, ...lista.map(t => [...t].length));
  const quem = entre(104, Math.ceil(44 + maior(nomes) * LETRA), 176), categoria = entre(80, Math.ceil(16 + maior(categorias) * LETRA), 144);
  return { quem, categoria: largura - fixas - quem - categoria - AO_LADO >= CONFORTO ? categoria : null };
}

const entre = (menor, v, maior) => Math.max(menor, Math.min(maior, v));
