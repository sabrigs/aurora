import vercel from '@astrojs/vercel'
import { defineConfig, envField, fontProviders } from 'astro/config'

export default defineConfig({
  output: 'server',
  adapter: vercel(),
  env: {
    schema: {
      TMDB_READ_TOKEN: envField.string({ context: 'server', access: 'secret' }),
    },
  },
  // Fontes baixadas no build e servidas pelo próprio domínio (sem Google Fonts em tempo de execução:
  // sem requisição a terceiros, sem vazar o IP da pessoa e com a CSP mais restrita).
  fonts: [
    {
      provider: fontProviders.google(),
      name: 'Inter',
      cssVariable: '--font-inter',
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['system-ui', '-apple-system', 'sans-serif'],
    },
    {
      provider: fontProviders.google(),
      name: 'Source Serif 4',
      cssVariable: '--font-source-serif',
      weights: ['600 700'],
      styles: ['normal'],
      subsets: ['latin', 'latin-ext'],
      fallbacks: ['Georgia', 'serif'],
    },
  ],
})
