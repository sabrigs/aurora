// Capa dos cards de título: junta backdrop e logotipo escolhendo a combinação em que um contrasta com o outro.
// A regra (lógica pura) está em cover-contrast.ts; aqui ficam a leitura dos pixels (canvas), o cache local e a
// aplicação no card. Tudo é só no navegador e falha em silêncio: sem medida, o card usa o backdrop de maior nota.
import { backdropUrl, setCardBackdrop, setCardLogo } from './card-image';
import { chooseCover, coverScore, logoBox } from './cover-contrast';
import { imageUrl, titleLogoUrl } from './images';

export interface CoverInput {
  // Backdrop de maior nota (fixo) e pôster, usado se não houver backdrop.
  backdropPath: string | null;
  posterPath?: string | null;
  // Logotipo padrão e suas versões (da melhor para a pior): a capa escolhe a que contrasta com o backdrop.
  logoPath?: string | null;
  logoPaths?: string[] | null;
}

// A medida é feita numa miniatura 16:9 do card (a proporção do card e do backdrop) com o card de referência abaixo.
const SAMPLE_WIDTH = 160;
const SAMPLE_HEIGHT = 90;
const REF_WIDTH = 340;
const REF_HEIGHT = (REF_WIDTH * 9) / 16;
// Imagens menores bastam para medir (o card mostra as maiores).
const BACKDROP_SAMPLE_SIZE = 'w300';
const LOGO_SAMPLE_SIZE = 'w154';
const MEASURE_TIMEOUT_MS = 4000;

const CACHE_PREFIX = 'aurora:cover:v4:';

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    // Com CORS a TMDB libera a leitura dos pixels (sem isso o canvas fica "contaminado" e não dá para ler).
    image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`image ${url}`));
    image.src = url;
  });
}

function makeContext() {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  return canvas.getContext('2d', { willReadFrequently: true })!;
}

// Logotipo desenhado onde ele fica no card (centralizado embaixo), fundo transparente.
async function readLogo(logoPath: string): Promise<Uint8ClampedArray> {
  const image = await loadImage(titleLogoUrl(logoPath, LOGO_SAMPLE_SIZE)!);
  const ratio = image.naturalWidth > 0 && image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : 2.5;
  const box = logoBox(ratio, REF_WIDTH, REF_HEIGHT);
  const scale = SAMPLE_WIDTH / REF_WIDTH;
  const context = makeContext();
  context.drawImage(image, box.x * scale, box.y * scale, box.width * scale, box.height * scale);
  return context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
}

// Backdrop como o card mostra (object-fit: cover), já na miniatura.
async function readBackdrop(path: string): Promise<Uint8ClampedArray> {
  const image = await loadImage(imageUrl(path, BACKDROP_SAMPLE_SIZE)!);
  const scale = Math.max(SAMPLE_WIDTH / image.naturalWidth, SAMPLE_HEIGHT / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const context = makeContext();
  context.drawImage(image, (SAMPLE_WIDTH - width) / 2, (SAMPLE_HEIGHT - height) / 2, width, height);
  return context.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT).data;
}

// O backdrop é lido uma vez; cada versão do logotipo só é lida se as anteriores não serviram.
async function measure(backdropPath: string, logoPaths: string[]) {
  const backdrop = await readBackdrop(backdropPath);
  return chooseCover(logoPaths, async (path) => {
    try {
      return coverScore(await readLogo(path), backdrop);
    } catch {
      return null;
    }
  });
}

// Versão do logotipo escolhida.
interface StoredCover {
  l: string;
}

// O resultado só depende das imagens (backdrop e versões do logotipo), então vale para sempre: a chave já as identifica.
const cacheKey = (backdropPath: string, logoPaths: string[]) => `${CACHE_PREFIX}${backdropPath}|${logoPaths.join(',')}`;

function readStored(key: string): StoredCover | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as StoredCover;
    return typeof value.l === 'string' ? value : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: StoredCover) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Armazenamento cheio ou indisponível: segue sem cache.
  }
}

// Escolhe a versão do logotipo para um título; null se não foi possível medir (quem chama usa o padrão).
export async function composeCover(backdropPath: string, logoPaths: string[]): Promise<StoredCover | null> {
  const key = cacheKey(backdropPath, logoPaths);
  const stored = readStored(key);
  if (stored) return stored;

  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), MEASURE_TIMEOUT_MS));
  const choice = await Promise.race([measure(backdropPath, logoPaths), timeout]).catch(() => null);
  if (!choice) return null;

  const result = { l: choice.path };
  writeStored(key, result);
  return result;
}

// Cards fora da área visível só medem (e baixam as imagens) quando chegam perto dela.
let observer: IntersectionObserver | null = null;
const pending = new WeakMap<Element, () => void>();

function whenNearScreen(card: HTMLElement, run: () => void) {
  if (typeof IntersectionObserver === 'undefined') return run();
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer?.unobserve(entry.target);
        pending.get(entry.target)?.();
        pending.delete(entry.target);
      }
    },
    { rootMargin: '400px 0px' },
  );
  pending.set(card, run);
  observer.observe(card);
}

// Monta a capa de um card: o backdrop de maior nota (fixo) e a versão do logotipo que contrasta com ele.
// O backdrop aparece já; o logotipo entra quando a escolha termina.
// `eager` carrega já (primeiros cards da tela); os demais, quando chegam perto da área visível.
export function setCardCover(card: HTMLElement, input: CoverInput, eager = false) {
  setCardBackdrop(card, backdropUrl(input.backdropPath, input.posterPath ?? null), eager);

  const logos = input.logoPaths?.length ? input.logoPaths : input.logoPath ? [input.logoPath] : [];
  const fallback = input.logoPath ?? logos[0];
  const apply = (logoPath: string | null | undefined) => setCardLogo(card, logoPath);

  // Sem logotipo não há o que escolher; sem backdrop (só pôster) não há o que medir: fica o logotipo padrão.
  if (logos.length === 0 || !input.backdropPath) return apply(fallback);

  // O nome em texto não aparece enquanto a escolha é feita (se falhar, setCardLogo o devolve).
  card.classList.add('has-logo');
  const backdropPath = input.backdropPath;
  const run = () => {
    void composeCover(backdropPath, logos)
      .catch(() => null)
      .then((choice) => apply(choice?.l ?? fallback));
  };
  if (eager) run();
  else whenNearScreen(card, run);
}

// Cards renderizados no servidor (ex.: títulos relacionados) trazem o necessário em data-cover (JSON).
export function initServerCovers(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('.title-card[data-cover]').forEach((card) => {
    try {
      const data = JSON.parse(card.dataset.cover ?? '{}') as {
        backdrop?: string | null;
        poster?: string | null;
        logo?: string | null;
        logos?: string[];
      };
      setCardCover(card, {
        backdropPath: data.backdrop ?? null,
        posterPath: data.poster ?? null,
        logoPath: data.logo,
        logoPaths: data.logos,
      });
    } catch {
      // JSON inválido: o card fica como o servidor o montou.
    }
  });
}
