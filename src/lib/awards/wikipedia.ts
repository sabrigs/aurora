// Vencedores a partir de páginas da Wikipedia (Globo de Ouro, Emmy), sem rede: o script faz o fetch e passa o
// conteúdo para cá. A Wikipedia diz QUEM ganhou (o vencedor é a linha ou célula com fundo colorido da tabela, e o ano
// vem do link da cerimônia); o Wikidata só troca o artigo pelo ID da TMDB.
import { addItem, byYearDesc } from './items.ts';
import type { AwardItem, AwardMediaType, ParsedAwards, UnresolvedAward } from './types';

const WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php';

// HTML renderizado de uma página (o wikitext varia muito entre as páginas e as décadas; o HTML é uniforme).
export const buildParseUrl = (page: string): string => {
  const url = new URL(WIKIPEDIA_API);
  url.search = new URLSearchParams({
    action: 'parse',
    page,
    prop: 'text',
    redirects: '1',
    disableeditsection: '1',
    format: 'json',
    formatversion: '2',
  }).toString();
  return url.toString();
};

// Artigos → Q-ids do Wikidata (até 50 por chamada), seguindo redirecionamentos.
export const buildPagePropsUrl = (titles: string[]): string => {
  const url = new URL(WIKIPEDIA_API);
  url.search = new URLSearchParams({
    action: 'query',
    prop: 'pageprops',
    ppprop: 'wikibase_item',
    redirects: '1',
    titles: titles.join('|'),
    format: 'json',
    formatversion: '2',
  }).toString();
  return url.toString();
};

export const PAGE_PROPS_BATCH = 50;

export type ParseResponse = { parse: { text: string } };

export type WikiWinner = {
  // Título do artigo ("The Pitt", "Sunset Boulevard (1950 film)"); `null` quando o vencedor não tem link.
  page: string | null;
  label: string;
  year: number;
};

const ENTITIES: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&#160;': ' ', '&nbsp;': ' ', '&lt;': '<', '&gt;': '>' };
const decodeEntities = (text: string) =>
  text.replace(/&(?:amp|quot|#39|#160|nbsp|lt|gt);/g, (entity) => ENTITIES[entity] ?? entity);

const textOf = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

const BACKGROUND = /background\s*:/i;
const ANCHOR = /<a\b[^>]*\bhref="\/wiki\/([^"#?]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/;

const titleOfSlug = (slug: string): string => {
  try {
    return decodeURIComponent(slug).replace(/_/g, ' ');
  } catch {
    return slug.replace(/_/g, ' ');
  }
};

// O título de uma linha é o texto em itálico da célula ("The Pitt"); o resto é temporada, rede, produtores. A Wikipedia
// só liga o título na primeira aparição: nas seguintes (ex.: vários anos de "L.A. Law") ele vem sem link, então o
// artigo é aproveitado de outra linha da mesma página com o mesmo título.
const ITALIC = /<i\b[^>]*>([\s\S]*?)<\/i>/;

const titleOfCell = (cellHtml: string): { label: string; page: string | null } => {
  const html = ITALIC.exec(cellHtml)?.[1] ?? cellHtml.split(/<br\s*\/?>/)[0] ?? '';
  const anchor = ANCHOR.exec(html);
  return { label: textOf(html), page: anchor?.[1] ? titleOfSlug(anchor[1]) : null };
};

// Vencedores de todas as tabelas `wikitable` do HTML. Só vale linha depois de um link de cerimônia na mesma tabela:
// assim as tabelas de "mais vitórias" e "mais indicações", sem cerimônia, ficam de fora.
export const parseWinners = (html: string, ceremony: { slug: string; firstYear: number }): WikiWinner[] => {
  const ceremonyLink = new RegExp(`href="/wiki/(\\d+)(?:st|nd|rd|th)_${ceremony.slug}"`);
  const winners: WikiWinner[] = [];
  const pageByLabel = new Map<string, string>();

  for (const [table] of html.matchAll(/<table\b[^>]*class="[^"]*\bwikitable\b[^"]*"[\s\S]*?<\/table>/g)) {
    let year: number | null = null;

    for (const [, rowAttrs = '', rowHtml = ''] of table.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/g)) {
      const link = ceremonyLink.exec(rowHtml);
      if (link?.[1]) year = ceremony.firstYear + Number(link[1]) - 1;
      if (year === null) continue;

      const cells = [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td>/g)];

      // Vencedor: a linha inteira com fundo (Emmy recente) ou a célula com fundo (demais casos).
      const rowStyled = BACKGROUND.test(rowAttrs);
      const cell = rowStyled ? cells[0] : cells.find(([, attrs = '']) => BACKGROUND.test(attrs));

      // Indicados também ensinam o artigo de cada título.
      for (const other of cells) {
        const { label, page } = titleOfCell(other[2] ?? '');
        if (page && label && !pageByLabel.has(label)) pageByLabel.set(label, page);
      }

      if (!cell?.[2]) continue;
      const { label, page } = titleOfCell(cell[2]);
      if (label) winners.push({ page, label, year });
    }
  }

  return winners.map((winner) => ({ ...winner, page: winner.page ?? pageByLabel.get(winner.label) ?? null }));
};

