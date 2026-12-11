// Preenche as capas dos festivais (FestivalCard) com o backdrop do primeiro título.
// Usa o cache local dos cards (localStorage) e, sem ele, a mesma rota que os cards de título usam.
import { apiFetch } from '../api';
import { readCardSummary, writeCardSummary, type CardSummary } from '../tmdb/card-cache';
import { backdropUrl } from '../tmdb/card-image';

const applyCover = (cover: HTMLElement, summary: CardSummary | null) => {
  const image = cover.querySelector<HTMLImageElement>('.festival-card__image');
  const url = backdropUrl(summary?.backdropPath ?? null, summary?.posterPath ?? null);
  const done = () => cover.classList.add('is-loaded');

  // Sem imagem (título sem backdrop nem pôster, ou falha): fica o fundo liso com o nome do prêmio.
  if (!image || !url) return done();

  image.addEventListener('load', done, { once: true });
  image.addEventListener('error', done, { once: true });
  image.src = url;
  if (image.complete && image.naturalWidth > 0) done();
};

export function initFestivalCovers(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-festival-cover]').forEach((cover) => {
    const mediaType = cover.dataset.mediaType;
    const id = Number(cover.dataset.tmdbId);
    if ((mediaType !== 'movie' && mediaType !== 'tv') || !Number.isInteger(id)) return;

    const cached = readCardSummary(mediaType, id);
    if (cached) return applyCover(cover, cached);

    void apiFetch(`/api/titles/${mediaType}/${id}`)
      .then((response) => (response.ok ? (response.json() as Promise<CardSummary>) : null))
      .then((summary) => {
        if (summary) writeCardSummary(mediaType, id, summary);
        applyCover(cover, summary);
      })
      .catch(() => applyCover(cover, null));
  });
}
