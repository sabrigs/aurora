// Lógica do botão Add/status: "+ Add" vira badge verde com dropdown conforme o estado do título.
// Usado pelo componente AddStatusButton e pelos cards criados dinamicamente (Explore).
import {
  addToWatch,
  getTitleStatus,
  markFavorite,
  markWatched,
  markWatching,
  removeFromFavorites,
  removeFromToWatch,
  removeFromWatched,
  removeFromWatching,
  type SystemKind,
  type TitleRef,
} from './store';
import { TITLE_STATUS_EVENT } from '../events';
import { menuFor, type ActionKey } from './rules';
import { SERIES_INTERCEPTS } from './series-flows';
import {
  addToSharedList,
  createSharedList,
  getSharedLists,
  getSharedListsWithTitle,
} from './shared';
import { sharedListError } from './shared-rules';
import { WebHaptics } from 'web-haptics';
import { enableLightDismiss, openPopover } from '../ui/popover';
import { t, type MessageKey } from '../i18n';

// Em telas de toque o feedback é tátil; no desktop (mouse) a lib toca um clique de áudio no lugar.
const haptics = new WebHaptics({
  debug: typeof matchMedia === 'function' && !matchMedia('(pointer: coarse)').matches,
});

const svg = (body: string) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS = {
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5" />'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z" />'),
  heart: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" />'),
  listPlus: svg('<path d="M4 7h11M4 12h7M4 17h7M17 14v6M14 17h6" />'),
  plus: svg('<path d="M12 5v14M5 12h14" />'),
  heartBroken: svg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" /><path d="M12 7.4l-2 3.6 3 2-1.5 3.5" />'),
} as const;

const CHEVRON =
  '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="chevron"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const BACK =
  '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

type Action = (ref: TitleRef, status: Set<SystemKind>) => Promise<void>;

// `label` é a chave do texto: a tradução é resolvida na hora de montar o menu (idioma da página).
const ACTIONS: Record<ActionKey, { label: MessageKey; icon: string; run: Action }> = {
  'remove-to-watch': { icon: ICONS.trash, label: 'action.removeToWatch', run: (ref) => removeFromToWatch(ref) },
  'mark-watching': { icon: ICONS.play, label: 'action.markWatching', run: (ref) => markWatching(ref) },
  'remove-watching': { icon: ICONS.trash, label: 'action.removeWatching', run: (ref) => removeFromWatching(ref) },
  'mark-watched': { icon: ICONS.check, label: 'action.markWatched', run: (ref) => markWatched(ref) },
  'mark-favorite': { icon: ICONS.heart, label: 'action.markFavorite', run: (ref) => markFavorite(ref) },
  'remove-watched': { icon: ICONS.trash, label: 'action.removeWatched', run: (ref) => removeFromWatched(ref) },
  'remove-favorite': { icon: ICONS.heartBroken, label: 'action.removeFavorite', run: (ref) => removeFromFavorites(ref) },
};

// Lista que aparece no badge: a de status (To watch, Watching, Watched). Favoritos nunca entra.
const statusLabel = (status: Set<SystemKind>): string | null => {
  if (status.has('watching')) return t('status.watching');
  if (status.has('watched')) return t('status.watched');
  if (status.has('to_watch')) return t('status.to_watch');
  return null;
};

const refFrom = (root: HTMLElement): TitleRef => ({
  tmdbId: Number(root.dataset.tmdbId),
  mediaType: root.dataset.mediaType as TitleRef['mediaType'],
  title: root.dataset.title ?? '',
  posterPath: root.dataset.posterPath || null,
});

