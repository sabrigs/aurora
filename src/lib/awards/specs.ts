import type { FestivalSpec } from './types';

// Festivais e seções que o sync gera. Para somar uma seção a um festival (ex.: "Melhor Diretor" no Oscar), inclua um
// item em `sections`; para um festival novo, um item aqui. Os textos vão em i18n/messages.ts (o teste do catálogo avisa).
export const FESTIVAL_SPECS: FestivalSpec[] = [
  {
    id: 'oscar',
    sections: [
      {
        id: 'best-picture',
        kind: 'winners',
        mediaType: 'movie',
        source: { type: 'wikidata', award: 'Q102427' }, // Oscar de Melhor Filme
        minItems: 90,
      },
    ],
  },
  {
    id: 'cannes',
    sections: [
      {
        id: 'palme-dor',
        kind: 'winners',
        mediaType: 'movie',
        source: { type: 'wikidata', award: 'Q179808' }, // Palma de Ouro (antes de 1955, Grand Prix du Festival)
        minItems: 70,
      },
    ],
  },
  {
    id: 'golden-globe',
    sections: [
      {
        id: 'best-motion-picture',
        kind: 'winners',
        mediaType: 'movie',
        // Melhor Filme: Drama e Comédia/Musical (desde 1951). Ano = ano da cerimônia (a 1ª foi em 1944).
        source: {
          type: 'wikipedia',
          pages: [
            'Golden_Globe_Award_for_Best_Motion_Picture_–_Drama',
            'Golden_Globe_Award_for_Best_Motion_Picture_–_Musical_or_Comedy',
          ],
          ceremony: { slug: 'Golden_Globe_Awards', firstYear: 1944 },
        },
        minItems: 100,
      },
    ],
  },
  {
    id: 'emmy',
    sections: [
      {
        id: 'best-series',
        kind: 'winners',
        mediaType: 'tv',
        // Melhor Série Dramática e de Comédia do Primetime Emmy. Ano = ano da cerimônia (a 1ª foi em 1949).
        source: {
          type: 'wikipedia',
          pages: ['Primetime_Emmy_Award_for_Outstanding_Drama_Series', 'Primetime_Emmy_Award_for_Outstanding_Comedy_Series'],
          ceremony: { slug: 'Primetime_Emmy_Awards', firstYear: 1949 },
        },
        minItems: 60,
      },
    ],
  },
];
