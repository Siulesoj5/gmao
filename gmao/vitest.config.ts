import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const webLib = fileURLToPath(new URL('./apps/web/src/lib/', import.meta.url));
const appPaths = fileURLToPath(new URL('./tests/web/stubs/app-paths.ts', import.meta.url));

/** La primera prueba de cada archivo lee el contrato entero: en una máquina cargada pasa de los 5 s de serie. */
const testTimeout = 20_000;

/**
 * Las pruebas nunca van junto al código: todas están en tests/, una subcarpeta por app.
 * Cómo están organizadas: docs/ingenieria/pruebas.md (en la raíz del repositorio).
 */
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'server',
          include: ['tests/server/**/*.test.ts'],
          environment: 'node',
          testTimeout,
          // La base de datos de las pruebas usa node:sqlite, que Node 22 aún marca como experimental.
          execArgv: ['--disable-warning=ExperimentalWarning'],
        },
      },
      {
        plugins: [svelte({ configFile: false, compilerOptions: { runes: true } })],
        resolve: {
          conditions: ['browser'],
          alias: [
            { find: /^#lib\//, replacement: webLib },
            { find: /^\$app\/paths$/, replacement: appPaths },
          ],
        },
        test: {
          name: 'web',
          include: ['tests/web/**/*.test.ts'],
          environment: 'jsdom',
          testTimeout,
          setupFiles: ['tests/web/setup.ts'],
        },
      },
      {
        test: {
          name: 'repo',
          include: ['tests/contracts/**/*.test.ts', 'tests/scripts/**/*.test.ts'],
          environment: 'node',
          testTimeout,
          // El generador de datos sintéticos (tests/scripts) también usa node:sqlite.
          execArgv: ['--disable-warning=ExperimentalWarning'],
        },
      },
    ],
  },
});
