// Página de um festival (/festivals/[id]): monta a grade de cada seção e preenche cada card quando
// chega perto da tela, com o mesmo cache e a mesma rota dos cards de título (backdrop, nota, streamings).
import { supabase } from '../supabase.js';
import { apiFetch } from '../api';
import { releaseGate } from '../auth/gate';
import { initAddStatus } from '../lists/add-status';
import { backdropUrl, setCardBackdrop } from '../tmdb/card-image';
import { readCardSummary, writeCardSummary, type CardSummary } from '../tmdb/card-cache';
import { setCardMeta, setCardProviders } from '../tmdb/format';
import { posterUrl } from '../tmdb/images';
import type { AwardItem } from './types';

let observer: IntersectionObserver | null = null;

const parseItems = (raw: string | undefined): AwardItem[] => {
  try {
    const items: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(items) ? (items as AwardItem[]) : [];
  } catch {
    return [];
  }
};

const loadSummary = async (mediaType: 'movie' | 'tv', id: number): Promise<CardSummary | null> => {
  const cached = readCardSummary(mediaType, id);
  if (cached) return cached;
  try {
    const response = await apiFetch(`/api/titles/${mediaType}/${id}`);
    if (!response.ok) return null;
    const summary = (await response.json()) as CardSummary;
    writeCardSummary(mediaType, id, summary);
    return summary;
  } catch {
    return null;
  }
};

type CardContext = { mediaType: 'movie' | 'tv'; item: AwardItem };

export async function initFestivalSections() {
  const root = document.querySelector<HTMLElement>('[data-festival]');
  const sections = document.querySelectorAll<HTMLElement>('[data-festival-section]');
  const template = document.getElementById('festival-card-template') as HTMLTemplateElement | null;
  if (!root || !template || sections.length === 0) return;

  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    window.location.replace('/login');
    return;
  }
  releaseGate();

  // Cada card guarda o item e só busca os dados quando chega perto da área visível (a seção tem ~100 títulos).
  const contextOf = new WeakMap<Element, CardContext>();

  const fill = async (card: HTMLElement, { mediaType, item }: CardContext) => {
    const summary = await loadSummary(mediaType, item.tmdbId);
    const title = summary?.title || item.title || '';
    const posterPath = summary?.posterPath ?? null;

    card.querySelector<HTMLElement>('.title-card__title')!.textContent = title;
    card.querySelector<HTMLAnchorElement>('.title-card__cover')!.setAttribute('aria-label', title);

    const poster = card.querySelector<HTMLImageElement>('.title-card__poster')!;
    const src = posterUrl(posterPath, 'w185');
    if (src) {
      poster.src = src;
      poster.hidden = false;
    }

    setCardMeta(card.querySelector<HTMLElement>('.title-card__meta')!, { mediaType, ...(summary ?? {}) });
    setCardProviders(card.querySelector<HTMLElement>('.title-card__providers')!, summary?.providers);
    setCardBackdrop(card, backdropUrl(summary?.backdropPath ?? null, posterPath), true);

    // O botão Add precisa do título para gravar na lista: sem ele (falha da TMDB), o card fica sem o botão.
    if (title) {
      const add = card.querySelector<HTMLElement>('[data-add-status]')!;
      add.dataset.tmdbId = String(item.tmdbId);
      add.dataset.mediaType = mediaType;
      add.dataset.title = title;
      add.dataset.posterPath = posterPath ?? '';
      void initAddStatus(add);
    }
  };

  observer?.disconnect();
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        const context = contextOf.get(entry.target);
        if (context) void fill(entry.target as HTMLElement, context);
      }
    },
    { rootMargin: '600px 0px' },
  );

  for (const section of sections) {
    const grid = section.querySelector<HTMLElement>('.festival-grid');
    if (!grid) continue;
    const mediaType = section.dataset.mediaType === 'tv' ? 'tv' : 'movie';

    const cards = parseItems(section.dataset.items).map((item) => {
      const card = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
      card.querySelector<HTMLAnchorElement>('.title-card__cover')!.href = `/title/${mediaType}/${item.tmdbId}`;
      card.querySelector<HTMLElement>('.title-card__title')!.textContent = item.title ?? '';

      // Selo com o ano em que o título ganhou.
      const badge = card.querySelector<HTMLElement>('.title-card__status')!;
      if (item.year) {
        badge.textContent = String(item.year);
        badge.hidden = false;
      }

      contextOf.set(card, { mediaType, item });
      observer!.observe(card);
      return card;
    });

    grid.replaceChildren(...cards);
  }
}
