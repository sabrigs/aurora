# Aurora

Catálogo de filmes e séries: explorar, montar listas (To watch, Watching, Watched, Favorites), montar listas compartilhadas com outras pessoas e ver onde assistir na sua região.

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
| `npm run sync:awards` | Atualiza `src/data/awards.json` (curadorias de premiação) a partir do Wikidata e da Wikipedia. Sem token |
| `npm run build` | Build de produção |

## Banco de dados

As migrations ficam em `supabase/migrations`. **Aplique a migration nova no Supabase antes de publicar** uma versão que dependa dela (as escritas de status usam as funções `set_title_status` e `complete_onboarding`; as listas compartilhadas, as tabelas `shared_*` e as funções `create_shared_list`, `join_shared_list`, `get_shared_list_members`, `regenerate_invite_code` e `shared_list_invite_preview`).

## Estrutura

- `src/pages/api/**`: rotas autenticadas (`authedRoute` em `src/lib/api/route.ts`).
- `src/lib/tmdb`: cliente da TMDB (cache em memória, timeout) e formatação.
- `src/lib/lists`: listas do usuário. Regras puras em `rules.ts` (testadas); acesso ao Supabase em `store.ts`.
- `src/lib/lists/shared*.ts`: listas compartilhadas. Ficam em tabelas próprias (`shared_lists`, `shared_list_members`, `shared_list_items`), separadas das listas de sistema: estar numa lista compartilhada não conta como "adicionado" nos cards. O dono é o admin (renomeia, remove pessoas, apaga a lista, gera novo link); quem entra pelo link `/join/<código>` é colaborador (adiciona títulos, remove os que adicionou, sai da lista). Limites: 20 pessoas por lista, 20 listas por dono e 500 títulos por lista. As permissões valem no banco (RLS e funções na migration `shared_lists`); `shared-rules.ts` (testado) só decide o que a tela mostra. `shared.ts` fala com o Supabase, `shared-page.ts` monta a tela `/lists/shared/[id]` `invite.ts` guarda o convite durante o login e o onboarding e `invite-preview.ts` lê, no servidor, o nome da lista para a prévia do link (tags Open Graph de `/join/[code]`; o idioma da prévia vem do `?lang=` do link).
- `src/lib/awards`: curadoria dos festivais (Oscar, Cannes, Globo de Ouro, Emmy). Cada festival tem seções (hoje uma por festival, ex.: "Melhor Filme") e vira uma página `/festivals/[id]`; na Home aparece só como capa. `specs.ts` define festivais e seções; `wikidata.ts` (Oscar, Cannes: o Wikidata registra o prêmio nos filmes) e `wikipedia.ts` (Globo de Ouro, Emmy: o Wikidata cobre só ~30%, então os vencedores vêm das tabelas da Wikipedia e o Wikidata só troca o artigo pelo ID da TMDB) montam as consultas e leem as respostas (puros, testados); `scripts/sync-awards.ts` faz a rede e grava `src/data/awards.json`, que é versionado. Para somar uma seção (ex.: "Melhor Diretor") ou um festival, inclua em `specs.ts`, escreva os textos em `i18n/messages.ts` (`festival.<id>.name|description|section.<seção>`; o teste do catálogo avisa se faltar) e rode o sync. Vencedor sem ID da TMDB é avisado e fica de fora; se uma seção voltar abaixo do `minItems`, nada é gravado.
- `src/lib/events.ts`: nomes dos eventos entre telas.
- `public/guard.js`: proteção de rota antes da primeira pintura (arquivo próprio para a CSP não precisar de `unsafe-inline` em scripts).

## Segurança

- A CSP e os demais headers ficam em `vercel.json`. Scripts só de `'self'`: não adicione `<script>` inline.
- Fontes (Inter e Source Serif 4) são baixadas no build pela API de fontes do Astro e servidas pelo próprio domínio.
- A CSP nativa do Astro (hashes) não funciona com `<ClientRouter />`, por isso a política é por origem.
- `overrides.tar` em `package.json` força o `tar` 8 (o `node-pre-gyp` do adapter da Vercel pede o 7, que tem vulnerabilidades). Só roda no build. Se um dia o adapter atualizar o `node-pre-gyp`, dá para remover o override.
