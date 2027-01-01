// Junta 0003 a 0006 num texto só, para colar no editor do Supabase: entra tudo, ou nada. Não abre conexão nenhuma.
// Executar: node scripts/montar-ligar-casa.mjs <arquivo de saída>
// Sem a transação, parar no meio deixa tabelas novas sem acesso por linha: ver tests/banco/casa-ligar.test.mjs.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DIGITAL = ['perfis', 'ciclos', 'lancamentos'].map(t => `(select md5(coalesce(string_agg(t::text, '|' order by id), '')) from public.${t} t)`).join(" || ");

// `textos`: o conteúdo das migrações, em ordem. A trava no começo faz uma gravação do app esperar, e não falhar; `lock_timeout`
// desiste, sem mudar nada, se outra conexão estiver segurando as tabelas.
export const montar = textos => `begin;
set local lock_timeout = '5s';
lock table public.perfis, public.ciclos, public.lancamentos in share row exclusive mode;
create temp table antes_da_casa on commit drop as select ${DIGITAL} as digital;
${textos.join('\n')}
do $$ begin
  if (select digital from antes_da_casa) is distinct from ${DIGITAL} then
    raise exception 'O Pessoal mudou: nada foi gravado';
  end if;
end $$;
commit;
`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const pasta = new URL('../supabase/migrations/', import.meta.url);
  const nomes = readdirSync(pasta).filter(n => /^000[3-6]_.*\.sql$/.test(n)).sort();
  if (nomes.length !== 4 || !process.argv[2]) throw new Error(`Esperava 0003 a 0006 e o arquivo de saída; achei ${nomes.join(', ')}`);
  writeFileSync(process.argv[2], montar(nomes.map(n => readFileSync(new URL(n, pasta), 'utf8'))));
  console.log(`${nomes.join(', ')} em ${process.argv[2]}`);
}
