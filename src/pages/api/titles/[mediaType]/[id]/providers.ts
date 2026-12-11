import type { APIRoute } from 'astro';
import { requireUser } from '../../../../../lib/auth/require-user';
import { getTitleStreamingProviders } from '../../../../../lib/streaming/availability';
import type { MediaType } from '../../../../../lib/tmdb/client';

// Marcas de streaming onde o título está disponível (usado pelo filtro de streaming das listas).
export const GET: APIRoute = async ({ request, params }) => {
  const denied = await requireUser(request);
  if (denied) return denied;

  const mediaType = params.mediaType;
  const id = Number(params.id);

  if ((mediaType !== 'movie' && mediaType !== 'tv') || !Number.isInteger(id) || id < 1) {
    return new Response(JSON.stringify({ error: 'invalid_title' }), {
      status: 400,
      headers: { 'content-type': 'application/json' },
    });
  }

  try {
    const providers = await getTitleStreamingProviders(mediaType as MediaType, id);

    return new Response(JSON.stringify({ brands: providers.map((provider) => provider.name) }), {
      headers: {
        'content-type': 'application/json',
        'cache-control': 'private, max-age=3600',
        vary: 'cookie',
      },
    });
  } catch (error) {
    // Erro da TMDB não pode virar "sem streamings" em cache: responde 502, sem cache, e o cliente tenta de novo.
    console.error(error);
    return new Response(JSON.stringify({ error: 'upstream_error' }), {
      status: 502,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }
};
