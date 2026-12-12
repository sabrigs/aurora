// Listas compartilhadas em "My lists": um card por lista (entre os de sistema e o "Crie uma lista compartilhada")
// e o próprio card de criar. Reaproveita o preenchimento de pôsteres dos cards de sistema.
import { navigate } from 'astro:transitions/client';
import { SHARED_LISTS_CHANGED_EVENT } from '../events';
import { currentLang, t } from '../i18n';
import { applyPoster, localizePoster } from './cards';
import { createSharedList, getSharedLists, peekSharedLists, type SharedListSummary } from './shared';
import { sharedListError } from './shared-rules';

let refreshShared: (() => Promise<void>) | null = null;

// Atualiza os cards quando uma lista compartilhada muda (ex.: título adicionado pelo dropdown).
window.addEventListener(SHARED_LISTS_CHANGED_EVENT, () => void refreshShared?.());

const buildCard = (template: HTMLTemplateElement, summary: SharedListSummary) => {
  const card = template.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
  card.href = `/lists/shared/${summary.id}`;
  card.dataset.sharedCard = summary.id;
  card.querySelector<HTMLElement>('[data-name]')!.textContent = summary.name;
  card.querySelector<HTMLElement>('[data-count]')!.textContent = String(summary.count);
  card.querySelector<HTMLElement>('[data-people]')!.textContent =
    summary.memberCount === 1 ? t('shared.person') : t('shared.people', { n: summary.memberCount });

  card.querySelectorAll<HTMLElement>('[data-poster]').forEach((slot, index) => {
    const item = summary.recent[index];
    applyPoster(slot, item?.posterPath ?? null);
    if (item && currentLang() !== 'en') localizePoster(slot, item);
  });
  return card;
};

interface Elements {
  grid: HTMLElement;
  template: HTMLTemplateElement;
  createButton: HTMLButtonElement;
  errorText: HTMLElement;
}

// Chamado a cada visita a "My lists".
export function initSharedCards({ grid, template, createButton, errorText }: Elements) {
  const render = (summaries: SharedListSummary[]) => {
    grid.querySelectorAll('[data-shared-card]').forEach((card) => card.remove());
    createButton.before(...summaries.map((summary) => buildCard(template, summary)));
  };

  refreshShared = async () => {
    try {
      render(await getSharedLists());
    } catch (error) {
      console.error(error);
    }
  };

  // Em cache: pinta na hora; depois confirma com a rede.
  const cached = peekSharedLists();
  if (cached) render(cached);
  void refreshShared();

  createButton.addEventListener('click', async () => {
    errorText.hidden = true;
    createButton.disabled = true;
    try {
      const id = await createSharedList(t('shared.defaultName'));
      await navigate(`/lists/shared/${id}`);
    } catch (error) {
      console.error(error);
      errorText.textContent = sharedListError(error) === 'too_many_lists' ? t('shared.tooMany') : t('shared.createError');
      errorText.hidden = false;
    } finally {
      createButton.disabled = false;
    }
  });
}
