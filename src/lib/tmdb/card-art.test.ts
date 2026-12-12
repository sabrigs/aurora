import { describe, expect, it } from 'vitest';
import { pickBackdrop, pickLogo, pickLogos, type RawImage } from './card-art';

const image = (file_path: string, vote_average: number, iso_639_1: string | null, vote_count = 1): RawImage => ({
  file_path,
  vote_average,
  vote_count,
  iso_639_1,
});

describe('pickBackdrop', () => {
  it('escolhe o de maior nota', () => {
    expect(pickBackdrop([image('/a.jpg', 5.1, null), image('/b.jpg', 5.9, null), image('/c.jpg', 5.4, null)])).toBe('/b.jpg');
  });

  it('prefere backdrops sem texto, mesmo com nota menor', () => {
    expect(pickBackdrop([image('/texto.jpg', 8, 'en'), image('/limpo.jpg', 5, null)])).toBe('/limpo.jpg');
  });

  it('sem backdrop sem texto, usa o de maior nota entre os demais', () => {
    expect(pickBackdrop([image('/a.jpg', 5, 'en'), image('/b.jpg', 6, 'pt')])).toBe('/b.jpg');
  });

  it('desempata pelo número de votos', () => {
    expect(pickBackdrop([image('/a.jpg', 5, null, 2), image('/b.jpg', 5, null, 9)])).toBe('/b.jpg');
  });

  it('sem imagens, devolve null', () => {
    expect(pickBackdrop([])).toBeNull();
    expect(pickBackdrop(undefined)).toBeNull();
  });
});

describe('pickLogos', () => {
  it('devolve as versões do primeiro idioma disponível, da melhor para a pior', () => {
    const logos = [image('/en1.png', 2, 'en'), image('/pt1.png', 1, 'pt'), image('/pt2.png', 3, 'pt'), image('/n.png', 9, null)];
    expect(pickLogos(logos, 'pt-BR')).toEqual(['/pt2.png', '/pt1.png']);
    expect(pickLogos(logos, 'en-US')).toEqual(['/en1.png']);
  });

  it('PNG antes de SVG, e SVG só se não houver PNG', () => {
    expect(pickLogos([image('/a.svg', 9, 'en'), image('/b.png', 1, 'en')], 'en')).toEqual(['/b.png']);
    expect(pickLogos([image('/a.svg', 9, 'en'), image('/b.svg', 1, 'en')], 'en')).toEqual(['/a.svg', '/b.svg']);
  });

  it('respeita o limite e cai em qualquer idioma quando nenhum preferido existe', () => {
    const many = Array.from({ length: 10 }, (_, index) => image(`/${index}.png`, index, 'en'));
    expect(pickLogos(many, 'en')).toHaveLength(6);
    expect(pickLogos(many, 'en', 2)).toEqual(['/9.png', '/8.png']);
    expect(pickLogos([image('/zh.png', 1, 'zh')], 'en')).toEqual(['/zh.png']);
    expect(pickLogos(undefined, 'en')).toEqual([]);
  });
});

describe('pickLogo', () => {
  it('prefere o idioma da interface, depois inglês e depois sem idioma', () => {
    const logos = [image('/null.png', 9, null), image('/en.png', 8, 'en'), image('/pt.png', 1, 'pt')];
    expect(pickLogo(logos, 'pt-BR')).toBe('/pt.png');
    expect(pickLogo(logos, 'en-US')).toBe('/en.png');
    expect(pickLogo([image('/null.png', 9, null), image('/fr.png', 9, 'fr')], 'en')).toBe('/null.png');
  });

  it('PNG vem antes de SVG no mesmo idioma, mesmo com nota menor', () => {
    expect(pickLogo([image('/a.svg', 9, 'en'), image('/b.png', 3, 'en')], 'en')).toBe('/b.png');
  });

  it('só SVG: usa o SVG', () => {
    expect(pickLogo([image('/a.svg', 3, 'en'), image('/b.svg', 5, 'en')], 'en')).toBe('/b.svg');
  });

  it('entre PNGs, vale a maior nota', () => {
    expect(pickLogo([image('/a.png', 3, 'en'), image('/b.png', 5, 'en')], 'en')).toBe('/b.png');
  });

  it('sem nenhum dos idiomas preferidos, pega qualquer logotipo', () => {
    expect(pickLogo([image('/fr.png', 4, 'fr'), image('/de.png', 6, 'de')], 'en')).toBe('/de.png');
  });

  it('sem logotipos, devolve null', () => {
    expect(pickLogo([], 'en')).toBeNull();
    expect(pickLogo(undefined, 'en')).toBeNull();
  });
});
