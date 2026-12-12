import { currentLang } from '../i18n';
import { currentRegion } from '../region';
import type { CardProvider } from '../types';

// Cache local (localStorage) dos dados dos cards: backdrop, nota, duração, anos etc. Esses dados mudam
// pouco, então as telas pintam o card na hora, sem esperar a API, e só buscam o que falta.
export interface CardSummary {
  // Título e pôster no idioma da interface.
  title?: string;
  posterPath?: string | null;
  // Backdrop de maior nota e logotipo do título (que substitui o nome em texto no card).
  backdropPath: string | null;
  logoPath?: string | null;
  // Versões do logotipo (da melhor para a pior): a capa escolhe a que contrasta com o backdrop.
  logoPaths?: string[];
  voteAverage: number;
  runtime: number | null;
  genre: string | null;
  status: string;
  seasons: number;
  year: number | null;
  lastSeasonYear: number | null;
  // Streamings do título no país da pessoa (até 4).
  providers: CardProvider[];
}

// Idioma e país entram na chave: título, pôster e gênero mudam com o idioma; os streamings, com o país.
const prefix = () => `aurora:card:v8:${currentLang()}:${currentRegion()}:`;
const TTL_MS = 24 * 60 * 60 * 1000;

const keyFor = (mediaType: string, id: number) => `${prefix()}${mediaType}:${id}`;

export function readCardSummary(mediaType: string, id: number): CardSummary | null {
  try {
    const raw = localStorage.getItem(keyFor(mediaType, id));
    if (!raw) return null;
    const entry = JSON.parse(raw) as { at: number; summary: CardSummary };
    if (Date.now() - entry.at > TTL_MS) {
      localStorage.removeItem(keyFor(mediaType, id));
      return null;
    }
    // Entrada sem a lista de streamings (gravada por uma resposta antiga): descarta e busca de novo.
    if (!Array.isArray(entry.summary.providers)) return null;
    return entry.summary;
  } catch {
    return null;
  }
}

export function writeCardSummary(mediaType: string, id: number, summary: CardSummary) {
  // Resposta sem a lista de streamings é incompleta (a TMDB falhou): não guarda, para buscar de novo depois.
  if (!Array.isArray(summary.providers)) return;
  try {
    localStorage.setItem(keyFor(mediaType, id), JSON.stringify({ at: Date.now(), summary }));
  } catch {
    // Armazenamento cheio ou indisponível: segue sem cache.
  }
}
