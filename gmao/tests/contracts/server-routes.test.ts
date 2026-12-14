import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/server/src/app.ts';
import { listOperations, loadContract } from '../../scripts/contracts.mjs';

/**
 * El servidor y el contrato tienen exactamente las mismas rutas, con el mismo método y la misma forma:
 * ni una ruta sin documentar ni una ruta documentada que no exista.
 */
const serverRoutes = [
  ...new Set(
    createApp()
      .routes.filter((r) => r.method !== 'ALL' && r.path.startsWith('/api/'))
      .map((r) => `${r.method} ${r.path.replace(/\/$/, '').replace(/:(\w+)/g, '{$1}')}`),
  ),
].sort();

let keys: string[];

beforeAll(async () => {
  keys = listOperations(await loadContract())
    .map((o) => o.key)
    .sort();
});

describe('rutas del servidor y del contrato', () => {
  it('hay rutas que comprobar', () => {
    expect(serverRoutes.length).toBeGreaterThan(0);
  });

  it('cada ruta del servidor está en el contrato', () => {
    expect(serverRoutes.filter((r) => !keys.includes(r))).toEqual([]);
  });

  it('cada ruta del contrato la atiende el servidor', () => {
    expect(keys.filter((k) => !serverRoutes.includes(k))).toEqual([]);
  });
});
