import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { rutaDeAviso } from '../../../apps/web/src/lib/features/notificaciones/enlaces.ts';

/** Los enlaces de los avisos, tal como los escribe el servidor, con un número en el lugar de cada dato. */
const enviados = globSync('apps/server/src/features/**/infra/*.ts').flatMap((f) =>
  [...readFileSync(f, 'utf8').matchAll(/enlace(?::|\s=)(?: \([^)]*\) =>)? *['`](\/[^'`]+)['`]/g)].map((m) =>
    m[1]!.replace(/\$\{[^}]+\}/g, '7'),
  ),
);

describe('enlaces de los avisos', () => {
  it('todos los que manda el servidor llevan a su página, que existe', () => {
    expect(enviados.length).toBeGreaterThan(30);
    expect(enviados.filter((e) => rutaDeAviso(e) !== e)).toEqual([]);
    const pagina = (e: string) => e.split('?')[0]!.replace(/\/7$/, '/[id]');
    expect(enviados.filter((e) => !existsSync(`apps/web/src/routes${pagina(e)}/+page.svelte`))).toEqual([]);
  });

  it('uno que no se conoce lleva al inicio', () => {
    for (const e of ['', 'https://otro.sitio/', '/no-existe', '/ordenes/7/borrar']) expect(rutaDeAviso(e)).toBe('/');
  });
});
