// Regras do feed da Home (busca, filtros e deduplicação), sem DOM nem rede: ficam fáceis de testar.
import type { ExploreFilters } from '../ui/explore-filters';

// Parâmetros de /api/explore. `brands` só entra no filtro "Just mine" (streamings do usuário, por marca).
export const buildExploreParams = (options: {
  page: number;
  query: string;
  filters: Pick<ExploreFilters, 'category' | 'streamings'>;
  brands?: string[];
}): URLSearchParams => {
  const { page, query, filters, brands } = options;
  const params = new URLSearchParams({ page: String(page) });

  if (query) {
    params.set('tab', 'search');
    params.set('q', query);
  } else {
    params.set('tab', 'trending');
  }
  if (filters.category !== 'all') params.set('category', filters.category);
  if (filters.streamings === 'mine' && brands && brands.length > 0) params.set('providers', brands.join(','));

  return params;
};

// "Hide content from lists": tira o que já está em alguma lista do usuário (chaves "movie:603").
export const withoutListed = <T extends { mediaType: string; id: number }>(items: T[], listed: Set<string> | null): T[] =>
  listed ? items.filter((item) => !listed.has(`${item.mediaType}:${item.id}`)) : items;

// Texto digitado na busca → termo a pesquisar. `null` = ainda não pesquisar (1 caractere só).
export const searchTerm = (raw: string): string | null => {
  const query = raw.trim();
  return query.length === 1 ? null : query;
};
