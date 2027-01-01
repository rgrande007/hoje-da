// Acesso ao banco pelo Supabase, no formato que sincronizar.js espera, e entrada e saída da conta.
// Falhas são lançadas; `erro.semRede === true` quando for falta de conexão.

const POR_PAGINA = 1000; // o Supabase não devolve mais que isso por pedido
const POR_GRAVACAO = 500;
const POR_EXCLUSAO = 100; // os ids vão no endereço do pedido, que tem limite de tamanho

// Ordem sem empates: sem ela uma linha poderia se repetir ou faltar entre as páginas.
const ORDEM = { ciclos: ['inicio', 'id'], lancamentos: ['data', 'seq'] };

// Só o que o app usa: menos dados a cada leitura.
const COLUNAS = {
  ciclos: 'id,inicio,dias,valor_livre_centavos,encerrado_em,total_gastos_centavos,total_entradas_centavos,saldo_final_centavos,criado_em',
  lancamentos: 'id,ciclo_id,tipo,valor_centavos,categoria,descricao,data,origem,seq',
};

const SEM_PERMISSAO = '42501'; // código do Postgres para a recusa do acesso por linha

function semRede(erro) {
  erro.semRede = true;
  return erro;
}

// O cliente devolve o erro em vez de lançar; `status` 0 é pedido que nem chegou ao servidor.
async function executar(consulta) {
  const resposta = await consulta;
  if (resposta.error) throw resposta.status === 0 ? semRede(resposta.error) : resposta.error;
  return resposta;
}

function emPartes(lista, tamanho) {
  const partes = [];
  for (let i = 0; i < lista.length; i += tamanho) partes.push(lista.slice(i, i + tamanho));
  return partes;
}

// `uid`: só atende enquanto a sessão for desta pessoa. Outra aba pode trocar a conta, e o que está
// na fila de uma pessoa não pode ser gravado na conta da outra.
export function criarApi(supabase, uid) {
  // Chamada antes de todo pedido, inclusive de cada página ou parte: a conta pode mudar no meio. Sem sessão válida o Supabase o enviaria como anônimo, e a
  // recusa pareceria falta de autorização.
  async function idDaPessoa() {
    // Sem isto, com o token vencido, o cliente insiste por até 30 segundos antes de desistir.
    if (globalThis.navigator?.onLine === false) throw semRede(new Error('Sem conexão'));
    const { data, error } = await supabase.auth.getSession();
    // O mesmo erro serve para conexão perdida (status 0) e servidor fora do ar (5xx).
    if (error) throw error.name === 'AuthRetryableFetchError' && error.status === 0 ? semRede(error) : error;
    if (!data.session) throw new Error('Sessão encerrada');
    if (uid && data.session.user.id !== uid) throw new Error('Sessão de outra pessoa');
    return data.session.user.id;
  }

  return {
    // `ciclo`: só os lançamentos deste ciclo.
    async listar(tabela, { ciclo } = {}) {
      const linhas = [];
      for (;;) {
        await idDaPessoa();
        let consulta = supabase.from(tabela).select(COLUNAS[tabela], { count: 'exact' });
        if (ciclo) consulta = consulta.eq('ciclo_id', ciclo);
        for (const coluna of ORDEM[tabela]) consulta = consulta.order(coluna);
        const { data, count } = await executar(consulta.range(linhas.length, linhas.length + POR_PAGINA - 1));
        linhas.push(...data);
        if (!data.length || linhas.length >= count) return linhas;
      }
    },

    async salvar(tabela, linhas) {
      for (const parte of emPartes(linhas, POR_GRAVACAO)) {
        await idDaPessoa();
        await executar(supabase.from(tabela).upsert(parte, { onConflict: 'id' }));
      }
    },

    // Só o que ainda não está na conta: repetir um envio não desfaz o que mudou lá. Devolve os ids que entraram.
    async inserir(tabela, linhas) {
      const ids = [];
      for (const parte of emPartes(linhas, POR_GRAVACAO)) {
        await idDaPessoa();
        const { data } = await executar(supabase.from(tabela).upsert(parte, { onConflict: 'id', ignoreDuplicates: true }).select('id'));
        ids.push(...data.map(l => l.id));
      }
      return ids;
    },

    // Troca só as colunas de `campos`. Nunca cria: devolve os ids que mudaram. `se`: só nas linhas em que estas colunas
    // ainda têm estes valores, para não passar por cima do que outro aparelho mudou.
    async atualizar(tabela, ids, campos, { se = {} } = {}) {
      const achados = [];
      for (const parte of emPartes(ids, POR_EXCLUSAO)) {
        await idDaPessoa();
        let consulta = supabase.from(tabela).update(campos).in('id', parte);
        for (const [coluna, valor] of Object.entries(se)) consulta = valor === null ? consulta.is(coluna, null) : consulta.eq(coluna, valor);
        const { data } = await executar(consulta.select('id'));
        achados.push(...data.map(l => l.id));
      }
      return achados;
    },

    async apagar(tabela, ids) {
      for (const parte of emPartes(ids, POR_EXCLUSAO)) {
        await idDaPessoa();
        await executar(supabase.from(tabela).delete().in('id', parte));
      }
    },

    async lerPerfil() {
      const id = await idDaPessoa();
      return (await executar(supabase.from('perfis').select('*').eq('id', id).maybeSingle())).data;
    },

    async salvarPerfil(campos) {
      const id = await idDaPessoa();
      await executar(supabase.from('perfis').upsert({ ...campos, id }, { onConflict: 'id' }));
    },

    // As funções da Casa no banco: devolve o que a função respondeu.
    async chamar(nome, args = {}) {
      await idDaPessoa();
      return (await executar(supabase.rpc(nome, args))).data;
    },
  };
}

// Colunas do perfil que vêm da conta Google.
export function dadosDaConta(usuario) {
  const conta = usuario.user_metadata ?? {};
  return { nome: conta.full_name ?? conta.name ?? null, foto_url: conta.avatar_url ?? conta.picture ?? null };
}

// 'liberado' ou 'negado'. Quem está na lista mas entra pela primeira vez ainda não tem perfil,
// e para quem não está o banco também responde "nenhum": só a gravação separa os dois casos.
// `aoLerPerfil` recebe o perfil de quem foi liberado; o recém-criado vem vazio.
export async function verificarAcesso(api, usuario, aoLerPerfil = () => {}) {
  const perfil = await api.lerPerfil();
  if (perfil) {
    aoLerPerfil(perfil);
    return 'liberado';
  }
  try {
    await api.salvarPerfil(dadosDaConta(usuario));
  } catch (erro) {
    if (erro.code === SEM_PERMISSAO) return 'negado';
    throw erro;
  }
  aoLerPerfil({});
  return 'liberado';
}

// Leva a página para o Google; na volta, o cliente reconhece a sessão sozinho.
export async function entrarComGoogle(supabase) {
  if (globalThis.navigator?.onLine === false) throw semRede(new Error('Sem conexão'));
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  });
  if (error) throw error;
}

// `local`: só este aparelho sai; os outros da mesma pessoa continuam dentro. A sessão é apagada
// daqui mesmo sem rede, então um erro do servidor não impede a saída.
export async function sair(supabase) {
  await supabase.auth.signOut({ scope: 'local' });
}
