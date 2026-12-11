// Acesso às listas do usuário no Supabase (RLS garante que só o dono lê e altera).
// As regras entre listas também são validadas no banco pelo trigger `list_items_enforce_rules`.
import { currentUserId } from '../auth/session';
import { createTtlCache } from '../cache';
import { LISTS_CHANGED_EVENT, TITLE_STATUS_EVENT } from '../events';
import { supabase } from '../supabase.js';
import type { MediaType, StatusKind, SystemKind } from '../types';
import { currentStatus, seriesTargetStatus } from './rules';
import { clearSeriesProgress, getWatchedEpisodes, invalidateWatchedCache, type EpisodeRef } from './progress';

export type { MediaType, StatusKind, SystemKind };

export interface TitleRef {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
}

export interface ListSummary {
  kind: SystemKind;
  count: number;
  recent: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null }[];
}

// Cache em memória das listas. Vale durante a sessão da aba (a navegação não recarrega o JS),
// e é descartado sempre que uma lista muda.
const CACHE_TTL_MS = 5 * 60 * 1000;
const summaryCache = createTtlCache<'all', ListSummary[]>({ ttlMs: CACHE_TTL_MS });
const itemsCache = createTtlCache<SystemKind, ListItem[]>({ ttlMs: CACHE_TTL_MS });
const listedCache = createTtlCache<'all', Set<string>>({ ttlMs: CACHE_TTL_MS });

const invalidateListCache = () => {
  summaryCache.clear();
  itemsCache.clear();
  listedCache.clear();
};

const notifyListsChanged = () => {
  invalidateListCache();
  window.dispatchEvent(new Event(LISTS_CHANGED_EVENT));
};

async function listIdFor(kind: SystemKind): Promise<string> {
  const { data, error } = await supabase.from('lists').select('id').eq('kind', kind).single();
  if (error) throw error;
  return data.id;
}

async function insertItem(kind: SystemKind, ref: TitleRef) {
  const userId = await currentUserId();
  const listId = await listIdFor(kind);
  const { error } = await supabase.from('list_items').insert({
    user_id: userId,
    list_id: listId,
    tmdb_id: ref.tmdbId,
    media_type: ref.mediaType,
    title: ref.title,
    poster_path: ref.posterPath,
  });
  if (error) throw error;
}

async function deleteItem(kind: SystemKind, ref: TitleRef) {
  const listId = await listIdFor(kind);
  const { error } = await supabase
    .from('list_items')
    .delete()
    .eq('list_id', listId)
    .eq('tmdb_id', ref.tmdbId)
    .eq('media_type', ref.mediaType);
  if (error) throw error;
}

// Muda o status do título (e, opcionalmente, o favorito) numa única transação no banco (função set_title_status):
// sai das outras listas de status e entra na nova. Se qualquer etapa falhar, nada muda.
async function setStatus(kind: StatusKind, ref: TitleRef, favorite = false) {
  const { error } = await supabase.rpc('set_title_status', {
    p_tmdb_id: ref.tmdbId,
    p_media_type: ref.mediaType,
    p_title: ref.title,
    p_poster_path: ref.posterPath,
    p_status: kind,
    p_favorite: favorite,
  });
  if (error) throw error;
}

// Listas em que o título está (to_watch, watching, watched, favorites).
// As consultas feitas no mesmo ciclo (ex.: todos os cards de uma página) viram uma só.
type StatusRequest = {
  ref: Pick<TitleRef, 'tmdbId' | 'mediaType'>;
  resolve: (status: Set<SystemKind>) => void;
  reject: (error: unknown) => void;
};

let pendingStatus: StatusRequest[] = [];
let statusFlushScheduled = false;

const statusKey = (ref: Pick<TitleRef, 'tmdbId' | 'mediaType'>) => `${ref.mediaType}:${ref.tmdbId}`;

async function flushStatusRequests() {
  const batch = pendingStatus;
  pendingStatus = [];
  statusFlushScheduled = false;

  try {
    await resolveStatusBatch(batch);
  } catch (error) {
    batch.forEach((request) => request.reject(error));
  }
}

