// Regras de negócio das listas, sem acesso a rede ou ao navegador (por isso são fáceis de testar).
import type { MediaType, StatusKind, SystemKind } from '../types';

export type ActionKey =
  | 'remove-to-watch'
  | 'mark-watching'
  | 'remove-watching'
  | 'mark-watched'
  | 'mark-favorite'
  | 'remove-watched'
  | 'remove-favorite';

// Opções do menu do botão Add/status, conforme o estado atual do título.
// "Watching" é um toggle manual só para filmes; o status das séries vem do progresso dos episódios.
export const menuFor = (status: Set<SystemKind>, mediaType: MediaType): ActionKey[] => {
  const keys: ActionKey[] = [];
  if (status.has('to_watch')) {
    keys.push('remove-to-watch');
    if (mediaType === 'movie') keys.push('mark-watching');
    keys.push('mark-watched', 'mark-favorite');
  }
  if (status.has('watching')) {
    keys.push('remove-watching', 'mark-watched', 'mark-favorite');
  }
  if (status.has('watched')) {
    keys.push('remove-watched');
    keys.push(status.has('favorites') ? 'remove-favorite' : 'mark-favorite');
  }
  return keys;
};

// A lista de status em que o título está (To watch, Watching ou Watched); Favorites nunca conta.
export const currentStatus = (status: Set<SystemKind>): StatusKind | null =>
  (['to_watch', 'watching', 'watched'] as const).find((kind) => status.has(kind)) ?? null;

export interface SeriesProgress {
  // Episódios marcados como assistidos.
  watchedCount: number;
  // Episódios já lançados.
  airedTotal: number;
  // Série encerrada: sem episódios novos a caminho.
  ended: boolean;
}

// Status da série a partir do progresso dos episódios:
// nenhum marcado → "To watch"; alguns → "Watching"; todos os lançados → "Watched" se a série terminou, ou
// "Watching" (em dia) se ainda está no ar. Série fora das listas só entra ao marcar o primeiro episódio.
// Devolve null quando não há o que mudar.
export const seriesTargetStatus = (progress: SeriesProgress, current: StatusKind | null): StatusKind | null => {
  const complete = progress.airedTotal > 0 && progress.watchedCount >= progress.airedTotal;
  const target: StatusKind | null =
    progress.watchedCount === 0 ? (current ? 'to_watch' : null) : complete && progress.ended ? 'watched' : 'watching';
  return target && target !== current ? target : null;
};
