// Banco da Casa falso, com as respostas de 0003 a 0005 que a sincronização usa, e o banco de verdade (PGlite) com a
// mesma forma. `casaFalsa().de(pessoa)` é a API de um aparelho dela: `falha` decide o que se perde no caminho.
import { diaDeBrasilia, mesQueContem } from '../src/dados/regrasCasa.js';
import { semRede } from './apoio-sync.mjs';

export { memoria, semRede } from './apoio-sync.mjs';
export const pessoa = letra => ({ uid: `00000000-0000-4000-8000-00000000000${letra}`, email: `${letra}@exemplo.test` });
export const erroDoBanco = code => Object.assign(new Error('recusado'), { code });

// Põe a rede entre um aparelho e o banco. `falha(nome, args)`: 'pedido' (não chega), 'resposta' (grava e se perde), um
// erro a lançar no lugar da resposta, ou uma promessa, que segura a resposta até se resolver.
export function comRede(chamar) {
  const api = {
    chamadas: [], falha: null, foraDoAr: false,
    async chamar(nome, args = {}) {
      api.chamadas.push({ nome, args });
      const falha = api.foraDoAr ? 'pedido' : api.falha?.(nome, args);
      if (falha === 'pedido') throw semRede();
      if (falha instanceof Error) throw falha;
      const resposta = await chamar(nome, args);
      if (falha === 'resposta') throw semRede();
      await falha;
      return resposta;
    },
    nomes: () => api.chamadas.map(c => c.nome),
  };
  return api;
}

export function casaFalsa({ agora = () => Date.parse('2027-04-12T15:00:00Z') } = {}) {
  const casas = new Map(); // id → { casa, membros, meses, lancamentos, resolver, apagados, versao }
  const ouvintes = new Set();
  let numero = 0;
  const hoje = () => diaDeBrasilia(agora());
  const casaDe = uid => [...casas.values()].find(c => c.membros.some(m => m.pessoa === uid));
  const sinalizar = c => { c.versao++; for (const o of [...ouvintes]) if (o.casa === c.casa.id) queueMicrotask(() => o.fn(c.versao)); };
  const entrar = (c, uid) => c.membros.push({ casa_id: c.casa.id, pessoa: uid, posicao: c.membros.length + 1, nome: 'Pessoa', foto_url: null, saiu_em: null });
  const mesDe = (c, dia) => c.meses.find(m => dia >= m.inicio && dia <= m.fim);

  const funcoes = {
    casa_criar(uid, { p_id, p_dia_inicio = 1, p_dia_acerto = 10, p_meta = null }) {
      if (casaDe(uid)) return { situacao: 'ja_tem' };
      const c = { casa: { id: p_id, dia_inicio: p_dia_inicio, dia_acerto: p_dia_acerto, meta_centavos: p_meta }, membros: [], meses: [], lancamentos: [], resolver: [], apagados: new Set(), versao: 0 };
      entrar(c, uid);
      c.meses.push({ id: `mes-${++numero}`, casa_id: p_id, ...mesQueContem(hoje(), p_dia_inicio), meta_centavos: p_meta, estado: 'aberto', versao: 1 });
      casas.set(p_id, c);
      return { situacao: 'criada' };
    },
    // No falso, o código do convite é o id da casa.
    casa_aceitar(uid, { p_codigo }) {
      const nova = casas.get(p_codigo), minha = casaDe(uid);
      if (!nova) return { situacao: 'invalido' };
      if (minha === nova) return { situacao: 'aceito' };
      if (minha) casas.delete(minha.casa.id);
      entrar(nova, uid);
      sinalizar(nova);
      return { situacao: 'aceito' };
    },
    casa_abrir(uid) {
      const c = casaDe(uid);
      return c ? { situacao: 'pronta', versao: c.versao, casa: c.casa.id } : { situacao: 'sem_casa', casa: null };
    },
    casa_ler(uid) {
      const c = casaDe(uid);
      const listas = c ?? { membros: [], meses: [], lancamentos: [], resolver: [] };
      return { versao: c?.versao ?? null, agora: new Date(agora()).toISOString(), hoje: hoje(), casa: c?.casa ?? null, convite: null, membros: listas.membros, meses: listas.meses,
        contas: [], ocorrencias: [], lancamentos: listas.lancamentos, transferencias: [], resolver: listas.resolver };
    },
    casa_ler_mes: (uid, { p_mes }) => ({ lancamentos: (casaDe(uid)?.lancamentos ?? []).filter(l => l.mes_id === p_mes), ocorrencias: [], transferencias: [] }),
    casa_lancar(uid, { p_casa, p_id, p_valor, p_categoria, p_descricao, p_data, p_pago_por }) {
      const c = casaDe(uid), dia = diaDeBrasilia(p_data);
      if (!c) return { situacao: 'sem_casa' };
      if (c.casa.id !== p_casa) return { situacao: 'outra_casa' };
      if (c.lancamentos.some(l => l.id === p_id)) return { situacao: 'ja_lancado' };
      if (c.resolver.some(l => l.id === p_id)) return { situacao: 'para_resolver' };
      if (c.apagados.has(p_id)) return { situacao: 'apagado' };
      if (dia > hoje()) return { situacao: 'data_futura' };
      const mes = mesDe(c, dia);
      if (!mes) return { situacao: 'antes_do_inicio' };
      const linha = { id: p_id, casa_id: p_casa, valor_centavos: p_valor, categoria: p_categoria, descricao: p_descricao, data: p_data, pago_por: p_pago_por, criado_por: uid };
      if (mes.estado === 'aberto') c.lancamentos.push({ ...linha, mes_id: mes.id, dia, ocorrencia_id: null, versao: 1 });
      else c.resolver.push(linha);
      sinalizar(c);
      return { situacao: mes.estado === 'aberto' ? 'lancado' : 'para_resolver' };
    },
    casa_apagar(uid, { p_id }) {
      const c = casaDe(uid);
      if (!c) return { situacao: 'sem_casa' };
      if (c.lancamentos.some(l => l.id === p_id)) {
        c.lancamentos = c.lancamentos.filter(l => l.id !== p_id);
        c.apagados.add(p_id);
        sinalizar(c);
      }
      return { situacao: 'apagado' };
    },
    casa_ajustar(uid) { sinalizar(casaDe(uid)); return { situacao: 'salvo' }; },
  };
  return {
    casaDe, sinalizar, ouvintes, funcoes,
    de: ({ uid }) => comRede(async (nome, args) => {
      if (!funcoes[nome]) throw Object.assign(new Error('Could not find the function'), { code: 'PGRST202' });
      return structuredClone(funcoes[nome](uid, args));
    }),
    ouvirSinal(casa, fn) {
      const ouvinte = { casa, fn };
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
  };
}

// As funções da Casa no Postgres embutido, chamadas pelo nome dos parâmetros, como a API do Supabase faz.
export const apiDoBanco = (banco, { uid, email }) => comRede(async (nome, args) => {
  const nomes = Object.keys(args);
  const valores = nomes.map(n => (args[n] !== null && typeof args[n] === 'object' && !Array.isArray(args[n]) ? JSON.stringify(args[n]) : args[n]));
  const { rows } = await banco.como(uid, email, `select ${nome}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(', ')}) r`, valores);
  return JSON.parse(JSON.stringify(rows[0].r));
});

// Um localStorage dividido por abas: `aba()` dá o armazenamento de uma e o `ouvirAbas` dela, que recebe o evento `storage`
// do que as outras mudam, como no navegador.
export function abasDe(arm) {
  const abas = new Set();
  return () => {
    const ouvintes = new Set();
    abas.add(ouvintes);
    const avisar = (key, newValue) => { for (const outra of abas) if (outra !== ouvintes) for (const fn of outra) queueMicrotask(() => fn({ key, newValue })); };
    return {
      armazenamento: {
        getItem: arm.getItem, key: arm.key, get length() { return arm.length; },
        setItem(k, v) { arm.setItem(k, v); avisar(k, String(v)); },
        removeItem(k) { if (arm.getItem(k) !== null) { arm.removeItem(k); avisar(k, null); } },
      },
      ouvirAbas(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); },
    };
  };
}

