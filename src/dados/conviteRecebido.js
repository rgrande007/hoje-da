import { CHAVE_CONVITE } from './casaChaves.js';
import { contarFilaDaCasa } from './casaFila.js';
import { conviteVencido, lerConvite } from './recursos.js';

// O convite recebido, do link ao "Você entrou na Casa". Fica no aparelho até a pessoa entrar, dizer "Agora não" ou passarem
// 7 dias: quem ainda não tem login, ou ainda não foi liberado, não precisa abrir o link de novo.
// `tentou`: quem já tocou em "Entrar na Casa" sem receber a resposta. É da pessoa, e o convite é do aparelho: sai com ela.
const ler = armazenamento => { try { return JSON.parse(armazenamento.getItem(CHAVE_CONVITE)); } catch { return null; } };
const gravar = (armazenamento, convite) => { try { armazenamento.setItem(CHAVE_CONVITE, JSON.stringify(convite)); } catch { /* vale enquanto a página estiver aberta */ } };

export function esquecerConvite(armazenamento) {
  try { armazenamento.removeItem(CHAVE_CONVITE); } catch { /* vence sozinho */ }
}

export function conviteGuardado(armazenamento, agora) {
  const guardado = ler(armazenamento);
  const codigo = lerConvite(guardado?.codigo);
  if (codigo && !conviteVencido(guardado.em, agora)) return { codigo, em: guardado.em, tentou: typeof guardado.tentou === 'string' ? guardado.tentou : null };
  esquecerConvite(armazenamento);
  return null;
}

// Ao sair da conta: o link fica para quem entrar depois, e a tentativa não.
export function esquecerTentativa(armazenamento) {
  const guardado = ler(armazenamento);
  if (guardado?.tentou) gravar(armazenamento, { ...guardado, tentou: undefined });
}

// `endereco`: o da página ao abrir, ou o que a pessoa colou. Devolve o código, ou null. Com a Casa desligada, nada é lido.
export function receberConvite({ ligada, endereco, armazenamento, agora }) {
  const codigo = ligada ? lerConvite(endereco) : null;
  if (codigo && conviteGuardado(armazenamento, agora)?.codigo !== codigo) gravar(armazenamento, { codigo, em: agora }); // o mesmo link de novo não apaga `tentou`
  return codigo;
}

// O nome e a foto que a outra pessoa vai ver. O banco recusa nome com mais de 60 letras.
export function pessoaParaCasa({ nome, foto_url = null, email }) {
  const inteiro = (nome ?? '').trim() || (email ?? '').split('@')[0];
  return { p_nome: [...inteiro].slice(0, 60).join('').trim(), p_foto: foto_url };
}

// Como `executar`, da sincronização, mas direto: quem está entrando ainda não tem o que sincronizar.
async function chamar(api, nome, args) {
  try {
    return await api.chamar(nome, args);
  } catch (erro) {
    return erro.semRede ? { situacao: 'sem_rede' } : { situacao: 'erro', erro };
  }
}

// Quem convidou. Só lê: nem a quem já tentou entrar esta chamada põe na Casa. Se a entrada deu certo e a resposta se perdeu, o banco
// responde 'aceito'.
export const lerQuemConvidou = ({ api, codigo }) => chamar(api, 'casa_ver_convite', { p_codigo: codigo });

// Entra na Casa e passa a pessoa para "Com outra pessoa". Responde o mesmo que o banco, 'entrou' ou 'falta_modo'. O que ainda não
// foi enviado só existe neste aparelho: o banco precisa saber para não trocar a casa dela sem perguntar.
export async function entrarPeloConvite({ api, armazenamento, uid, codigo, eu, apagarMinha = false, modo, salvar }) {
  const guardado = ler(armazenamento);
  if (guardado?.codigo === codigo) gravar(armazenamento, { ...guardado, tentou: uid });
  const resposta = await chamar(api, 'casa_aceitar', { p_codigo: codigo, ...pessoaParaCasa(eu), p_apagar_minha: apagarMinha, p_na_fila: contarFilaDaCasa(armazenamento, uid).ids.length });
  return resposta.situacao === 'aceito' ? concluirEntrada({ armazenamento, modo, salvar }) : resposta;
}

// Só depois de guardar o modo o convite sai: sem ele a pessoa estaria na Casa sem a ver.
export async function concluirEntrada({ armazenamento, modo, salvar }) {
  if (modo !== 'com_outra_pessoa') {
    try { await salvar('com_outra_pessoa'); } catch { return { situacao: 'falta_modo' }; }
  }
  esquecerConvite(armazenamento);
  return { situacao: 'entrou' };
}
