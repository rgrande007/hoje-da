// Nomes das chaves do armazenamento local que são de cada pessoa. A cópia antiga
// (`orcamento_diario_v6`) não é de ninguém em especial e não passa por aqui.
export const chaveEstado = uid => 'hd_estado_' + uid;
export const chaveFila = uid => 'hd_fila_' + uid;

// Onde o cliente do Supabase guarda a sessão (ver supabase.js).
export const CHAVE_SESSAO = 'hd_sessao';

// Pessoa da sessão guardada no aparelho, ou null. Sem rede e com o token vencido o Supabase
// responde "sem sessão", embora ela continue guardada: é por aqui que o app abre offline.
export function usuarioSalvo(armazenamento) {
  try {
    const { user } = JSON.parse(armazenamento.getItem(CHAVE_SESSAO));
    return user?.id ? user : null;
  } catch {
    return null;
  }
}
