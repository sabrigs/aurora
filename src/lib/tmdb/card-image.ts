// Fundo dos cards de título: o backdrop (ou o pôster, se não houver) como <img>, mais uma cópia
// borrada na parte de baixo. Usar <img> deixa o navegador carregar sob demanda (lazy), reaproveitar o
// cache HTTP e mostrar o card inteiro de uma vez, em vez de o efeito aparecer depois da imagem.
import { imageUrl, posterUrl, titleLogoUrl } from './images';

// O backdrop é fixo para cada título: sempre o mesmo tamanho (w780), então a URL não muda e o cache vale.
export const backdropUrl = (backdropPath: string | null, posterPath: string | null) =>
  imageUrl(backdropPath, 'w780') ?? posterUrl(posterPath, 'w500');

// Marcação do fundo, igual nos templates do Explore, das listas e dos relacionados.
export const CARD_MEDIA_HTML =
  '<div class="title-card__media" aria-hidden="true"><img class="title-card__backdrop" alt="" decoding="async" /></div>';

// Aplica a imagem de fundo num card criado no cliente. `eager` carrega já (primeiros cards da tela);
// os demais só quando chegam perto da área visível. O card aparece (is-loaded) quando a imagem chega.
export function setCardBackdrop(card: HTMLElement, url: string | null, eager = false) {
  const images = card.querySelectorAll<HTMLImageElement>('.title-card__media img');
  const main = images[0];
  const done = () => card.classList.add('is-loaded');

  if (!url || !main) {
    done();
    return;
  }

  main.addEventListener('load', done, { once: true });
  main.addEventListener('error', done, { once: true });
  images.forEach((image) => {
    image.loading = eager ? 'eager' : 'lazy';
    if (eager) image.fetchPriority = 'high';
    image.src = url;
  });
  if (main.complete && main.naturalWidth > 0) done();
}

// Logotipo do título no card (substitui o nome em texto). Com logotipo, o card ganha `has-logo` (o nome em texto
// fica só para leitores de tela); sem logotipo, ou se a imagem falhar, o nome em texto continua visível.
export function setCardLogo(card: HTMLElement, logoPath: string | null | undefined) {
  const image = card.querySelector<HTMLImageElement>('.title-card__logo');
  const src = titleLogoUrl(logoPath);
  if (!image || !src) {
    card.classList.remove('has-logo');
    if (image) image.hidden = true;
    return;
  }

  image.hidden = false;
  card.classList.add('has-logo');
  // Versão diferente do logotipo: a anterior (e a proporção dela) não vale mais.
  if (image.getAttribute('src') !== src) {
    image.classList.remove('is-ready');
    image.src = src;
  }
  watchCardLogo(card, image);
}

// Acompanha a imagem do logotipo: aparece quando carrega; se falhar, o card volta a mostrar o nome em texto.
// Serve também para cards renderizados no servidor, cuja imagem pode ter terminado antes do script rodar.
export function watchCardLogo(card: HTMLElement, image: HTMLImageElement) {
  // Proporção do logotipo (largura / altura): o CSS usa para dar o mesmo peso visual a logotipos largos e altos.
  const ready = () => {
    if (image.naturalWidth > 0 && image.naturalHeight > 0) {
      image.style.setProperty('--logo-ratio', String(image.naturalWidth / image.naturalHeight));
    }
    image.classList.add('is-ready');
  };
  const failed = () => {
    card.classList.remove('has-logo');
    image.hidden = true;
  };

  if (image.complete && image.getAttribute('src')) {
    if (image.naturalWidth > 0) ready();
    else failed();
    return;
  }
  image.addEventListener('load', ready, { once: true });
  image.addEventListener('error', failed, { once: true });
}
