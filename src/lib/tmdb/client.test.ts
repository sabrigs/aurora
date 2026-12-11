import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('astro:env/server', () => ({ TMDB_READ_TOKEN: 'test-token' }));

import { requestStore } from '../i18n/request-context';
import { tmdbFetch, TmdbError } from './client';

const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('tmdbFetch', () => {
  let counter = 0;
  // Cada teste usa um caminho próprio: o cache do módulo vale entre testes.
  const path = () => `/test/${(counter += 1)}`;

  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));

  it('manda o token no header e o idioma da requisição na URL', async () => {
    const fetchMock = vi.mocked(fetch).mockResolvedValue(okResponse({ ok: true }));

    await requestStore.run({ lang: 'pt-BR', region: 'BR' }, () => tmdbFetch(path(), { page: 2 }));

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.searchParams.get('language')).toBe('pt-BR');
    expect(url.searchParams.get('page')).toBe('2');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-token');
  });

  it('usa timeout em toda chamada', async () => {
    const fetchMock = vi.mocked(fetch).mockResolvedValue(okResponse({}));
    await tmdbFetch(path());
    expect((fetchMock.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it('omite parâmetros indefinidos', async () => {
    const fetchMock = vi.mocked(fetch).mockResolvedValue(okResponse({}));
    await tmdbFetch(path(), { region: undefined, page: 1 });
    const [url] = fetchMock.mock.calls[0] as [URL];
    expect(url.searchParams.has('region')).toBe(false);
  });

  it('repete a mesma chamada só uma vez (cache e promessa compartilhada)', async () => {
    const fetchMock = vi.mocked(fetch).mockImplementation(async () => okResponse({ n: 1 }));
    const same = path();

    const [a, b] = await Promise.all([tmdbFetch(same), tmdbFetch(same)]);
    await tmdbFetch(same);

    expect(a).toEqual({ n: 1 });
    expect(b).toEqual({ n: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('idiomas diferentes não dividem o cache', async () => {
    const fetchMock = vi.mocked(fetch).mockImplementation(async () => okResponse({}));
    const same = path();

    await requestStore.run({ lang: 'en', region: 'BR' }, () => tmdbFetch(same));
    await requestStore.run({ lang: 'pt-BR', region: 'BR' }, () => tmdbFetch(same));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('erro HTTP vira TmdbError com o status e não fica em cache', async () => {
    const fetchMock = vi
      .mocked(fetch)
      .mockResolvedValueOnce(new Response('{}', { status: 404 }))
      .mockResolvedValueOnce(okResponse({ ok: true }));
    const same = path();

    const failure = (await tmdbFetch(same).catch((error) => error)) as TmdbError;
    expect(failure).toBeInstanceOf(TmdbError);
    expect(failure.status).toBe(404);

    await expect(tmdbFetch(same)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
