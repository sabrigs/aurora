# Aurora

Catálogo de filmes e séries: explorar, montar listas (To watch, Watching, Watched, Favorites) e ver onde assistir na sua região.

Astro (SSR na Vercel) + Supabase (auth, listas, RLS) + TMDB (catálogo e streamings).

## Rodando

Precisa de Node 22+ e de um `.env.local` com:

| Variável | Para quê |
| --- | --- |
| `TMDB_READ_TOKEN` | Token de leitura da TMDB (só no servidor) |
| `PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do Supabase |
| `PUBLIC_DEV_EMAIL` / `PUBLIC_DEV_PASSWORD` | Opcional: login automático **só em `astro dev`** |

```sh
npm install
npm run dev
```

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run check` | Checagem de tipos (`astro check`) |
| `npm test` | Testes unitários (Vitest) |
| `npm run verify` | Tipos + testes + build, igual ao CI |
| `npm run build` | Build de produção |

## Banco de dados

As migrations ficam em `supabase/migrations`. **Aplique a migration nova no Supabase antes de publicar** uma versão que dependa dela (as escritas de status usam as funções `set_title_status` e `complete_onboarding`).

## Estrutura

- `src/pages/api/**`: rotas autenticadas (`authedRoute` em `src/lib/api/route.ts`).
- `src/lib/tmdb`: cliente da TMDB (cache em memória, timeout) e formatação.
- `src/lib/lists`: listas do usuário. Regras puras em `rules.ts` (testadas); acesso ao Supabase em `store.ts`.
- `src/lib/events.ts`: nomes dos eventos entre telas.
- `public/guard.js`: proteção de rota antes da primeira pintura (arquivo próprio para a CSP não precisar de `unsafe-inline` em scripts).

## Segurança

- A CSP e os demais headers ficam em `vercel.json`. Scripts só de `'self'`: não adicione `<script>` inline.
- Fontes (Inter e Source Serif 4) são baixadas no build pela API de fontes do Astro e servidas pelo próprio domínio.
- A CSP nativa do Astro (hashes) não funciona com `<ClientRouter />`, por isso a política é por origem.
- `overrides.tar` em `package.json` força o `tar` 8 (o `node-pre-gyp` do adapter da Vercel pede o 7, que tem vulnerabilidades). Só roda no build. Se um dia o adapter atualizar o `node-pre-gyp`, dá para remover o override.
