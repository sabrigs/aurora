// Montagem da capa do card: backdrop + logotipo precisam contrastar entre si. O backdrop é fixo (o de maior nota) e
// o que varia é o logotipo: a TMDB costuma ter várias versões (claras, escuras, coloridas) e a capa fica com a que
// contrasta. As cores do logotipo nunca são alteradas. Lógica pura (sem navegador nem rede): recebe pixels já lidos
// e decide qual versão usar.

// Contraste mínimo (WCAG AA para texto, 4,5:1) entre cada ponto do logotipo e o backdrop que fica atrás dele. 3:1 (o
// piso para textos grandes) deixava passar logos cinza sobre fundos cinza escuros, legíveis só de perto.
export const MIN_CONTRAST = 4.5;
// Parcela do logotipo (ponderada pela opacidade) que precisa passar de MIN_CONTRAST para a versão servir como está
// (as versões seguintes nem são medidas).
export const GOOD_SCORE = 0.8;

// Mesmas regras de tamanho do logotipo no CSS (.title-card__logo em styles/title-card.css): área parecida para
// todos (altura = raiz(área / proporção)), no máximo 72px de altura e 28% da altura do card.
export const LOGO_AREA = 11500;
export const LOGO_MAX_HEIGHT = 72;
export const LOGO_MAX_HEIGHT_RATIO = 0.28;
// Distância do logotipo às bordas do card.
export const LOGO_MARGIN = 16;

const channel = (value: number) => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

// Luminância relativa (WCAG) de uma cor sRGB, de 0 (preto) a 1 (branco).
export const luminance = (r: number, g: number, b: number) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

// Razão de contraste (WCAG) entre duas luminâncias, de 1 a 21.
export const contrastRatio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

// Tamanho e posição do logotipo dentro de um card (cardWidth x cardHeight), como no CSS: centralizado embaixo.
export function logoBox(ratio: number, cardWidth: number, cardHeight: number) {
  const safeRatio = ratio > 0 && Number.isFinite(ratio) ? ratio : 2.5;
  let height = Math.min(Math.sqrt(LOGO_AREA / safeRatio), LOGO_MAX_HEIGHT, cardHeight * LOGO_MAX_HEIGHT_RATIO);
  let width = height * safeRatio;
  const maxWidth = cardWidth - 2 * LOGO_MARGIN;
  if (width > maxWidth) {
    width = maxWidth;
    height = width / safeRatio;
  }
  return { width, height, x: (cardWidth - width) / 2, y: cardHeight - LOGO_MARGIN - height };
}

// Nota (0 a 1) da combinação: parcela do logotipo cujo contraste com o backdrop atrás dele passa de MIN_CONTRAST.
// `logo` e `backdrop` são RGBA do mesmo tamanho (o logotipo já desenhado na posição do card, fundo transparente).
export function coverScore(logo: ArrayLike<number>, backdrop: ArrayLike<number>): number {
  let ink = 0;
  let readable = 0;

  for (let index = 0; index + 3 < logo.length; index += 4) {
    const alpha = logo[index + 3] / 255;
    // Contorno suavizado e sombras quase transparentes não contam como "tinta" do logotipo.
    if (alpha < 0.2) continue;

    const own = luminance(logo[index], logo[index + 1], logo[index + 2]);
    const behind = luminance(backdrop[index], backdrop[index + 1], backdrop[index + 2]);
    ink += alpha;
    if (contrastRatio(own, behind) >= MIN_CONTRAST) readable += alpha;
  }

  // Sem tinta (logotipo vazio): nada a proteger.
  return ink === 0 ? 1 : readable / ink;
}

export interface CoverChoice {
  // Versão do logotipo escolhida (um dos caminhos recebidos).
  path: string;
  score: number;
}

// Escolhe a versão do logotipo: percorre as versões (da melhor para a pior nota na TMDB) e fica com a primeira que é
// legível (GOOD_SCORE). Se nenhuma chega lá, fica a de melhor nota de contraste (em empate, a de melhor posição).
// `scoreOf` mede uma versão contra o backdrop (null se a imagem não carregou ou não pôde ser lida). Sem nenhuma
// medida, devolve null e quem chama usa o logotipo padrão.
export async function chooseCover(
  paths: string[],
  scoreOf: (path: string) => Promise<number | null>,
): Promise<CoverChoice | null> {
  let best: CoverChoice | null = null;

  for (const path of paths) {
    const score = await scoreOf(path);
    if (score === null) continue;
    if (score >= GOOD_SCORE) return { path, score };
    if (!best || score > best.score) best = { path, score };
  }

  return best;
}
