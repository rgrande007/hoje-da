// O que as telas de fechar o mês e das contas mostram além das regras de fechamentoCasa e contasCasa.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  visaoDoMes, oQueCadaUmPagou, paraOndeFoi, maioresEOutras, linhaParaEscolher, textosDoQueMudou, textoDeDesfazer, textoSemInternet,
  instanteDoDia, oQueMudou,
} from '../src/dados/regrasCasa.js';

const limpo = v => (v == null ? v : JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' ')));
const A = 'pessoa-a', B = 'pessoa-b';
const membro = (pessoa, posicao, nome, resto) => ({ pessoa, posicao, nome, entrou_em: '2027-01-01T12:00:00Z', saiu_em: null, ...resto });
const DUAS = [membro(A, 1, 'Pessoa A'), membro(B, 2, 'Bia')];
const abril = { id: 'abril', inicio: '2027-04-01', fim: '2027-04-30', meta_centavos: 600000, estado: 'aberto', pessoa_1: null, pessoa_2: null };
const fechado = { ...abril, estado: 'fechado', pessoa_1: A, pessoa_2: B, pago_1_centavos: 201000, pago_2_centavos: 385000, fechado_por: B, fechado_em: '2027-05-01T12:00:00Z', pagar_ate: '2027-05-10' };
const gasto = (valor, dia, pago_por, resto) => ({ id: `${dia}-${valor}`, mes_id: 'abril', valor_centavos: valor, categoria: 'mercado', descricao: '', data: instanteDoDia(dia), dia, pago_por, criado_por: pago_por, ocorrencia_id: null, ...resto });
const passou = (valor, resto) => ({ id: `t-${valor}`, mes_id: 'abril', de: A, para: B, valor_centavos: valor, marcado_por: A, em: '2027-05-05T12:00:00Z', ...resto });
const visao = (mes, resto) => visaoDoMes({ mes, membros: DUAS, eu: A, hoje: '2027-05-01', ocorrencias: [], lancamentos: [], transferencias: [], ...resto });

test('o mês aberto soma os lançamentos; o fechado usa o que foi guardado', () => {
  const lancamentos = [gasto(201000, '2027-04-10', A), gasto(385000, '2027-04-11', B)];
  const v = visao(abril, { lancamentos });
  assert.deepEqual([v.eu, v.outra, v.outro, v.pago1, v.pago2, v.total, v.acerto.falta], [1, B, 'Bia', 201000, 385000, 586000, 92000]);
  assert.equal(visao(abril, { lancamentos, eu: B }).eu, 2);
  assert.equal(visao(abril, { lancamentos, eu: B }).outro, 'Pessoa');
  // Um mês antigo, cujos lançamentos ainda não foram lidos, já mostra o valor certo.
  const f = visao(fechado, { transferencias: [passou(50000), passou(100, { mes_id: 'maio' })] });
  assert.deepEqual([f.total, f.acerto.transferido, f.acerto.falta], [586000, 50000, 42000]);
});

test('com uma pessoa só não há a outra; com quem saiu, a conta não é feita', () => {
  const so = visaoDoMes({ mes: abril, membros: [DUAS[0]], eu: A, hoje: '2027-05-01', ocorrencias: [], lancamentos: [gasto(100, '2027-04-02', A)], transferencias: [] });
  assert.deepEqual([so.outra, so.outro, so.total], [null, null, 100]);
  assert.equal(visao(abril, { lancamentos: [gasto(100, '2027-04-02', 'quem-saiu')] }), null);
});

test('o que cada um pagou: as contas pelo nome, as compras somadas, e a soma é a da pessoa', () => {
  const ocorrencias = [
    { id: 'o1', mes_id: 'abril', conta_id: 'c1', descricao: 'Aluguel', categoria: 'aluguel', dia: '2027-04-05', parcela: null },
    { id: 'o2', mes_id: 'abril', conta_id: 'c2', descricao: 'Geladeira', categoria: 'outros', dia: '2027-04-08', parcela: 3 },
  ];
  const contas = [{ id: 'c1' }, { id: 'c2', parcelas: 10 }];
  const lancamentos = [gasto(20000, '2027-04-08', B, { ocorrencia_id: 'o2', categoria: 'outros' }), gasto(180000, '2027-04-05', B, { ocorrencia_id: 'o1', categoria: 'aluguel' }),
    gasto(1000, '2027-04-03', B), gasto(2050, '2027-04-09', B), gasto(700, '2027-04-09', A)];
  const r = oQueCadaUmPagou({ mes: { ...abril, pessoa_1: A, pessoa_2: B }, ocorrencias, lancamentos, contas });
  assert.deepEqual(r.map(p => [p.pessoa, p.posicao, p.total]), [[A, 1, 700], [B, 2, 203050]]);
  assert.deepEqual(r[1].linhas.map(l => [l.rotulo, l.categoria, l.valor]),
    [['Aluguel', 'aluguel', 180000], ['Geladeira, 3 de 10', 'outros', 20000], ['Compras do dia a dia', null, 3050]]);
  assert.deepEqual(r[0].linhas.map(l => l.rotulo), ['Compras do dia a dia']);
  for (const p of r) assert.equal(p.linhas.reduce((s, l) => s + l.valor, 0), p.total);
});

