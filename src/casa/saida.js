// O que se perde ao sair da conta, ou ao passar para "Só eu", com lançamentos da Casa que ainda não chegaram a ela.
export function textoDaSaida({ esperando, recusados, soEu = false }) {
  const n = esperando + recusados;
  if (!n) return null;
  const foi = esperando === 1 ? '1 lançamento da Casa ainda não foi enviado' : `${esperando} lançamentos da Casa ainda não foram enviados`;
  const inicio = esperando && recusados ? `${foi}, e ${recusados} não ${recusados === 1 ? 'entrou' : 'entraram'}`
    : esperando ? foi
    : recusados === 1 ? '1 lançamento não entrou na Casa e espera uma decisão sua' : `${recusados} lançamentos não entraram na Casa e esperam uma decisão sua`;
  return `${inicio}. Se você ${soEu ? 'passar para "Só eu"' : 'sair'} agora, ${n === 1 ? 'ele é apagado' : 'eles são apagados'} deste aparelho.`;
}
