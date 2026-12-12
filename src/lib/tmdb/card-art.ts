// Arte dos cards de título: qual backdrop e qual logotipo da TMDB usar. Lógica pura (sem rede), testada à parte.

export interface RawImage {
  file_path: string;
  vote_average: number;
  vote_count?: number;
  // Idioma do texto na imagem; null quando ela não tem texto.
  iso_639_1: string | null;
}

export interface RawTitleImages {
  backdrops?: RawImage[];
  logos?: RawImage[];
}

// Maior nota primeiro; em empate, quem tem mais votos (mais confiável).
const byRating = (a: RawImage, b: RawImage) =>
  b.vote_average - a.vote_average || (b.vote_count ?? 0) - (a.vote_count ?? 0);

// Backdrop do card: o de maior nota; os sem texto (iso_639_1 nulo) vêm antes, porque o título já aparece pelo
// logotipo e um backdrop com o nome escrito repetiria ou brigaria com ele.
export function pickBackdrop(backdrops: RawImage[] | undefined): string | null {
  const all = backdrops ?? [];
  const textless = all.filter((image) => image.iso_639_1 === null);
  return [...(textless.length > 0 ? textless : all)].sort(byRating)[0]?.file_path ?? null;
}

const isSvg = (image: RawImage) => image.file_path.toLowerCase().endsWith('.svg');

export const MAX_LOGO_VARIANTS = 6;

// Versões do logotipo do card, da melhor para a pior. A TMDB costuma ter várias do mesmo título (claras, escuras,
// coloridas), o que deixa a capa escolher a que contrasta com o backdrop. Idioma, na ordem: o da interface,
// inglês, sem idioma e, por último, qualquer um; só entram versões do primeiro idioma que tiver alguma.
// Dentro dele, PNG vem antes de SVG (a TMDB só redimensiona PNG: o SVG só existe no tamanho original e é mais
// pesado e menos previsível) e SVG só entra se não houver PNG; depois disso vale a maior nota.
export function pickLogos(logos: RawImage[] | undefined, lang: string, limit = MAX_LOGO_VARIANTS): string[] {
  const all = logos ?? [];
  const preferred = [lang.split('-')[0].toLowerCase(), 'en', null];

  const best = (images: RawImage[]) => {
    const raster = images.filter((image) => !isSvg(image));
    return [...(raster.length > 0 ? raster : images)].sort(byRating).slice(0, limit).map((image) => image.file_path);
  };

  for (const language of preferred) {
    const matches = all.filter((image) => image.iso_639_1 === language);
    if (matches.length > 0) return best(matches);
  }
  return best(all);
}

// Logotipo padrão do card: o de maior nota.
export const pickLogo = (logos: RawImage[] | undefined, lang: string): string | null => pickLogos(logos, lang, 1)[0] ?? null;
