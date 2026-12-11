import { defineConfig } from 'vitest/config';

// Testes só das regras puras e dos módulos de servidor (sem navegador): rápidos e sem rede.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
  },
});
