import { describe, expect, it } from 'vitest';
import { buildItems, buildTmdbQuery, parsePageProps, parseTmdbRows, parseWinners } from './wikipedia';

const GLOBE = { slug: 'Golden_Globe_Awards', firstYear: 1944 };
const EMMY = { slug: 'Primetime_Emmy_Awards', firstYear: 1949 };

// Trechos reais (encurtados) do HTML da Wikipedia, um por formato de tabela.
const globeTable = `<table class="wikitable">
<tr><th>Year</th><th>Film</th></tr>
<tr><th style="text-align:center;"><a href="/wiki/8th_Golden_Globe_Awards" title="8th Golden Globe Awards">1950</a></th>
<td style="background:#B0C4DE;"><i><b><a href="/wiki/Sunset_Boulevard_(1950_film)" title="x">Sunset Boulevard</a></b></i></td><td style="background:#B0C4DE;"><b><a href="/wiki/Billy_Wilder">Billy Wilder</a></b></td></tr>
<tr><td><i><a href="/wiki/All_About_Eve">All About Eve</a></i></td><td><a href="/wiki/Joseph_L._Mankiewicz">Joseph L. Mankiewicz</a></td></tr>
</table>`;

const emmyOldTable = `<table class="wikitable">
<tr><td rowspan="5"><a href="/wiki/1951_in_television">1951</a><br /><small><a href="/wiki/3rd_Primetime_Emmy_Awards">(3rd)</a></small></td>
<td style="background:#FAEB86;"><i><b><a href="/wiki/Pulitzer_Prize_Playhouse">Pulitzer Prize Playhouse</a></b></i></td><td style="background:#FAEB86;"><b>KECA-TV</b></td></tr>
<tr><td><i><a href="/wiki/Fireside_Theatre">Fireside Theatre</a></i></td><td>KTLA</td></tr>
</table>`;

// Formato recente: a linha toda tem fundo e a série só tem link na primeira vez; depois, só o link da temporada.
const emmyModernTable = `<table class="wikitable">
<tr><td rowspan="9"><a href="/wiki/1990_in_American_television">1990</a><br /><small><a href="/wiki/42nd_Primetime_Emmy_Awards">(42nd)</a></small></td></tr>
<tr style="background:#FAEB86"><td><b><i><a href="/wiki/L.A._Law">L.A. Law</a></i><br /><small>(<a href="/wiki/List_of_L.A._Law_episodes#Season_4">Season 4</a>)</small></b></td><td><b>NBC</b></td></tr>
<tr><td rowspan="9"><a href="/wiki/1991_in_American_television">1991</a><br /><small><a href="/wiki/43rd_Primetime_Emmy_Awards">(43rd)</a></small></td></tr>
<tr style="background:#FAEB86"><td><b><i>L.A. Law</i><br /><small>(<a href="/wiki/List_of_L.A._Law_episodes#Season_5">Season 5</a>)</small></b></td><td><b>NBC</b></td></tr>
<tr><td><i><a href="/wiki/Cheers">Cheers</a></i></td></tr>
</table>`;

// Sem link de cerimônia: tabelas de "mais vitórias" não contam, mesmo com fundo colorido.
const multipleWinsTable = `<table class="wikitable"><tr><td style="background:#FAEB86;"><i><a href="/wiki/Cheers">Cheers</a></i></td></tr></table>`;

