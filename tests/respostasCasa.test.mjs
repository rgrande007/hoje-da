// Cada resposta do banco vira a frase que a tela mostra. A lista das respostas sai das migrações: uma nova sem texto falha aqui.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  textoDaResposta, avisoDaFila, avisoParaResolver, avisoDoRecusado, avisoDoMesFechado, avisoDeQuemFechou, textoDosQueJaEstao, instanteDoDia,
} from '../src/dados/regrasCasa.js';

const limpo = v => (v == null ? v : JSON.parse(JSON.stringify(v).replaceAll('\u00a0', ' ')));
const A = 'pessoa-a', B = 'pessoa-b';
const membros = [{ pessoa: A, posicao: 1, nome: 'Ana Teste', saiu_em: null }, { pessoa: B, posicao: 2, nome: 'Beto Teste', saiu_em: null }];
const abril = { id: 'abril', inicio: '2027-04-01', fim: '2027-04-30', estado: 'aberto', pessoa_1: A, pessoa_2: B };
const contexto = { eu: A, membros, mes: abril };
const r = (acao, situacao, resto, c) => limpo(textoDaResposta(acao, { situacao, ...resto }, { ...contexto, ...c }));

// A última versão de cada função pública da Casa, e as situações que ela pode responder.
function respostasDoBanco() {
  const pasta = new URL('../supabase/migrations/', import.meta.url);
  const sql = readdirSync(pasta).filter(f => f.endsWith('.sql')).sort().map(f => readFileSync(new URL(f, pasta), 'utf8')).join('\n');
  const funcoes = {};
  for (const corpo of sql.split(/^create (?:or replace )?function /m).slice(1)) {
    const nome = corpo.match(/^[\w.]+/)[0];
    const achadas = new Set();
    for (const [, valor] of corpo.matchAll(/jsonb_build_object\('situacao', (case[\s\S]*?end\b|'\w+')/g)) {
      const literais = valor.startsWith('case') ? [...valor.matchAll(/(?:then|else) '(\w+)'/g)].map(m => m[1]) : [valor.slice(1, -1)];
      for (const l of literais) achadas.add(l);
    }
    if (achadas.size && nome.startsWith('casa_')) funcoes[nome] = [...achadas];
  }
  return funcoes;
}
const DO_BANCO = respostasDoBanco();
// O que cada resposta traz além da situação.
const EXTRAS = { contas: ['Luz'], itens: 3, nome: 'Beto Teste', codigo: 'x', vence_em: '2027-04-08T12:00:00Z', falta: 0, estado: 'fechado', ficaram: [], de_fora: [], em_mes_aberto: true,
  lancamento: { valor_centavos: 18600, criado_por: B }, atual: { alterado_por: B, valor_centavos: 500 } };

test('a leitura das migrações acha as funções e as respostas', () => {
  assert.ok(Object.keys(DO_BANCO).length >= 20, Object.keys(DO_BANCO).join());
  assert.ok(DO_BANCO.casa_fechar.includes('falta_preencher') && DO_BANCO.casa_fechar.includes('quites'));
  assert.ok(DO_BANCO.casa_conta_mudar.includes('nao_cabe'));
});

test('toda resposta do banco tem uma frase própria, curta e com ponto', () => {
  const desconhecida = r('casa_fechar', 'nunca_vista').texto;
  for (const [acao, situacoes] of Object.entries(DO_BANCO)) {
    for (const s of situacoes) {
      if (acao === 'casa_mover_para_casa' && s === 'mudou') continue; // a pergunta é de lancar.js, com o que mudou (casa-aparelhos.test.mjs)
      if (s === 'pronta' || (acao === 'casa_me_atualizar' && s === 'salvo')) { assert.equal(r(acao, s).texto, null); continue; }
      const t = r(acao, s, EXTRAS);
      const nome = `${acao}: ${s} → ${t.texto}`;
      assert.ok(t.texto && t.texto !== desconhecida, nome);
      assert.match(t.texto, /[.?]$/, nome);
      assert.ok(t.texto.length <= 130, nome);
      assert.doesNotMatch(t.texto, /undefined|null|NaN|\ba (Ana|Beto)\b|\bo (Ana|Beto)\b|transaç|movimento|orçamento|backup|→|_/, nome);
      assert.ok(['ok', 'aviso', 'erro'].includes(t.tom), nome);
      // Quando deu certo não há o que guardar nem o que baixar de novo.
      if (t.tom === 'ok') assert.deepEqual([t.manter, t.recarregar], [false, false], nome);
    }
  }
});

test('o que o app não conhece tem um texto seguro, que guarda o que foi digitado', () => {
  for (const resposta of [null, undefined, {}, { situacao: 'nova' }, { situacao: 'constructor' }, { situacao: 'erro' }, { situacao: 'erro', erro: { code: 'XX000' } }]) {
    const t = textoDaResposta('casa_editar', resposta, contexto);
    assert.deepEqual([t.tom, t.manter], ['erro', true]);
    assert.equal(t.texto, 'Não deu para confirmar. O que você digitou continua aqui.');
  }
  assert.equal(textoDaResposta('casa_inventada', { situacao: 'x' }, contexto).manter, true);
  // Sem contexto nenhum, também não quebra.
  for (const [acao, situacoes] of Object.entries(DO_BANCO)) for (const s of situacoes) assert.doesNotThrow(() => textoDaResposta(acao, { situacao: s }), `${acao}: ${s}`);
});

test('sem internet: não se sabe se o pedido chegou, e o texto não promete que nada mudou', () => {
  assert.deepEqual(r('casa_editar', 'sem_rede'), { tom: 'erro', texto: 'Sem internet agora. O que você digitou continua aqui.', detalhes: [], manter: true, recarregar: false });
  assert.equal(r('casa_fechar', 'sem_rede').texto, 'Sem internet agora. Tente de novo quando ela voltar.');
});

test('os erros do banco por código', () => {
  const e = code => r('casa_editar', 'erro', { erro: { code } }).texto;
  assert.equal(e('42501'), 'Esta conta não tem acesso a esta Casa.');
  assert.equal(e('23505'), 'Este gasto já está na Casa.');
  assert.equal(e('23514'), 'Algum dado não foi aceito. Confira o valor e a data.');
  assert.equal(e('22023'), e('23514'));
  assert.equal(e('PGRST202'), 'A Casa ainda não está disponível. Tente mais tarde.');
});

test('alguém mudou antes: quem, para quanto, e a pergunta da ação', () => {
  const atual = { valor_centavos: 5000, alterado_por: B };
  assert.equal(r('casa_editar', 'mudou', { atual }).texto, 'Beto mudou este lançamento para R$ 50,00. Salvar o seu assim mesmo?');
  assert.equal(r('casa_apagar', 'mudou', { atual }).texto, 'Beto mudou este lançamento para R$ 50,00. Apagar assim mesmo?');
  assert.equal(r('casa_mover_para_meu', 'mudou', { atual }).texto, 'Beto mudou este lançamento para R$ 50,00. Mudar para Meu assim mesmo?');
  assert.equal(r('casa_editar', 'mudou', { atual: { ...atual, alterado_por: A } }).texto, 'Você mudou este lançamento em outro aparelho para R$ 50,00. Salvar o seu assim mesmo?');
  assert.equal(r('casa_editar', 'mudou', { atual: { valor_centavos: 5000 } }).texto, 'Este lançamento mudou para R$ 50,00. Salvar o seu assim mesmo?');
  assert.equal(r('casa_editar', 'mudou', {}).texto, 'Este lançamento mudou. Salvar o seu assim mesmo?');
  assert.deepEqual([r('casa_fechar', 'mudou').texto, r('casa_fechar', 'mudou').recarregar], ['Abril mudou agora há pouco. Confira os valores e toque de novo.', true]);
});

test('fechar: o que falta, com nome', () => {
  assert.equal(r('casa_fechar', 'falta_preencher', { contas: ['Água', 'Luz'] }).texto, 'Falta preencher: Água e Luz.');
  assert.equal(r('casa_fechar', 'falta_preencher', { contas: ['Luz'] }).recarregar, true);
  assert.equal(r('casa_fechar', 'quites').texto, 'Abril fechado. Vocês estão quites.');
  assert.equal(r('casa_fechar', 'fechado', { falta: 92000 }).texto, 'Abril fechado. Você passa R$ 920,00 para Beto.');
  assert.equal(r('casa_fechar', 'fechado', { falta: 92000 }, { eu: B }).texto, 'Abril fechado. Ana passa R$ 920,00 para você.');
  assert.equal(r('casa_fechar', 'cedo').texto, 'Dá para fechar a partir de 1º de maio.');
});

test('pagar uma parte, ou a mais: sempre quem passa para quem', () => {
  const p = (antes, falta, eu = A) => r('casa_pagar', 'registrado', { falta }, { eu, faltaAntes: antes }).texto;
  assert.equal(p(92000, 42000), 'Registrado. Ainda falta você passar R$ 420,00 para Beto.');
  assert.equal(p(92000, 42000, B), 'Registrado. Ainda falta Ana passar R$ 420,00 para você.');
  assert.equal(p(-200, -100), 'Registrado. Ainda falta Beto passar R$ 1,00 para você.');
  // Passou do que faltava: o banco devolve `falta` com o sinal trocado, e agora é a outra pessoa quem passa.
  assert.equal(p(5000, -18), 'Registrado. Agora Beto passa R$ 0,18 para você.');
  assert.equal(p(5000, -18, B), 'Registrado. Agora você passa R$ 0,18 para Ana.');
  assert.equal(p(-1, 1), 'Registrado. Agora você passa R$ 0,01 para Beto.');
  // Sem o valor de antes, ainda se sabe quem passa. Sem o mês, nem isso.
  assert.equal(p(undefined, -18), 'Registrado. Agora Beto passa R$ 0,18 para você.');
  assert.equal(r('casa_pagar', 'registrado', { falta: -18 }, { mes: null }).texto, 'Pagamento registrado.');
});

test('preencher uma conta que a outra pessoa já preencheu', () => {
  const lancamento = { valor_centavos: 18600, criado_por: B };
  const t = r('casa_preencher', 'ja_preenchida', { lancamento });
  assert.deepEqual([t.tom, t.texto, t.manter], ['aviso', 'Beto já preencheu: R$ 186,00.', true]);
  assert.equal(r('casa_preencher', 'ja_preenchida', { lancamento: { ...lancamento, criado_por: A } }).texto, 'Você já preencheu: R$ 186,00.');
  assert.equal(r('casa_preencher', 'ja_preenchida', { lancamento: { valor_centavos: 18600 } }).texto, 'Esta conta já foi preenchida: R$ 186,00.');
});

test('não cabe e dados inválidos: nada mudou, e o digitado fica', () => {
  const n = r('casa_conta_mudar', 'nao_cabe');
  assert.deepEqual([n.texto, n.manter], ['Esse valor não cabe nas parcelas que faltam. Nada mudou.', true]);
  assert.equal(r('casa_conta_criar', 'dados_invalidos').manter, true);
});

test('criar uma conta: as parcelas de fora, e a que ainda não entra em nenhum mês', () => {
  const fora = (...parcelas) => parcelas.map(p => ({ competencia: `2027-0${p}`, parcela: p, valor_centavos: 20000 }));
  const c = resto => r('casa_conta_criar', 'criada', { em_mes_aberto: true, de_fora: [], ...resto });
  assert.deepEqual([c().texto, c().detalhes, c().tom], ['Conta salva.', [], 'ok']);
  assert.deepEqual(c({ de_fora: fora(1) }).detalhes, ['A 1ª parcela é de antes da Casa ou de um mês já fechado: fica com quem pagou.']);
  assert.deepEqual(c({ de_fora: fora(1, 2) }).detalhes, ['A 1ª e a 2ª parcelas são de antes da Casa ou de um mês já fechado: ficam com quem pagou.']);
  assert.deepEqual(c({ de_fora: fora(1, 2, 3, 4) }).detalhes, ['4 parcelas são de antes da Casa ou de um mês já fechado: ficam com quem pagou.']);
  assert.deepEqual(c({ em_mes_aberto: false }).detalhes, ['Ela não entra em nenhum mês aberto agora.']);
  assert.deepEqual(r('casa_conta_criar', 'ja_existe', { em_mes_aberto: true, de_fora: null }).detalhes, []);
});

// O mês de cada vez da conta, como a tela o tem: pela ocorrência, nunca pelo calendário.
const mesesDe = lista => ({ contaId: 'luz', meses: lista.map(([, inicio, fim]) => ({ id: inicio, inicio, fim })),
  ocorrencias: lista.flatMap(([competencia, inicio]) => [{ conta_id: 'outra', competencia, mes_id: 'x' }, { conta_id: 'luz', competencia, mes_id: inicio }]) });
const CALENDARIO = mesesDe([['2027-04', '2027-04-01', '2027-04-30'], ['2027-05', '2027-05-01', '2027-05-31'], ['2027-06', '2027-06-01', '2027-06-30'], ['2027-12', '2027-12-01', '2027-12-31']]);
const DIA_20 = mesesDe([['2027-03', '2027-03-20', '2027-04-19'], ['2027-04', '2027-04-20', '2027-05-19']]);

test('o que ficou ao mudar "este e os próximos"', () => {
  const m = (ficaram, c = CALENDARIO) => r('casa_conta_mudar', 'salvo', { ficaram }, c);
  const f = (competencia, campos, fechado) => ({ competencia, descricao: 'Luz', campos, ...(fechado ? { fechado } : {}) });
  assert.deepEqual(m([]).detalhes, []);
  // O dia nunca muda no mês já criado: não é uma falha.
  assert.deepEqual(m([f('2027-04', ['dia'])]).detalhes, ['O dia novo vale a partir de maio.']);
  assert.deepEqual(m([f('2027-04', ['dia']), f('2027-05', ['dia'])]).detalhes, ['O dia novo vale a partir de junho.']);
  assert.deepEqual(m([f('2027-12', ['dia'])]).detalhes, ['O dia novo vale a partir de janeiro.']);
  assert.deepEqual(m([f('2027-05', ['valor_centavos'])]).detalhes, ['Em maio, fica como estava: o valor.']);
  assert.deepEqual(m([f('2027-05', ['categoria', 'dia', 'quem_paga'])]).detalhes, ['O dia novo vale a partir de junho.', 'Em maio, ficam como estavam: a categoria e quem paga.']);
  assert.deepEqual(m([f('2027-04', ['valor_centavos'], true), f('2027-05', ['valor_centavos'], true)]).detalhes, ['Meses já fechados não mudam.']);
  // Um campo que o app ainda não conhece não vira código na tela.
  assert.deepEqual(m([f('2027-05', ['campo_novo'])]).detalhes, ['Em maio, algo fica como estava.']);
  // O mês que começa em 20 de março é "abril", e a conta de 25 de março é dele.
  assert.deepEqual(m([f('2027-03', ['valor_centavos', 'dia'])], DIA_20).detalhes, ['O dia novo vale a partir de maio.', 'Em abril, fica como estava: o valor.']);
  // Fora do que a tela já baixou, nenhum mês é inventado.
  assert.deepEqual(m([f('2027-05', ['valor_centavos', 'dia'])], {}).detalhes, ['O dia novo vale a partir do próximo mês.', 'Em um dos meses abertos, fica como estava: o valor.']);
});

test('encerrar uma conta: o que continua na lista', () => {
  const e = (ficaram, c) => r('casa_conta_encerrar', 'salvo', { ficaram }, { ...CALENDARIO, ...c });
  assert.deepEqual([e([]).texto, e([]).detalhes], ['Conta encerrada.', []]);
  assert.deepEqual(e([{ competencia: '2027-05', descricao: 'Luz', campos: ['valor_centavos'] }]).detalhes, ['Ela continua em maio.']);
  assert.deepEqual(e([{ competencia: '2027-05', campos: [] }, { competencia: '2027-06', campos: [] }]).detalhes, ['Ela continua em maio e junho.']);
  assert.deepEqual(e([{ competencia: '2027-04', campos: [], fechado: true }]).detalhes, ['Meses já fechados não mudam.']);
  assert.deepEqual(e([{ competencia: '2027-03', campos: [] }, { competencia: '2027-04', campos: [] }], DIA_20).detalhes, ['Ela continua em abril e maio.']);
  assert.deepEqual(e([{ competencia: '2027-05', campos: [] }, { competencia: '2027-06', campos: [] }], { ocorrencias: [] }).detalhes, ['Ela continua em um dos meses abertos.']);
  // Num mês comprido, de transição, cabem duas vezes da mesma conta.
  const longo = { contaId: 'luz', meses: [{ id: 'm', inicio: '2027-05-01', fim: '2027-06-09' }], ocorrencias: ['2027-05', '2027-06'].map(competencia => ({ conta_id: 'luz', competencia, mes_id: 'm' })) };
  assert.deepEqual(e([{ competencia: '2027-05', campos: [] }, { competencia: '2027-06', campos: [] }], longo).detalhes, ['Ela continua em maio.']);
  assert.equal(e([], { soEste: true }).texto, 'A conta não entra em abril.');
  assert.equal(e([], { alcance: 'este' }).texto, 'A conta não entra em abril.');
  assert.equal(e([], { alcance: 'depois' }).texto, 'Conta encerrada a partir de maio.');
});

test('entrar em outra casa quando a sua tem itens', () => {
  assert.equal(r('casa_aceitar', 'tem_casa_com_dados', { itens: 3 }).texto, 'A sua Casa tem 3 itens. Para entrar nesta, ela precisa ser apagada.');
  assert.equal(r('casa_aceitar', 'tem_casa_com_dados', { itens: 1 }).texto, 'A sua Casa tem 1 item. Para entrar nesta, ela precisa ser apagada.');
  assert.equal(r('casa_ver_convite', 'valido', { nome: 'Beto Teste' }).texto, 'Beto convidou você para cuidar da Casa.');
  assert.equal(r('casa_convidar', 'criado', { vence_em: '2027-04-08T15:00:00Z' }).texto, 'O link vale até quinta, 8 de abril.');
});

test('o aviso da fila, com e sem internet', () => {
  const f = (pendentes, conectado, outro = 'Beto') => avisoDaFila({ pendentes, conectado, outro });
  assert.equal(f(0, true), null);
  assert.deepEqual(f(1, false), { titulo: 'Sem internet: 1 lançamento espera envio',
    texto: 'Os valores daqui já contam com ele, e Beto vê quando a internet voltar. Editar e fechar o mês esperam a conexão.' });
  assert.deepEqual(f(2, false, null), { titulo: 'Sem internet: 2 lançamentos esperam envio',
    texto: 'Os valores daqui já contam com eles. Editar e fechar o mês esperam a conexão.' });
  assert.equal(f(0, false).titulo, 'Sem internet');
  assert.equal(f(1, true).titulo, '1 lançamento espera envio');
});

const RESOLVER = { id: 'x', valor_centavos: 3800, categoria: 'saude', descricao: 'Farmácia', data: instanteDoDia('2027-03-30'), criado_por: A };
const MARCO = { inicio: '2027-03-01', fim: '2027-03-31', estado: 'fechado' };

test('um gasto que chegou depois do fechamento', () => {
  const a = (item, resto) => limpo(avisoParaResolver({ item: { ...RESOLVER, ...item }, mes: MARCO, membros, eu: A, ...resto }));
  assert.deepEqual(a(), { titulo: 'Um gasto de março ficou de fora', acoes: ['Descartar', 'Reabrir e lançar'],
    texto: 'Farmácia, R$ 38,00, de 30 de março, lançado por você sem internet. Quando chegou, março já estava fechado.' });
  // Só quem lançou descarta, enquanto estiver na Casa.
  assert.deepEqual(a({ criado_por: B }).acoes, ['Reabrir e lançar']);
  assert.deepEqual(a({ criado_por: 'quem-saiu' }).acoes, ['Descartar', 'Reabrir e lançar']);
  assert.match(a({ criado_por: B }).texto, /lançado por Beto sem internet/);
  // Já reaberto por outro motivo: falta só lançar.
  assert.deepEqual(a({}, { mes: { ...MARCO, estado: 'aberto' } }).acoes, ['Descartar', 'Lançar']);
  // Ainda neste aparelho: o banco não sabe dele, e não há o que resolver agora.
  assert.deepEqual([a({ aguardando: true }).acoes, a({ aguardando: true }).texto], [[], 'Farmácia, R$ 38,00, de 30 de março, lançado por você. Março já está fechado, e o lançamento aguarda envio.']);
  assert.match(a({ descricao: '' }, { rotulo: 'Saúde' }).texto, /^Saúde, /);
  assert.match(a({ descricao: '' }).texto, /^Gasto, /);
});

test('um gasto que o banco recusou nunca some sem explicação', () => {
  const op = { valor: 3800, categoria: 'saude', descricao: 'Farmácia', data: instanteDoDia('2027-04-14') };
  const a = (recusado, resto) => limpo(avisoDoRecusado({ ...op, recusado }, resto));
  assert.deepEqual(a('data_futura'), { titulo: 'Um gasto não entrou na Casa', texto: 'Farmácia, R$ 38,00. A data, 14 de abril, ainda não tinha chegado.', acoes: ['Descartar', 'Mudar a data'] });
  assert.deepEqual(a('antes_do_inicio').acoes, ['Descartar', 'Lançar no Meu', 'Mudar a data']);
  assert.deepEqual(a('outra_casa').acoes, ['Descartar', 'Lançar no Meu']);
  for (const s of ['id_em_uso', '23514', '22P02', 'novidade']) {
    assert.deepEqual([a(s).texto, a(s).acoes], ['Farmácia, R$ 38,00. O lançamento não foi aceito. Confira os dados e tente de novo.', ['Descartar', 'Lançar no Meu', 'Corrigir']]);
  }
  assert.deepEqual([a(undefined, { semCasa: true }).texto, a('data_futura', { semCasa: true }).acoes],
    ['Farmácia, R$ 38,00. Você não está em uma Casa agora.', ['Descartar', 'Lançar no Meu']]);
});

test('lançar num mês já fechado', () => {
  const m = (estado, resto) => limpo(avisoDoMesFechado({ mes: { ...abril, estado }, eu: 1, outro: 'Beto', falta: 0, transferido: 0, ...resto }));
  assert.deepEqual(m('pago', { transferido: 92000 }), { titulo: 'Abril já foi fechado', etiqueta: 'Abril pago', situacao: 'Você passou R$ 920,00',
    texto: 'O que você passou continua valendo. Só a diferença aparece, e Beto vê que você reabriu.', principal: 'Reabrir abril e lançar', outra: 'Voltar e mudar a data' });
  assert.equal(m('pago', { transferido: -92000 }).texto, 'O que Beto passou continua valendo. Só a diferença aparece, e Beto vê que você reabriu.');
  const f = m('fechado', { falta: 92000 });
  assert.deepEqual([f.etiqueta, f.situacao, f.texto], ['Abril a pagar', 'Você passa R$ 920,00', 'O valor a passar é refeito, e Beto vê que você reabriu.']);
});

test('"Beto fechou abril"', () => {
  const mes = { ...abril, estado: 'fechado', fechado_por: B, fechado_em: '2027-05-01T12:00:00Z', pagar_ate: '2027-05-10' };
  const a = (resto, eu = A) => limpo(avisoDeQuemFechou({ mes: { ...mes, ...resto }, membros, eu, falta: 92000 }));
  assert.deepEqual(a(), { titulo: 'Beto fechou abril', quando: 'Em 1º de maio', antes: 'Você passa', valor: 92000, depois: 'para Beto', acao: 'Ver abril' });
  const aoContrario = limpo(avisoDeQuemFechou({ mes, membros, eu: A, falta: -1 }));
  assert.deepEqual([aoContrario.antes, aoContrario.valor, aoContrario.depois], ['Beto passa', 1, 'para você']);
  assert.equal(a({ fechado_por: A }), null); // foi quem olha
  assert.equal(a({ estado: 'aberto' }), null);
  assert.equal(a({ estado: 'pago' }), null);
});

test('recuperar uma cópia com gastos que já foram para a Casa', () => {
  assert.equal(textoDosQueJaEstao(0), null);
  assert.equal(textoDosQueJaEstao(1), '1 lançamento já está na Casa e ficou de fora.');
  assert.equal(textoDosQueJaEstao(3), '3 lançamentos já estão na Casa e ficaram de fora.');
});
