import { json, NO_STORE, privateCache } from '../../../../../lib/api/response';
import { authedRoute, parseTmdbId } from '../../../../../lib/api/route';
import { getAiredEpisodes } from '../../../../../lib/tmdb/episodes';

// Episódios já lançados da série (só temporada e número). Usado ao marcar a série inteira como assistida
// e para calcular o próximo episódio dos cards de "Watching".
export const GET = authedRoute(async ({ params }) => {
  const id = parseTmdbId(params.id);
  if (id === null) return json({ error: 'invalid_title' }, 400, NO_STORE);

  return json(await getAiredEpisodes(id), 200, privateCache(3600));
});
