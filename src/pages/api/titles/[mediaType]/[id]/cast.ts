import { json, NO_STORE, privateCache } from '../../../../../lib/api/response';
import { authedRoute, parseTitleParams } from '../../../../../lib/api/route';
import { getFullCast } from '../../../../../lib/tmdb/titles';

// Elenco completo do título (botão "Show all" da seção Cast). Cacheado pela TMDB client.
export const GET = authedRoute(async ({ params }) => {
  const title = parseTitleParams(params);
  if (!title) return json({ error: 'invalid_title' }, 400, NO_STORE);

  return json({ cast: await getFullCast(title.mediaType, title.id) }, 200, privateCache(3600));
});
