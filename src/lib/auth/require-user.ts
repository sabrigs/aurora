// Proteção das rotas /api: exige um usuário logado (token do Supabase no header Authorization)
// e limita as chamadas por usuário, para que a API não vire um proxy aberto da cota da TMDB.
import { createClient } from '@supabase/supabase-js';
import { createRateLimiter } from './rate-limit';

const verifier = createClient(
  import.meta.env.PUBLIC_SUPABASE_URL,
  import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

// Tokens já validados ficam em memória por pouco tempo, para não consultar o Supabase a cada chamada.
const TOKEN_TTL_MS = 60 * 1000;
const TOKEN_CACHE_MAX = 1000;
const verified = new Map<string, { userId: string; expires: number }>();

// Janela fixa de 1 minuto por usuário (ver rate-limit.ts).
const userLimiter = createRateLimiter({ limit: 240, windowMs: 60 * 1000, maxKeys: 5000 });

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

// Retorna uma Response de erro (401/429) ou null quando a chamada pode seguir.
export async function requireUser(request: Request): Promise<Response | null> {
  const token = /^Bearer (.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return json({ error: 'unauthorized' }, 401);

  const cached = verified.get(token);
  let userId = cached && cached.expires > Date.now() ? cached.userId : null;
  if (!userId) {
    const { data, error } = await verifier.auth.getUser(token);
    if (error || !data.user) return json({ error: 'unauthorized' }, 401);
    userId = data.user.id;
    if (verified.size >= TOKEN_CACHE_MAX) verified.delete(verified.keys().next().value as string);
    verified.set(token, { userId, expires: Date.now() + TOKEN_TTL_MS });
  }

  const retryAfter = userLimiter(userId);
  if (retryAfter !== null) {
    return json({ error: 'rate_limited' }, 429, { 'retry-after': String(retryAfter) });
  }
  return null;
}
