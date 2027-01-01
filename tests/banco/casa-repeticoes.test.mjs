// Chamadas sorteadas de duas pessoas, com telas desatualizadas e pedidos antigos que chegam de novo, iguais.
// Três regras: nenhum reenvio tem segundo efeito; nenhuma tela antiga grava por cima do que mudou; e cada gasto está
// sempre num lugar só, com o valor da última gravação aceita. Com contas do mês e parcelas: o que alguém pôs à mão num
// mês só muda por quem mexe naquele mês, e a resposta de "este e os próximos" diz o que ficou, até em mês fechado; criar diz as parcelas de fora; a soma das parcelas é o
// total guardado; e mês fechado não muda. A sequência vem da semente: uma falha se repete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarBanco } from './pg.mjs';
import { ocorrenciasNoPeriodo } from '../../src/dados/regrasCasa.js';

const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
const [A, B] = ['a', 'b'].map(pessoa);
const CASA = A.uid.replace(/^0/, '1');
const conta = n => `50000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const id = n => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const TABELAS = ['casas', 'casa_membros', 'casa_sinais', 'casa_meses', 'casa_lancamentos', 'casa_transferencias', 'casa_resolver', 'casa_apagados', 'casa_pedidos', 'casa_contas', 'casa_ocorrencias', 'lancamentos'];
const FOTO = `select jsonb_build_object(${TABELAS.map(t => `'${t}', (select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]') from ${t} t)`).join(', ')}) f`;

function sorteio(semente) { // mulberry32
  let a = semente;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  return { ate: n => Math.floor(r() * n), um: lista => lista[Math.floor(r() * lista.length)], chance: p => r() < p };
}

const respostas = new Set(); // o que o sorteio de todas as sementes encontrou

// Cada semente fixa passa por casos que já deram errado.
const CASOS = {
  8: ['dia e valor juntos, antes do começo', 'dia e valor juntos, no meio', 'dia e valor juntos, no fim', 'total mudou com parcelas que ficaram'],
  23: ['próximos chegou a um mês com outro campo ajustado', 'mês seguinte fechado, dito em ficaram'],
  27: ['conta nova com mês fechado, reaberto depois', 'compra com parcela em mês fechado e outra em mês aberto'],
  30: ['conta mudada pelo id dela, sem ocorrência em mês aberto', 'conta encerrada pelo id dela, sem ocorrência em mês aberto', 'próximos chegou a uma parcela já lançada'],
  // Acima de 100, também se encerra a partir do mês seguinte; as de baixo continuam com a sequência de sempre.
  101: ['encerrada a partir do mês seguinte, com meses já abertos', 'encerrada a partir do mês seguinte, no último mês'],
};
for (const [semente, casos] of Object.entries(CASOS)) test(`chamadas sorteadas, semente ${semente}: reenvio sem segundo efeito e tela antiga sem efeito`, async () => {
  const { ate, um, chance } = sorteio(+semente), vistos = new Set();
  const banco = await criarBanco();
  const chamar = async (quem, sql, params) => (await banco.como(quem.uid, quem.email, sql, params)).rows[0]?.r;
  const foto = async () => (await banco.admin(FOTO)).rows[0].f;
  let dia = '2027-04-12';
  const hoje = d => { dia = d; return banco.admin(`create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '${d}' $$`); };
  await hoje(dia);
  for (const q of [A, B]) {
    await banco.admin('insert into auth.users (id, email) values ($1, $2)', [q.uid, q.email]);
    await banco.admin('insert into privado.emails_autorizados values ($1)', [q.email]);
    await banco.admin("insert into ciclos (id, dono, inicio, dias, valor_livre_centavos) values ($1, $1, '2027-04-01', 30, 100000)", [q.uid]);
  }
  await chamar(A, "select casa_criar($1, 'Pessoa', null, 1, 10, 500000) r", [CASA]);
  const { codigo } = await chamar(A, 'select casa_convidar(gen_random_uuid(), null) r');
  await chamar(B, "select casa_aceitar($1, 'Pessoa', null) r", [codigo]);
  // Abril termina antes de "a segunda pessoa entrar": é o mês em que cabe "sem acerto".
  await banco.admin("update casa_membros set entrou_em = '2027-05-01T12:00:00-03:00' where pessoa = $1", [B.uid]);

  let proximo = 1, reenvios = 0;
  const vivos = new Map(); // id → valor, do que existe em algum lugar
  const feitos = []; // chamadas da Casa que mudaram algo, para reenviar iguais
  const telas = new Map(); // o que cada pessoa vê, atualizado só de vez em quando
  let agora = await foto();
  const abrir = async quem => telas.set(quem, await chamar(quem, 'select casa_ler() r'));
  for (const q of [A, B]) await abrir(q);
  const dias = () => um(['2027-04-05', '2027-04-20', '2027-05-03', dia].filter(d => d <= dia));
  // Poucos gastos, mexidos muitas vezes: é aí que as duas pessoas se cruzam.
  // Os ids de mês, de ocorrência e do lançamento dela são sorteados no banco: a ordem vem da conta e do mês, para a semente valer.
  const chave = l => { const o = l.ocorrencia_id && agora.casa_ocorrencias.find(x => x.id === l.ocorrencia_id); return o ? `0${o.competencia}${o.conta_id}` : l.id; };
  const recente = lista => {
    const ordem = [...lista].sort((a, b) => (chave(a) < chave(b) ? 1 : -1));
    const [avulsos, deConta] = [ordem.filter(l => !l.ocorrencia_id), ordem.filter(l => l.ocorrencia_id)];
    return um(deConta.length && (!avulsos.length || chance(0.3)) ? deConta.slice(0, 4) : avulsos.slice(0, 4));
  };
  const aMao = new Map(); // ocorrência → { campo: valor } que alguém disse só naquele mês
  const ficam = new Set(); // ocorrências que podem sobrar de uma conta encerrada: já tiveram algo dito à mão, ou o mês estava fechado
  const ditasDeFora = new Map(); // conta → o que a criação disse que ficou de fora
  const perdidas = new Map(); // conta → as vezes que não entraram ao criar: antes da casa ou em mês fechado
  const deFora = new Map(); // conta parcelada → a parte do total que nunca vira ocorrência: antes do app ou de mês fechado
  const CAMPOS = ['categoria', 'descricao', 'quem_paga', 'valor_centavos'];
  const como = (f, o) => {
    const l = f.casa_lancamentos.find(l => l.ocorrencia_id === o.id);
    return l ? { categoria: l.categoria, descricao: l.descricao, quem_paga: l.pago_por, valor_centavos: l.valor_centavos } : { categoria: o.categoria, descricao: o.descricao, quem_paga: o.quem_paga, valor_centavos: o.previsto_centavos };
  };
  const aberto = (f, o) => f.casa_meses.find(m => m.id === o.mes_id).estado === 'aberto';
  const porVir = c => { const fim = agora.casa_meses.map(m => m.fim).sort().at(-1); return ocorrenciasNoPeriodo(c, { inicio: fim, fim: '2040-01-01' }).filter(o => o.dia > fim); };
  const somaDaqui = c => [...agora.casa_ocorrencias.filter(o => o.conta_id === c.id && !o.dispensada).map(o => como(agora, o).valor_centavos), ...porVir(c).map(o => o.valor)].reduce((a, b) => a + b, 0);
  // O que `ficaram` tem de dizer agora, contado pela tela: cada campo pedido que um mês aberto não seguiu,
  // e, nos seguintes já fechados, o que teria mudado: nem o dia nem o que alguém disse só daquele mês.
  const quaisFicam = (nome, params) => {
    const o0 = agora.casa_ocorrencias.find(o => o.id === params[0]);
    if (params[3] === 'este' || !o0) return [];
    const c = agora.casa_contas.find(c => c.id === o0.conta_id), pedido = nome === 'mudarConta' ? JSON.parse(params[4]) : null;
    return agora.casa_ocorrencias.filter(o => o.conta_id === c.id && !o.dispensada && (aberto(agora, o) && params[3] !== 'depois' ? o.competencia >= o0.competencia : o.competencia > o0.competencia)).sort((a, b) => (a.competencia < b.competencia ? -1 : 1)).map(o => {
      const e = como(agora, o), [ano, mes] = o.dia.split('-').map(Number);
      const quer = pedido && { ...pedido, ...((pedido.valor_centavos || pedido.total_centavos) && c.parcelas ? { valor_centavos: c.valor_centavos + (o.parcela === c.sobra_em ? c.sobra_centavos : 0) } : {}) };
      const campos = pedido ? CAMPOS.filter(k => quer[k] !== undefined && quer[k] !== e[k]) : Object.keys(aMao.get(o.id) ?? {});
      if (quer?.dia && +o.dia.slice(8) !== Math.min(quer.dia, new Date(Date.UTC(ano, mes, 0)).getUTCDate())) campos.push('dia');
      if (aberto(agora, o)) return { competencia: o.competencia, descricao: e.descricao, campos: campos.sort() };
      return { competencia: o.competencia, descricao: e.descricao, campos: campos.filter(k => !pedido || k !== 'dia' && !(k in (aMao.get(o.id) ?? {}))).sort(), fechado: true };
    }).filter(x => x.campos.length || !pedido);
  };
  let contas = 0;
  const mesQueVem = n => { const d = new Date(`${dia.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  const dadosDaConta = () => ({ descricao: `conta ${contas}`, categoria: 'luz', dia: 1 + ate(31), quem_paga: pagador(), primeira_competencia: um([um(agora.casa_meses.map(m => m.inicio).sort()).slice(0, 7), dia.slice(0, 7), mesQueVem(1), mesQueVem(1), mesQueVem(2)]),
    ...um([{ valor_centavos: 1 + ate(50000) }, { valor_centavos: 1 + ate(50000), variavel: true }, { valor_centavos: 1 + ate(50000), variavel: true }, { total_centavos: 1000 + ate(90000), parcelas: 2 + ate(5), parcela_inicial: 1 + ate(2) }]) });
  // Qualquer junção dos campos que se pode mudar: foi entre dois deles (dia e total) que um erro se escondeu.
  const mudanca = (c, alcance) => {
    const valor = alcance === 'proximos' && c.parcelas && chance(0.6) ? { total_centavos: 1000 + ate(90000) } : { valor_centavos: 1 + ate(50000) };
    const campos = [valor, { quem_paga: pagador() }, { descricao: um(['nova', 'outra']) }, { categoria: um(['luz', 'energia']) }, ...(alcance === 'proximos' ? [{ dia: 1 + ate(31) }] : [])];
    const quais = campos.filter(() => chance(0.5));
    return Object.assign({}, ...(quais.length ? quais : [um(campos)]));
  };
  // Uma conta do mês que a pessoa vê; de preferência num mês que ela vê aberto, e sem valor quando é para preencher.
  const vistaDaConta = (t, vaga) => {
    const abertos = new Set(t.meses.filter(m => m.estado === 'aberto').map(m => m.id));
    const naOrdem = [...t.ocorrencias].sort((a, b) => (a.competencia + a.conta_id < b.competencia + b.conta_id ? -1 : 1));
    const o = um(naOrdem.filter(o => (chance(0.1) || abertos.has(o.mes_id)) && (!vaga || chance(0.1) || !o.dispensada && !t.lancamentos.some(l => l.ocorrencia_id === o.id))));
    return o && { o, c: t.contas.find(c => c.id === o.conta_id) };
  };
  const pagador = () => um([A, B]).uid;

  // Cada sorteio devolve [nome, sql, parâmetros, o que a pessoa via da linha que vai mudar, tabela dela].
  const sorteios = {
    lancar: () => ['lancar', 'select casa_lancar($1, $2, $3, $4, $5, $6, $7) r', [CASA, id(proximo++), 1 + ate(50000), 'mercado', 'x', `${dias()}T12:00:00-03:00`, pagador()]],
    editar: t => { const l = recente(t.lancamentos); return l && ['editar', 'select casa_editar($1, $2, $3, $4, $5, $6, $7) r', [l.id, l.versao, 1 + ate(50000), 'mercado', 'y', `${dias()}T12:00:00-03:00`, pagador()], l, 'casa_lancamentos']; },
    apagar: t => { const l = recente(t.lancamentos); return l && ['apagar', 'select casa_apagar($1, $2) r', [l.id, l.versao], l, 'casa_lancamentos']; },
    paraMeu: (t, q) => { const l = recente(t.lancamentos); return l && ['paraMeu', 'select casa_mover_para_meu($1, $2, $3) r', [l.id, l.versao, q.uid], l, 'casa_lancamentos']; },
    paraCasa: (t, q) => { const l = recente(agora.lancamentos.filter(l => l.dono === q.uid)); return l && ['paraCasa', 'select casa_mover_para_casa($1, $2, $3, $4, $5, $6) r', [l.id, id(proximo++), l.valor_centavos, l.categoria, l.descricao, l.data]]; },
    resolver: t => { const l = um(t.resolver); return l && ['resolver', 'select casa_resolver_item($1, $2) r', [l.id, um(['reabrir_e_lancar', 'descartar'])]]; },
    fechar: t => {
      const m = um(t.meses.filter(m => m.fim < dia)); if (!m) return;
      const soma = p => t.lancamentos.filter(l => l.mes_id === m.id && l.pago_por === p.uid).reduce((s, l) => s + l.valor_centavos, 0);
      return ['fechar', 'select casa_fechar($1, $2, $3, $4, $5) r', [m.id, m.versao, soma(A), soma(B), um(['dividir', 'sem_acerto'])], m, 'casa_meses'];
    },
    reabrir: t => { const m = um(t.meses.filter(m => m.estado !== 'aberto')); return m && ['reabrir', 'select casa_reabrir($1, $2) r', [m.id, m.versao], m, 'casa_meses']; },
    pagar: t => {
      const m = um(t.meses.filter(m => m.estado === 'fechado')); if (!m) return;
      const passado = t.transferencias.filter(x => x.mes_id === m.id).reduce((s, x) => s + (x.de === m.pessoa_1 ? 1 : -1) * x.valor_centavos, 0);
      const falta = Math.trunc((m.pago_2_centavos - m.pago_1_centavos) / 2) - passado, inteiro = Math.abs(falta) || 1;
      const valor = um([inteiro, 1 + ate(inteiro), 1 + ate(inteiro), inteiro + 1 + ate(5000)]); // certo, em parte ou a mais
      return ['pagar', 'select casa_pagar($1, $2, $3, $4, $5) r', [m.id, m.versao, id(proximo++), falta, valor], m, 'casa_meses'];
    },
    desfazer: t => { const x = um(t.transferencias); const m = x && t.meses.find(m => m.id === x.mes_id); return m && ['desfazer', 'select casa_desfazer_pagamento($1, $2, $3) r', [m.id, m.versao, x.id], m, 'casa_meses']; },
    criarConta: () => (contas < 9 && ++contas ? ['criarConta', 'select casa_conta_criar($1, $2, $3) r', [CASA, conta(contas), JSON.stringify(dadosDaConta())]] : undefined),
    mudarConta: t => {
      const v = vistaDaConta(t); if (!v) return;
      const alcance = um(['este', 'proximos', 'proximos']);
      const dados = mudanca(v.c, alcance);
      return ['mudarConta', 'select casa_conta_mudar($1, $2, $3, $4, $5) r', [v.o.id, v.o.versao, v.c.versao, alcance, JSON.stringify(dados)], v.o, 'casa_ocorrencias'];
    },
    encerrarConta: t => { const v = vistaDaConta(t); return v && ['encerrarConta', 'select casa_conta_encerrar($1, $2, $3, $4) r', [v.o.id, v.o.versao, v.c.versao, um(['este', +semente > 100 ? 'depois' : 'este', +semente > 100 ? 'depois' : 'este', 'proximos'])], v.o, 'casa_ocorrencias']; },
    // Sem nenhuma ocorrência em mês aberto na tela, a conta se muda e se encerra pelo próprio id.
    peloId: t => {
      const c = um(t.contas.filter(c => !t.ocorrencias.some(o => o.conta_id === c.id && t.meses.find(m => m.id === o.mes_id).estado === 'aberto')));
      if (!c) return;
      if (chance(0.2)) return ['encerrarConta', 'select casa_conta_encerrar($1, $2, $3, $4) r', [c.id, null, c.versao, 'proximos'], c, 'casa_contas'];
      return ['mudarConta', 'select casa_conta_mudar($1, $2, $3, $4, $5) r', [c.id, null, c.versao, 'proximos', JSON.stringify(mudanca(c, 'proximos'))], c, 'casa_contas'];
    },
    preencher: (t, q) => { const v = vistaDaConta(t, true); return v && ['preencher', 'select casa_preencher($1, $2, $3, $4, $5) r', [v.o.id, v.o.versao, 1 + ate(50000), q.uid, um([null, `${dias()}T12:00:00-03:00`])], v.o, 'casa_ocorrencias']; },
    ajustar: t => ['ajustar', 'select casa_ajustar($1, $2) r', [JSON.stringify(chance(0.5) ? { dia_inicio: um([1, 10, 16, 25]) } : { meta_centavos: 1000 * (1 + ate(9)) }), t.casa.versao], t.casa, 'casas'],
  };
  const NOMES = ['lancar', 'lancar', 'resolver', 'editar', 'editar', 'editar', 'apagar', 'paraMeu', 'paraMeu', 'paraCasa', 'paraCasa', 'resolver', 'fechar', 'fechar', 'pagar', 'pagar', 'desfazer', 'desfazer', 'reabrir', 'reabrir', 'ajustar',
    'criarConta', 'mudarConta', 'mudarConta', 'mudarConta', 'encerrarConta', 'peloId', 'peloId', 'preencher', 'preencher'];

  const conferir = passo => {
    const lugares = [...agora.lancamentos, ...agora.casa_lancamentos.filter(l => !l.ocorrencia_id), ...agora.casa_resolver];
    const lancada = new Map(agora.casa_lancamentos.filter(l => l.ocorrencia_id).map(l => [l.ocorrencia_id, l]));
    for (const o of agora.casa_ocorrencias.filter(o => aMao.has(o.id) && !o.dispensada)) {
      const e = como(agora, o), dito = aMao.get(o.id);
      assert.deepEqual(Object.fromEntries(Object.keys(dito).map(k => [k, e[k]])), dito, `${passo}: posto à mão`);
    }
    for (const o of agora.casa_ocorrencias) {
      const l = lancada.get(o.id), m = agora.casa_meses.find(m => m.id === o.mes_id);
      assert.ok(o.dia >= m.inicio && o.dia <= m.fim && (!l || l.mes_id === o.mes_id), `${passo}: conta fora do mês`);
      if (o.dispensada) assert.equal(l, undefined, `${passo}: dispensada com lançamento`);
      else if (m.estado !== 'aberto' || !o.variavel && o.dia <= dia) assert.ok(l, `${passo}: conta sem lançamento`);
    }
    for (const c of agora.casa_contas) { // uma vez por mês do calendário, sem buraco (menos o que estava fechado), e as parcelas em ordem
      if (c.parcelas) assert.equal(Number(c.total_centavos), deFora.get(c.id) + somaDaqui(c), `${passo}: soma das parcelas`);
      const dela = agora.casa_ocorrencias.filter(o => o.conta_id === c.id).sort((a, b) => (a.dia < b.dia ? -1 : 1));
      const n = o => o.competencia.slice(0, 4) * 12 + +o.competencia.slice(5);
      dela.forEach((o, i) => {
        const passo1 = i && n(o) - n(dela[i - 1]);
        assert.ok(!i || passo1 === 1 || passo1 > 1 && c.fora_dos_meses.length, `${passo}: competência pulada ou repetida`);
        assert.equal(o.parcela, c.parcelas ? dela[0].parcela + n(o) - n(dela[0]) : null, `${passo}: parcela`);
        if (o.competencia > (c.ultima_competencia ?? '9999')) assert.ok(o.dispensada || ficam.has(o.id), `${passo}: conta encerrada`);
      });
    }
    assert.deepEqual(Object.fromEntries(lugares.map(l => [l.id, l.valor_centavos])), Object.fromEntries(vivos), passo);
    assert.equal(lugares.length, vivos.size, `${passo}: gasto em dois lugares`);
    for (const m of agora.casa_meses.filter(m => m.estado !== 'aberto')) {
      const soma = p => agora.casa_lancamentos.filter(l => l.mes_id === m.id && l.pago_por === p).reduce((s, l) => s + l.valor_centavos, 0);
      assert.deepEqual([m.pago_1_centavos, m.pago_2_centavos], [soma(m.pessoa_1), soma(m.pessoa_2)], passo);
      const passado = agora.casa_transferencias.filter(x => x.mes_id === m.id).reduce((s, x) => s + (x.de === m.pessoa_1 ? 1 : -1) * x.valor_centavos, 0);
      const falta = m.escolha === 'sem_acerto' ? 0 : Math.trunc((m.pago_2_centavos - m.pago_1_centavos) / 2) - passado;
      assert.equal(m.estado, falta === 0 ? 'pago' : 'fechado', passo);
    }
  };

  for (let i = 0; i < 800; i++) {
    if (i % 60 === 59) { // o tempo passa, e alguém abre o app
      const d = new Date(`${dia}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 9);
      await hoje(d.toISOString().slice(0, 10));
      await chamar(A, 'select casa_abrir() r');
      agora = await foto();
    }
    const quem = um([A, B]);
    if (chance(0.2)) await abrir(quem);

    if (feitos.length && chance(0.4)) { // um pedido antigo chega de novo
      const f = chance(0.3) ? feitos.at(-1) : um(feitos);
      const r = await chamar(f.quem, f.sql, f.params);
      if (r.situacao === 'ja_existe') assert.deepEqual(r.de_fora, ditasDeFora.get(f.params[1]), `passo ${i}: reenvio de ${f.nome}: de fora`);
      if (r.ficaram) assert.deepEqual(r.ficaram, quaisFicam(f.nome, f.params), `passo ${i}: reenvio de ${f.nome}: ficaram`);
      assert.deepEqual(await foto(), agora, `passo ${i}: reenvio de ${f.nome} do passo ${f.i} teve efeito (${r.situacao})`);
      respostas.add(`reenvio de ${f.nome} ${r.situacao}`);
      reenvios++;
      continue;
    }
    if (chance(0.15)) { // o Pessoal muda por conta própria: cria, corrige ou apaga
      const meu = um(agora.lancamentos.filter(l => l.dono === quem.uid));
      if (meu && chance(0.3)) {
        await banco.como(quem.uid, quem.email, 'delete from lancamentos where id = $1', [meu.id]);
        vivos.delete(meu.id);
      } else {
        const alvo = meu && chance(0.6) ? meu.id : id(proximo++), valor = 1 + ate(50000);
        await banco.como(quem.uid, quem.email, `insert into lancamentos (id, ciclo_id, tipo, valor_centavos, categoria, descricao, data, origem)
          values ($1, $2, 'gasto', $3, 'mercado', '', $4, 'tela') on conflict (id) do update set valor_centavos = excluded.valor_centavos`, [alvo, quem.uid, valor, `${dias()}T12:00:00-03:00`]);
        vivos.set(alvo, valor);
      }
      agora = await foto();
      conferir(`passo ${i}: Pessoal`);
      continue;
    }

    const chamada = sorteios[um(NOMES)](telas.get(quem), quem);
    if (!chamada) continue;
    const [nome, sql, params, vista, tabela] = chamada;
    const antes = agora, r = await chamar(quem, sql, params);
    agora = await foto();
    const passo = `passo ${i}: ${nome} → ${r.situacao}`;
    respostas.add(`${nome} ${r.situacao}`);
    const mudou = JSON.stringify(antes) !== JSON.stringify(agora);
    // O que os dois leem mudou: o sinal sobe, para o outro aparelho buscar.
    const lido = f => JSON.stringify([f.casas, f.casa_meses, f.casa_lancamentos, f.casa_transferencias, f.casa_resolver, f.casa_contas, f.casa_ocorrencias]);
    if (lido(antes) !== lido(agora)) assert.ok(agora.casa_sinais[0].versao > antes.casa_sinais[0].versao, `${passo}: sem sinal`);
    if (mudou) feitos.push({ i, nome, quem, sql, params });
    if (mudou && vista) { // só muda o que ainda estava como na tela (a meta do mês vem dos ajustes, e nada do acerto a usa)
      const semMeta = l => (tabela === 'casa_meses' ? { ...l, meta_centavos: null } : l);
      assert.deepEqual(semMeta(antes[tabela].find(l => l.id === vista.id)), semMeta(vista), `${passo}: gravou a partir de uma tela antiga`);
    }
    // Mês fechado antes e depois: nada dele mudou.
    const fechados = antes.casa_meses.filter(m => m.estado !== 'aberto' && agora.casa_meses.find(n => n.id === m.id).estado !== 'aberto').map(m => m.id);
    const doFechado = f => JSON.stringify([f.casa_lancamentos, f.casa_ocorrencias].map(l => l.filter(x => fechados.includes(x.mes_id))));
    assert.equal(doFechado(agora), doFechado(antes), `${passo}: mês fechado mudou`);
    if (r.situacao === 'criada') {
      const c = agora.casa_contas.find(c => c.id === params[1]), dela = agora.casa_ocorrencias.filter(o => o.conta_id === c.id);
      assert.equal(r.em_mes_aberto, dela.length > 0, passo);
      const fim = agora.casa_meses.map(m => m.fim).sort().at(-1);
      perdidas.set(c.id, new Set(ocorrenciasNoPeriodo(c, { inicio: `${c.primeira_competencia}-01`, fim }).map(o => o.competencia).filter(k => !dela.some(o => o.competencia === k))));
      let dizer = [];
      if (c.parcelas) {
        const dentro = new Set([...dela, ...porVir(c)].map(o => o.parcela));
        const mesDa = k => { const m = +c.primeira_competencia.slice(0, 4) * 12 + +c.primeira_competencia.slice(5) - 1 + k - c.parcela_inicial; return `${Math.floor(m / 12)}-${String(m % 12 + 1).padStart(2, '0')}`; };
        for (let k = c.parcela_inicial; k <= c.parcelas; k++) if (!dentro.has(k)) dizer.push({ competencia: mesDa(k), parcela: k, valor_centavos: Math.floor(c.total_centavos / c.parcelas) + (k === 1 ? c.total_centavos % c.parcelas : 0) });
        if (dizer.length && dela.length) vistos.add('compra com parcela em mês fechado e outra em mês aberto');
        deFora.set(c.id, Array.from({ length: c.parcelas }, (_, k) => k + 1).filter(k => !dentro.has(k)).reduce((a, k) => a + c.valor_centavos + (k === c.sobra_em ? c.sobra_centavos : 0), 0));
      }
      assert.deepEqual(r.de_fora, dizer, `${passo}: de fora`);
    }
    if (r.situacao === 'criada') ditasDeFora.set(params[1], r.de_fora);
    if (r.ficaram?.some(f => f.fechado)) vistos.add('mês seguinte fechado, dito em ficaram');
    if (nome === 'reabrir' && mudou && antes.casa_contas.some(c => c.fora_dos_meses.includes(params[0]))) vistos.add('conta nova com mês fechado, reaberto depois');
    if (mudou && nome === 'mudarConta') {
      const c = antes.casa_contas.find(c => c.id === (tabela === 'casa_contas' ? params[0] : vista.conta_id)), pedido = JSON.parse(params[4]), dela = antes.casa_ocorrencias.filter(o => o.conta_id === c.id);
      const quando = !dela.length ? 'antes do começo' : dela.some(o => o.parcela === c.parcelas) ? 'no fim' : 'no meio';
      if (c.parcelas && pedido.dia && (pedido.total_centavos || pedido.valor_centavos)) vistos.add(`dia e valor juntos, ${quando}`);
      if (pedido.dia && pedido.quem_paga) respostas.add('dia e quem paga juntos');
    }
    const daConta = tabela === 'casa_ocorrencias' ? params[0] : vista?.ocorrencia_id;
    if (mudou && tabela === 'casa_contas' && antes.casa_ocorrencias.some(o => o.conta_id === params[0])) vistos.add(`conta ${nome === 'mudarConta' ? 'mudada' : 'encerrada'} pelo id dela, sem ocorrência em mês aberto`);
    if (mudou && daConta) { // o que cada um disse só naquele mês
      const o = agora.casa_ocorrencias.find(o => o.id === daConta), o0 = antes.casa_ocorrencias.find(x => x.id === daConta);
      const e = como(agora, o), e0 = como(antes, o0), dito = { ...aMao.get(daConta) };
      if (nome === 'preencher') Object.assign(dito, { quem_paga: params[3], valor_centavos: params[2] });
      else if (nome === 'editar' || nome === 'mudarConta' && params[3] === 'este') for (const k of CAMPOS) if (e[k] !== e0[k]) dito[k] = e[k];
      if (nome === 'mudarConta' && params[3] === 'proximos') {
        const pedido = JSON.parse(params[4]), real = o.variavel && antes.casa_lancamentos.some(l => l.ocorrencia_id === o.id);
        for (const k of CAMPOS) if (pedido[k] !== undefined && !(k === 'valor_centavos' && real)) delete dito[k];
        if (pedido.total_centavos) delete dito.valor_centavos;
        const adiante = antes.casa_ocorrencias.filter(x => x.conta_id === o.conta_id && x.competencia > o.competencia && !x.dispensada && aberto(antes, x));
        const mudouLa = x => JSON.stringify(como(antes, x)) !== JSON.stringify(como(agora, agora.casa_ocorrencias.find(y => y.id === x.id)));
        if (adiante.some(x => aMao.has(x.id) && mudouLa(x))) vistos.add('próximos chegou a um mês com outro campo ajustado');
        if (adiante.some(x => x.parcela && antes.casa_lancamentos.some(l => l.ocorrencia_id === x.id) && mudouLa(x))) vistos.add('próximos chegou a uma parcela já lançada');
        if (pedido.total_centavos && antes.casa_ocorrencias.some(x => x.conta_id === o.conta_id && x.competencia < o.competencia)) vistos.add('total mudou com parcelas que ficaram');
      }
      if (Object.keys(dito).length) { aMao.set(daConta, dito); ficam.add(daConta); } else aMao.delete(daConta);
      if (nome === 'preencher' || nome === 'editar') assert.equal(e.valor_centavos, params[2], passo);
    }
    if (r.ficaram) assert.deepEqual(r.ficaram, quaisFicam(nome, params), `${passo}: ficaram`);
    if (mudou && nome === 'encerrarConta' && params[3] === 'depois') vistos.add(antes.casa_ocorrencias.some(o => o.conta_id === vista.conta_id && o.competencia > vista.competencia && !o.dispensada) ? 'encerrada a partir do mês seguinte, com meses já abertos' : 'encerrada a partir do mês seguinte, no último mês');
    if (mudou && nome === 'encerrarConta') for (const o of antes.casa_ocorrencias) if (!aberto(antes, o)) ficam.add(o.id);
    if (mudou && nome === 'mudarConta' && r.ficaram && params[3] === 'proximos') { // adiante, só fica o que alguém disse à mão
      const o0 = agora.casa_ocorrencias.find(o => o.id === params[0]);
      for (const f of r.ficaram.filter(f => f.competencia > o0.competencia && !f.fechado)) {
        const o = agora.casa_ocorrencias.find(o => o.conta_id === o0.conta_id && o.competencia === f.competencia);
        for (const k of f.campos) assert.ok(k === 'dia' || k in (aMao.get(o.id) ?? {}), `${passo}: ${f.competencia} não seguiu ${k}`);
      }
    }
    if (mudou && tabela === 'casa_ocorrencias' && (nome === 'mudarConta' || nome === 'encerrarConta')) { // com `proximos`, também a conta como na tela
      const contaVista = antes.casa_contas.find(c => c.id === vista.conta_id);
      if (params[3] !== 'este') assert.equal(contaVista.versao, params[2], passo);
      const passadas = f => JSON.stringify([f.casa_ocorrencias.filter(o => o.conta_id === vista.conta_id && (o.competencia < vista.competencia || params[3] === 'depois' && o.id === vista.id))]);
      assert.equal(passadas(agora), passadas(antes), `${passo}: mudou o que veio antes`);
    }
    if (r.situacao === 'lancado' && nome === 'lancar' || r.situacao === 'para_resolver') vivos.set(params[1], params[2]);
    if (nome === 'editar' && r.situacao === 'salvo' && !vista.ocorrencia_id) vivos.set(params[0], params[2]);
    if (mudou && (r.situacao === 'apagado' || r.situacao === 'descartado')) vivos.delete(params[0]);
    if (r.situacao === 'so_quem_lancou') assert.ok(!mudou && antes.casa_resolver.find(l => l.id === params[0]).criado_por !== quem.uid, passo);
    if (r.situacao === 'descartado' && mudou) assert.equal(antes.casa_resolver.find(l => l.id === params[0]).criado_por, quem.uid, passo);
    if (nome === 'pagar' && mudou) { // entrou só o valor transferido, de quem devia
      const novo = agora.casa_transferencias.find(x => x.id === params[2]);
      assert.deepEqual([novo.valor_centavos, novo.de], [params[4], params[3] > 0 ? vista.pessoa_1 : vista.pessoa_2], passo);
    }
    conferir(passo);
  }
  // O tempo passa até a última parcela: o que foi cobrado, um lançamento por um, é o total da compra.
  const jaHavia = new Set(agora.casa_ocorrencias.map(o => o.id));
  await hoje('2028-12-31');
  await chamar(A, 'select casa_abrir() r');
  agora = await foto();
  conferir('no fim');
  // De toda conta, do mês ou parcelada: cada vez entrou uma vez só, menos as que ficaram de fora ao criar, e com o valor da conta.
  const fim = agora.casa_meses.map(m => m.fim).sort().at(-1);
  for (const c of agora.casa_contas) {
    const dela = agora.casa_ocorrencias.filter(o => o.conta_id === c.id), ate = ocorrenciasNoPeriodo(c, { inicio: `${c.primeira_competencia}-01`, fim }).map(o => o.competencia).sort().at(-1) ?? '';
    const quer = [];
    for (let k = c.primeira_competencia; k <= ate; k = +k.slice(5) === 12 ? `${+k.slice(0, 4) + 1}-01` : `${k.slice(0, 5)}${String(+k.slice(5) + 1).padStart(2, '0')}`) if (!perdidas.get(c.id).has(k)) quer.push(k);
    assert.deepEqual(dela.map(o => o.competencia).filter(k => k <= ate).sort(), quer, `vezes no fim: ${c.parcelas ? 'parcelada' : 'do mês'}`);
    if (c.variavel) continue;
    for (const o of dela.filter(o => !jaHavia.has(o.id))) assert.equal(como(agora, o).valor_centavos, c.valor_centavos + (c.parcelas && o.parcela === c.sobra_em ? c.sobra_centavos : 0), 'valor cobrado no fim');
  }
  for (const c of agora.casa_contas.filter(c => c.parcelas)) {
    const dela = agora.casa_ocorrencias.filter(o => o.conta_id === c.id).map(o => o.id);
    assert.equal(agora.casa_lancamentos.filter(l => dela.includes(l.ocorrencia_id)).reduce((s, l) => s + l.valor_centavos, 0) + deFora.get(c.id), Number(c.total_centavos), 'cobrado no fim');
  }
  assert.ok(reenvios > 100, `${reenvios} reenvios`);
  for (const caso of casos) assert.ok(vistos.has(caso), `a semente não passou por "${caso}": ${[...vistos].join('; ')}`);
});

test('o sorteio passou pelos casos que interessam', () => {
  for (const caso of ['criarConta criada', 'mudarConta salvo', 'mudarConta mudou', 'mudarConta mes_fechado', 'encerrarConta salvo', 'encerrarConta mudou', 'preencher preenchida', 'preencher ja_preenchida',
    'fechar falta_preencher', 'editar e_conta', 'reenvio de criarConta ja_existe', 'reenvio de mudarConta mudou', 'reenvio de mudarConta salvo', 'reenvio de preencher ja_preenchida', 'reenvio de encerrarConta salvo',
    'lancar para_resolver', 'editar salvo', 'editar mudou', 'editar apagado', 'apagar mudou', 'paraCasa movido', 'paraMeu movido', 'reenvio de paraMeu mudou',
    'fechar fechado', 'fechar mudou', 'reabrir reaberto', 'reabrir mudou', 'pagar pago', 'pagar registrado', 'resolver so_quem_lancou', 'desfazer desfeito', 'resolver lancado', 'ajustar mudou',
    'reenvio de paraCasa pedido_antigo']) assert.ok(respostas.has(caso), `sem "${caso}": ${[...respostas].sort().join('; ')}`);
});
