// Atualiza `src/data/awards.json` com a curadoria dos festivais a partir do Wikidata.
//
//   npm run sync:awards
//
// Roda com o Node direto (sem build) e não precisa de token. Fontes: Wikidata (SPARQL) e Wikipedia (tabelas de vencedores). Se qualquer lista falhar ou voltar abaixo do
// piso esperado (`minItems`), nada é gravado: o arquivo anterior continua valendo.
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FESTIVAL_SPECS } from '../src/lib/awards/specs.ts';
import { buildAwardQuery, parseAwardRows, SPARQL_ENDPOINT, type SparqlResponse } from '../src/lib/awards/wikidata.ts';
import {
  buildItems,
  buildPagePropsUrl,
  buildParseUrl,
  buildTmdbQuery,
  PAGE_PROPS_BATCH,
  parsePageProps,
  parseTmdbRows,
  parseWinners,
  TMDB_BATCH,
  type ParseResponse,
  type WikiWinner,
} from '../src/lib/awards/wikipedia.ts';
import type { AwardSectionSpec, AwardsFile, Festival, ParsedAwards } from '../src/lib/awards/types.ts';

const OUTPUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/awards.json');
const USER_AGENT = 'aurora-awards-sync/0.1';
const TIMEOUT_MS = 60_000;
const RETRY_DELAYS_MS = [2_000, 6_000, 15_000];

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

// Os endpoints públicos (Wikidata, Wikipedia) respondem 429/5xx e estouram tempo com alguma frequência: tenta de novo com espera.
async function getJson<T>(url: URL | string, accept = 'application/json'): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { Accept: accept, 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return (await response.json()) as T;
      if (response.status !== 429 && response.status < 500) throw new Error(`HTTP ${response.status}`);
      throw new Error(`HTTP ${response.status} (temporário)`);
    } catch (error) {
      const delay = RETRY_DELAYS_MS[attempt];
      const permanent = error instanceof Error && /^HTTP \d+$/.test(error.message);
      if (delay === undefined || permanent) throw error;
      console.warn(`  falhou (${error instanceof Error ? error.message : error}); nova tentativa em ${delay / 1000}s`);
      await sleep(delay);
    }
  }
}

const querySparql = (query: string) => {
  const url = new URL(SPARQL_ENDPOINT);
  url.searchParams.set('query', query);
  return getJson<SparqlResponse>(url, 'application/sparql-results+json');
};

const chunks = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));

async function collectFromWikidata(spec: AwardSectionSpec & { source: { type: 'wikidata' } }): Promise<ParsedAwards> {
  const query = buildAwardQuery({ kind: spec.kind, mediaType: spec.mediaType, wikidataAward: spec.source.award });
  return parseAwardRows(await querySparql(query));
}

async function collectFromWikipedia(spec: AwardSectionSpec & { source: { type: 'wikipedia' } }): Promise<ParsedAwards> {
  const winners: WikiWinner[] = [];
  for (const page of spec.source.pages) {
    const { parse } = await getJson<ParseResponse>(buildParseUrl(page));
    const found = parseWinners(parse.text, spec.source.ceremony);
    console.log(`  ${page}: ${found.length} vencedores`);
    winners.push(...found);
  }

  const pages = [...new Set(winners.flatMap((winner) => (winner.page ? [winner.page] : [])))];
  const qidByPage = new Map<string, string>();
  for (const batch of chunks(pages, PAGE_PROPS_BATCH)) {
    const response = await getJson<Parameters<typeof parsePageProps>[0]>(buildPagePropsUrl(batch));
    for (const [page, qid] of parsePageProps(response, batch)) qidByPage.set(page, qid);
  }

  const tmdbByQid = new Map<string, number>();
  for (const batch of chunks([...new Set(qidByPage.values())], TMDB_BATCH)) {
    for (const [qid, id] of parseTmdbRows(await querySparql(buildTmdbQuery(batch, spec.mediaType)))) tmdbByQid.set(qid, id);
  }

  return buildItems(winners, qidByPage, tmdbByQid);
}

const collect = (spec: AwardSectionSpec): Promise<ParsedAwards> =>
  spec.source.type === 'wikidata'
    ? collectFromWikidata({ ...spec, source: spec.source })
    : collectFromWikipedia({ ...spec, source: spec.source });

const festivals: Festival[] = [];
const problems: string[] = [];
let first = true;

for (const festivalSpec of FESTIVAL_SPECS) {
  const festival: Festival = { id: festivalSpec.id, sections: [] };

  for (const spec of festivalSpec.sections) {
    if (!first) await sleep(1_000); // um respiro entre consultas, por educação com os endpoints públicos
    first = false;
    const name = `${festivalSpec.id}/${spec.id}`;
    console.log(`${name}…`);

    const { items, unresolved } = await collect(spec);
    console.log(`  ${items.length} itens`);

    for (const item of unresolved) {
      console.warn(`  sem ID da TMDB: ${item.title ?? item.wikidataId}${item.imdbId ? ` (${item.imdbId})` : ''}, ficou de fora`);
    }
    if (items.length < spec.minItems) {
      problems.push(`${name}: ${items.length} itens, esperava ao menos ${spec.minItems}`);
      continue;
    }

    festival.sections.push({ id: spec.id, kind: spec.kind, mediaType: spec.mediaType, items });
  }

  festivals.push(festival);
}

if (problems.length > 0) {
  console.error(`\nNada gravado:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const file: AwardsFile = { festivals };
await mkdir(dirname(OUTPUT), { recursive: true });
// Escrita atômica: grava ao lado e renomeia, para um corte no meio não deixar o JSON pela metade.
const temp = `${OUTPUT}.tmp`;
await writeFile(temp, `${JSON.stringify(file, null, 2)}\n`);
await rename(temp, OUTPUT);
console.log(`\nGravado em ${OUTPUT}`);
