// Esqueleto das rotas /api: login obrigatório, validação dos parâmetros e tratamento de erro iguais em todas.
import type { APIContext, APIRoute } from 'astro';
import { requireUser } from '../auth/require-user';
import { TmdbError } from '../tmdb/client';
import { isMediaType, type MediaType } from '../types';
import { json, NO_STORE } from './response';

// Exige usuário logado (e aplica o limite por usuário). Erro da TMDB vira 404 (não existe) ou 502 (indisponível);
// nenhum erro é cacheado.
export const authedRoute =
  (handler: (context: APIContext) => Promise<Response>): APIRoute =>
  async (context) => {
    const denied = await requireUser(context.request);
    if (denied) return denied;

    try {
      return await handler(context);
    } catch (error) {
      if (error instanceof TmdbError && error.status === 404) {
        return json({ error: 'not_found' }, 404, NO_STORE);
      }
      console.error(error);
      return json({ error: 'upstream_error' }, 502, NO_STORE);
    }
  };

// Id da TMDB: inteiro positivo.
export const parseTmdbId = (value: unknown): number | null => {
  const id = Number(value);
  return Number.isInteger(id) && id >= 1 ? id : null;
};

// `/api/titles/[mediaType]/[id]/...`: devolve null quando o tipo ou o id são inválidos.
export const parseTitleParams = (params: Record<string, string | undefined>): { mediaType: MediaType; id: number } | null => {
  const id = parseTmdbId(params.id);
  return isMediaType(params.mediaType) && id !== null ? { mediaType: params.mediaType, id } : null;
};