test('para onde foi: grupos e categorias somam o total, da maior para a menor', () => {
  const lancamentos = [gasto(300, '2027-04-01', A), gasto(500, '2027-04-01', A, { categoria: 'lazer' }), gasto(400, '2027-04-02', B), gasto(9, '2027-04-02', B, { categoria: 'outros' })];
  const grupoDe = id => ({ mercado: 'essencial', lazer: 'desejos' }[id] ?? null);
  const r = paraOndeFoi(lancamentos, grupoDe);
  assert.deepEqual(r, { total: 1209, categorias: [{ id: 'mercado', valor: 700 }, { id: 'lazer', valor: 500 }, { id: 'outros', valor: 9 }],
    grupos: { essencial: 700, desejos: 500, outros: 9 } });
  assert.deepEqual(maioresEOutras(r.categorias, 2), [{ id: 'mercado', valor: 700 }, { id: null, valor: 509 }]);
  assert.deepEqual(maioresEOutras(r.categorias, 3), r.categorias);
  assert.deepEqual(maioresEOutras([], 4), []);
});

test('escolher o mês: uma linha para cada estado', () => {
  const linha = (mes, resto, hoje = '2027-05-03') => limpo(linhaParaEscolher({ mes, hoje, visao: visao(mes, { hoje, ...resto }) }));
  const maio = { ...abril, id: 'maio', inicio: '2027-05-01', fim: '2027-05-31' };
  assert.equal(linha(maio), 'Dia 3 de 31');
  assert.equal(linha(abril), 'Terminou em 30 de abril');
  assert.equal(linha({ ...abril, reaberto_em: '2027-05-02T12:00:00Z', reaberto_por: B }), 'Reaberto por Bia em 2 de maio');
  assert.equal(linha(fechado), 'Você passa R$ 920,00 até 10 de maio');
  assert.equal(linha(fechado, { transferencias: [passou(50000)] }), 'Ainda falta você passar R$ 420,00 até 10 de maio');
  assert.equal(linha(fechado, { eu: B }), 'Pessoa passa R$ 920,00 até 10 de maio');
  assert.equal(linha(fechado, {}, '2027-05-11'), 'Você passa R$ 920,00. O dia 10 já passou');
  assert.equal(linha({ ...fechado, estado: 'pago' }, { transferencias: [passou(92000)] }), 'R$ 5.860,00 no total');
  assert.equal(linha({ ...fechado, estado: 'pago', escolha: 'sem_acerto' }), 'R$ 5.860,00 no total');
});

test('o que mudou: quem lançou, e o sinal do gasto', () => {
  const mes = { ...abril, pessoa_1: A, pessoa_2: B, mudou_desde: '2027-05-02T12:00:00Z', antes_1_centavos: 700, antes_2_centavos: 0 };
  const cedo = { criado_em: '2027-04-10T12:00:00Z', alterado_em: null };
  const tarde = { criado_em: '2027-05-03T12:00:00Z', alterado_em: null };
  const textos = lancamentos => limpo(textosDoQueMudou({ mudou: oQueMudou({ mes, lancamentos }), membros: DUAS, eu: A, rotuloDe: () => 'Mercado' }));
  assert.deepEqual(textos([gasto(700, '2027-04-10', A, cedo), gasto(10000, '2027-04-28', B, tarde)]).linhas,
    [{ id: '2027-04-28-10000', categoria: 'mercado', titulo: 'Mercado, 28 de abril', pessoa: B, nome: 'Bia', complemento: 'entrou depois', valor: -10000 }]);
  assert.deepEqual(textos([gasto(900, '2027-04-10', A, { ...cedo, descricao: 'Feira', alterado_em: '2027-05-03T12:00:00Z' })]).linhas.map(l => [l.titulo, l.nome, l.complemento]),
    [['Feira, 10 de abril', 'Você', 'mudou depois']]);
  assert.deepEqual(textos([]), { linhas: [], nota: 'Um gasto saiu do mês. O total era R$ 7,00.' });
  assert.equal(textos([gasto(700, '2027-04-10', A, cedo)]), null); // reaberto, e nada mudou ainda
  assert.equal(textosDoQueMudou({ mudou: null, membros: DUAS, eu: A, rotuloDe: () => '' }), null);
});

test('desfazer um pagamento diz o que acontece com o mês, nos dois lados', () => {
  const de = (mes, falta, valor, eu, outro) => limpo(textoDeDesfazer({ mes, falta, transferencia: passou(valor), eu, outro }));
  assert.equal(de({ ...fechado, estado: 'pago' }, 0, 92000, 1, 'Bia'), 'Abril volta para “A pagar”, com R$ 920,00. Os lançamentos ficam como estão.');
  assert.match(de(fechado, 42000, 50000, 1, 'Bia'), /^Abril continua “A pagar”\. Sem ele, você passa R\$ 920,00 para Bia\./);
  assert.match(de(fechado, 42000, 50000, 2, 'Pessoa A'), /Sem ele, Pessoa A passa R\$ 920,00 para você\./);
});

