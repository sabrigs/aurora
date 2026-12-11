// Consulta e leitura do Wikidata (SPARQL), sem rede: o script faz o fetch e passa o JSON para cá.
import { addItem, byYearDesc } from './items.ts';
import type { AwardItem, AwardSectionSpec, ParsedAwards, UnresolvedAward } from './types';

export const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql';

// P166 = prêmio recebido, P1411 = indicado a; P4947 / P4983 = ID da TMDB de filme / série.
const RELATION: Record<AwardSectionSpec['kind'], string> = { winners: 'P166', nominees: 'P1411' };
const TMDB_ID_PROPERTY: Record<AwardSectionSpec['mediaType'], string> = { movie: 'P4947', tv: 'P4983' };

const QID = /^Q\d+$/;

// Sem filtro de "é um filme" na consulta (o caminho P31/P279* estoura o tempo do endpoint). O prêmio também
// aparece em pessoas, como produtores; `parseAwardRows` descarta quem não tem ID da TMDB nem IMDb de título (tt…).
export const buildAwardQuery = (spec: Pick<AwardSectionSpec, 'kind' | 'mediaType'> & { wikidataAward: string }): string => {
  if (!QID.test(spec.wikidataAward)) throw new Error(`Q-id inválido: ${spec.wikidataAward}`);
  const relation = RELATION[spec.kind];

  return `SELECT ?film ?filmLabel ?year ?tmdb ?imdb WHERE {
  ?film p:${relation} ?st . ?st ps:${relation} wd:${spec.wikidataAward} .
  OPTIONAL { ?st pq:P585 ?date . BIND(YEAR(?date) AS ?year) }
  OPTIONAL { ?film wdt:${TMDB_ID_PROPERTY[spec.mediaType]} ?tmdb }
  OPTIONAL { ?film wdt:P345 ?imdb }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "pt,en,fr". }
}`;
};

type Cell = { value: string };
export type SparqlRow = Partial<Record<'film' | 'filmLabel' | 'year' | 'tmdb' | 'imdb', Cell>>;
export type SparqlResponse = { results: { bindings: SparqlRow[] } };

const toInt = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  return Number(value);
};

// Wikidata devolve o próprio Q-id como "rótulo" quando o item não tem nome em pt/en/fr: melhor sem título.
const cleanTitle = (label: string | undefined): string | null => {
  const title = label?.trim();
  return title && !QID.test(title) ? title : null;
};

const wikidataId = (uri: string | undefined): string => uri?.split('/').pop() ?? '';

export const parseAwardRows = (response: SparqlResponse): ParsedAwards => {
  const items = new Map<number, AwardItem>();
  const unresolved = new Map<string, UnresolvedAward>();

  for (const row of response.results.bindings) {
    const tmdbId = toInt(row.tmdb?.value);
    const imdbId = row.imdb?.value ?? null;
    const title = cleanTitle(row.filmLabel?.value);
    const year = toInt(row.year?.value);

    if (tmdbId !== null) {
      // O mesmo item volta em mais de uma linha (declarações repetidas, ou vários anos de vitória): fica um só.
      addItem(items, { tmdbId, year, title });
    } else if (imdbId?.startsWith('tt')) {
      const id = wikidataId(row.film?.value);
      if (!unresolved.has(id)) unresolved.set(id, { wikidataId: id, title, imdbId });
    }
    // Sem ID da TMDB e sem IMDb de título: é pessoa (produtor), não entra.
  }

  return { items: [...items.values()].sort(byYearDesc), unresolved: [...unresolved.values()] };
};
