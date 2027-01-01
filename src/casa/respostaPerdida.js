// O que foi enviado pode ter chegado ao banco sem a resposta voltar, e a pessoa pode ter mexido no formulário depois do toque.
// A janela só fecha sozinha se o formulário ainda for o que foi enviado. Senão, continua aberta, diz o que já está salvo, e o
// próximo toque corrige aquele registro: nunca cria um segundo. Funções puras.
import { mudancasDaConta, nomeDoMes, reais, textoDaResposta, valoresDaConta } from '../dados/regrasCasa.js';

// Um pedido que ficou assim pode ter chegado.
export const SEM_RESPOSTA = ['sem_rede', 'erro'];
export const SEM_CONFIRMAR = textoDaResposta(null, { situacao: 'erro' });

// O que foi enviado e pode ter chegado, fora das janelas: fechar e abrir de novo não perde o id, e o banco não registra duas vezes o
// mesmo id. `chave`: a casa (ou o mês) e quem enviou. Fica só na memória: ao abrir o app, a leitura já mostra o que existe.
export function criarEnviados() {
  const listas = new Map();
  const de = chave => listas.get(chave) ?? [];
  return {
    de,
    guardar: (chave, envio) => { listas.set(chave, [...de(chave).filter(e => e.id !== envio.id), envio]); },
    tirar: (chave, id) => { listas.set(chave, de(chave).filter(e => e.id !== id)); },
  };
}
export const contasEnviadas = criarEnviados(), pagamentosEnviados = criarEnviados();

// A conta que a pessoa está criando é uma que ela já mandou? O mesmo nome, ou tudo o mais igual: uma conta com outro nome é outra.
export function contaJaEnviada({ enviadas, dados }) {
  const nome = d => String(d.descricao).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const semNome = d => JSON.stringify(Object.entries(d).filter(([k]) => k !== 'descricao').sort());
  return enviadas.find(e => e.dados.some(d => nome(d) === nome(dados) || semNome(d) === semNome(dados))) ?? null;
}

// `enviados`: [{ valor, pago }]. O preenchimento de outra pessoa, ou de outro aparelho, não é um deles.
export const preenchimentoMeu = ({ enviados, lancamento, eu }) =>
  Boolean(lancamento) && lancamento.criado_por === eu && enviados.some(e => e.valor === lancamento.valor_centavos && e.pago === lancamento.pago_por);

// O que falta mandar, em `casa_conta_mudar`, para o lançamento ficar como o formulário. `null`: já está assim.
export function correcaoDoPreenchimento({ lancamento, valor, pago }) {
  const dados = { ...(valor !== lancamento.valor_centavos && { valor_centavos: valor }), ...(pago !== lancamento.pago_por && { quem_paga: pago }) };
  return Object.keys(dados).length ? dados : null;
}

// O pagamento enviado que já está no mês, e o acerto como era sem ele: é sobre esse que o valor digitado vale.
export function acertoSemOMeu({ enviados, transferencias, mes, falta, transferido }) {
  const pagamento = transferencias.find(t => enviados.some(e => e.id === t.id)) ?? null;
  const dele = !pagamento ? 0 : pagamento.de === mes.pessoa_1 ? pagamento.valor_centavos : -pagamento.valor_centavos;
  return { pagamento, falta: falta + dele, transferido: transferido - dele };
}

// `enviados`: os `dados` de cada `casa_conta_criar` com o mesmo id; um só criou a conta. `fixo`: mudou algo que não se corrige
// depois de salva. O total de uma compra parcelada se corrige.
export function contaQueChegou({ enviados, conta, dados }) {
  const criou = enviados.find(e => Object.entries(e).every(([k, v]) => (conta[k] ?? null) === v)) ?? enviados[0];
  const difere = k => (criou[k] ?? null) !== (dados[k] ?? null);
  return { igual: ![...new Set([...Object.keys(criou), ...Object.keys(dados)])].some(difere), fixo: ['variavel', 'parcelas', 'parcela_inicial', 'primeira_competencia'].some(difere) };
}

// A mudança enviada (`dados` de `casa_conta_mudar`) já está na conta?
export function mudancaChegou({ dados, vez }) {
  const { categoria, descricao, dia, quemPaga, valor } = valoresDaConta(vez);
  const agora = { categoria, descricao, dia, quem_paga: quemPaga, valor_centavos: valor, total_centavos: vez.conta.total_centavos };
  return Object.entries(dados).every(([k, v]) => agora[k] === v);
}

// O que mandar quando a mudança anterior ficou sem resposta: o que mudou desde `antes`, e também tudo o que já tinha ido, com o
// valor de agora. Sem isso, voltar ao valor antigo pareceria "nada mudou", e o banco ficaria com o outro.
export function mudancasDepoisDe({ antes, form, enviado }) {
  const { dados } = mudancasDaConta(antes, form);
  const deAgora = { categoria: form.categoria, descricao: form.descricao.trim(), dia: form.dia, quem_paga: form.quemPaga, valor_centavos: form.valor };
  return { ...Object.fromEntries(Object.keys(enviado ?? {}).filter(k => k in deAgora).map(k => [k, deAgora[k]])), ...dados };
}

const FALTA_O_RESTO = 'O que você mudou depois ainda não foi salvo.';
export const textoDoPreenchido = ({ lancamento, quem }) => `Já está salvo ${reais(lancamento.valor_centavos)}, pago por ${quem}. ${FALTA_O_RESTO}`;
export const textoDoPago = valor => `O pagamento de ${reais(valor)} já está registrado. Outro valor corrige esse pagamento.`;
export const textoDoPagamentoQueChegou = valor => `O pagamento de ${reais(valor)} já está registrado.`;
export const textoDoRefeito = valor => `O pagamento de ${reais(valor)} foi desfeito. O novo ainda não foi registrado.`;
export const NAO_TEVE_SALVO = 'Já está salvo que não teve este mês. Confirmar um valor põe a conta de volta.';
export const MUDANCA_SALVA = `A mudança que você mandou antes já está salva. ${FALTA_O_RESTO}`;
export const textoDaContaQueChegou = conta =>
  `${conta.descricao} já está salva: ${conta.parcelas ? `${reais(conta.total_centavos)} em ${conta.parcelas} vezes` : `${reais(conta.valor_centavos)}, dia ${conta.dia}`}.`;
export const textoDaContaRepetida = conta => `${textoDaContaQueChegou(conta)} É esta, e nenhuma outra foi criada.`;
export function textoDaContaSalva({ conta, fixo }) {
  return `${textoDaContaQueChegou(conta)} ${fixo ? 'O tipo, o mês em que começa e o número de parcelas não mudam mais. Para trocar, encerre esta conta e crie outra.' : FALTA_O_RESTO}`;
}

// `pedido`: { acao, versao, id }, o que ficou sem resposta no mês. Verdadeiro quando o mês mostra que ele valeu.
export function pedidoValeu({ pedido, mes, transferencias, eu }) {
  if (pedido.acao === 'casa_desfazer_pagamento') return !transferencias.some(t => t.id === pedido.id);
  if (!(mes.versao > pedido.versao)) return false;
  return pedido.acao === 'casa_fechar' ? mes.estado !== 'aberto' && mes.fechado_por === eu : mes.estado === 'aberto' && mes.reaberto_por === eu;
}
export const textoDaOutraEscolha = mes => `${nomeDoMes(mes)} já foi fechado${mes.escolha === 'sem_acerto' ? ', sem acerto' : ', dividido ao meio'}. Para trocar, reabra o mês.`;
