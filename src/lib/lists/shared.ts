// Listas compartilhadas no Supabase (RLS e funções do banco garantem quem lê, adiciona e remove; ver a migration
// shared_lists). Ficam separadas das listas de sistema: estar numa lista compartilhada não muda o status do título.
import { currentUserId } from '../auth/session';
import { createTtlCache } from '../cache';
import { SHARED_LISTS_CHANGED_EVENT } from '../events';
import { supabase } from '../supabase.js';
import type { MediaType } from '../types';
import type { TitleRef } from './store';
import type { SharedRole } from './shared-rules';

export interface SharedListSummary {
  id: string;
  name: string;
  role: SharedRole;
  memberCount: number;
  count: number;
  recent: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null }[];
}

export interface SharedList {
  id: string;
  name: string;
  ownerId: string;
  inviteCode: string;
  // Papel de quem está vendo.
  role: SharedRole;
}

export interface SharedListMember {
  userId: string;
  name: string | null;
  role: SharedRole;
  joinedAt: string;
}

export interface SharedListItem {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  // Quem adicionou; null se a conta foi apagada.
  addedBy: string | null;
  addedAt: string;
}

// Mesmo cache em memória das listas de sistema: vale durante a sessão da aba e cai a cada mudança.
const CACHE_TTL_MS = 5 * 60 * 1000;
const summaryCache = createTtlCache<'all', SharedListSummary[]>({ ttlMs: CACHE_TTL_MS });
const itemsCache = createTtlCache<string, SharedListItem[]>({ ttlMs: CACHE_TTL_MS });

const notifyChanged = () => {
  summaryCache.clear();
  itemsCache.clear();
  window.dispatchEvent(new Event(SHARED_LISTS_CHANGED_EVENT));
};

// Criar e entrar -----------------------------------------------------------------

// Cria a lista (a pessoa vira admin) e devolve o id.
export async function createSharedList(name: string): Promise<string> {
  const { data, error } = await supabase.rpc('create_shared_list', { p_name: name });
  if (error) throw error;
  notifyChanged();
  return data as string;
}

// Entra pelo código do link de convite e devolve o id da lista.
export async function joinSharedList(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_shared_list', { p_code: code });
  if (error) throw error;
  notifyChanged();
  return data as string;
}

// Leitura -----------------------------------------------------------------------------

// Listas compartilhadas de quem está logado, da mais antiga para a mais nova.
export const getSharedLists = (): Promise<SharedListSummary[]> => summaryCache.get('all', fetchSharedLists);

// Resumo já em cache, para pintar os cards na hora.
export const peekSharedLists = (): SharedListSummary[] | null => summaryCache.peek('all') ?? null;

async function fetchSharedLists(): Promise<SharedListSummary[]> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('shared_lists')
    .select('id, name, owner_id, shared_list_members(count), shared_list_items(count)')
    .order('created_at', { ascending: true });
  if (error) throw error;

  const lists = (data ?? []) as unknown as {
    id: string;
    name: string;
    owner_id: string;
    shared_list_members: { count: number }[];
    shared_list_items: { count: number }[];
  }[];

  return Promise.all(
    lists.map(async (list) => {
      const { data: recent, error: recentError } = await supabase
        .from('shared_list_items')
        .select('tmdb_id, media_type, title, poster_path')
        .eq('list_id', list.id)
        .order('added_at', { ascending: false })
        .limit(4);
      if (recentError) throw recentError;

      return {
        id: list.id,
        name: list.name,
        role: list.owner_id === userId ? ('owner' as const) : ('contributor' as const),
        memberCount: list.shared_list_members?.[0]?.count ?? 0,
        count: list.shared_list_items?.[0]?.count ?? 0,
        recent: (recent ?? []).map(
          (row: { tmdb_id: number; media_type: MediaType; title: string; poster_path: string | null }) => ({
            tmdbId: row.tmdb_id,
            mediaType: row.media_type,
            title: row.title,
            posterPath: row.poster_path,
          }),
        ),
      };
    }),
  );
}