type PagePropsResponse = {
  query?: {
    normalized?: { from: string; to: string }[];
    redirects?: { from: string; to: string }[];
    pages?: { title: string; pageprops?: { wikibase_item?: string } }[];
  };
};

// Q-id de cada artigo pedido (a API devolve o título já normalizado e sem redirecionamento: aqui volta ao pedido).
export const parsePageProps = (response: PagePropsResponse, requested: string[]): Map<string, string> => {
  const query = response.query ?? {};
  const final = new Map<string, string>();
  for (const page of query.pages ?? []) {
    if (page.pageprops?.wikibase_item) final.set(page.title, page.pageprops.wikibase_item);
  }

  const next = new Map<string, string>();
  for (const step of [...(query.normalized ?? []), ...(query.redirects ?? [])]) next.set(step.from, step.to);

  const result = new Map<string, string>();
  for (const title of requested) {
    let current = title;
    for (let hops = 0; hops < 4 && next.has(current); hops++) current = next.get(current)!;
    const qid = final.get(current);
    if (qid) result.set(title, qid);
  }
  return result;
};

const TMDB_ID_PROPERTY: Record<AwardMediaType, string> = { movie: 'P4947', tv: 'P4983' };
const QID = /^Q\d+$/;
export const TMDB_BATCH = 100;

// Q-id → ID da TMDB, para o lote de itens.
export const buildTmdbQuery = (qids: string[], mediaType: AwardMediaType): string => {
  if (!qids.every((qid) => QID.test(qid))) throw new Error('Q-id inválido');
  return `SELECT ?item ?tmdb WHERE {
  VALUES ?item { ${qids.map((qid) => `wd:${qid}`).join(' ')} }
  ?item wdt:${TMDB_ID_PROPERTY[mediaType]} ?tmdb .
}`;
};

export const parseTmdbRows = (response: { results: { bindings: { item?: { value: string }; tmdb?: { value: string } }[] } }) => {
  const ids = new Map<string, number>();
  for (const row of response.results.bindings) {
    const qid = row.item?.value.split('/').pop();
    const id = /^\d+$/.test(row.tmdb?.value ?? '') ? Number(row.tmdb?.value) : null;
    if (qid && id !== null && !ids.has(qid)) ids.set(qid, id);
  }
  return ids;
};

// Junta tudo: vencedores + Q-id de cada artigo + ID da TMDB de cada Q-id.
export const buildItems = (
  winners: WikiWinner[],
  qidByPage: Map<string, string>,
  tmdbByQid: Map<string, number>,
): ParsedAwards => {
  const items = new Map<number, AwardItem>();
  const unresolved = new Map<string, UnresolvedAward>();

  for (const winner of winners) {
    const qid = winner.page ? (qidByPage.get(winner.page) ?? null) : null;
    const tmdbId = qid ? tmdbByQid.get(qid) : undefined;
    if (tmdbId === undefined) {
      unresolved.set(winner.page ?? winner.label, { wikidataId: qid, title: winner.label, imdbId: null });
    } else {
      addItem(items, { tmdbId, year: winner.year, title: winner.label });
    }
  }

  return { items: [...items.values()].sort(byYearDesc), unresolved: [...unresolved.values()] };
};
