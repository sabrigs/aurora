import type { AwardItem } from './types';

// Mais recente primeiro; sem ano vai para o fim; empate (vencedores dividindo a edição) por ID, para o JSON ficar estável.
export const byYearDesc = (a: AwardItem, b: AwardItem): number => {
  if (a.year !== b.year) {
    if (a.year === null) return 1;
    if (b.year === null) return -1;
    return b.year - a.year;
  }
  return a.tmdbId - b.tmdbId;
};

// Guarda o item por ID da TMDB. Quem ganhou mais de uma vez (séries com vários Emmys) fica uma vez só, com o ano da
// vitória mais recente; um item sem título ou sem ano aproveita o que a outra linha trouxe.
export const addItem = (items: Map<number, AwardItem>, item: AwardItem) => {
  const known = items.get(item.tmdbId);
  if (!known) {
    items.set(item.tmdbId, { ...item });
    return;
  }
  if (item.year !== null && (known.year === null || item.year > known.year)) known.year = item.year;
  known.title ??= item.title;
};
