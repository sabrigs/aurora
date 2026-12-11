// URLs de imagens da TMDB (pôsteres, backdrops e logos). Único lugar que conhece o endereço das imagens.
export const IMAGE_BASE = 'https://image.tmdb.org/t/p';

export const imageUrl = (path: string | null | undefined, size: string): string | null =>
  path ? `${IMAGE_BASE}/${size}${path}` : null;

export const posterUrl = (path: string | null, size = 'w342') => imageUrl(path, size);

export const logoUrl = (path: string | null, size = 'w92') => imageUrl(path, size);
