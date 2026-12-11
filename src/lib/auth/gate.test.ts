import { describe, expect, it } from 'vitest';
import { sessionStorageKey } from './gate';

describe('sessionStorageKey', () => {
  it('segue o nome que o supabase-js usa: sb-<projeto>-auth-token', () => {
    expect(sessionStorageKey('https://abcdefgh.supabase.co')).toBe('sb-abcdefgh-auth-token');
    expect(sessionStorageKey('http://127.0.0.1:54321')).toBe('sb-127-auth-token');
  });
});
