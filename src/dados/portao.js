// Que tela mostrar antes do app. A ordem importa para a privacidade: a recusa do servidor vence
// os dados guardados no aparelho, e sem pessoa identificada o app nunca abre.
//   uid         pessoa da sessão, ou undefined
//   sessaoLida  o Supabase já disse se há sessão
//   situacao    'liberado' (com os dados já no aparelho), 'negado', 'semRede', 'erro' ou undefined enquanto confere
//   temCache    há dados desta pessoa neste aparelho
//   faltaBaixar ver a função abaixo. Com internet, o app só abre depois do download; sem ela, abre pela cópia
//   online      navigator.onLine: falso só quando o aparelho sabe que está sem internet
export function decidirTela({ uid, sessaoLida, situacao, temCache, faltaBaixar = false, online = true }) {
  if (!uid) return sessaoLida ? 'login' : 'espera';
  if (situacao === 'negado') return 'negado';
  if (temCache && faltaBaixar && online) return situacao && situacao !== 'liberado' ? 'semServidor' : 'espera';
  if (situacao === 'liberado' || temCache) return 'app';
  return situacao ? 'semServidor' : 'espera';
}

// A cópia não tem ciclo e ainda não foi comparada com a conta desde que o app abriu: a conta pode ter
// um, e pedir a configuração criaria um segundo ciclo aberto.
export const faltaBaixar = (estado, jaBaixou) => Boolean(estado) && !estado.configurado && !jaBaixou;

// Confere o acesso e, em aparelho sem dados da pessoa, baixa-os antes de liberar: assim o app nunca
// abre vazio. Nunca lança.
export async function conferirAcesso({ verificar, temDados, baixar }) {
  try {
    const acesso = await verificar();
    if (acesso === 'liberado' && !temDados()) await baixar();
    return acesso;
  } catch (erro) {
    return erro.semRede ? 'semRede' : 'erro';
  }
}

// Conferir de novo só troca uma resposta do servidor por outra resposta dele: uma falha não fecha o
// app de quem já entrou nem abre o de quem foi recusado.
export function proximaSituacao(anterior, nova) {
  const respondida = s => s === 'liberado' || s === 'negado';
  return respondida(anterior) && !respondida(nova) ? anterior : nova;
}