async function resolveStatusBatch(batch: StatusRequest[]) {
  const ids = [...new Set(batch.map((request) => request.ref.tmdbId))];
  const { data, error } = await supabase
    .from('list_items')
    .select('tmdb_id, media_type, lists(kind)')
    .in('tmdb_id', ids);

  if (error) {
    batch.forEach((request) => request.reject(error));
    return;
  }

  const kindsByTitle = new Map<string, Set<SystemKind>>();
  const rows = (data ?? []) as unknown as {
    tmdb_id: number;
    media_type: MediaType;
    lists: { kind: SystemKind } | null;
  }[];
  for (const row of rows) {
    const key = `${row.media_type}:${row.tmdb_id}`;
    const kinds = kindsByTitle.get(key) ?? new Set<SystemKind>();
    if (row.lists?.kind) kinds.add(row.lists.kind);
    kindsByTitle.set(key, kinds);
  }

  for (const request of batch) {
    request.resolve(new Set(kindsByTitle.get(statusKey(request.ref)) ?? []));
  }
}

export function getTitleStatus(ref: Pick<TitleRef, 'tmdbId' | 'mediaType'>): Promise<Set<SystemKind>> {
  return new Promise((resolve, reject) => {
    pendingStatus.push({ ref, resolve, reject });
    if (!statusFlushScheduled) {
      statusFlushScheduled = true;
      // Espera o restante do ciclo síncrono (criação dos cards) antes de consultar.
      queueMicrotask(() => void flushStatusRequests());
    }
  });
}

// Ações do dropdown de "Add/status". Cada uma respeita as regras de exclusividade.
export const addToWatch = async (ref: TitleRef) => {
  await insertItem('to_watch', ref);
  notifyListsChanged();
};

export const removeFromToWatch = async (ref: TitleRef) => {
  await deleteItem('to_watch', ref);
  notifyListsChanged();
};

// "Mark as watching": troca de "To watch" para "Watching" (atômico, ver setStatus).
export const markWatching = async (ref: TitleRef) => {
  await setStatus('watching', ref);
  notifyListsChanged();
};

export const removeFromWatching = async (ref: TitleRef) => {
  await deleteItem('watching', ref);
  notifyListsChanged();
};

// "Mark as watched": sai de "To watch" ou "Watching" e entra em "Watched".
export const markWatched = async (ref: TitleRef) => {
  await setStatus('watched', ref);
  notifyListsChanged();
};

export const removeFromWatched = async (ref: TitleRef) => {
  await deleteItem('watched', ref);
  notifyListsChanged();
};

export interface SeriesProgressInfo {
  // Episódios já lançados (a TMDB não conta a temporada 0).
  airedTotal: number;
  // Série encerrada: sem episódios novos a caminho.
  ended: boolean;
}

// Move a série para o status que o progresso dos episódios indica (regra em rules.ts: seriesTargetStatus).
export const syncSeriesStatus = async (ref: TitleRef, info: SeriesProgressInfo) => {
  const [watched, status] = await Promise.all([getWatchedEpisodes(ref.tmdbId), getTitleStatus(ref)]);
  const target = seriesTargetStatus({ watchedCount: watched.size, ...info }, currentStatus(status));
  if (!target) return;

  await setStatus(target, ref);
  notifyListsChanged();
  window.dispatchEvent(
    new CustomEvent(TITLE_STATUS_EVENT, { detail: { tmdbId: ref.tmdbId, mediaType: ref.mediaType } }),
  );
};

// Série inteira como assistida, numa única transação no banco (função mark_series_watched):
// grava os episódios lançados e move a série de "To watch"/"Watching" para "Watched".
export const markSeriesWatched = async (ref: TitleRef, airedEpisodes: EpisodeRef[]) => {
  const { error } = await supabase.rpc('mark_series_watched', {
    p_tmdb_id: ref.tmdbId,
    p_title: ref.title,
    p_poster_path: ref.posterPath,
    p_episodes: airedEpisodes.map((episode) => ({ s: episode.seasonNumber, e: episode.episodeNumber })),
  });
  if (error) throw error;
  invalidateWatchedCache(ref.tmdbId);
  notifyListsChanged();
};

