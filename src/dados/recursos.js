// O que já está ligado no app. Para desligar a Casa, publique com `false` aqui, e nunca uma versão antiga: só as que a
// conhecem limpam as chaves dela ao sair da conta.
export const CASA_LIGADA = true;

// Quem usa "Só eu", ou ainda não escolheu, não vê a Casa, e nada dela é pedido ao banco nem guardado no aparelho.
export const casaVisivel = ({ ligada, modo, temSessao }) => Boolean(ligada && temSessao && modo === 'com_outra_pessoa');

// A aba só aparece depois que o banco respondeu: enquanto ele não tem a Casa, o app é o de sempre, sem aba nem aviso.
// Sem internet também não se sabe ainda. Um erro de verdade aparece, com "Tentar de novo".
export const casaRespondeu = ({ carregado, erro }) => Boolean(carregado || erro && !erro.semRede);

// As abas do app. Sem a Casa são três, e nada muda para quem não a usa.
const ABAS_DO_APP = [
  { id: 'painel', rotulo: 'Hoje', icone: 'agenda' },
  { id: 'casa', rotulo: 'Casa', icone: 'casa' },
  { id: 'historico', rotulo: 'Histórico', icone: 'relogio' },
  { id: 'analise', rotulo: 'Análise', icone: 'grafico' },
];
export const abasDe = comCasa => ABAS_DO_APP.filter(a => comCasa || a.id !== 'casa');

// ─── Convite ────────────────────────────────────────────────────────────────
// O código vai depois de `#`, que o navegador não envia ao servidor, e nunca em `?`. Quem cola pode trazer o link, a
// mensagem inteira ou só o código.
export function lerConvite(endereco) {
  const t = String(endereco ?? '').trim();
  const achado = /#convite=([0-9a-f]{64})(?![0-9a-z])/i.exec(t) ?? /^([0-9a-f]{64})$/i.exec(t);
  return achado ? achado[1].toLowerCase() : null;
}

export const linkDoConvite = (origem, codigo) =>
  lerConvite(codigo) ? `${origem.replace(/\/+$/, '')}/#convite=${lerConvite(codigo)}` : null;

// O link vale 7 dias. O guardado no aparelho, à espera do login, sai junto. Os dois são instantes em ms.
export const conviteVencido = (guardadoEm, agora) => !Number.isFinite(guardadoEm) || agora - guardadoEm >= 7 * 864e5;
