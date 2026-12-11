import { describe, expect, it } from 'vitest';
import { filterByBrands, filterByStatus, seriesProgress, toggle } from './filters';

describe('toggle', () => {
  it('liga e desliga sem mutar a lista original', () => {
    const list = ['a'];
    expect(toggle(list, 'b')).toEqual(['a', 'b']);
    expect(toggle(['a', 'b'], 'a')).toEqual(['b']);
    expect(list).toEqual(['a']);
  });
});

describe('filterByBrands', () => {
  const items = ['x', 'y', 'z'];
  const available = [new Set(['Netflix']), new Set(['HBO Max']), new Set(['Netflix', 'HBO Max'])];

  it('sem chip marcado, não filtra', () => {
    expect(filterByBrands(items, available, [])).toBe(items);
  });

  it('dentro do grupo vale "qualquer um"', () => {
    expect(filterByBrands(items, available, ['Netflix'])).toEqual(['x', 'z']);
    expect(filterByBrands(items, available, ['Netflix', 'HBO Max'])).toEqual(['x', 'y', 'z']);
  });
});

describe('filterByStatus', () => {
  const items = [
    { mediaType: 'tv', name: 'no ar' },
    { mediaType: 'tv', name: 'encerrada' },
    { mediaType: 'movie', name: 'filme' },
    { mediaType: 'tv', name: 'sem situação' },
  ] as const;
  const statuses = ['Returning Series', 'Ended', 'Ended', undefined];

  it('sem chip marcado, não filtra', () => {
    expect(filterByStatus([...items], statuses, [])).toHaveLength(4);
  });

  it('filmes e títulos sem situação ficam de fora quando há chip', () => {
    expect(filterByStatus([...items], statuses, ['ended']).map((item) => item.name)).toEqual(['encerrada']);
    expect(filterByStatus([...items], statuses, ['ongoing']).map((item) => item.name)).toEqual(['no ar']);
    expect(filterByStatus([...items], statuses, ['ongoing', 'ended']).map((item) => item.name)).toEqual(['no ar', 'encerrada']);
  });
});

describe('seriesProgress', () => {
  const aired = [
    { seasonNumber: 1, episodeNumber: 1 },
    { seasonNumber: 1, episodeNumber: 2 },
    { seasonNumber: 2, episodeNumber: 1 },
  ];

  it('sem episódios lançados, não há progresso', () => {
    expect(seriesProgress([], new Set())).toBeNull();
  });

  it('conta vistos e aponta o primeiro que falta', () => {
    expect(seriesProgress(aired, new Set(['1:1', '2:1']))).toEqual({
      done: 2,
      total: 3,
      next: { seasonNumber: 1, episodeNumber: 2 },
    });
  });

  it('tudo visto: sem próximo', () => {
    expect(seriesProgress(aired, new Set(['1:1', '1:2', '2:1']))).toEqual({ done: 3, total: 3, next: null });
  });
});
