// Marca principal de cada streaming. A TMDB lista também variações e canais de parceiros
// (ex.: "Netflix Standard with Ads", "Amazon Channel"). Aqui essas variações viram a marca
// que o usuário abre de fato. Para ajustar, edite as regras abaixo.
const BRAND_RULES: { pattern: RegExp; brand: string }[] = [
  { pattern: /^netflix\b/i, brand: 'Netflix' },
  { pattern: /^(hbo max|max)\b/i, brand: 'HBO Max' },
  { pattern: /^(amazon prime video|prime video|amazon channel)\b/i, brand: 'Amazon Prime Video' },
  { pattern: /^disney( plus|\+)?\b/i, brand: 'Disney Plus' },
  { pattern: /^crunchyroll\b/i, brand: 'Crunchyroll' },
  { pattern: /^apple tv\b/i, brand: 'Apple TV' },
  { pattern: /^paramount( ?\+|\s+plus)?\b/i, brand: 'Paramount+' },
  { pattern: /^globoplay\b/i, brand: 'Globoplay' },
  { pattern: /^plex\b/i, brand: 'Plex' },
  { pattern: /^mubi\b/i, brand: 'MUBI' },
];

// Nome da marca principal. Sem regra específica, remove sufixos de plano e "Channel".
export function brandName(providerName: string): string {
  const trimmed = providerName.trim();
  const rule = BRAND_RULES.find((item) => item.pattern.test(trimmed));
  if (rule) return rule.brand;

  return trimmed
    .replace(/\s+(standard|basic|premium)?\s*with ads$/i, '')
    .replace(/\s+channel$/i, '')
    .trim();
}

export interface BrandedProvider {
  id: number;
  name: string;
  logoPath: string | null;
  displayPriority: number;
}

// Agrupa providers pela marca, mantendo um por marca: o que tem o nome da própria marca,
// ou, se não houver, o de maior prioridade (menor número).
export function groupByBrand<T extends BrandedProvider>(providers: T[]): T[] {
  // `own` guarda se o vencedor atual tem o nome da marca (o nome dele é trocado pela marca, então não dá para reler depois).
  const groups = new Map<string, { provider: T; own: boolean }>();

  for (const provider of providers) {
    const brand = brandName(provider.name);
    const own = provider.name.trim().toLowerCase() === brand.toLowerCase();
    const current = groups.get(brand);

    if (!current || (own && !current.own) || (own === current.own && provider.displayPriority < current.provider.displayPriority)) {
      groups.set(brand, { provider: { ...provider, name: brand }, own });
    }
  }

  return [...groups.values()].map((group) => group.provider).sort((a, b) => a.displayPriority - b.displayPriority);
}
