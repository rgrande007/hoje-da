// Que tela mostrar antes do app. A ordem importa para a privacidade: a recusa do servidor vence
// os dados guardados no aparelho, e sem pessoa identificada o app nunca abre.
//   uid         pessoa da sessão, ou undefined
//   sessaoLida  o Supabase já disse se há sessão
//   situacao    'liberado', 'negado', 'semRede', 'erro' ou undefined enquanto confere
//   temCache    há dados desta pessoa neste aparelho
export function decidirTela({ uid, sessaoLida, situacao, temCache }) {
  if (!uid) return sessaoLida ? 'login' : 'espera';
  if (situacao === 'negado') return 'negado';
  if (situacao === 'liberado' || temCache) return 'app';
  return situacao ? 'semServidor' : 'espera';
}