// Uma lista, ou null se ela não existe ou a pessoa não faz parte (a RLS esconde as dos outros).
export async function getSharedList(id: string): Promise<SharedList | null> {
  const userId = await currentUserId();
  const { data, error } = await supabase
    .from('shared_lists')
    .select('id, name, owner_id, invite_code')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    name: data.name,
    ownerId: data.owner_id,
    inviteCode: data.invite_code,
    role: data.owner_id === userId ? 'owner' : 'contributor',
  };
}

export async function getSharedListMembers(listId: string): Promise<SharedListMember[]> {
  const { data, error } = await supabase.rpc('get_shared_list_members', { p_list_id: listId });
  if (error) throw error;
  return ((data ?? []) as { member_id: string; display_name: string | null; role: SharedRole; joined_at: string }[]).map(
    (row) => ({ userId: row.member_id, name: row.display_name, role: row.role, joinedAt: row.joined_at }),
  );
}

// Títulos da lista, do mais recente para o mais antigo.
export const getSharedListItems = (listId: string): Promise<SharedListItem[]> =>
  itemsCache.get(listId, () => fetchSharedListItems(listId));

async function fetchSharedListItems(listId: string): Promise<SharedListItem[]> {
  const { data, error } = await supabase
    .from('shared_list_items')
    .select('tmdb_id, media_type, title, poster_path, added_by, added_at')
    .eq('list_id', listId)
    .order('added_at', { ascending: false });
  if (error) throw error;

  return (data ?? []).map(
    (row: {
      tmdb_id: number;
      media_type: MediaType;
      title: string;
      poster_path: string | null;
      added_by: string | null;
      added_at: string;
    }) => ({
      tmdbId: row.tmdb_id,
      mediaType: row.media_type,
      title: row.title,
      posterPath: row.poster_path,
      addedBy: row.added_by,
      addedAt: row.added_at,
    }),
  );
}

// Ids das listas compartilhadas em que o título já está (para marcar no dropdown e não repetir).
export async function getSharedListsWithTitle(ref: Pick<TitleRef, 'tmdbId' | 'mediaType'>): Promise<Set<string>> {
  const { data, error } = await supabase
    .from('shared_list_items')
    .select('list_id')
    .eq('tmdb_id', ref.tmdbId)
    .eq('media_type', ref.mediaType);
  if (error) throw error;
  return new Set((data ?? []).map((row: { list_id: string }) => row.list_id));
}

// Escrita ---------------------------------------------------------------------------------

// Adiciona o título. Título repetido é recusado pelo banco (unique) e o erro vira 'already_in_list' (ver sharedListError).
export async function addToSharedList(listId: string, ref: TitleRef) {
  const userId = await currentUserId();
  const { error } = await supabase.from('shared_list_items').insert({
    list_id: listId,
    tmdb_id: ref.tmdbId,
    media_type: ref.mediaType,
    title: ref.title,
    poster_path: ref.posterPath,
    added_by: userId,
  });
  if (error) throw error;
  notifyChanged();
}

export async function removeFromSharedList(listId: string, ref: Pick<TitleRef, 'tmdbId' | 'mediaType'>) {
  const { error } = await supabase
    .from('shared_list_items')
    .delete()
    .eq('list_id', listId)
    .eq('tmdb_id', ref.tmdbId)
    .eq('media_type', ref.mediaType);
  if (error) throw error;
  notifyChanged();
}

export async function renameSharedList(listId: string, name: string) {
  const { error } = await supabase.from('shared_lists').update({ name }).eq('id', listId);
  if (error) throw error;
  notifyChanged();
}

export async function deleteSharedList(listId: string) {
  const { error } = await supabase.from('shared_lists').delete().eq('id', listId);
  if (error) throw error;
  notifyChanged();
}

// O admin remove um colaborador; o colaborador sai da lista (a própria linha). Para a RLS é o mesmo delete.
export async function removeSharedListMember(listId: string, userId: string) {
  const { error } = await supabase.from('shared_list_members').delete().eq('list_id', listId).eq('user_id', userId);
  if (error) throw error;
  notifyChanged();
}

// Novo link de convite (o anterior deixa de funcionar). Só o admin. Devolve o código novo.
export async function regenerateInviteCode(listId: string): Promise<string> {
  const { data, error } = await supabase.rpc('regenerate_invite_code', { p_list_id: listId });
  if (error) throw error;
  return data as string;
}