// A conta do Pessoal no mesmo Postgres, com a forma de `criarApi`. `falha` e `foraDoAr`: como em `comRede`.
export function contaDoBanco(banco, { uid, email }) {
  const q = async (sql, params) => (await banco.como(uid, email, sql, params)).rows.map(l => JSON.parse(JSON.stringify(l)));
  const gravar = async (tabela, linhas, conflito) => {
    const ids = [];
    for (const linha of linhas) {
      const c = Object.keys(linha);
      const mudar = c.filter(n => n !== 'id').map(n => `${n} = excluded.${n}`).join(', ');
      ids.push(...(await q(`insert into ${tabela} (${c.join(', ')}) values (${c.map((_, i) => `$${i + 1}`).join(', ')}) on conflict (id) do ${conflito === 'nada' ? 'nothing' : `update set ${mudar}`} returning id`,
        c.map(n => (linha[n] !== null && typeof linha[n] === 'object' ? JSON.stringify(linha[n]) : linha[n])))).map(l => l.id));
    }
    return ids;
  };
  const metodos = {
    listar: (tabela, { ciclo } = {}) => q(`select * from ${tabela}${ciclo ? ' where ciclo_id = $1' : ''} order by ${tabela === 'ciclos' ? 'inicio, id' : 'data, id'}`, ciclo ? [ciclo] : []),
    salvar: async (tabela, linhas) => { await gravar(tabela, linhas); },
    inserir: (tabela, linhas) => gravar(tabela, linhas, 'nada'),
    async atualizar(tabela, ids, campos, { se = {} } = {}) {
      const c = Object.keys(campos), s = Object.entries(se).filter(([, v]) => v !== null);
      const nulos = Object.keys(se).filter(n => se[n] === null).map(n => ` and ${n} is null`).join('');
      return (await q(`update ${tabela} set ${c.map((n, i) => `${n} = $${i + 2}`).join(', ')} where id = any($1)${s.map(([n], i) => ` and ${n} = $${c.length + i + 2}`).join('')}${nulos} returning id`, [ids, ...c.map(n => campos[n]), ...s.map(([, v]) => v)])).map(l => l.id);
    },
    apagar: async (tabela, ids) => { await q(`delete from ${tabela} where id = any($1)`, [ids]); },
    lerPerfil: async () => (await q('select * from perfis where id = $1', [uid]))[0] ?? null,
    salvarPerfil: async campos => { await gravar('perfis', [{ ...campos, id: uid }]); },
  };
  const rede = comRede((nome, { args }) => metodos[nome](...args));
  return Object.assign(rede, Object.fromEntries(Object.keys(metodos).map(nome => [nome, (...args) => rede.chamar(nome, { args })])));
}
