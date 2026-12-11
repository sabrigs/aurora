import { describe, expect, it } from 'vitest';
import { buildAwardQuery, parseAwardRows, type SparqlResponse } from './wikidata';

const film = (qid: string) => ({ value: `http://www.wikidata.org/entity/${qid}` });
const response = (bindings: SparqlResponse['results']['bindings']): SparqlResponse => ({ results: { bindings } });

describe('buildAwardQuery', () => {
  it('vencedores de filme: P166 e ID da TMDB de filme (P4947)', () => {
    const query = buildAwardQuery({ kind: 'winners', mediaType: 'movie', wikidataAward: 'Q102427' });
    expect(query).toContain('p:P166 ?st . ?st ps:P166 wd:Q102427');
    expect(query).toContain('wdt:P4947 ?tmdb');
  });

  it('indicados de série: P1411 e ID da TMDB de série (P4983)', () => {
    const query = buildAwardQuery({ kind: 'nominees', mediaType: 'tv', wikidataAward: 'Q179808' });
    expect(query).toContain('p:P1411 ?st . ?st ps:P1411 wd:Q179808');
    expect(query).toContain('wdt:P4983 ?tmdb');
  });

  it('recusa Q-id fora do formato (nada de texto solto dentro da consulta)', () => {
    expect(() => buildAwardQuery({ kind: 'winners', mediaType: 'movie', wikidataAward: 'Q1 } DROP' })).toThrow();
  });
});

describe('parseAwardRows', () => {
  it('lê ID da TMDB, ano e título', () => {
    const { items } = parseAwardRows(
      response([{ film: film('Q1'), filmLabel: { value: 'Casablanca' }, year: { value: '1944' }, tmdb: { value: '289' } }]),
    );
    expect(items).toEqual([{ tmdbId: 289, year: 1944, title: 'Casablanca' }]);
  });

  it('descarta pessoas (sem ID da TMDB e com IMDb nm…)', () => {
    const { items, unresolved } = parseAwardRows(
      response([{ film: film('Q2'), filmLabel: { value: 'Sean Baker' }, year: { value: '2025' }, imdb: { value: 'nm0048918' } }]),
    );
    expect(items).toEqual([]);
    expect(unresolved).toEqual([]);
  });

  it('filme sem ID da TMDB mas com IMDb tt… vai para `unresolved`, sem duplicar', () => {
    const row = { film: film('Q3'), filmLabel: { value: 'Sem ID' }, year: { value: '1960' }, imdb: { value: 'tt0000001' } };
    const { items, unresolved } = parseAwardRows(response([row, row]));
    expect(items).toEqual([]);
    expect(unresolved).toEqual([{ wikidataId: 'Q3', title: 'Sem ID', imdbId: 'tt0000001' }]);
  });

  it('declarações repetidas do mesmo filme viram um item só', () => {
    const row = { film: film('Q4'), filmLabel: { value: 'Nada de Novo no Front' }, year: { value: '1930' }, tmdb: { value: '143' } };
    expect(parseAwardRows(response([row, row])).items).toHaveLength(1);
  });

  it('completa o ano de uma linha repetida que veio sem data', () => {
    const base = { film: film('Q5'), filmLabel: { value: 'X' }, tmdb: { value: '10' } };
    const { items } = parseAwardRows(response([base, { ...base, year: { value: '1973' } }]));
    expect(items).toEqual([{ tmdbId: 10, year: 1973, title: 'X' }]);
  });

  it('rótulo que é só o Q-id vira título nulo', () => {
    const { items } = parseAwardRows(
      response([{ film: film('Q182692'), filmLabel: { value: 'Q182692' }, year: { value: '1979' }, tmdb: { value: '28' } }]),
    );
    expect(items[0]?.title).toBeNull();
  });

  it('ordena do ano mais recente ao mais antigo, sem ano no fim e empates por ID', () => {
    const { items } = parseAwardRows(
      response([
        { film: film('Q1'), tmdb: { value: '30' }, year: { value: '1982' } },
        { film: film('Q2'), tmdb: { value: '20' } },
        { film: film('Q3'), tmdb: { value: '40' }, year: { value: '2025' } },
        { film: film('Q4'), tmdb: { value: '10' }, year: { value: '1982' } },
      ]),
    );
    expect(items.map((item) => item.tmdbId)).toEqual([40, 10, 30, 20]);
  });

  it('ignora ID da TMDB que não é número', () => {
    const { items } = parseAwardRows(response([{ film: film('Q6'), tmdb: { value: 'abc' } }]));
    expect(items).toEqual([]);
  });
});
