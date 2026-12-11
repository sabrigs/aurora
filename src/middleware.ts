import type { APIContext } from 'astro';
import { defineMiddleware } from 'astro:middleware';
import { createRateLimiter } from './lib/auth/rate-limit';
import { LANG_COOKIE, toLang } from './lib/i18n';
import { requestStore } from './lib/i18n/request-context';
import { REGION_COOKIE, toRegion } from './lib/region';

// As páginas são renderizadas no servidor e várias chamam a TMDB (detalhes, login, onboarding) sem exigir
// login, então qualquer visitante gastaria a cota. Limite por IP; as rotas /api têm o próprio limite por usuário.
// Por instância do servidor: contém abuso simples (para algo global, use também o WAF da Vercel).
const pageLimiter = createRateLimiter({ limit: 120, windowMs: 60 * 1000, maxKeys: 10_000 });

const isPageRequest = (pathname: string) => !pathname.startsWith('/api/') && !pathname.startsWith('/_');

function clientIp(context: APIContext): string | null {
  try {
    return context.clientAddress || null;
  } catch {
    // Sem endereço do cliente (ex.: ambiente sem proxy): não limita.
    return null;
  }
}

// Lê idioma e país dos cookies, expõe em Astro.locals e os deixa disponíveis para as chamadas à TMDB.
export const onRequest = defineMiddleware((context, next) => {
  if (context.request.method === 'GET' && isPageRequest(context.url.pathname)) {
    const ip = clientIp(context);
    const retryAfter = ip ? pageLimiter(ip) : null;
    if (retryAfter !== null) {
      return new Response('Too many requests', {
        status: 429,
        headers: { 'retry-after': String(retryAfter), 'cache-control': 'no-store' },
      });
    }
  }

  const lang = toLang(context.cookies.get(LANG_COOKIE)?.value);
  const region = toRegion(context.cookies.get(REGION_COOKIE)?.value);
  context.locals.lang = lang;
  context.locals.region = region;
  return requestStore.run({ lang, region }, () => next());
});
