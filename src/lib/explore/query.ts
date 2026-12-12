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

// A TMDB repete títulos entre as páginas de "trending" e de busca (a lista muda entre uma página e outra): fica só a
// primeira aparição, contando também o que já está na tela (`shown`). Tipo e id juntos: filme e série podem ter o mesmo id.
export const withoutDuplicates = <T extends { mediaType: string; id: number }>(items: T[], shown: readonly T[] = []): T[] => {
  const seen = new Set(shown.map((item) => `${item.mediaType}:${item.id}`));
  return items.filter((item) => {
    const key = `${item.mediaType}:${item.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// Texto digitado na busca → termo a pesquisar. `null` = ainda não pesquisar (1 caractere só).
export const searchTerm = (raw: string): string | null => {
  const query = raw.trim();
  return query.length === 1 ? null : query;
};
