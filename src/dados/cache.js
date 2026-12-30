// Nomes das chaves do armazenamento local que são de cada pessoa. A cópia antiga
// (`orcamento_diario_v6`) não é de ninguém em especial e não passa por aqui.
export const chaveEstado = uid => 'hd_estado_' + uid;
export const chaveFila = uid => 'hd_fila_' + uid;
// Último estado cujas mudanças já foram para a fila (ver sessaoSync.js).
export const chaveBase = uid => 'hd_base_' + uid;
// Quantos lançamentos ficavam só no aparelho no último aviso sobre isso.
export const chaveIgnorados = uid => 'hd_ignorados_' + uid;
// Modo de uso escolhido, como está na conta.
export const chaveModo = uid => 'hd_modo_' + uid;
// Resposta sobre trazer os dados do aparelho ('feita', 'pulada' ou 'desistida') e o estado preparado para isso
// (ver primeiroAcesso.js). Não saem em apagarCopia: sem elas os mesmos dados iriam de novo, com outros ids.
export const chaveImportacao = uid => 'hd_importacao_' + uid;
export const chaveImportando = uid => 'hd_importando_' + uid;

// Apaga deste aparelho os dados da pessoa, inclusive o que ainda não foi enviado.
export function apagarCopia(armazenamento, uid) {
  for (const chave of [chaveFila(uid), chaveFila(uid) + '_corrompida', chaveBase(uid), chaveIgnorados(uid), chaveEstado(uid)]) {
    armazenamento.removeItem(chave);
  }
}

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
