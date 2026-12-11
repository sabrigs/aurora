// Leitura da curadoria gerada por `npm run sync:awards` (src/data/awards.json), com as chaves de texto de cada festival.
import type { MessageKey } from '../i18n';
import data from '../../data/awards.json';
import type { AwardsFile, Festival } from './types';

const file = data as AwardsFile;

export const getFestivals = (): Festival[] => file.festivals;

export const getFestival = (id: string | undefined): Festival | undefined =>
  file.festivals.find((festival) => festival.id === id);

// Textos do festival (nome e descrição) e título de cada seção. Ficam em i18n/messages.ts.
export const festivalKeys = (festival: Pick<Festival, 'id'>) => ({
  name: `festival.${festival.id}.name` as MessageKey,
  description: `festival.${festival.id}.description` as MessageKey,
});

export const sectionKey = (festival: Pick<Festival, 'id'>, section: { id: string }) =>
  `festival.${festival.id}.section.${section.id}` as MessageKey;

// Rota da página do festival.
export const festivalHref = (id: string) => `/festivals/${id}`;

// A capa do festival é o backdrop do primeiro título da primeira seção (o mais recente).
export const festivalCoverTitle = (festival: Festival) => {
  const section = festival.sections[0];
  const item = section?.items[0];
  return section && item ? { mediaType: section.mediaType, tmdbId: item.tmdbId } : null;
};
