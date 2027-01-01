// A resposta que se perde: o que está salvo, o que falta corrigir e o que a janela diz.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acertoSemOMeu, contaJaEnviada, contaQueChegou, criarEnviados, textoDaContaRepetida, correcaoDoPreenchimento, mudancaChegou, mudancasDepoisDe, pedidoValeu, preenchimentoMeu,
  textoDaContaSalva, textoDaOutraEscolha, textoDoPago, textoDoPreenchido,
} from '../src/casa/respostaPerdida.js';

const limpo = t => t.replaceAll('\u00a0', ' ');
const A = 'pessoa-a', B = 'pessoa-b';

test('preenchido: 186 enviado, 196 digitado depois, corrige o mesmo lançamento', () => {
  const lancamento = { valor_centavos: 18600, pago_por: A, criado_por: A }, enviados = [{ valor: 18600, pago: A }];
  assert.equal(preenchimentoMeu({ enviados, lancamento, eu: A }), true);
  assert.equal(preenchimentoMeu({ enviados, lancamento: { ...lancamento, criado_por: B }, eu: A }), false);
  assert.equal(preenchimentoMeu({ enviados, lancamento: { ...lancamento, pago_por: B }, eu: A }), false);
  assert.equal(preenchimentoMeu({ enviados, lancamento: null, eu: A }), false);
  assert.deepEqual(correcaoDoPreenchimento({ lancamento, valor: 19600, pago: A }), { valor_centavos: 19600 });
  assert.deepEqual(correcaoDoPreenchimento({ lancamento, valor: 18600, pago: B }), { quem_paga: B });
  assert.equal(correcaoDoPreenchimento({ lancamento, valor: 18600, pago: A }), null);
  assert.equal(limpo(textoDoPreenchido({ lancamento, quem: 'você' })), 'Já está salvo R$ 186,00, pago por você. O que você mudou depois ainda não foi salvo.');
});

test('pagamento: o que já está no mês sai da conta, dos dois lados', () => {
  const mes = { pessoa_1: A, pessoa_2: B }, t = { id: 'x', de: A, para: B, valor_centavos: 20000 };
  assert.deepEqual(acertoSemOMeu({ enviados: [{ id: 'x' }], transferencias: [t], mes, falta: 26000, transferido: 20000 }), { pagamento: t, falta: 46000, transferido: 0 });
  const deB = { ...t, de: B, para: A };
  assert.deepEqual(acertoSemOMeu({ enviados: [{ id: 'x' }], transferencias: [deB], mes, falta: 0, transferido: -20000 }), { pagamento: deB, falta: -20000, transferido: 0 });
  assert.deepEqual(acertoSemOMeu({ enviados: [{ id: 'y' }], transferencias: [t], mes, falta: 26000, transferido: 20000 }), { pagamento: null, falta: 26000, transferido: 20000 });
  assert.match(limpo(textoDoPago(20000)), /^O pagamento de R\$ 200,00 já está registrado\./);
});

const INTERNET = { descricao: 'Internet', categoria: 'internet', dia: 5, quem_paga: A, primeira_competencia: '2027-04', valor_centavos: 10000, variavel: false };
const SOFA = { descricao: 'Sofá', categoria: 'moradia', dia: 5, quem_paga: A, primeira_competencia: '2027-04', total_centavos: 90000, parcelas: 3, parcela_inicial: 1 };

test('conta nova: só fecha se o formulário ainda é o que criou a conta', () => {
  const c = (dados, enviados = [INTERNET], conta = { id: 'c', ...enviados[0] }) => contaQueChegou({ enviados, conta, dados });
  assert.deepEqual(c({ ...INTERNET }), { igual: true, fixo: false });
  assert.deepEqual(c({ ...INTERNET, valor_centavos: 15000 }), { igual: false, fixo: false });
  assert.deepEqual(c({ ...INTERNET, variavel: true }), { igual: false, fixo: true });
  assert.deepEqual(c(SOFA), { igual: false, fixo: true });
  assert.deepEqual(c({ ...SOFA, total_centavos: 99900 }, [SOFA]), { igual: false, fixo: false });
  // Dois envios: vale o que está na conta, e não o último.
  const novo = { ...INTERNET, valor_centavos: 15000 };
  assert.equal(c(novo, [INTERNET, novo], INTERNET).igual, false);
  assert.equal(c(novo, [INTERNET, novo], novo).igual, true);
  assert.match(limpo(textoDaContaSalva({ conta: INTERNET, fixo: false })), /^Internet já está salva: R\$ 100,00, dia 5\. O que você mudou/);
  assert.match(limpo(textoDaContaSalva({ conta: SOFA, fixo: true })), /R\$ 900,00 em 3 vezes\. .*crie outra\.$/);
});

