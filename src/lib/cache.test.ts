import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTtlCache } from './cache';

describe('createTtlCache', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reaproveita o valor e divide a mesma promessa entre chamadas simultâneas', async () => {
    const cache = createTtlCache<string, number>({ ttlMs: 1000 });
    const load = vi.fn(async () => 42);

    const [a, b] = await Promise.all([cache.get('k', load), cache.get('k', load)]);
    expect([a, b]).toEqual([42, 42]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('recarrega depois que o TTL vence', async () => {
    const cache = createTtlCache<string, number>({ ttlMs: 1000 });
    const load = vi.fn(async () => 1);

    await cache.get('k', load);
    vi.advanceTimersByTime(1001);
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('não guarda falha: a próxima chamada tenta de novo', async () => {
    const cache = createTtlCache<string, number>({ ttlMs: 1000 });
    const load = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(7);

    await expect(cache.get('k', load)).rejects.toThrow('boom');
    await expect(cache.get('k', load)).resolves.toBe(7);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('descarta a entrada mais antiga ao passar do limite', async () => {
    const cache = createTtlCache<string, number>({ ttlMs: 1000, maxEntries: 2 });
    const load = vi.fn(async () => 0);

    await cache.get('a', load);
    await cache.get('b', load);
    await cache.get('c', load); // 'a' sai
    await cache.get('b', load); // ainda em cache
    await cache.get('a', load); // recarrega
    expect(load).toHaveBeenCalledTimes(4);
  });

  it('peek devolve só valor já resolvido e dentro da validade', async () => {
    const cache = createTtlCache<string, number>({ ttlMs: 1000 });
    let finish!: (value: number) => void;
    const pending = cache.get('k', () => new Promise<number>((resolve) => (finish = resolve)));

    expect(cache.peek('k')).toBeUndefined();
    finish(5);
    await pending;
    expect(cache.peek('k')).toBe(5);

    vi.advanceTimersByTime(1001);
    expect(cache.peek('k')).toBeUndefined();
  });

  it('clear e delete esvaziam o cache', async () => {
    const cache = createTtlCache<string, number>({ ttlMs: 1000 });
    const load = vi.fn(async () => 1);

    await cache.get('a', load);
    cache.delete('a');
    await cache.get('a', load);
    cache.clear();
    await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(3);
  });
});
