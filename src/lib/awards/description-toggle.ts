// Descrição do festival: mostra 2 linhas e, se o texto for maior, um botão "Mostrar mais" / "Mostrar menos".
// O botão só aparece quando o texto realmente passa de 2 linhas (depende da largura da tela e da fonte).
import { t } from '../i18n';

export function initDescriptionToggle() {
  const description = document.getElementById('festival-description');
  const toggle = document.querySelector<HTMLButtonElement>('.festival__toggle');
  if (!description || !toggle) return;

  let expanded = false;

  const render = () => {
    description.classList.toggle('is-expanded', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.textContent = t(expanded ? 'festival.showLess' : 'festival.showMore');
  };

  // Aberto, o botão fica (para fechar); fechado, só aparece se o texto está sendo cortado.
  const measure = () => {
    if (expanded) return;
    toggle.hidden = description.scrollHeight <= description.clientHeight + 1;
  };

  toggle.addEventListener('click', () => {
    expanded = !expanded;
    render();
    if (!expanded) measure();
  });

  render();
  measure();
  // A largura muda (girar a tela, redimensionar) e a fonte pode chegar depois da primeira medida.
  new ResizeObserver(measure).observe(description);
  void document.fonts?.ready.then(measure);
}