test('o que foi enviado fica guardado fora da janela, por casa e por pessoa', () => {
  const g = criarEnviados();
  g.guardar('casa a', { id: '1', dados: [INTERNET] });
  g.guardar('casa a', { id: '2', dados: [SOFA] });
  g.guardar('casa a', { id: '1', dados: [INTERNET, { ...INTERNET, valor_centavos: 15000 }] });
  assert.deepEqual(g.de('casa a').map(e => [e.id, e.dados.length]), [['2', 1], ['1', 2]]);
  assert.deepEqual(g.de('casa b'), []);
  g.tirar('casa a', '1');
  assert.deepEqual(g.de('casa a').map(e => e.id), ['2']);
});

test('criar de novo a conta que ficou sem resposta usa o mesmo id; outra conta, não', () => {
  const enviadas = [{ id: '1', dados: [INTERNET] }, { id: '2', dados: [SOFA] }], qual = dados => contaJaEnviada({ enviadas, dados })?.id ?? null;
  assert.equal(qual({ ...INTERNET }), '1');
  assert.equal(qual({ ...INTERNET, descricao: ' internet ', valor_centavos: 12000 }), '1');
  assert.equal(qual({ ...INTERNET, descricao: 'Wi-Fi' }), '1');
  assert.equal(qual({ ...INTERNET, descricao: 'Celular', valor_centavos: 5000 }), null);
  assert.equal(qual({ ...SOFA, parcelas: 4 }), '2');
  assert.equal(limpo(textoDaContaRepetida(INTERNET)), 'Internet já está salva: R$ 100,00, dia 5. É esta, e nenhuma outra foi criada.');
});

test('mudança sem resposta: voltar ao valor antigo também é uma mudança', () => {
  const antes = { categoria: 'internet', descricao: 'Internet', dia: 5, quemPaga: A, valor: 30000 };
  assert.deepEqual(mudancasDepoisDe({ antes, form: { ...antes }, enviado: { valor_centavos: 35000 } }), { valor_centavos: 30000 });
  assert.deepEqual(mudancasDepoisDe({ antes, form: { ...antes, dia: 9 }, enviado: null }), { dia: 9 });
  const conta = { ...INTERNET, valor_centavos: 35000 };
  assert.equal(mudancaChegou({ dados: { valor_centavos: 35000 }, vez: { conta } }), true);
  assert.equal(mudancaChegou({ dados: { valor_centavos: 36000 }, vez: { conta } }), false);
});

test('o mês mostra se o pedido sem resposta valeu', () => {
  const v = (acao, mes, resto) => pedidoValeu({ pedido: { acao, versao: 3, ...resto }, mes, transferencias: [{ id: 't' }], eu: A });
  assert.equal(v('casa_fechar', { versao: 4, estado: 'fechado', fechado_por: A }), true);
  assert.equal(v('casa_fechar', { versao: 4, estado: 'pago', fechado_por: A }), true);
  assert.equal(v('casa_fechar', { versao: 4, estado: 'fechado', fechado_por: B }), false);
  assert.equal(v('casa_fechar', { versao: 3, estado: 'aberto' }), false);
  assert.equal(v('casa_reabrir', { versao: 4, estado: 'aberto', reaberto_por: A }), true);
  assert.equal(v('casa_desfazer_pagamento', { versao: 3 }, { id: 't' }), false);
  assert.equal(v('casa_desfazer_pagamento', { versao: 4 }, { id: 'outro' }), true);
  assert.equal(textoDaOutraEscolha({ inicio: '2027-04-01', fim: '2027-04-30', escolha: 'sem_acerto' }), 'Abril já foi fechado, sem acerto. Para trocar, reabra o mês.');
});
