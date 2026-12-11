// Respostas JSON das rotas /api, com os cabeçalhos de cache num lugar só.

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });

// Sem cache: erros, respostas incompletas e dados do usuário.
export const NO_STORE = { 'cache-control': 'no-store' } as const;

// Cache só no navegador da pessoa, por `seconds`. `vary: cookie` porque o conteúdo muda com idioma e país (cookies).
export const privateCache = (seconds: number) =>
  ({ 'cache-control': `private, max-age=${seconds}`, vary: 'cookie' }) as const;
