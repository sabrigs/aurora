import { json, NO_STORE, privateCache } from '../../../../../lib/api/response';
import { authedRoute, parseTitleParams } from '../../../../../lib/api/route';
import { getCardProviders } from '../../../../../lib/streaming/availability';
import { getTitleDetails, toCardDetails } from '../../../../../lib/tmdb/titles';

// Dados resumidos de um título para os cards (backdrop, pôster, nota, duração e gênero). Cacheado pela TMDB client.
export const GET = authedRoute(async ({ params }) => {
  const title = parseTitleParams(params);
  if (!title) return json({ error: 'invalid_title' }, 400, NO_STORE);

  const [details, providers] = await Promise.all([
    getTitleDetails(title.mediaType, title.id),
    getCardProviders(title.mediaType, title.id),
  ]);

  return json(
    {
      // Título e pôster já no idioma da interface (quando a TMDB tem tradução).
      title: details.title,
      backdropPath: details.backdropPath,
      posterPath: details.posterPath,
      voteAverage: details.voteAverage,
      ...toCardDetails(details),
      // Sem `providers` quando a TMDB falhou: o cliente não guarda o card incompleto e a resposta não fica em cache.
      ...(providers ? { providers } : {}),
    },
    200,
    providers ? privateCache(600) : NO_STORE,
  );
});
