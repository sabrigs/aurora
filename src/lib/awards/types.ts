// Modelo da curadoria por festival (Oscar, Cannes…). Os dados vêm do Wikidata e ficam
// versionados em `src/data/awards.json`; o app só lê esse arquivo e busca o resto do título na TMDB.

export type AwardMediaType = 'movie' | 'tv';

// `winners` = quem recebeu o prêmio (P166 no Wikidata); `nominees` = quem foi indicado (P1411).
export type AwardKind = 'winners' | 'nominees';

// De onde vêm os vencedores:
// - `wikidata`: o prêmio no Wikidata (Q-id, ex.: Q102427 = Oscar de Melhor Filme). Serve quando o Wikidata registra
//   o prêmio nos próprios filmes, como no Oscar e na Palma de Ouro.
// - `wikipedia`: tabelas de vencedores de páginas da Wikipedia (em inglês). Para prêmios que o Wikidata cobre pela
//   metade (Globo de Ouro, Emmy). O ano vem da cerimônia: `ano = firstYear + número da cerimônia - 1`.
export type AwardSource =
  | { type: 'wikidata'; award: string }
  | { type: 'wikipedia'; pages: string[]; ceremony: { slug: string; firstYear: number } };

// Uma seção de um festival (ex.: "Melhor Filme" do Oscar): o que buscar e de onde.
export type AwardSectionSpec = {
  id: string;
  kind: AwardKind;
  mediaType: AwardMediaType;
  source: AwardSource;
  // Piso de itens esperado: se a consulta voltar com menos, o sync falha em vez de sobrescrever dados bons
  // com um resultado truncado.
  minItems: number;
};

// Um festival tem uma ou mais seções; a página dele mostra uma abaixo da outra. Os textos (nome, descrição, título de
// cada seção) ficam em i18n/messages.ts, com as chaves de `catalog.ts`.
export type FestivalSpec = {
  id: string;
  sections: AwardSectionSpec[];
};

export type AwardItem = {
  tmdbId: number;
  // Ano da edição (cerimônia do Oscar, edição de Cannes). `null` quando o Wikidata não tem a data.
  year: number | null;
  // Só para leitura humana do JSON: o app exibe o título vindo da TMDB.
  title: string | null;
};

export type AwardSection = Pick<AwardSectionSpec, 'id' | 'kind' | 'mediaType'> & {
  items: AwardItem[];
};

export type Festival = { id: string; sections: AwardSection[] };

export type AwardsFile = { festivals: Festival[] };

// Vencedor que ficou sem ID da TMDB (o sync avisa; não entra na lista).
export type UnresolvedAward = { wikidataId: string | null; title: string | null; imdbId: string | null };

export type ParsedAwards = { items: AwardItem[]; unresolved: UnresolvedAward[] };
