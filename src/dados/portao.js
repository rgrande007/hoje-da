// Que tela mostrar antes do app. A ordem importa para a privacidade: a recusa do servidor vence
// os dados guardados no aparelho, e sem pessoa identificada o app nunca abre.
//   uid         pessoa da sessão, ou undefined
//   sessaoLida  o Supabase já disse se há sessão
//   situacao    'liberado' (com os dados já no aparelho), 'negado', 'semRede', 'erro' ou undefined enquanto confere
//   temCache    há dados desta pessoa neste aparelho
//   faltaBaixar ver a função abaixo. Com internet, o app só abre depois do download; sem ela, abre pela cópia
//   online      navigator.onLine: falso só quando o aparelho sabe que está sem internet
//   oferta      dados deste aparelho que dá para trazer (ver lerOferta em primeiroAcesso.js), ou null
//   reaberta    tela que a pessoa reabriu pelo menu: 'trazer', 'modo' ou null
//   temCiclo    a conta, como está neste aparelho, tem um ciclo aberto
//   trazendo    a tela de trazer os dados já está aberta: fica até a pessoa sair dela
//   modo        ver primeiroAcesso.js
//   convite     há um convite da Casa para responder (ver conviteRecebido.js)
//   noApp       o app já foi mostrado a esta pessoa: a escolha do modo não toma o lugar dele
export function decidirTela({ oferta = null, reaberta = null, temCiclo = false, trazendo = false, modo = 'so_eu', noApp = false, convite = false, ...sessao }) {
  const tela = telaDaSessao(sessao);
  if (tela !== 'app') return tela;
  // Pela metade e sem ciclo aberto, o app pediria para configurar outro: primeiro termina de trazer.
  const semSaida = oferta?.interrompida && !temCiclo;
  if (oferta && (trazendo || semSaida || oferta.automatica || reaberta === 'trazer')) return 'trazer';
  if (convite) return 'convite';
  if (reaberta === 'modo') return 'modo';
  if (noApp) return 'app';
  if (modo === 'nenhum') return 'modo';
  // Sem resposta da conta (sem internet, servidor fora) o app abre e a pergunta fica para depois.
  if (modo === 'desconhecido' && !sessao.situacao && sessao.online !== false) return 'espera';
  return 'app';
}

function telaDaSessao({ uid, sessaoLida, situacao, temCache, faltaBaixar = false, online = true }) {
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
