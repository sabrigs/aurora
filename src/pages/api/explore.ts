import { json, NO_STORE, privateCache } from '../../lib/api/response';
import { authedRoute } from '../../lib/api/route';
import { getCardProviders, getTitleStreamingProviders } from '../../lib/streaming/availability';
import { EMPTY_CARD_DETAILS, getCardDetails, getTrending, searchTitles, type TitlePage } from '../../lib/tmdb/titles';
import { isMediaType } from '../../lib/types';

const MAX_PAGE = 500;
const MAX_QUERY_LENGTH = 100;
const MAX_BRANDS = 30;
const MAX_BRAND_LENGTH = 40;

// Feed do Explore (trending) e busca, paginados para o scroll infinito.
// Filtros opcionais: `category` (movie | tv) e `providers` (marcas de streaming, separadas por vírgula):
// com `providers`, só voltam títulos disponíveis em algum deles no país da pessoa.
export const GET = authedRoute(async ({ url }) => {
  const tab = url.searchParams.get('tab');
  const page = Math.min(Math.max(Number(url.searchParams.get('page') ?? '1') || 1, 1), MAX_PAGE);

  const categoryParam = url.searchParams.get('category');
  const category = isMediaType(categoryParam) ? categoryParam : undefined;

  const providersParam = url.searchParams.get('providers');
  // Compara pela marca (ex.: "HBO Max"), não pelo id: a TMDB tem ids diferentes para a mesma marca.
  const providerBrands = providersParam
    ? new Set(
        providersParam
          .split(',')
          .map((name) => name.trim())
          .filter((name) => name.length > 0 && name.length <= MAX_BRAND_LENGTH)
          .slice(0, MAX_BRANDS),
      )
    : null;

  let result: TitlePage;
  switch (tab) {
    case 'trending':
      result = await getTrending(page, category);
      break;
    case 'search': {
      const query = (url.searchParams.get('q') ?? '').trim();
      if (query.length === 0 || query.length > MAX_QUERY_LENGTH) {
        return json({ error: 'invalid_query' }, 400, NO_STORE);
      }
      result = await searchTitles(query, page, category);
      break;
    }
    default:
      return json({ error: 'invalid_tab' }, 400, NO_STORE);
  }

  // Duração e gênero não vêm nas listagens: busca nos detalhes (cacheados).
  // Se alguma busca falhar, o card segue sem esses dados, mas sem a lista de streamings (o cliente só guarda
  // no cache local cards com `providers`) e a resposta não fica em cache: o erro não vira "sem dados" por horas.
  let degraded = false;
  const enriched = await Promise.all(
    result.items.map(async (item) => {
      // Filtro "Just mine": descarta o título se nenhum dos streamings do usuário o oferece.
      if (providerBrands) {
        const available = await getTitleStreamingProviders(item.mediaType, item.id).catch(() => {
          degraded = true;
          return [];
        });
        if (!available.some((provider) => providerBrands.has(provider.name))) return null;
      }

      const [providers, details] = await Promise.all([
        getCardProviders(item.mediaType, item.id),
        getCardDetails(item.mediaType, item.id),
      ]);

      if (!providers || !details) degraded = true;
      return { ...item, ...(details ?? EMPTY_CARD_DETAILS), ...(providers && details ? { providers } : {}) };
    }),
  );

  const items = enriched.filter((item) => item !== null);

  // Catálogo muda devagar: o navegador reaproveita a resposta por 5 minutos (evita refazer tudo ao atualizar a página).
  // Resposta incompleta (falha parcial na TMDB) não é reaproveitada.
  return json({ ...result, items }, 200, degraded ? NO_STORE : privateCache(300));
});