test('sem internet, cada botão desligado diz o motivo', () => {
  assert.equal(textoSemInternet('casa_fechar'), 'Sem internet. Fechar o mês espera a conexão.');
  for (const acao of ['casa_fechar', 'casa_pagar', 'casa_reabrir', 'casa_desfazer_pagamento', 'casa_preencher', 'casa_conta_criar', 'casa_conta_mudar', 'casa_conta_encerrar']) {
    assert.match(textoSemInternet(acao), /^Sem internet\. .+ espera a conexão\.$/, acao);
  }
});

// ── As telas ────────────────────────────────────────────────────────────────
const TELAS = ['pecas.jsx', 'FechamentoDoMes.jsx', 'Contas.jsx', 'HistoricoEAnalise.jsx', 'PlanejarACasa.jsx'].filter(n => fs.existsSync(new URL(`../src/casa/${n}`, import.meta.url)))
  .map(nome => [nome, fs.readFileSync(new URL(`../src/casa/${nome}`, import.meta.url), 'utf8')]);

test('telas do mês: tamanhos, espaços e cores só da escala, e os termos da casa', () => {
  assert.ok(TELAS.length >= 2);
  for (const [nome, codigo] of TELAS) {
    const texto = codigo.replace(/\/\/.*$/gm, '');
    assert.deepEqual([...texto.matchAll(/fontSize:\s*\d+|borderRadius:\s*\d+|boxShadow:\s*'(?!0 0 0 |none|inset 0 0 0 )[^']*'/g)].map(m => m[0]), [], nome);
    for (const m of texto.matchAll(/\b(?:padding|margin|gap)\w*:\s*(-?\d+\b|'[^']*'|`[^`]*`)/g)) {
      const px = /^-?\d/.test(m[1]) ? [Math.abs(Number(m[1]))] : [...m[1].matchAll(/(\d+)px/g)].map(x => Number(x[1]));
      assert.ok(px.every(n => n < 4 || n % 4 === 0), `${nome}: ${m[0]}`);
    }
    assert.deepEqual([...texto.matchAll(/#[0-9A-Fa-f]{6}\b|rgba?\([^)]*/g)].map(m => m[0]).filter(c => !/^#FFFFFF$|^rgba\(255,255,255/.test(c)), [], nome);
    assert.doesNotMatch(texto, /→|'uppercase'|transaç|backup|online|orçamento|\bfolga\b/i, nome);
  }
});

test('telas do mês: nenhuma conta de dinheiro no componente além de passar centavos para reais', () => {
  for (const [nome, codigo] of TELAS) assert.doesNotMatch(codigo, /calcularAcerto|Math\.(trunc|floor)\([^)]*centavos[^)]*\/ 2/, nome);
});

test('pagar: sem resposta, o mesmo valor vai de novo com o mesmo id', () => {
  const [, codigo] = TELAS.find(([n]) => n === 'FechamentoDoMes.jsx');
  assert.match(codigo, /const pedido = enviados\.find\(e => e\.valor === valor && !usadosRef\.current\.has\(e\.id\)\) \?\? \{ id: novoId\(\)/);
});

test('pergunta que apaga: ficar é o botão cheio, com o foco; apagar é de contorno, em vermelho', () => {
  for (const [arquivo, ficar, apagar] of [['HistoricoEAnalise.jsx', "{agora ? 'Cancelar' : 'Fechar'}", 'Excluir'], ['FechamentoDoMes.jsx', 'Deixar como está', 'Desfazer o pagamento'], ['Contas.jsx', 'Voltar', 'Não teve este mês']]) {
    const codigo = fs.readFileSync(new URL(`../src/casa/${arquivo}`, import.meta.url), 'utf8');
    const botao = nome => { const fim = codigo.indexOf(`>${nome}</Botao>`); assert.ok(fim > 0, nome); return codigo.slice(codigo.lastIndexOf('<Botao', fim), fim); };
    assert.match(botao(ficar), /data-foco-inicial/, ficar);
    assert.doesNotMatch(botao(ficar), /tipo=/, ficar);
    assert.match(botao(apagar), /tipo="secundario".*VERMELHO/, apagar);
  }
});

test('Histórico: o texto todo do lançamento à vista, e o foco não se perde se a linha sumir com a pergunta aberta', () => {
  const [, codigo] = TELAS.find(([n]) => n === 'HistoricoEAnalise.jsx');
  assert.doesNotMatch(codigo, /\.\.\.UMA_LINHA[^>]*>\{(nome|nomeDe\(l\))\}/);
  assert.match(codigo, /const semExcluir = id => \{ abrir\(null\);.*semFoco\(\).*focarNaLista\(id\)/);
  assert.match(codigo, /<JanelaExcluir [^\n]*onFechar=\{\(\) => semExcluir\(janela\.id\)\}/);
});
