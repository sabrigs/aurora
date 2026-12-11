import { describe, expect, it } from 'vitest';
import { buildExploreParams, searchTerm, withoutListed } from './query';

const filters = { category: 'all', streamings: 'all' } as const;

describe('buildExploreParams', () => {
  it('sem busca, pede os títulos em alta', () => {
    expect(buildExploreParams({ page: 1, query: '', filters }).toString()).toBe('page=1&tab=trending');
  });

  it('com busca, pesquisa pelo termo', () => {
    const params = buildExploreParams({ page: 3, query: 'dune', filters });
    expect(params.get('tab')).toBe('search');
    expect(params.get('q')).toBe('dune');
    expect(params.get('page')).toBe('3');
  });

  it('categoria só entra quando não é "all"', () => {
    expect(buildExploreParams({ page: 1, query: '', filters: { ...filters, category: 'tv' } }).get('category')).toBe('tv');
    expect(buildExploreParams({ page: 1, query: '', filters }).has('category')).toBe(false);
  });

  it('"Just mine" manda as marcas; sem marcas ou em "all", não manda', () => {
    const mine = { ...filters, streamings: 'mine' } as const;
    expect(buildExploreParams({ page: 1, query: '', filters: mine, brands: ['Netflix', 'HBO Max'] }).get('providers')).toBe(
      'Netflix,HBO Max',
    );
    expect(buildExploreParams({ page: 1, query: '', filters: mine, brands: [] }).has('providers')).toBe(false);
    expect(buildExploreParams({ page: 1, query: '', filters, brands: ['Netflix'] }).has('providers')).toBe(false);
  });
});

describe('withoutListed', () => {
  const items = [
    { mediaType: 'movie', id: 1 },
    { mediaType: 'tv', id: 1 },
    { mediaType: 'movie', id: 2 },
  ];

  it('tira só o que está nas listas (tipo e id juntos)', () => {
    expect(withoutListed(items, new Set(['movie:1']))).toEqual([items[1], items[2]]);
  });

  it('sem conjunto, devolve tudo', () => {
    expect(withoutListed(items, null)).toBe(items);
  });
});

describe('searchTerm', () => {
  it('apara espaços, espera 2+ caracteres e aceita vazio (volta aos em alta)', () => {
    expect(searchTerm('  dune ')).toBe('dune');
    expect(searchTerm('d')).toBeNull();
    expect(searchTerm(' d ')).toBeNull();
    expect(searchTerm('')).toBe('');
    expect(searchTerm('   ')).toBe('');
  });
});