export const initAddStatus = async (root: HTMLElement) => {
  const addButton = root.querySelector<HTMLButtonElement>('[data-add]')!;
  const badge = root.querySelector<HTMLButtonElement>('[data-badge]')!;
  const badgeLabel = root.querySelector<HTMLElement>('[data-badge-label]')!;
  const dialog = root.querySelector<HTMLDialogElement>('[data-menu]')!;
  const itemsBox = root.querySelector<HTMLElement>('[data-menu-items]')!;
  const ref = refFrom(root);

  // Rótulos de acessibilidade com o título real (os cards são criados dinamicamente).
  badge.setAttribute('aria-label', t('action.inLists', { title: ref.title }));
  dialog.setAttribute('aria-label', t('action.options', { title: ref.title }));

  enableLightDismiss(dialog);

  // Largura da pílula aberta (padding 8 + bolinha de 32px + nome com seu espaçamento + padding 8), para a largura poder animar.
  const measureBadge = () => {
    if (badge.hidden) return;
    const label = badgeLabel.scrollWidth;
    if (label > 0) badge.style.setProperty('--expanded-width', `${8 + 32 + label + 8}px`);
  };
  void document.fonts?.ready.then(measureBadge);

  // Logo depois de adicionar, a pílula fica aberta com o nome da lista (mesmo sem mouse em cima).
  let closeTimer: number | undefined;
  const openBriefly = () => {
    window.clearTimeout(closeTimer);
    badge.classList.add('is-open');
    closeTimer = window.setTimeout(() => badge.classList.remove('is-open'), 2200);
  };
  badge.addEventListener('pointerleave', () => {
    window.clearTimeout(closeTimer);
    badge.classList.remove('is-open');
  });

  // Último status mostrado: o "voltar" da lista de listas compartilhadas reconstrói o menu principal com ele.
  let lastStatus = new Set<SystemKind>();

  const render = (status: Set<SystemKind>, justAdded = false) => {
    lastStatus = status;
    const added = status.size > 0;
    addButton.hidden = added;
    badge.hidden = !added;

    const label = statusLabel(status);
    if (label) {
      badgeLabel.textContent = label;
      badge.setAttribute('aria-label', t('action.inList', { title: ref.title, list: label }));
      measureBadge();
    }

    if (added && justAdded) {
      badge.classList.remove('is-entering');
      void badge.offsetWidth;
      badge.classList.add('is-entering');
      openBriefly();
    }

    itemsBox.replaceChildren(
      ...menuFor(status, ref.mediaType).map((key) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'menu-item';
        button.innerHTML = `${ACTIONS[key].icon}<span></span>`;
        button.querySelector('span')!.textContent = t(ACTIONS[key].label);
        button.addEventListener('click', () => runAction(key, status));
        return button;
      }),
      addToListItem(),
    );
  };

  // "Adicionar à lista ›": abre, dentro do mesmo dropdown, as listas compartilhadas (como "Add to playlist" do Spotify).
  const addToListItem = () => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-item';
    button.innerHTML = `${ICONS.listPlus}<span></span>${CHEVRON}`;
    button.querySelector('span')!.textContent = t('shared.addToList');
    button.addEventListener('click', () => void showSharedLists());
    return button;
  };

  const showSharedLists = async () => {
    const message = document.createElement('p');
    message.className = 'menu-section-title';
    message.setAttribute('role', 'alert');
    message.hidden = true;
    const fail = (key: MessageKey) => {
      message.textContent = t(key);
      message.hidden = false;
    };

    const header = document.createElement('div');
    header.className = 'menu-subheader';
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'menu-back';
    back.setAttribute('aria-label', t('nav.back'));
    back.innerHTML = BACK;
    back.addEventListener('click', () => render(lastStatus));
    const heading = document.createElement('strong');
    heading.textContent = t('shared.addToList');
    header.append(back, heading);

    itemsBox.replaceChildren(header, message);

    let lists: Awaited<ReturnType<typeof getSharedLists>>;
    let containing: Set<string>;
    try {
      [lists, containing] = await Promise.all([getSharedLists(), getSharedListsWithTitle(ref)]);
    } catch (error) {
      console.error(error);
      fail('shared.addError');
      return;
    }

    const markAdded = (row: HTMLButtonElement) => {
      row.classList.add('menu-item--selected');
      row.disabled = true;
      row.title = t('shared.alreadyIn');
    };

    // Título repetido não entra: o banco recusa (unique) e a tela já mostra a lista marcada e desabilitada.
    const add = async (row: HTMLButtonElement, listId: string) => {
      message.hidden = true;
      haptics.trigger('success');
      row.disabled = true;
      try {
        await addToSharedList(listId, ref);
        markAdded(row);
        dialog.close();
      } catch (error) {
        console.error(error);
        const kind = sharedListError(error);
        if (kind === 'already_in_list') markAdded(row);
        else {
          row.disabled = false;
          fail(kind === 'shared_list_full' ? 'shared.listFull' : 'shared.addError');
        }
      }
    };

    const create = document.createElement('button');
    create.type = 'button';
    create.className = 'menu-item';
    create.innerHTML = `${ICONS.plus}<span></span>`;
    create.querySelector('span')!.textContent = t('shared.newList');
    create.addEventListener('click', async () => {
      message.hidden = true;
      haptics.trigger('success');
      create.disabled = true;
      try {
        const listId = await createSharedList(t('shared.defaultName'));
        await addToSharedList(listId, ref);
        dialog.close();
      } catch (error) {
        console.error(error);
        create.disabled = false;
        fail(sharedListError(error) === 'too_many_lists' ? 'shared.tooMany' : 'shared.createError');
      }
    });

    itemsBox.append(
      create,
      ...lists.map((list) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'menu-item menu-item--option';
        row.append(document.createElement('span'));
        row.querySelector('span')!.textContent = list.name;
        if (containing.has(list.id)) markAdded(row);
        else row.addEventListener('click', () => void add(row, list.id));
        return row;
      }),
    );
  };

  const refresh = async (justAdded = false) => {
    const status = await getTitleStatus(ref);
    render(status, justAdded);
    return status;
  };

  const runAction = async (key: ActionKey, status: Set<SystemKind>) => {
    const buttons = itemsBox.querySelectorAll<HTMLButtonElement>('button');
    haptics.trigger('success');
    buttons.forEach((button) => (button.disabled = true));
    try {
      // Séries têm fluxos próprios quando a ação mexe no progresso dos episódios (com confirmação).
      const intercept = ref.mediaType === 'tv' ? SERIES_INTERCEPTS[key] : undefined;
      const handled = intercept ? await intercept(ref, status, () => dialog.close()) : false;
      if (!handled) await ACTIONS[key].run(ref, status);
      dialog.close();
    } catch (error) {
      console.error(error);
      buttons.forEach((button) => (button.disabled = false));
    }
    await refresh();
  };

  addButton.addEventListener('click', async () => {
    haptics.trigger('success');
    addButton.disabled = true;
    try {
      await addToWatch(ref);
      await refresh(true);
    } catch (error) {
      console.error(error);
    } finally {
      addButton.disabled = false;
    }
  });

  badge.addEventListener('click', () => openPopover(dialog, badge));

  // Ao fechar, o dropdown volta ao menu principal (e não reabre dentro de "Adicionar à lista").
  dialog.addEventListener('close', () => render(lastStatus));

  // O progresso dos episódios pode mudar o status da série: atualiza o badge sem recarregar.
  const onStatusChanged = (event: Event) => {
    if (!root.isConnected) {
      window.removeEventListener(TITLE_STATUS_EVENT, onStatusChanged);
      return;
    }
    const detail = (event as CustomEvent<{ tmdbId: number; mediaType: string }>).detail;
    if (detail.tmdbId === ref.tmdbId && detail.mediaType === ref.mediaType) {
      void refresh().catch(console.error);
    }
  };
  window.addEventListener(TITLE_STATUS_EVENT, onStatusChanged);

  try {
    await refresh();
  } catch (error) {
    // Sem sessão ou sem rede: o botão fica oculto em vez de mostrar um estado errado.
    console.error(error);
  }
};
