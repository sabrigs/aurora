import { describe, expect, it } from 'vitest';
import { messages } from '../i18n/messages';
import { festivalCoverTitle, festivalHref, festivalKeys, getFestival, getFestivals, sectionKey } from './catalog';
import { FESTIVAL_SPECS } from './specs';

// A descrição ocupa no máximo ~5 linhas no cabeçalho da página.
const MAX_DESCRIPTION_LENGTH = 360;

describe('festivais', () => {
  it('o JSON gerado tem cada festival e seção das specs, com itens', () => {
    const shape = (festivals: { id: string; sections: { id: string }[] }[]) =>
      festivals.map((festival) => [festival.id, festival.sections.map((section) => section.id)]);
    expect(shape(getFestivals())).toEqual(shape(FESTIVAL_SPECS));
    for (const festival of getFestivals()) {
      for (const section of festival.sections) expect(section.items.length, `${festival.id}/${section.id}`).toBeGreaterThan(0);
    }
  });

  it('todo festival e seção tem texto nos dois idiomas (nova spec sem texto falha aqui)', () => {
    for (const festival of getFestivals()) {
      const keys = [...Object.values(festivalKeys(festival)), ...festival.sections.map((section) => sectionKey(festival, section))];
      for (const key of keys) {
        expect(messages.en[key], `en ${key}`).toBeTruthy();
        expect(messages['pt-BR'][key], `pt-BR ${key}`).toBeTruthy();
      }
    }
  });

  it('a descrição do festival cabe em ~5 linhas', () => {
    for (const festival of getFestivals()) {
      const { description } = festivalKeys(festival);
      expect(messages.en[description].length, `en ${festival.id}`).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
      expect(messages['pt-BR'][description].length, `pt-BR ${festival.id}`).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
    }
  });

  it('busca por id; id desconhecido devolve undefined', () => {
    expect(getFestival('oscar')?.sections[0]?.id).toBe('best-picture');
    expect(getFestival('nope')).toBeUndefined();
    expect(getFestival(undefined)).toBeUndefined();
  });

  it('a capa é o primeiro título da primeira seção; a rota é /festivals/<id>', () => {
    const oscar = getFestival('oscar')!;
    expect(festivalCoverTitle(oscar)).toEqual({ mediaType: 'movie', tmdbId: oscar.sections[0]!.items[0]!.tmdbId });
    expect(festivalHref('oscar')).toBe('/festivals/oscar');
  });
});
