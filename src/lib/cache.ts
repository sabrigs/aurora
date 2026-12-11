// Cache em memória de promessas, com validade (TTL) e limite de entradas.
// Chamadas simultâneas à mesma chave dividem a mesma promessa; falha não fica em cache (a próxima chamada tenta de novo).

interface Options {
  ttlMs: number;
  // Quantas chaves guardar no máximo; ao passar, a mais antiga sai.
  maxEntries?: number;
}

interface Entry<V> {
  value: Promise<V>;
  expires: number;
  // Preenchido quando a promessa termina bem: permite ler sem esperar (ver `peek`).
  resolved?: { value: V };
}

export function createTtlCache<K, V>({ ttlMs, maxEntries = Infinity }: Options) {
  const entries = new Map<K, Entry<V>>();

  return {
    // Valor em cache ou o resultado de `load` (guardado). Entrada vencida é recarregada.
    get(key: K, load: () => Promise<V>): Promise<V> {
      const cached = entries.get(key);
      if (cached && cached.expires > Date.now()) return cached.value;

      const value = load();
      const entry: Entry<V> = { value, expires: Date.now() + ttlMs };
      // Apaga antes de gravar: a chave volta para o fim do Map, que guarda a ordem de inserção.
      entries.delete(key);
      entries.set(key, entry);
      if (entries.size > maxEntries) entries.delete(entries.keys().next().value as K);

      value.then(
        (resolved) => {
          entry.resolved = { value: resolved };
        },
        () => {
          // Só remove se a entrada ainda for esta (pode já ter sido trocada por uma chamada nova).
          if (entries.get(key) === entry) entries.delete(key);
        },
      );
      return value;
    },

    // Valor já resolvido e dentro da validade, sem esperar rede (ou undefined).
    peek(key: K): V | undefined {
      const entry = entries.get(key);
      return entry && entry.expires > Date.now() ? entry.resolved?.value : undefined;
    },

    delete(key: K) {
      entries.delete(key);
    },

    clear() {
      entries.clear();
    },
  };
}
