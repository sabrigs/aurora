// Cliente da TMDB API (https://developer.themoviedb.org).
// Usa o "API Read Access Token" (v4), que fica somente no servidor.
import { TMDB_READ_TOKEN } from 'astro:env/server';
import { createTtlCache } from '../cache';
import { tmdbLanguage } from '../i18n';
import { requestLang } from '../i18n/request-context';

const BASE_URL = 'https://api.themoviedb.org/3';

export type { MediaType } from '../types';

// Erro de uma resposta da TMDB (ex.: 404 para título que não existe). Quem chama decide pelo `status`,
// em vez de ler a mensagem.
export class TmdbError extends Error {
  readonly status: number;

  constructor(status: number, path: string) {
    super(`TMDB ${status} em ${path}`);
    this.name = 'TmdbError';
    this.status = status;
  }
}

// Sem resposta em 8s a chamada falha: uma TMDB lenta não pode segurar a função do servidor até o limite da plataforma.
const REQUEST_TIMEOUT_MS = 8000;

type QueryValue = string | number | boolean | undefined;

// Cache em memória das respostas da TMDB. Dados de catálogo mudam devagar, então
// páginas repetidas e chamadas simultâneas reaproveitam a mesma resposta.
const cache = createTtlCache<string, unknown>({ ttlMs: 10 * 60 * 1000, maxEntries: 500 });

async function request<T>(url: URL, path: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${TMDB_READ_TOKEN}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new TmdbError(response.status, path);
  }

  return (await response.json()) as T;
}

export async function tmdbFetch<T>(
  path: string,
  params: Record<string, QueryValue> = {},
  // Sem `language`: a TMDB não filtra por idioma (usado nas imagens, que existem em vários idiomas).
  options: { anyLanguage?: boolean } = {},
): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  // Idioma da interface: a TMDB devolve título, sinopse e gêneros traduzidos quando existem (senão, o original).
  if (!options.anyLanguage) url.searchParams.set('language', tmdbLanguage(requestLang()));
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  return cache.get(url.toString(), () => request<T>(url, path)) as Promise<T>;
}

export type { QueryValue };
