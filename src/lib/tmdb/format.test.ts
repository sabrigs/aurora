import { describe, expect, it } from 'vitest';
import { cardMetaRows, formatDate, formatRuntime, formatYears, providerPillWidth, seriesStatusTag } from './format';

describe('formatRuntime', () => {
  it('formata horas e minutos', () => {
    expect(formatRuntime(136)).toBe('2h 16min');
    expect(formatRuntime(60)).toBe('1h 0min');
    expect(formatRuntime(45)).toBe('45min');
  });

  it('sem duração, devolve null', () => {
    expect(formatRuntime(null)).toBeNull();
    expect(formatRuntime(undefined)).toBeNull();
    expect(formatRuntime(0)).toBeNull();
  });
});

describe('formatYears', () => {
  it('filme mostra só o ano', () => {
    expect(formatYears({ mediaType: 'movie', year: 1999, lastSeasonYear: null })).toBe('1999');
  });

  it('série mostra o intervalo quando a última temporada é de outro ano', () => {
    expect(formatYears({ mediaType: 'tv', year: 2008, lastSeasonYear: 2013 })).toBe('2008 - 2013');
    expect(formatYears({ mediaType: 'tv', year: 2008, lastSeasonYear: 2008 })).toBe('2008');
  });

  it('sem ano, devolve null', () => {
    expect(formatYears({ mediaType: 'movie', year: null, lastSeasonYear: null })).toBeNull();
  });
});

describe('cardMetaRows', () => {
  it('filme: categoria, ano e duração; gênero e nota', () => {
    const rows = cardMetaRows(
      { mediaType: 'movie', year: 1999, runtime: 136, genre: 'Action', voteAverage: 8.26 },
      'en',
    );
    expect(rows).toEqual([['Movie', '1999', '2h 16min'], ['Action', '★ 8.3']]);
  });

  it('série: temporadas no lugar da duração', () => {
    const rows = cardMetaRows(
      { mediaType: 'tv', year: 2008, lastSeasonYear: 2013, runtime: 47, seasons: 5, genre: 'Drama', voteAverage: 9 },
      'en',
    );
    expect(rows[0]).toEqual(['Series', '2008 - 2013', '5 seasons']);
  });

  it('descarta linhas vazias e traduz', () => {
    expect(cardMetaRows({ mediaType: 'movie' }, 'pt-BR')).toEqual([['Filme']]);
  });
});

describe('seriesStatusTag', () => {
  it('só séries têm tag, com o tom da situação', () => {
    expect(seriesStatusTag('movie', 'Ended', 'en')).toBeNull();
    expect(seriesStatusTag('tv', 'Returning Series', 'en')?.tone).toBe('ongoing');
    expect(seriesStatusTag('tv', 'In Production', 'en')?.tone).toBe('ongoing');
    expect(seriesStatusTag('tv', 'Ended', 'en')?.tone).toBe('ended');
    expect(seriesStatusTag('tv', 'Canceled', 'en')?.tone).toBe('canceled');
    expect(seriesStatusTag('tv', 'Planned', 'en')).toBeNull();
  });
});

describe('formatDate', () => {
  it('usa a data do calendário, sem deslocar pelo fuso', () => {
    expect(formatDate('2026-10-29', 'en')).toBe('Oct 29, 2026');
    expect(formatDate('2026-01-01', 'en')).toBe('Jan 1, 2026');
  });
});

describe('providerPillWidth', () => {
  it('cresce com os logos e conta o "+" a partir do quarto', () => {
    expect(providerPillWidth(0)).toBe(0);
    expect(providerPillWidth(1)).toBe(40);
    expect(providerPillWidth(3)).toBe(72);
    expect(providerPillWidth(4)).toBe(88);
    expect(providerPillWidth(9)).toBe(88);
  });
});
