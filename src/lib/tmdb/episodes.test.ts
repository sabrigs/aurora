import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./client', () => ({ tmdbFetch: vi.fn() }));

import { tmdbFetch } from './client';
import { getAiredEpisodes, getSeriesSeasons } from './episodes';

const mockedFetch = vi.mocked(tmdbFetch);

// Responde por caminho, como a TMDB.
const respondWith = (routes: Record<string, unknown>) =>
  mockedFetch.mockImplementation(async (path: string) => {
    if (!(path in routes)) throw new Error(`rota inesperada: ${path}`);
    return routes[path] as never;
  });

const season = (season_number: number, episode_count: number, air_date: string | null = '2020-01-01') => ({
  season_number,
  name: `Season ${season_number}`,
  episode_count,
  air_date,
});

describe('getSeriesSeasons', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('ignora temporada 0 (Specials) e temporadas sem episódios', async () => {
    respondWith({
      '/tv/1': {
        status: 'Returning Series',
        seasons: [season(0, 5), season(1, 10), season(2, 8), season(3, 0)],
        last_episode_to_air: { season_number: 2, episode_number: 3 },
        next_episode_to_air: { air_date: '2999-01-01' },
      },
    });

    const result = await getSeriesSeasons(1);
    expect(result.seasons.map((item) => item.seasonNumber)).toEqual([1, 2]);
    expect(result.airedEpisodeCount).toBe(13); // 10 da temporada 1 + 3 da 2
    expect(result.ended).toBe(false);
  });

  it('série sem último episódio exibido não tem nada lançado', async () => {
    respondWith({ '/tv/1': { status: 'Planned', seasons: [season(1, 8)], last_episode_to_air: null } });
    expect((await getSeriesSeasons(1)).airedEpisodeCount).toBe(0);
  });

  it('encerrada: sem produção, sem próximo episódio e status Ended ou Canceled', async () => {
    const base = { seasons: [season(1, 5)], last_episode_to_air: { season_number: 1, episode_number: 5 } };
    respondWith({ '/tv/1': { ...base, status: 'Ended', in_production: false } });
    expect((await getSeriesSeasons(1)).ended).toBe(true);

    respondWith({ '/tv/1': { ...base, status: 'Canceled', in_production: false } });
    expect((await getSeriesSeasons(1)).ended).toBe(true);

    respondWith({ '/tv/1': { ...base, status: 'Ended', in_production: true } });
    expect((await getSeriesSeasons(1)).ended).toBe(false);
  });

  it('numeração absoluta (animes): conta os episódios da última temporada com data até hoje', async () => {
    respondWith({
      '/tv/37854': {
        status: 'Returning Series',
        seasons: [season(1, 61), season(2, 25)],
        // Episódio 1156 numa temporada de 25: o número não serve de contagem.
        last_episode_to_air: { season_number: 2, episode_number: 1156 },
      },
      '/tv/37854/season/2': {
        episodes: [
          { episode_number: 1156, name: 'a', overview: '', air_date: '2020-01-01', runtime: 24, still_path: null },
          { episode_number: 1157, name: 'b', overview: '', air_date: '2020-01-08', runtime: 24, still_path: null },
          { episode_number: 1158, name: 'c', overview: '', air_date: '2999-01-01', runtime: 24, still_path: null },
        ],
      },
    });

    expect((await getSeriesSeasons(37854)).airedEpisodeCount).toBe(61 + 2);
  });
});

describe('getAiredEpisodes', () => {
  beforeEach(() => {
    mockedFetch.mockReset();
  });

  it('lista só os episódios com data de exibição até hoje, em ordem', async () => {
    respondWith({
      '/tv/9': {
        status: 'Ended',
        in_production: false,
        seasons: [season(1, 2), season(2, 2)],
        last_episode_to_air: { season_number: 2, episode_number: 1 },
      },
      '/tv/9/season/1': {
        episodes: [
          { episode_number: 2, name: '', overview: '', air_date: '2020-01-08', runtime: null, still_path: null },
          { episode_number: 1, name: '', overview: '', air_date: '2020-01-01', runtime: null, still_path: null },
        ],
      },
      '/tv/9/season/2': {
        episodes: [
          { episode_number: 1, name: '', overview: '', air_date: '2021-01-01', runtime: null, still_path: null },
          { episode_number: 2, name: '', overview: '', air_date: null, runtime: null, still_path: null },
        ],
      },
    });

    const result = await getAiredEpisodes(9);
    expect(result.ended).toBe(true);
    expect(result.episodes).toEqual([
      { seasonNumber: 1, episodeNumber: 1 },
      { seasonNumber: 1, episodeNumber: 2 },
      { seasonNumber: 2, episodeNumber: 1 },
    ]);
  });
});
