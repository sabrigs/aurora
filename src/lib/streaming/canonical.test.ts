import { describe, expect, it } from 'vitest';
import { brandName, groupByBrand } from './canonical';

describe('brandName', () => {
  it.each([
    ['Netflix Standard with Ads', 'Netflix'],
    ['Max', 'HBO Max'],
    ['HBO Max', 'HBO Max'],
    ['Amazon Channel', 'Amazon Prime Video'],
    ['Prime Video', 'Amazon Prime Video'],
    ['Disney+', 'Disney Plus'],
    ['Disney Plus', 'Disney Plus'],
    ['Paramount Plus', 'Paramount+'],
    ['Apple TV+', 'Apple TV'],
  ])('%s → %s', (input, expected) => {
    expect(brandName(input)).toBe(expected);
  });

  it('sem regra específica, tira o sufixo de plano e "Channel"', () => {
    expect(brandName('Foo Premium with Ads')).toBe('Foo');
    expect(brandName('Bar Channel')).toBe('Bar');
    expect(brandName('  Baz  ')).toBe('Baz');
  });
});

describe('groupByBrand', () => {
  const provider = (id: number, name: string, displayPriority: number) => ({ id, name, logoPath: null, displayPriority });

  it('mantém um por marca, preferindo o que tem o nome da própria marca', () => {
    const result = groupByBrand([
      provider(1, 'Netflix Standard with Ads', 1),
      provider(2, 'Netflix', 9),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 2, name: 'Netflix' });
  });

  it('sem o nome da marca, fica o de maior prioridade (menor número)', () => {
    const result = groupByBrand([
      provider(1, 'Netflix Basic with Ads', 5),
      provider(2, 'Netflix Standard with Ads', 2),
    ]);
    expect(result[0]).toMatchObject({ id: 2, name: 'Netflix' });
  });

  it('ordena as marcas por prioridade', () => {
    const result = groupByBrand([provider(1, 'Plex', 8), provider(2, 'MUBI', 1), provider(3, 'Crunchyroll', 4)]);
    expect(result.map((item) => item.name)).toEqual(['MUBI', 'Crunchyroll', 'Plex']);
  });
});
