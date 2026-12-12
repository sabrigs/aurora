// Card de título das telas de lista (listas de sistema e listas compartilhadas): monta o card a partir do <template>
// da página e o preenche com os dados da TMDB (backdrop, logotipo, informações, streamings).
// Cada página decide o que mais entra no card (progresso da série, quem adicionou, remover).
import { apiFetch } from '../api';
import { readCardSummary, writeCardSummary, type CardSummary } from '../tmdb/card-cache';
import { setCardCover } from '../tmdb/card-cover';
import { setCardMeta, setCardProviders, setCardStatus } from '../tmdb/format';
import type { MediaType } from '../types';

export interface CardItem {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
}

// Backdrop e nota de cada título, buscados uma vez e reaproveitados.
// Usa o cache local (localStorage) antes de ir à API: o card já nasce completo, sem trocar de imagem.
const summaries = new Map<string, Promise<CardSummary | null>>();

export const loadCardSummary = (item: Pick<CardItem, 'tmdbId' | 'mediaType'>): Promise<CardSummary | null> => {
  const key = `${item.mediaType}:${item.tmdbId}`;
  if (!summaries.has(key)) {
    const cached = readCardSummary(item.mediaType, item.tmdbId);
    summaries.set(
      key,
      cached
        ? Promise.resolve(cached)
        : apiFetch(`/api/titles/${item.mediaType}/${item.tmdbId}`)
            .then((response) => (response.ok ? (response.json() as Promise<CardSummary>) : null))
            .then((summary) => {
              if (summary) writeCardSummary(item.mediaType, item.tmdbId, summary);
              return summary;
            })
            .catch(() => null),
    );
  }
  return summaries.get(key)!;
};

// `index` define quais cards carregam a imagem já (os primeiros) e quais esperam chegar perto da tela.
export function buildTitleCard(template: HTMLTemplateElement, item: CardItem, index: number): HTMLElement {
  const node = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const cover = node.querySelector<HTMLAnchorElement>('.title-card__cover')!;
  cover.href = `/title/${item.mediaType}/${item.tmdbId}`;
  cover.setAttribute('aria-label', item.title);

  // Título no idioma da interface: do cache local se já veio da TMDB; senão, o que ficou salvo na lista,
  // trocado assim que o resumo do título chega.
  const titleEl = node.querySelector<HTMLElement>('.title-card__title')!;
  const showTitle = (title: string | undefined) => {
    const name = title || item.title;
    titleEl.textContent = name;
    cover.setAttribute('aria-label', name);
  };
  showTitle(readCardSummary(item.mediaType, item.tmdbId)?.title);

  const meta = node.querySelector<HTMLElement>('.title-card__meta')!;
  setCardMeta(meta, { mediaType: item.mediaType });

  // O fundo só entra quando o backdrop é conhecido (sem trocar de pôster para backdrop no meio).
  // Os primeiros cards carregam já; os demais, quando chegam perto da tela.
  const eager = index < 6;
  void loadCardSummary(item).then((summary) => {
    setCardCover(
      node,
      {
        backdropPath: summary?.backdropPath ?? null,
        posterPath: item.posterPath,
        logoPath: summary?.logoPath,
        logoPaths: summary?.logoPaths,
      },
      eager,
    );
    if (!summary) return;
    showTitle(summary.title);
    setCardMeta(meta, { mediaType: item.mediaType, ...summary });
    setCardStatus(node.querySelector<HTMLElement>('.title-card__status')!, item.mediaType, summary.status);
    setCardProviders(node.querySelector<HTMLElement>('.title-card__providers')!, summary.providers);
  });

  return node;
}
