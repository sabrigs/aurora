import { describe, expect, it } from 'vitest';
import { countryName, DEFAULT_REGION, isRegion, toRegion } from './index';

describe('região', () => {
  it('só aceita código de país com 2 letras maiúsculas', () => {
    expect(isRegion('BR')).toBe(true);
    for (const bad of ['br', 'BRA', 'B', '', '1R', 'B R', null, undefined, 12]) {
      expect(isRegion(bad), String(bad)).toBe(false);
    }
  });

  it('valor inválido cai no país padrão', () => {
    expect(toRegion('US')).toBe('US');
    expect(toRegion('us')).toBe(DEFAULT_REGION);
    expect(toRegion(undefined)).toBe(DEFAULT_REGION);
  });

  it('nome do país no idioma da interface', () => {
    expect(countryName('BR', 'en')).toBe('Brazil');
    expect(countryName('BR', 'pt-BR')).toBe('Brasil');
  });
});
