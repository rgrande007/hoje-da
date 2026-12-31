// Banco e armazenamento falsos usados pelos testes de sincronização.
// Banco falso: recusa o que o Postgres recusaria (0001_base.sql).
export function apiFalsa() {
  const tabelas = { ciclos: new Map(), lancamentos: new Map() };
  let perfil = null;
  let seq = 0;
  const api = {
    tabelas,
    chamadas: [],
    falha: null, // (chamada) => erro a lançar, ou nada
    semColunas: null, // código do erro enquanto a migração 0002 não foi aplicada, ou null
    async salvar(tabela, linhas) {
      registrar('salvar', tabela, linhas.map(l => l.id));
      if (new Set(linhas.map(l => l.id)).size !== linhas.length) throw new Error('mesma linha duas vezes no upsert');
      if (tabela === 'lancamentos' && linhas.some(l => !tabelas.ciclos.has(l.ciclo_id))) {
        throw new Error('chave estrangeira: ciclo não existe');
      }
      for (const linha of linhas) {
        const antiga = tabelas[tabela].get(linha.id);
        const nova = { ...antiga, ...structuredClone(linha) };
        if (tabela === 'lancamentos' && !antiga) nova.seq = ++seq;
        tabelas[tabela].set(linha.id, nova);
      }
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
    async listar(tabela) {
      registrar('listar', tabela, []);
      return structuredClone([...tabelas[tabela].values()]);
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
  function registrar(metodo, tabela, ids) {
    const chamada = { metodo, tabela, ids };
    const erro = api.falha?.(chamada);
    if (erro) throw erro;
    api.chamadas.push(chamada);
  }
  return api;
}

export const semRede = () => Object.assign(new Error('Failed to fetch'), { semRede: true });
export const falharEm = (metodo, tabela, erro = semRede()) =>
  c => c.metodo === metodo && c.tabela === tabela ? erro : null;

export function memoria() {
  const dados = new Map();
  return {
    getItem: k => dados.has(k) ? dados.get(k) : null,
    setItem: (k, v) => { dados.set(k, String(v)); },
    removeItem: k => { dados.delete(k); },
    get length() { return dados.size; },
    key: i => [...dados.keys()][i] ?? null,
  };
}
