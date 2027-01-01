// Postgres embutido (PGlite) com o mínimo que o Supabase já fornece,
// para testar as migrações e o acesso por linha sem Docker.
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const PASTA_MIGRACOES = new URL('../../supabase/migrations/', import.meta.url);

// No Supabase real isto existe antes de qualquer migração. Os privilégios
// padrão imitam o projeto real, que libera tabelas e funções novas do schema public
// para anon e authenticated: a migração precisa revogar o que não quer.
export const AMBIENTE_SUPABASE = `
  create role anon nologin;
  create role authenticated nologin;

  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.jwt() returns jsonb language sql stable as $$
    select nullif(current_setting('request.jwt.claims', true), '')::jsonb
  $$;
  create function auth.uid() returns uuid language sql stable as $$
    select (auth.jwt() ->> 'sub')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;

  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;

  create publication supabase_realtime;
`;

// `ate`: para na migração com este nome; as seguintes entram com `migrar()`.
export async function criarBanco({ ate } = {}) {
  const db = new PGlite();
  await db.exec(AMBIENTE_SUPABASE);

  const migracoes = (await readdir(PASTA_MIGRACOES)).filter(n => n.endsWith('.sql')).sort();
  const aplicar = async nomes => {
    for (const nome of nomes) await db.exec(await readFile(new URL(nome, PASTA_MIGRACOES), 'utf8'));
  };
  await aplicar(migracoes.filter(nome => !ate || nome <= ate));

  return {
    // Um texto com vários comandos, de uma vez, como no editor do Supabase.
    executar: sql => db.exec(sql),
    migrar: () => aplicar(migracoes.filter(nome => nome > ate)),

    // Roda como um usuário da API: logado (authenticated) ou, sem uid, anon.
    como(uid, email, sql, params = []) {
      return db.transaction(async tx => {
        await tx.query(`set local role ${uid ? 'authenticated' : 'anon'}`);
        const claims = uid ? JSON.stringify({ sub: uid, email, role: 'authenticated' }) : '';
        await tx.query("select set_config('request.jwt.claims', $1, true)", [claims]);
        return tx.query(sql, params);
      });
    },

    // Sem restrição: preparação e conferência dos testes.
    admin(sql, params = []) {
      return db.query(sql, params);
    },
  };
}
