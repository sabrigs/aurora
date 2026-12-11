// Cliente da TMDB API (https://developer.themoviedb.org).
// Usa o "API Read Access Token" (v4), que fica somente no servidor.
import { TMDB_READ_TOKEN } from 'astro:env/server';
import { tmdbLanguage } from '../i18n';
import { requestLang } from '../i18n/request-context';

const BASE_URL = 'https://api.themoviedb.org/3';

export type MediaType = 'movie' | 'tv';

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
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const cache = new Map<string, { expires: number; value: Promise<unknown> }>();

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
): Promise<T> {
  const url = new URL(`${BASE_URL}${path}`);
  // Idioma da interface: a TMDB devolve título, sinopse e gêneros traduzidos quando existem (senão, o original).
  url.searchParams.set('language', tmdbLanguage(requestLang()));
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  const key = url.toString();
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) {
    return cached.value as Promise<T>;
  }

  const value = request<T>(url, path);
  cache.delete(key);
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, value });
  if (cache.size > CACHE_MAX_ENTRIES) {
    // Remove a entrada mais antiga (o Map mantém a ordem de inserção).
    cache.delete(cache.keys().next().value as string);
  }

  // Erro não fica em cache: a próxima chamada tenta de novo.
  value.catch(() => cache.delete(key));
  return value;
}

export type { QueryValue };
