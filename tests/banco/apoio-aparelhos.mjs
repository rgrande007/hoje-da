// O app sem a tela, para pôr vários aparelhos contra o banco de verdade: cada um com as abas dele, respostas que se perdem, o app
// fechado à força em qualquer gravação, e outro aparelho agindo no meio de um pedido.
import { createRequire } from 'node:module';
import { abasDe, apiDoBanco, contaDoBanco, memoria, pessoa } from '../apoio-casa.mjs';
import { criarBanco } from './pg.mjs';
import { criarLadoDoMeu, criarLancador, semOItem } from '../../src/casa/lancar.js';
import { criarCasaSync } from '../../src/dados/casaSync.js';
import { criarSincronizador } from '../../src/dados/sessaoSync.js';

const { carregar } = createRequire(import.meta.url)('../extrair.js');
const { aplicarEdicao } = carregar(['aplicarEdicao', 'dataEditadaISO', 'dataLancamentoISO', 'fmtDateKey']);

export const [A, B] = ['a', 'b'].map(pessoa);
export const AGORA = Date.parse('2027-04-12T15:00:00Z'), CASA = '10000000-0000-4000-8000-00000000000a';
const ciclo = quem => quem.uid.replace(/^0/, '3');
const novoId = (n => () => `40000000-0000-4000-8000-${String(++n).padStart(12, '0')}`)(0);
export const campos = (r = {}) => ({ valor: 4800, categoria: 'mercado', descricao: 'feira', dia: '2027-04-12', pagoPor: A.uid, area: 'casa', ...r });
export const perder = (nome, como, vezes = 1) => n => (n === nome && vezes-- > 0 ? como : null);

// Duas pessoas com ciclo aberto, na mesma casa (`casa: false`: sem casa nenhuma).
export async function mundo({ casa = true } = {}) {
  const banco = await criarBanco();
  const admin = async (sql, params) => (await banco.admin(sql, params)).rows;
  await admin("create or replace function privado.hoje() returns date language sql stable set search_path = '' as $$ select date '2027-04-12' $$");
  for (const q of [A, B]) {
    await admin('insert into auth.users (id, email) values ($1, $2) on conflict do nothing', [q.uid, q.email]);
    await admin('insert into privado.emails_autorizados values ($1) on conflict do nothing', [q.email]);
    await banco.como(q.uid, q.email, 'insert into perfis (id) values ($1) on conflict do nothing', [q.uid]);
    await banco.como(q.uid, q.email, "insert into ciclos (id, dono, valor_livre_centavos, inicio, dias) values ($1, $2, 300000, '2027-04-01T03:00:00Z', 30)", [ciclo(q), q.uid]);
  }
  if (casa) {
    await apiDoBanco(banco, A).chamar('casa_criar', { p_id: CASA, p_nome: 'Pessoa Um', p_foto: null, p_dia_inicio: 1, p_dia_acerto: 10, p_meta: null });
    await admin('insert into casa_membros (casa_id, pessoa, posicao, nome) values ($1, $2, 2, $3)', [CASA, B.uid, 'Outra Pessoa']);
    await admin("update casa_meses set inicio = '2027-04-01', fim = '2027-04-30'");
  }
  return {
    banco, admin,
    async noBanco() {
      const [{ j }] = await admin(`select json_build_object('meus', coalesce((select json_agg(l order by id) from lancamentos l), '[]'),
        'casa', coalesce((select json_agg(l order by id) from casa_lancamentos l), '[]'), 'resolver', coalesce((select json_agg(l order by id) from casa_resolver l), '[]')) j`);
      return j;
    },
    async mes(aberto) {
      await (aberto ? admin("update casa_meses set estado = 'aberto', versao = versao + 1") : admin(
        "update casa_meses set estado = 'fechado', versao = versao + 1, pessoa_1 = $1, pessoa_2 = $2, pago_1_centavos = 0, pago_2_centavos = 0, fechado_por = $1, fechado_em = now()", [A.uid, B.uid]));
      await admin('update casa_sinais set versao = versao + 1');
    },
  };
}

// Um navegador: o armazenamento e as travas, divididos pelas abas.
export function navegador() { const arm = memoria(); return { arm, aba: abasDe(arm), travas: {} }; }

