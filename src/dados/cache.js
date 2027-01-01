import { apagarCopiaDaCasa } from './casaChaves.js';
import { apagarFila } from './fila.js';

// Nomes das chaves do armazenamento local que são de cada pessoa. A cópia antiga
// (`orcamento_diario_v6`) não é de ninguém em especial e não passa por aqui.
export const chaveEstado = uid => 'hd_estado_' + uid;
export const chaveFila = uid => 'hd_fila_' + uid;
// Último estado cujas mudanças já foram para a fila (ver sessaoSync.js).
export const chaveBase = uid => 'hd_base_' + uid;
// O que falta gravar na conta de um conserto que parou no meio (ver gravarCiclos, em sincronizar.js).
export const chaveConserto = uid => 'hd_conserto_' + uid;
// Quantos lançamentos ficavam só no aparelho no último aviso sobre isso.
export const chaveIgnorados = uid => 'hd_ignorados_' + uid;
// Modo de uso escolhido, como está na conta.
export const chaveModo = uid => 'hd_modo_' + uid;
// Resposta sobre trazer os dados do aparelho ('feita', 'pulada' ou 'desistida') e o estado preparado para isso
// (ver primeiroAcesso.js). Não saem em apagarCopia: sem elas os mesmos dados iriam de novo, com outros ids.
export const chaveImportacao = uid => 'hd_importacao_' + uid;
export const chaveImportando = uid => 'hd_importando_' + uid;

// Ordem dos cartões do painel no computador, uma por formato: { largo: [...], trilho: [...] }. É uma preferência deste aparelho:
// não entra no estado, na fila nem na conta, e fica em apagarCopia. Sem login há uma só. Quem confere a ordem é `ordemDoPainel`.
export const chaveOrdem = uid => uid ? 'hd_ordem_' + uid : 'hd_ordem';
export function lerOrdens(armazenamento, uid) {
  try {
    const ordens = JSON.parse(armazenamento.getItem(chaveOrdem(uid)));
    return ordens && typeof ordens === 'object' && !Array.isArray(ordens) ? ordens : {};
  } catch {
    return {};
  }
}
// Troca a ordem de um formato e mantém a do outro. Falso quando o aparelho recusa.
export function guardarOrdem(armazenamento, uid, formato, ordem) {
  try {
    armazenamento.setItem(chaveOrdem(uid), JSON.stringify({ ...lerOrdens(armazenamento, uid), [formato]: ordem }));
    return true;
  } catch {
    return false;
  }
}

// A aba aberta ({ aba, area }, com o Meu ou a Casa dentro dela), para recarregar a página não levar de volta ao "Hoje". Fica na
// sessão do navegador (sessionStorage), e não no aparelho: abrir o app de novo começa no "Hoje". Quem decide se ela ainda vale
// é `abaAoAbrir`. Sem onde guardar, a página só volta ao "Hoje".
export const chaveAba = uid => uid ? 'hd_aba_' + uid : 'hd_aba';
export function lerAba(sessao, uid) {
  try {
    const { aba, area } = JSON.parse(sessao.getItem(chaveAba(uid)));
    return aba ? { aba, area } : null;
  } catch {
    return null;
  }
}
export function guardarAba(sessao, uid, { aba, area }) {
  try { sessao.setItem(chaveAba(uid), JSON.stringify({ aba, area })); } catch {}
}
export function esquecerAba(sessao, uid) {
  try { sessao.removeItem(chaveAba(uid)); } catch {}
}

// Apaga deste aparelho os dados da pessoa, inclusive o que ainda não foi enviado e o que é da Casa (sem conferir nada: é o
// "Apagar dados e recomeçar" da tela de erro; quem sai passa por sairDaCasa).
export function apagarCopia(armazenamento, uid) {
  apagarFila(armazenamento, chaveFila(uid));
  for (const chave of [chaveBase(uid), chaveConserto(uid), chaveIgnorados(uid), chaveEstado(uid)]) {
    armazenamento.removeItem(chave);
  }
  apagarCopiaDaCasa(armazenamento, uid);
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
