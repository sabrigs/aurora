import { describe, expect, it } from 'vitest';
import { safeJson } from './safe-json';

describe('safeJson', () => {
  it('escapa "<" para que o texto não feche a tag <script>', () => {
    const output = safeJson({ name: '</script><script>alert(1)</script>' });
    expect(output).not.toContain('<');
    expect(output).toContain('\\u003c/script');
  });

  it('escapa os separadores de linha U+2028 e U+2029', () => {
    const output = safeJson({ text: 'a\u2028b\u2029c' });
    expect(output).not.toMatch(/[\u2028\u2029]/);
    expect(output).toContain('\\u2028');
    expect(output).toContain('\\u2029');
  });

  it('o resultado continua sendo o mesmo JSON ao ser lido de volta', () => {
    const value = { a: '<b>', list: [1, 'x\u2028'], nested: { ok: true } };
    expect(JSON.parse(safeJson(value))).toEqual(value);
  });
});
