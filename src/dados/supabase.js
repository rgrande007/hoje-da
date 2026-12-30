// Cliente do Supabase, ou null sem as variáveis de ambiente: aí o app é só local, sem login.
import { createClient } from '@supabase/supabase-js';
import { CHAVE_SESSAO } from './cache.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const chave = import.meta.env.VITE_SUPABASE_ANON_KEY;

// `pkce`: na volta do Google o endereço traz um código de uso único, não os tokens da sessão.
export const supabase = url && chave
  ? createClient(url, chave, { auth: { flowType: 'pkce', storageKey: CHAVE_SESSAO } })
  : null;
