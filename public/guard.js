// Proteção de rota que roda no <head>, antes da primeira pintura: evita ver uma tela protegida por um instante
// antes de pular para o login (ou o onboarding). Fica num arquivo próprio (e não inline) para a CSP não precisar
// de 'unsafe-inline' em scripts. A configuração vem dos atributos data-* da própria tag <script> (ver AppLayout.astro).
(function () {
  var config = document.currentScript && document.currentScript.dataset;
  if (!config || config.requireAuth !== 'true') return;

  var root = document.documentElement;
  try {
    var stored = localStorage.getItem(config.sessionKey);
    var last = Number(localStorage.getItem(config.lastActiveKey) || 0);
    var expired = last && Date.now() - last > Number(config.idleLimitMs);

    if (!stored && config.devAutoLogin === 'true' && !expired) {
      root.setAttribute('data-guard', 'pending');
      return;
    }
    if (!stored || expired) {
      root.setAttribute('data-guard', 'redirect');
      location.replace('/login');
      return;
    }
    // Sessão guardada, mas ainda não sabemos se o onboarding foi concluído:
    // esconde a tela até a verificação terminar.
    var userId = (JSON.parse(stored).user || {}).id;
    if (localStorage.getItem(config.onboardedKey) !== userId) {
      root.setAttribute('data-guard', 'pending');
    }
  } catch (error) {
    // Sem acesso ao armazenamento: a verificação normal da tela decide.
  }
})();