describe('parseWinners', () => {
  it('Globo de Ouro: célula com fundo é o vencedor; ano = cerimônia (8ª = 1951)', () => {
    expect(parseWinners(globeTable, GLOBE)).toEqual([
      { page: 'Sunset Boulevard (1950 film)', label: 'Sunset Boulevard', year: 1951 },
    ]);
  });

  it('Emmy antigo: ano e vencedor na mesma linha (3ª = 1951)', () => {
    expect(parseWinners(emmyOldTable, EMMY)).toEqual([
      { page: 'Pulitzer Prize Playhouse', label: 'Pulitzer Prize Playhouse', year: 1951 },
    ]);
  });

  it('Emmy recente: linha com fundo; título sem link usa o artigo de outra linha com o mesmo nome', () => {
    expect(parseWinners(emmyModernTable, EMMY)).toEqual([
      { page: 'L.A. Law', label: 'L.A. Law', year: 1990 },
      { page: 'L.A. Law', label: 'L.A. Law', year: 1991 },
    ]);
  });

  it('o link da temporada nunca vira o título', () => {
    const winners = parseWinners(emmyModernTable, EMMY);
    expect(winners.map((winner) => winner.label)).not.toContain('Season 5');
  });

  it('tabela sem cerimônia é ignorada', () => {
    expect(parseWinners(multipleWinsTable, EMMY)).toEqual([]);
  });

  it('o ano recomeça a cada tabela (nada herdado da tabela anterior)', () => {
    expect(parseWinners(globeTable + multipleWinsTable, GLOBE)).toHaveLength(1);
  });

  it('vencedor sem link e sem outra aparição fica com page nula', () => {
    const table = `<table class="wikitable"><tr><td><a href="/wiki/3rd_Primetime_Emmy_Awards">3rd</a></td>
      <td style="background:#FAEB86;"><i>Studio One</i></td></tr></table>`;
    expect(parseWinners(table, EMMY)).toEqual([{ page: null, label: 'Studio One', year: 1951 }]);
  });

  it('decodifica entidades HTML do título', () => {
    const table = `<table class="wikitable"><tr><td><a href="/wiki/3rd_Primetime_Emmy_Awards">3rd</a></td>
      <td style="background:#FAEB86;"><i><a href="/wiki/Widow%27s_Bay">Widow&#39;s Bay</a></i></td></tr></table>`;
    expect(parseWinners(table, EMMY)).toEqual([{ page: "Widow's Bay", label: "Widow's Bay", year: 1951 }]);
  });
});

describe('parsePageProps', () => {
  it('volta ao título pedido depois de normalização e redirecionamento', () => {
    const response = {
      query: {
        normalized: [{ from: 'the_pitt', to: 'The pitt' }],
        redirects: [{ from: 'The pitt', to: 'The Pitt' }],
        pages: [
          { title: 'The Pitt', pageprops: { wikibase_item: 'Q1' } },
          { title: 'Sem item', pageprops: {} },
        ],
      },
    };
    const result = parsePageProps(response, ['the_pitt', 'Sem item', 'Inexistente']);
    expect([...result]).toEqual([['the_pitt', 'Q1']]);
  });
});

describe('Wikidata → TMDB', () => {
  it('monta a consulta por filme ou série e recusa Q-id fora do formato', () => {
    expect(buildTmdbQuery(['Q1', 'Q2'], 'movie')).toContain('wd:Q1 wd:Q2');
    expect(buildTmdbQuery(['Q1'], 'tv')).toContain('wdt:P4983');
    expect(() => buildTmdbQuery(['Q1 } DROP'], 'movie')).toThrow();
  });

  it('lê o ID da TMDB de cada Q-id, ignorando valores que não são número', () => {
    const rows = [
      { item: { value: 'http://www.wikidata.org/entity/Q1' }, tmdb: { value: '10' } },
      { item: { value: 'http://www.wikidata.org/entity/Q2' }, tmdb: { value: 'x' } },
    ];
    expect([...parseTmdbRows({ results: { bindings: rows } })]).toEqual([['Q1', 10]]);
  });
});

describe('buildItems', () => {
  it('junta tudo: ano mais recente por série, e o que ficou sem ID vai para `unresolved`', () => {
    const winners = [
      { page: 'Succession (TV series)', label: 'Succession', year: 2020 },
      { page: 'Succession (TV series)', label: 'Succession', year: 2023 },
      { page: 'I Love Lucy', label: 'I Love Lucy', year: 1954 },
      { page: null, label: 'Studio One', year: 1952 },
    ];
    const { items, unresolved } = buildItems(
      winners,
      new Map([['Succession (TV series)', 'Q1'], ['I Love Lucy', 'Q2']]),
      new Map([['Q1', 76331]]),
    );
    expect(items).toEqual([{ tmdbId: 76331, year: 2023, title: 'Succession' }]);
    expect(unresolved.map((item) => item.title)).toEqual(['I Love Lucy', 'Studio One']);
  });
});
