import { json, NO_STORE, privateCache } from '../../../../../lib/api/response';
import { authedRoute, parseTitleParams } from '../../../../../lib/api/route';
import { getTitleStreamingProviders } from '../../../../../lib/streaming/availability';

// Marcas de streaming onde o título está disponível (usado pelo filtro de streaming das listas).
// Erro da TMDB não pode virar "sem streamings" em cache: o authedRoute responde 502, sem cache, e o cliente tenta de novo.
export const GET = authedRoute(async ({ params }) => {
  const title = parseTitleParams(params);
  if (!title) return json({ error: 'invalid_title' }, 400, NO_STORE);

  const providers = await getTitleStreamingProviders(title.mediaType, title.id);
  return json({ brands: providers.map((provider) => provider.name) }, 200, privateCache(3600));
});
