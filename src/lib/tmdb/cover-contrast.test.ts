import { describe, expect, it } from 'vitest';
import { chooseCover, contrastRatio, coverScore, logoBox, luminance } from './cover-contrast';

// Imagem de n pixels de uma cor só (RGBA).
const solid = (n: number, r: number, g: number, b: number, a = 255) =>
  Uint8ClampedArray.from({ length: n * 4 }, (_, index) => [r, g, b, a][index % 4]);

describe('luminance e contrastRatio', () => {
  it('preto = 0, branco = 1', () => {
    expect(luminance(0, 0, 0)).toBe(0);
    expect(luminance(255, 255, 255)).toBeCloseTo(1, 5);
  });

  it('branco sobre preto é 21:1; igual é 1:1', () => {
    expect(contrastRatio(1, 0)).toBeCloseTo(21, 5);
    expect(contrastRatio(0.5, 0.5)).toBe(1);
    expect(contrastRatio(0, 1)).toBeCloseTo(21, 5);
  });
});

describe('logoBox', () => {
  it('fica centralizado embaixo, a 16px das bordas', () => {
    const box = logoBox(4, 340, 191.25);
    expect(box.x + box.width / 2).toBeCloseTo(170, 5);
    expect(box.y + box.height).toBeCloseTo(191.25 - 16, 5);
  });

  it('logos quase quadrados batem no limite de altura; largos, no de área', () => {
    expect(logoBox(1, 340, 191.25).height).toBeCloseTo(191.25 * 0.28, 5);
    const wide = logoBox(7, 340, 258);
    expect(wide.height).toBeCloseTo(Math.sqrt(11500 / 7), 5);
  });

  it('nunca passa da largura do card', () => {
    const box = logoBox(30, 200, 112);
    expect(box.width).toBeLessThanOrEqual(200 - 32 + 1e-9);
  });

  it('proporção inválida cai no padrão', () => {
    expect(logoBox(0, 340, 191).width).toBeGreaterThan(0);
    expect(logoBox(Number.NaN, 340, 191).width).toBeGreaterThan(0);
  });
});

describe('coverScore', () => {
  const white = solid(4, 255, 255, 255);
  const black = solid(4, 0, 0, 0);

  it('logo branco sobre fundo escuro: nota máxima', () => {
    expect(coverScore(white, black)).toBe(1);
  });

  it('logo branco sobre fundo claro: nota zero', () => {
    expect(coverScore(white, white)).toBe(0);
  });

  it('logo escuro sobre fundo claro: nota máxima', () => {
    expect(coverScore(black.map((value, index) => (index % 4 === 3 ? 255 : value)), white)).toBe(1);
  });

  it('só os pixels do logotipo contam (transparentes são ignorados)', () => {
    const logo = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 0]);
    const backdrop = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    // O pixel transparente cairia sobre fundo branco, mas não é logotipo: a nota é 1.
    expect(coverScore(logo, backdrop)).toBe(1);
  });

  it('metade do logotipo ilegível dá 0,5', () => {
    const logo = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255]);
    const backdrop = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    expect(coverScore(logo, backdrop)).toBe(0.5);
  });

  it('logo vazio não reprova', () => {
    expect(coverScore(solid(4, 0, 0, 0, 0), white)).toBe(1);
  });
});

describe('chooseCover', () => {
  const fake = (table: Record<string, number | null>, seen: string[] = []) => async (path: string) => {
    seen.push(path);
    return table[path] ?? null;
  };

  it('fica com a primeira versão legível, sem medir as outras', async () => {
    const seen: string[] = [];
    const choice = await chooseCover(['/a', '/b', '/c'], fake({ '/a': 0.9, '/b': 1, '/c': 1 }, seen));
    expect(choice).toEqual({ path: '/a', score: 0.9 });
    expect(seen).toEqual(['/a']);
  });

  it('pula versões que somem no backdrop e pega a primeira que contrasta', async () => {
    const choice = await chooseCover(['/a', '/b', '/c'], fake({ '/a': 0.2, '/b': 0.85, '/c': 1 }));
    expect(choice?.path).toBe('/b');
  });

  it('sem nenhuma boa, fica com a de melhor nota (em empate, a de melhor posição)', async () => {
    expect((await chooseCover(['/a', '/b', '/c'], fake({ '/a': 0.3, '/b': 0.7, '/c': 0.5 })))?.path).toBe('/b');
    expect((await chooseCover(['/a', '/b'], fake({ '/a': 0.4, '/b': 0.4 })))?.path).toBe('/a');
  });

  it('ignora versões que não puderam ser medidas', async () => {
    const choice = await chooseCover(['/a', '/b'], fake({ '/a': null, '/b': 0.9 }));
    expect(choice?.path).toBe('/b');
  });

  it('sem nenhuma medida, devolve null (quem chama usa o logotipo padrão)', async () => {
    expect(await chooseCover(['/a'], fake({ '/a': null }))).toBeNull();
    expect(await chooseCover([], fake({}))).toBeNull();
  });
});
