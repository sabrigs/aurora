// Limite de chamadas por chave (usuário, IP) em janela fixa, na memória da instância do servidor.
// Em serverless cada instância tem a sua contagem, então isto contém abuso simples, não um ataque distribuído:
// para um limite global, use também o rate limiting da plataforma (Vercel WAF).

interface Options {
  // Chamadas permitidas por janela.
  limit: number;
  windowMs: number;
  // Quantas chaves guardar no máximo (protege a memória).
  maxKeys: number;
}

// Devolve `check(key)`: null quando a chamada pode seguir, ou os segundos até a janela reabrir.
export function createRateLimiter({ limit, windowMs, maxKeys }: Options) {
  const hits = new Map<string, { count: number; resetAt: number }>();

  // Descarta as janelas vencidas; se ainda estiver cheio, a chave mais antiga sai (o Map guarda a ordem de inserção).
  // Nunca zera tudo: isso devolveria a cota a quem já a estourou.
  const makeRoom = (now: number) => {
    for (const [key, entry] of hits) {
      if (entry.resetAt <= now) hits.delete(key);
    }
    while (hits.size >= maxKeys) {
      hits.delete(hits.keys().next().value as string);
    }
  };

  return (key: string): number | null => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (!entry && hits.size >= maxKeys) makeRoom(now);
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return null;
    }
    entry.count += 1;
    return entry.count > limit ? Math.ceil((entry.resetAt - now) / 1000) : null;
  };
}
