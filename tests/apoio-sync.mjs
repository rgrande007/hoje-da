// O banco compara instantes, não o texto da data.
const igual = (a, b) => a === b || (typeof a === 'string' && typeof b === 'string' && /^\d{4}-/.test(a) && new Date(a).getTime() === new Date(b).getTime());
// Banco e armazenamento falsos usados pelos testes de sincronização.
// Banco falso: recusa o que o Postgres recusaria (0001_base.sql).
export function apiFalsa() {
  const tabelas = { ciclos: new Map(), lancamentos: new Map() };
  let perfil = null;
  let seq = 0;
  const api = {
    tabelas,
    chamadas: [],
    agora: Date.now, // de onde sai `criado_em`
    falha: null, // (chamada) => erro a lançar, ou nada
    semColunas: null, // código do erro enquanto a migração 0002 não foi aplicada, ou null
    async salvar(tabela, linhas) {
      registrar('salvar', tabela, linhas.map(l => l.id));
      if (new Set(linhas.map(l => l.id)).size !== linhas.length) throw new Error('mesma linha duas vezes no upsert');
      semCiclo(tabela, linhas);
      gravar(tabela, linhas);
    },
    // `inserir` e `atualizar` também ficam em `chamadas` como 'salvar': são as gravações da fila.
    async inserir(tabela, linhas) {
      registrar('salvar', tabela, linhas.map(l => l.id));
      semCiclo(tabela, linhas);
      const novas = linhas.filter(l => !tabelas[tabela].has(l.id));
      gravar(tabela, novas);
      return novas.map(l => l.id);
    },
    async atualizar(tabela, ids, campos, { se = {} } = {}) {
      registrar('salvar', tabela, ids, campos);
      const achadas = ids.map(id => tabelas[tabela].get(id)).filter(l => l && Object.entries(se).every(([c, v]) => igual(l[c] ?? null, v)));
      if (campos.ciclo_id && achadas.length) semCiclo(tabela, [campos]);
      for (const l of achadas) Object.assign(l, structuredClone(campos));
      return achadas.map(l => l.id);
    },
    async apagar(tabela, ids) {
      registrar('apagar', tabela, ids);
      for (const id of ids) {
        tabelas[tabela].delete(id);
        if (tabela !== 'ciclos') continue;
        for (const l of [...tabelas.lancamentos.values()]) {
          if (l.ciclo_id === id) tabelas.lancamentos.delete(l.id);
        }
      }
    },
    async listar(tabela, { ciclo } = {}) {
      registrar(ciclo ? 'listarCiclo' : 'listar', tabela, []);
      return structuredClone([...tabelas[tabela].values()].filter(l => !ciclo || l.ciclo_id === ciclo));
    },
    async lerPerfil() {
      registrar('lerPerfil', 'perfis', []);
      // Com a migração, as colunas existem vazias desde o começo; sem ela, nem aparecem.
      return perfil && { ...(!api.semColunas && { planejado_categorias: {}, grupos_categorias: {} }), ...structuredClone(perfil) };
    },
    async salvarPerfil(campos) {
      const nova = Object.keys(campos).find(c => ['planejado_categorias', 'grupos_categorias'].includes(c));
      if (api.semColunas && nova) throw Object.assign(new Error(`Could not find the '${nova}' column of 'perfis' in the schema cache`), { code: api.semColunas });
      registrar('salvarPerfil', 'perfis', []);
      perfil = { ...perfil, ...campos };
    },
    copia: () => structuredClone({
      ciclos: [...tabelas.ciclos.values()], lancamentos: [...tabelas.lancamentos.values()], perfil,
    }),
  };
  function semCiclo(tabela, linhas) {
    if (tabela !== 'lancamentos' || linhas.every(l => tabelas.ciclos.has(l.ciclo_id))) return;
    throw Object.assign(new Error('row-level security: ciclo não existe'), { code: '42501' }); // como o banco responde à pessoa
  }
  function gravar(tabela, linhas) {
    for (const linha of linhas) {
      const antiga = tabelas[tabela].get(linha.id);
      const nova = { ...(!antiga && { criado_em: new Date(api.agora()).toISOString() }), ...antiga, ...structuredClone(linha) };
      if (tabela === 'lancamentos' && !antiga) nova.seq = ++seq;
      tabelas[tabela].set(linha.id, nova);
    }
  }
  function registrar(metodo, tabela, ids, campos) {
    const chamada = { metodo, tabela, ids, ...(campos && { campos }) };
    const erro = api.falha?.(chamada);
    if (erro) throw erro;
    api.chamadas.push(chamada);
  }
  return api;
}

export const semRede = () => Object.assign(new Error('Failed to fetch'), { semRede: true });
export const falharEm = (metodo, tabela, erro = semRede()) =>
  c => c.metodo === metodo && c.tabela === tabela ? erro : null;

// O que está gravado, sem a marca da gravação (`vez`, ver lerBase em sessaoSync.js).
export function guardado(arm, chave) {
  const valor = JSON.parse(arm.getItem(chave));
  if (valor && !Array.isArray(valor)) delete valor.vez;
  return valor;
}

export function memoria(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    getItem: k => dados.has(k) ? dados.get(k) : null,
    setItem: (k, v) => { dados.set(k, String(v)); },
    removeItem: k => { dados.delete(k); },
    get length() { return dados.size; },
    key: i => [...dados.keys()][i] ?? null,
  };
}
