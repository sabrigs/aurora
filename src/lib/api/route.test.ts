import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('astro:env/server', () => ({ TMDB_READ_TOKEN: 'test-token' }));
vi.mock('../auth/require-user', () => ({ requireUser: vi.fn() }));

import { requireUser } from '../auth/require-user';
import { TmdbError } from '../tmdb/client';
import { authedRoute, parseTitleParams, parseTmdbId } from './route';

const context = { request: new Request('http://localhost/api/x') } as never;

describe('parseTmdbId', () => {
  it('aceita só inteiro positivo', () => {
    expect(parseTmdbId('603')).toBe(603);
    for (const bad of ['0', '-1', '1.5', 'abc', '', undefined, null]) {
      expect(parseTmdbId(bad), String(bad)).toBeNull();
    }
  });
});

describe('parseTitleParams', () => {
  it('valida tipo e id', () => {
    expect(parseTitleParams({ mediaType: 'movie', id: '603' })).toEqual({ mediaType: 'movie', id: 603 });
    expect(parseTitleParams({ mediaType: 'tv', id: '1396' })).toEqual({ mediaType: 'tv', id: 1396 });
    expect(parseTitleParams({ mediaType: 'person', id: '1' })).toBeNull();
    expect(parseTitleParams({ mediaType: 'movie', id: '0' })).toBeNull();
    expect(parseTitleParams({ mediaType: 'movie' })).toBeNull();
  });
});

describe('authedRoute', () => {
  beforeEach(() => {
    vi.mocked(requireUser).mockResolvedValue(null);
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('sem login devolve a resposta de erro e nem chama o handler', async () => {
    vi.mocked(requireUser).mockResolvedValue(new Response('{}', { status: 401 }));
    const handler = vi.fn();

    const response = await authedRoute(handler)(context);
    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it('com login devolve a resposta do handler', async () => {
    const response = await authedRoute(async () => new Response('ok', { status: 200 }))(context);
    expect(response.status).toBe(200);
  });

  it('TMDB 404 vira 404, sem cache', async () => {
    const response = await authedRoute(async () => {
      throw new TmdbError(404, '/tv/1');
    })(context);

    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: 'not_found' });
  });

  it('qualquer outro erro vira 502, sem cache e sem vazar a mensagem', async () => {
    const response = await authedRoute(async () => {
      throw new Error('segredo interno');
    })(context);

    expect(response.status).toBe(502);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.stringify(await response.json())).not.toContain('segredo');
  });

  it('TMDB 500 também vira 502', async () => {
    const response = await authedRoute(async () => {
      throw new TmdbError(500, '/tv/1');
    })(context);
    expect(response.status).toBe(502);
  });
});
