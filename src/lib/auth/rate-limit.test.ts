import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRateLimiter } from './rate-limit';

describe('createRateLimiter', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('libera até o limite e depois devolve os segundos até a janela reabrir', () => {
    const check = createRateLimiter({ limit: 2, windowMs: 60_000, maxKeys: 10 });

    expect(check('a')).toBeNull();
    expect(check('a')).toBeNull();
    expect(check('a')).toBe(60);

    vi.advanceTimersByTime(20_000);
    expect(check('a')).toBe(40);
  });

  it('chaves diferentes têm contagens separadas', () => {
    const check = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 10 });

    expect(check('a')).toBeNull();
    expect(check('b')).toBeNull();
    expect(check('a')).not.toBeNull();
  });

  it('reabre depois da janela', () => {
    const check = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 10 });

    check('a');
    expect(check('a')).not.toBeNull();
    vi.advanceTimersByTime(1001);
    expect(check('a')).toBeNull();
  });

  it('ao encher, tira só a chave mais antiga: quem estourou o limite continua limitado', () => {
    const check = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });

    check('a');
    check('b');
    expect(check('b')).not.toBeNull(); // b estourou
    check('c'); // enche: 'a' (a mais antiga) sai
    expect(check('b')).not.toBeNull(); // b segue limitada
  });

  it('prefere descartar janelas vencidas a chaves ainda ativas', () => {
    const check = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 });

    check('old');
    vi.advanceTimersByTime(1001);
    check('live');
    check('new'); // 'old' venceu: sai ela, não a 'live'
    expect(check('live')).not.toBeNull();
  });
});
