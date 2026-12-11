import { describe, expect, it } from 'vitest';
import { addItem, byYearDesc } from './items';
import type { AwardItem } from './types';

describe('addItem', () => {
  it('quem ganhou mais de uma vez fica uma vez só, com o ano mais recente', () => {
    const items = new Map<number, AwardItem>();
    addItem(items, { tmdbId: 1, year: 2020, title: 'Succession' });
    addItem(items, { tmdbId: 1, year: 2023, title: 'Succession' });
    addItem(items, { tmdbId: 1, year: 2022, title: 'Succession' });
    expect([...items.values()]).toEqual([{ tmdbId: 1, year: 2023, title: 'Succession' }]);
  });

  it('aproveita ano e título que só a outra linha trouxe', () => {
    const items = new Map<number, AwardItem>();
    addItem(items, { tmdbId: 2, year: null, title: null });
    addItem(items, { tmdbId: 2, year: 1999, title: 'X' });
    expect(items.get(2)).toEqual({ tmdbId: 2, year: 1999, title: 'X' });
  });
});

describe('byYearDesc', () => {
  it('mais recente primeiro, sem ano no fim, empate por ID', () => {
    const items: AwardItem[] = [
      { tmdbId: 30, year: 1982, title: null },
      { tmdbId: 20, year: null, title: null },
      { tmdbId: 40, year: 2025, title: null },
      { tmdbId: 10, year: 1982, title: null },
    ];
    expect(items.sort(byYearDesc).map((item) => item.tmdbId)).toEqual([40, 10, 30, 20]);
  });
});
