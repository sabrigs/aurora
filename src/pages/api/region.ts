import type { APIRoute } from 'astro';
import { requireUser } from '../../lib/auth/require-user';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

// Sem resposta do Nominatim em 5s, a chamada falha (a tela segue com o país padrão ou o último salvo).
const LOOKUP_TIMEOUT_MS = 5000;

// País por célula de ~11 km (a coordenada já chega arredondada): quem abre o app várias vezes no mesmo lugar não
// gera chamada nova. Respeita a política do Nominatim (uso leve, sem repetir consultas iguais).
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const countryByCell = new Map<string, { region: string; expires: number }>();

// Converte a coordenada do navegador em código de país (ex.: BR). Decide os streamings, cinemas e datas
// do país da pessoa (ver lib/region/locate.ts).
// Usa o serviço público do OpenStreetMap (Nominatim), que recebe as coordenadas (arredondadas).
export const GET: APIRoute = async ({ request, url }) => {
  const denied = await requireUser(request);
  if (denied) return denied;

  // Number('') é 0: coordenada ausente não pode virar "0,0" (meio do oceano).
  const rawLat = url.searchParams.get('lat');
  const rawLng = url.searchParams.get('lng');
  const lat = rawLat ? Number(rawLat) : NaN;
  const lng = rawLng ? Number(rawLng) : NaN;

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return json({ error: 'invalid_coordinates' }, 400);
  }

  // Precisão de ~11 km basta para achar o país: envia menos da localização do usuário ao Nominatim.
  const cell = `${lat.toFixed(1)},${lng.toFixed(1)}`;
  const cached = countryByCell.get(cell);
  if (cached && cached.expires > Date.now()) return json({ region: cached.region });

  const reverse = new URL('https://nominatim.openstreetmap.org/reverse');
  reverse.searchParams.set('format', 'jsonv2');
  reverse.searchParams.set('zoom', '3');
  reverse.searchParams.set('lat', lat.toFixed(1));
  reverse.searchParams.set('lon', lng.toFixed(1));

  try {
    const response = await fetch(reverse, {
      headers: { 'User-Agent': 'Aurora/0.0.1 (internal app)', Accept: 'application/json' },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Nominatim ${response.status}`);

    const data = (await response.json()) as { address?: { country_code?: string } };
    const region = data.address?.country_code?.toUpperCase() ?? null;
    // Só aceita um código de país de 2 letras: o valor vira cookie e parâmetro da TMDB.
    if (!region || !/^[A-Z]{2}$/.test(region)) return json({ region: null }, 404);

    if (countryByCell.size >= CACHE_MAX_ENTRIES) countryByCell.delete(countryByCell.keys().next().value as string);
    countryByCell.set(cell, { region, expires: Date.now() + CACHE_TTL_MS });
    return json({ region });
  } catch (error) {
    console.error(error);
    return json({ error: 'upstream_error' }, 502);
  }
};
