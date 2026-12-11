// Tipos compartilhados entre servidor e navegador.

export type MediaType = 'movie' | 'tv';

export const isMediaType = (value: unknown): value is MediaType => value === 'movie' || value === 'tv';

// Listas de sistema de cada usuário.
export type SystemKind = 'to_watch' | 'watching' | 'watched' | 'favorites';
// Listas de status: um título fica em no máximo uma delas.
export type StatusKind = Exclude<SystemKind, 'favorites'>;

// Streaming mostrado nos cards: marca e logo.
export interface CardProvider {
  name: string;
  logoPath: string | null;
}