// Remove a série de uma lista e apaga o progresso dos episódios. O progresso sai primeiro:
// se a segunda etapa falhar, a série continua na lista, só sem episódios marcados.
export const removeSeriesFromList = async (kind: SystemKind, ref: TitleRef) => {
  await clearSeriesProgress(ref.tmdbId);
  await deleteItem(kind, ref);
  notifyListsChanged();
};

// "Mark as favorite": favorito exige "Watched". Se o título estiver em outra lista de status, ele passa
// para "Watched" e entra em "Favorites" na mesma transação (se já estiver em "Watched", só favorita).
export const markFavorite = async (ref: TitleRef) => {
  await setStatus('watched', ref, true);
  notifyListsChanged();
};

export const removeFromFavorites = async (ref: TitleRef) => {
  await deleteItem('favorites', ref);
  notifyListsChanged();
};

// Resumo para a Home: contador e últimos 4 títulos adicionados de cada lista de sistema.
export const getListSummaries = (): Promise<ListSummary[]> => summaryCache.get('all', fetchListSummaries);

// Resumo já em cache (resposta pronta), para pintar os cards na hora, sem skeleton.
export const peekListSummaries = (): ListSummary[] | null => summaryCache.peek('all') ?? null;

async function fetchListSummaries(): Promise<ListSummary[]> {
  const { data, error } = await supabase
    .from('lists')
    .select('id, kind, list_items(count)')
    .neq('kind', 'custom');
  if (error) throw error;

  const order: SystemKind[] = ['to_watch', 'watching', 'favorites', 'watched'];
  const lists = (data ?? []) as { id: string; kind: SystemKind; list_items: { count: number }[] }[];

  return Promise.all(
    order.map(async (kind) => {
      const list = lists.find((item) => item.kind === kind);
      if (!list) {
        return { kind, count: 0, recent: [] };
      }

      const { data: recent, error: recentError } = await supabase
        .from('list_items')
        .select('tmdb_id, media_type, title, poster_path')
        .eq('list_id', list.id)
        .order('added_at', { ascending: false })
        .limit(4);
      if (recentError) throw recentError;

      return {
        kind,
        count: list.list_items?.[0]?.count ?? 0,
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

// Títulos que estão em qualquer lista do usuário, como "movie:123" / "tv:456".
// Usado para esconder da busca o que já foi adicionado.
export const getListedTitleKeys = (): Promise<Set<string>> => listedCache.get('all', fetchListedTitleKeys);

async function fetchListedTitleKeys(): Promise<Set<string>> {
  const keys = new Set<string>();
  // O Supabase devolve no máximo 1000 linhas por consulta: lê em blocos.
  const PAGE = 1000;
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from('list_items')
      .select('tmdb_id, media_type')
      .range(from, from + PAGE - 1);
    if (error) throw error;

    for (const row of (data ?? []) as { tmdb_id: number; media_type: MediaType }[]) {
      keys.add(`${row.media_type}:${row.tmdb_id}`);
    }
    if ((data ?? []).length < PAGE) break;
  }
  return keys;
}

export interface ListItem {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  addedAt: string;
}

// Itens de uma lista de sistema, do mais recente para o mais antigo.
export const getListItems = (kind: SystemKind): Promise<ListItem[]> => itemsCache.get(kind, () => fetchListItems(kind));

async function fetchListItems(kind: SystemKind): Promise<ListItem[]> {
  const listId = await listIdFor(kind);
  const { data, error } = await supabase
    .from('list_items')
    .select('tmdb_id, media_type, title, poster_path, added_at')
    .eq('list_id', listId)
    .order('added_at', { ascending: false });
  if (error) throw error;

  return (data ?? []).map(
    (row: { tmdb_id: number; media_type: MediaType; title: string; poster_path: string | null; added_at: string }) => ({
      tmdbId: row.tmdb_id,
      mediaType: row.media_type,
      title: row.title,
      posterPath: row.poster_path,
      addedAt: row.added_at,
    }),
  );
}
