import { json, NO_STORE, privateCache } from '../../../../../../lib/api/response';
import { authedRoute, parseTmdbId } from '../../../../../../lib/api/route';
import { getSeasonEpisodes } from '../../../../../../lib/tmdb/episodes';

const MAX_SEASON = 1000;

// Episódios de uma temporada de série (usado pela seção "Episodes" da tela de detalhes). Cacheado pela TMDB client.
export const GET = authedRoute(async ({ params }) => {
  const id = parseTmdbId(params.id);
  const seasonNumber = Number(params.n);
  if (id === null || !Number.isInteger(seasonNumber) || seasonNumber < 1 || seasonNumber > MAX_SEASON) {
    return json({ error: 'invalid_season' }, 400, NO_STORE);
  }

  // A TMDB responde 404 para série ou temporada que não existe (o authedRoute converte em 404).
  return json({ episodes: await getSeasonEpisodes(id, seasonNumber) }, 200, privateCache(3600));
});
