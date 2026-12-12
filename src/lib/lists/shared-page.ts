// Tela de uma lista compartilhada (/lists/shared/[id]): nome, pessoas, convite, menu (editar, excluir, sair) e os
// títulos em cards, cada um com a inicial de quem adicionou. As permissões de cada ação vêm de shared-rules.ts
// (o banco as aplica de novo, ver a migration shared_lists).
import { navigate } from 'astro:transitions/client';
import { supabase } from '../supabase.js';
import { releaseGate } from '../auth/gate';
import { currentLang, t } from '../i18n';
import { confirmDialog } from '../ui/confirm';
import { enableLightDismiss, openPopover } from '../ui/popover';
import {
  deleteSharedList,
  getSharedList,
  getSharedListItems,
  getSharedListMembers,
  regenerateInviteCode,
  removeFromSharedList,
  removeSharedListMember,
  renameSharedList,
  type SharedList,
  type SharedListItem,
  type SharedListMember,
} from './shared';
import {
  canManageList,
  canRemoveItem,
  canRemoveMember,
  cleanListName,
  initialOf,
  inviteUrl,
  summarizeMembers,
} from './shared-rules';
import { posterUrl } from '../tmdb/images';
import { buildTitleCard } from './title-card';

const DESKTOP_QUERY = '(min-width: 768px)';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Diálogos fixos da tela: caixa centralizada no desktop; no mobile, o bottom sheet do helper de dropdown.
const openPanel = (dialog: HTMLDialogElement) => {
  if (window.matchMedia(DESKTOP_QUERY).matches) dialog.showModal();
  else openPopover(dialog, document.body);
};

const svg = (body: string) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS = {
  edit: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" />'),
  trash: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />'),
  leave: svg('<path d="M14 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4M10 8l-4 4 4 4M6 12h10" />'),
};

const avatar = (name: string | null) => {
  const dot = document.createElement('span');
  dot.className = 'avatar-dot';
  dot.textContent = initialOf(name);
  return dot;
};