// Uma aba do app. `antes(nome, quando, aba)`: chamada em volta de cada pedido. `morrer()`: nada mais é gravado nem respondido, e as
// travas dela se soltam. `t.morreNa`: morre ao chegar a essa gravação.
export async function abrirAba(m, quem, nav, { antes, offline = false } = {}) {
  const aba = nav.aba(), t = { morto: false, gravacoes: 0, morreNa: Infinity }, nunca = () => new Promise(() => {});
  let ap = null, soltar;
  const morte = new Promise(r => { soltar = r; });
  const morrer = () => { t.morto = true; soltar(); };
  const pode = () => { if (++t.gravacoes >= t.morreNa) morrer(); return !t.morto; };
  const a0 = aba.armazenamento;
  const arm = { getItem: a0.getItem, key: a0.key, get length() { return a0.length; }, setItem(k, v) { if (pode()) a0.setItem(k, v); }, removeItem(k) { if (pode()) a0.removeItem(k); } };
  const trava = nome => fn => {
    const r = (nav.travas[nome] ?? Promise.resolve()).then(() => (t.morto ? nunca() : fn()));
    nav.travas[nome] = Promise.race([r.catch(() => {}), morte]);
    return r;
  };
  const conta = contaDoBanco(m.banco, quem), rede = apiDoBanco(m.banco, quem);
  for (const api of [conta, rede]) {
    const chamar = api.chamar;
    api.chamar = async (nome, args) => {
      if (t.morto) return nunca();
      await antes?.(nome, 'antes', ap);
      if (t.morto) return nunca();
      let r;
      try { r = await chamar(nome, args); } catch (e) { if (t.morto) return nunca(); throw e; }
      await antes?.(nome, 'depois', ap);
      if (t.morto) return nunca();
      return r?.agora ? { ...r, agora: new Date(AGORA).toISOString() } : r; // o relógio do banco é o de verdade; o dos testes, não
    };
  }
  for (const n of ['listar', 'salvar', 'inserir', 'atualizar', 'apagar', 'lerPerfil', 'salvarPerfil']) conta[n] = (...args) => conta.chamar(n, { args });
  conta.foraDoAr = rede.foraDoAr = offline;
  const sinc = criarSincronizador({ api: conta, armazenamento: arm, uid: quem.uid, comTrava: trava('pessoal') });
  let estado;
  const mostrar = novo => { for (let n = 0; n < 5 && novo !== estado; n++) { estado = novo; novo = sinc.registrarMudanca(novo); } };
  const chave = `hd_estado_${quem.uid}`;
  if (!nav.arm.getItem(chave)) await sinc.abrir();
  mostrar(JSON.parse(nav.arm.getItem(chave)));
  sinc.assinar(() => {});
  async function sincronizar() {
    const { estado: novo, erro } = await sinc.sincronizarAgora();
    if (novo && sinc.podeSubstituir(estado)) mostrar(novo);
    return erro;
  }
  const casa = criarCasaSync({ api: rede, armazenamento: arm, uid: quem.uid, relogio: () => AGORA, ouvirAbas: aba.ouvirAbas, comTrava: trava('casa') });
  const lado = criarLadoDoMeu({ sinc, ler: () => estado, mostrar, sincronizar, aplicarEdicao });
  const lancador = criarLancador({ casa, uid: quem.uid, meu: lado });
  // O efeito do App: o que já é da Casa sai do Pessoal deste aparelho.
  let visto = null;
  const limpar = () => {
    if (t.morto) return;
    const ids = lancador.jaSaoDaCasa(estado);
    for (const id of ids) lado.mudar(semOItem(id));
    if (ids.length) sincronizar();
  };
  casa.assinar(s => { if (s.retrato !== visto) { visto = s.retrato; queueMicrotask(limpar); } });
  const gravar = novo => { if (sinc.guardar(novo)) mostrar(novo); };
  ap = {
    quem, nav, casa, sinc, conta, rede, lancador, sincronizar, t, morrer, morte,
    get estado() { return estado; },
    async acalmar() { await casa.sincronizar(); limpar(); await sincronizar(); await sincronizar(); },
    lancarNoMeu(c) {
      const id = novoId();
      gravar({ ...estado, transacoes: [{ id, tipo: 'gasto', valor: c.valor / 100, categoria: c.categoria, descricao: c.descricao, data: new Date(AGORA).toISOString() }, ...estado.transacoes] });
      return id;
    },
    apagarNoMeu(id) { gravar(semOItem(id)(estado)); },
    noMeu: id => estado.transacoes.find(x => x.id === id),
    naCasa: id => casa.situacao().retrato.lancamentos.find(l => l.id === id),
    falhar(f) { conta.falha = rede.falha = f; },
    naRede(sim) { conta.foraDoAr = rede.foraDoAr = !sim; },
  };
  limpar();
  await Promise.race([Promise.all([casa.sincronizar(), sincronizar()]), morte]);
  return ap;
}
