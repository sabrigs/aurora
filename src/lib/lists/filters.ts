// Filtros e textos da tela de uma lista, sem DOM nem rede: ficam fáceis de testar.
import { seriesStatusTag } from '../tmdb/format';
import type { MediaType } from '../types';

export type StatusTone = 'ongoing' | 'ended';

// Liga ou desliga um valor numa lista de chips marcados.
export const toggle = <T>(list: T[], value: T): T[] =>
  list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];

// Chips de streaming: dentro do grupo vale "qualquer um". Nada marcado = sem filtro.
// `available[i]` são as marcas em que o item i está disponível.
export const filterByBrands = <T>(items: T[], available: Set<string>[], selected: string[]): T[] =>
  selected.length === 0 ? items : items.filter((_, index) => selected.some((brand) => available[index].has(brand)));

// Chips de situação da série: filmes e títulos sem situação ficam de fora quando há chip marcado.
export const filterByStatus = <T extends { mediaType: MediaType }>(
  items: T[],
  statuses: (string | null | undefined)[],
  selected: StatusTone[],
): T[] =>
  selected.length === 0
    ? items
    : items.filter((item, index) => {
        const tone = seriesStatusTag(item.mediaType, statuses[index])?.tone;
        return tone !== undefined && (selected as string[]).includes(tone);
      });

export interface EpisodeId {
  seasonNumber: number;
  episodeNumber: number;
}

// Progresso de uma série: quantos episódios lançados já foram vistos e qual é o próximo.
// `watched` é o conjunto de chaves "temporada:episódio".
export const seriesProgress = (
  aired: EpisodeId[],
  watched: Set<string>,
): { done: number; total: number; next: EpisodeId | null } | null => {
  if (aired.length === 0) return null;
  const key = (episode: EpisodeId) => `${episode.seasonNumber}:${episode.episodeNumber}`;
  return {
    done: aired.filter((episode) => watched.has(key(episode))).length,
    total: aired.length,
    next: aired.find((episode) => !watched.has(key(episode))) ?? null,
  };
};