export async function initSharedListPage(root: HTMLElement) {
  const listId = root.dataset.listId!;

  const nameEl = $('list-name');
  const editOpen = $<HTMLButtonElement>('edit-open');
  const peopleOpen = $<HTMLButtonElement>('people-open');
  const peopleAvatars = $('people-avatars');
  const peopleNames = $('people-names');
  const inviteOpen = $<HTMLButtonElement>('invite-open');
  const moreOpen = $<HTMLButtonElement>('more-open');
  const moreMenu = $<HTMLDialogElement>('more-menu');
  const moreItems = $('more-items');
  const state = $('state');
  const stateText = $('state-text');
  const emptyList = $('empty-list');
  const grid = $('grid');
  const cardTemplate = $<HTMLTemplateElement>('card-template');

  const editDialog = $<HTMLDialogElement>('edit-dialog');
  const editForm = $<HTMLFormElement>('edit-form');
  const editName = $<HTMLInputElement>('edit-name');
  const editError = $('edit-error');
  const editSave = $<HTMLButtonElement>('edit-save');

  const inviteDialog = $<HTMLDialogElement>('invite-dialog');
  const inviteLink = $<HTMLInputElement>('invite-link');
  const inviteCopy = $<HTMLButtonElement>('invite-copy');
  const inviteShare = $<HTMLButtonElement>('invite-share');
  const inviteError = $('invite-error');
  const previewPoster = $<HTMLImageElement>('invite-preview-poster');
  const previewTitle = $('invite-preview-title');
  const previewText = $('invite-preview-text');
  const previewHost = $('invite-preview-host');
  const inviteRenew = $('invite-renew');
  const inviteNew = $<HTMLButtonElement>('invite-new');

  const peopleDialog = $<HTMLDialogElement>('people-dialog');
  const memberList = $('member-list');

  [moreMenu, editDialog, inviteDialog, peopleDialog].forEach(enableLightDismiss);

  const showState = (message: string) => {
    stateText.textContent = message;
    state.hidden = false;
    [editOpen, peopleOpen, inviteOpen, moreOpen].forEach((element) => (element.hidden = true));
    emptyList.hidden = true;
    grid.hidden = true;
  };

  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id;
  if (!userId) {
    window.location.replace('/login');
    return;
  }
  releaseGate();

  let list: SharedList | null;
  let members: SharedListMember[] = [];
  let items: SharedListItem[] = [];
  try {
    list = await getSharedList(listId);
    if (!list) {
      showState(t('shared.notFound'));
      return;
    }
    [members, items] = await Promise.all([getSharedListMembers(listId), getSharedListItems(listId)]);
  } catch (error) {
    console.error(error);
    showState(t('shared.loadError'));
    return;
  }
  // Daqui em diante a lista existe: o TypeScript não acompanha isso dentro das funções abaixo.
  const current: SharedList = list;

  const memberName = (member: SharedListMember) =>
    member.userId === userId ? t('shared.you') : (member.name ?? t('shared.someone'));
  const nameOf = (id: string | null) => members.find((member) => member.userId === id)?.name ?? null;

  // Cabeçalho -------------------------------------------------------------------------------------
  const renderHeader = () => {
    nameEl.textContent = current.name;
    // Mobile: o título da tela fica na navbar (o nome só é conhecido agora).
    root.closest('main')?.querySelector<HTMLElement>('[data-header-title]')?.setAttribute('data-header-title', current.name);
    const headerTitle = document.querySelector<HTMLElement>('.header-title');
    if (headerTitle) headerTitle.textContent = current.name;

    const manager = canManageList(current.role);
    editOpen.hidden = !manager;
    inviteOpen.hidden = false;
    moreOpen.hidden = false;

    peopleAvatars.replaceChildren(...members.slice(0, 3).map((member) => avatar(member.name)));
    peopleNames.textContent = summarizeMembers(members.map(memberName), 3, t('shared.and'));
    peopleOpen.hidden = members.length === 0;
  };

  // Títulos ------------------------------------------------------------------------------------------
  const renderItems = () => {
    emptyList.hidden = items.length > 0;
    grid.hidden = items.length === 0;

    grid.replaceChildren(
      ...items.map((item, index) => {
        const node = buildTitleCard(cardTemplate, item, index);

        const adder = node.querySelector<HTMLElement>('.title-card__adder')!;
        const adderName = nameOf(item.addedBy);
        adder.textContent = initialOf(adderName);
        const label = item.addedBy && adderName ? t('shared.addedBy', { name: adderName }) : t('shared.addedByLeft');
        adder.setAttribute('aria-label', label);
        adder.title = label;

        const remove = node.querySelector<HTMLButtonElement>('.title-card__remove')!;
        if (canRemoveItem(current.role, item.addedBy, userId)) {
          remove.hidden = false;
          remove.setAttribute('aria-label', t('shared.removeTitle', { title: item.title }));
          remove.addEventListener('click', async () => {
            remove.disabled = true;
            try {
              await removeFromSharedList(listId, item);
              items = items.filter((other) => other !== item);
              renderItems();
            } catch (error) {
              console.error(error);
              remove.disabled = false;
            }
          });
        } else {
          remove.remove();
        }
        return node;
      }),
    );
  };

  // Editar nome (admin) ------------------------------------------------------------------------------
  const openEdit = () => {
    editError.hidden = true;
    editName.value = current.name;
    editName.removeAttribute('aria-invalid');
    openPanel(editDialog);
    editName.select();
  };

  editOpen.addEventListener('click', openEdit);
  $('edit-cancel').addEventListener('click', () => editDialog.close());
  editForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = cleanListName(editName.value);
    if (!name) {
      editError.textContent = t('shared.nameError');
      editError.hidden = false;
      editName.setAttribute('aria-invalid', 'true');
      return;
    }
    editError.hidden = true;
    editSave.disabled = true;
    editSave.textContent = t('shared.saving');
    try {
      if (name !== current.name) await renameSharedList(listId, name);
      current.name = name;
      renderHeader();
      editDialog.close();
    } catch (error) {
      console.error(error);
      editError.textContent = t('shared.saveError');
      editError.hidden = false;
    } finally {
      editSave.disabled = false;
      editSave.textContent = t('shared.save');
    }
  });

  // Convidar ---------------------------------------------------------------------------------------------
  const currentInviteUrl = () => inviteUrl(window.location.origin, current.inviteCode, currentLang());
  let copiedTimer: number | undefined;

  // O convite: título com o nome da lista (e de quem convida) e a mensagem. Os apps de mensagem mostram o mesmo
  // na prévia do link (ver /join/[code]).
  const inviteTitle = () => {
    const me = members.find((member) => member.userId === userId)?.name;
    return me
      ? t('shared.inviteCardTitleOwner', { owner: me, name: current.name })
      : t('shared.inviteCardTitle', { name: current.name });
  };
  const inviteMessage = () => t('shared.inviteMessage', { name: current.name });

  const renderInvitePreview = () => {
    previewTitle.textContent = inviteTitle();
    previewText.textContent = t('shared.inviteCardText');
    previewHost.textContent = window.location.host;
    const poster = posterUrl(items.find((item) => item.posterPath)?.posterPath ?? null, 'w154');
    previewPoster.hidden = !poster;
    if (poster) previewPoster.src = poster;
  };

  const openInvite = () => {
    inviteError.hidden = true;
    inviteLink.value = currentInviteUrl();
    renderInvitePreview();
    inviteCopy.textContent = t('shared.copyLink');
    inviteShare.hidden = typeof navigator.share !== 'function';
    inviteRenew.hidden = !canManageList(current.role);
    openPanel(inviteDialog);
  };

  inviteOpen.addEventListener('click', openInvite);

  inviteCopy.addEventListener('click', async () => {
    try {
      // Mensagem de convite com o nome da lista, e o link na linha de baixo.
      await navigator.clipboard.writeText(`${inviteMessage()}\n${currentInviteUrl()}`);
    } catch {
      // Sem acesso à área de transferência: deixa o link selecionado para a pessoa copiar.
      inviteLink.select();
      return;
    }
    inviteCopy.textContent = t('shared.copied');
    window.clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => (inviteCopy.textContent = t('shared.copyLink')), 2000);
  });

  inviteShare.addEventListener('click', async () => {
    try {
      await navigator.share({ title: inviteTitle(), text: inviteMessage(), url: currentInviteUrl() });
    } catch {
      // A pessoa fechou a folha de compartilhamento: nada a fazer.
    }
  });

  inviteNew.addEventListener('click', async () => {
    inviteError.hidden = true;
    inviteNew.disabled = true;
    try {
      current.inviteCode = await regenerateInviteCode(listId);
      inviteLink.value = currentInviteUrl();
      inviteCopy.textContent = t('shared.copyLink');
    } catch (error) {
      console.error(error);
      inviteError.textContent = t('shared.newLinkError');
      inviteError.hidden = false;
    } finally {
      inviteNew.disabled = false;
    }
  });

  // Pessoas --------------------------------------------------------------------------------------------------
  const refreshMembers = async () => {
    members = await getSharedListMembers(listId);
    renderHeader();
    renderMemberList();
    // As bolinhas dos cards dependem dos nomes.
    renderItems();
  };

  const renderMemberList = () => {
    memberList.replaceChildren(
      ...members.map((member) => {
        const row = document.createElement('li');
        row.className = 'member-row';

        const name = document.createElement('span');
        name.className = 'member-row__name';
        name.textContent = memberName(member);
        row.append(avatar(member.name), name);

        if (member.role === 'owner') {
          const role = document.createElement('span');
          role.className = 'member-row__role';
          role.textContent = t('shared.admin');
          row.append(role);
        }

        if (canRemoveMember(current.role, member.role)) {
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'member-row__remove';
          remove.textContent = t('shared.remove');
          remove.setAttribute('aria-label', t('shared.removeMember', { name: memberName(member) }));
          remove.addEventListener('click', () => {
            void confirmDialog({
              title: t('shared.removeMemberTitle', { name: memberName(member) }),
              body: [t('shared.removeMemberBody', { name: memberName(member) })],
              confirmLabel: t('shared.remove'),
              busyLabel: t('shared.removing'),
              errorMessage: t('shared.removeError'),
              onConfirm: () => removeSharedListMember(listId, member.userId),
            }).then((removed) => {
              if (removed) void refreshMembers().catch(console.error);
            });
          });
          row.append(remove);
        }
        return row;
      }),
    );
  };

  peopleOpen.addEventListener('click', () => {
    renderMemberList();
    openPanel(peopleDialog);
  });
  $('people-close').addEventListener('click', () => peopleDialog.close());

  // Menu "…" ---------------------------------------------------------------------------------------------------
  const menuItem = (icon: string, label: string, run: () => void) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-item';
    button.innerHTML = `${icon}<span></span>`;
    button.querySelector('span')!.textContent = label;
    button.addEventListener('click', () => {
      moreMenu.close();
      run();
    });
    return button;
  };

  const confirmDelete = () =>
    void confirmDialog({
      title: t('shared.deleteTitle'),
      body: [t('shared.deleteBody')],
      confirmLabel: t('shared.delete'),
      busyLabel: t('shared.deleting'),
      errorMessage: t('shared.deleteError'),
      onConfirm: () => deleteSharedList(listId),
    }).then((deleted) => {
      if (deleted) void navigate('/lists');
    });

  const confirmLeave = () =>
    void confirmDialog({
      title: t('shared.leaveTitle'),
      body: [t('shared.leaveBody')],
      confirmLabel: t('shared.leave'),
      busyLabel: t('shared.leaving'),
      errorMessage: t('shared.removeError'),
      onConfirm: () => removeSharedListMember(listId, userId),
    }).then((left) => {
      if (left) void navigate('/lists');
    });

  moreOpen.addEventListener('click', () => {
    moreItems.replaceChildren(
      ...(canManageList(current.role)
        ? [menuItem(ICONS.edit, t('shared.editDetails'), openEdit), menuItem(ICONS.trash, t('shared.delete'), confirmDelete)]
        : [menuItem(ICONS.leave, t('shared.leave'), confirmLeave)]),
    );
    openPopover(moreMenu, moreOpen);
  });

  renderHeader();
  renderItems();
}
