import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MIGRACIONES } from '../../../apps/server/src/features/version/domain/migraciones.ts';
import {
  cabecerasRetirada,
  compararVersiones,
  compatibilidad,
  PUBLICACIONES,
  retiradaDe,
  VERSION_PLATAFORMA,
} from '../../../apps/server/src/features/version/domain/version.ts';

const raiz = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));

describe('versiones', () => {
  it('la versión, las notas y las migraciones están al día con el código', () => {
    const paquete = JSON.parse(readFileSync(raiz('package.json'), 'utf8')) as { version: string };
    expect(VERSION_PLATAFORMA).toBe(paquete.version);
    expect(PUBLICACIONES[0]?.version).toBe(VERSION_PLATAFORMA);
    const versiones = PUBLICACIONES.map((p) => p.version);
    expect([...versiones].sort((a, b) => compararVersiones(b, a))).toEqual(versiones);
    expect(MIGRACIONES).toEqual(readdirSync(raiz('apps/server/migrations')).sort());
  });

  it('compara versiones semánticas como dice semver 2.0.0', () => {
    // El orden del ejemplo de semver.org: 1.0.0-alpha < 1.0.0-alpha.1 < 1.0.0-alpha.beta < 1.0.0-beta
    // < 1.0.0-beta.2 < 1.0.0-beta.11 < 1.0.0-rc.1 < 1.0.0.
    const orden = [
      '1.0.0-alpha',
      '1.0.0-alpha.1',
      '1.0.0-alpha.beta',
      '1.0.0-beta',
      '1.0.0-beta.2',
      '1.0.0-beta.11',
      '1.0.0-rc.1',
      '1.0.0',
    ];
    expect([...orden].reverse().sort(compararVersiones)).toEqual(orden);
    expect(compararVersiones('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compararVersiones('2.0.0', '2.0.0')).toBe(0);
    expect(() => compararVersiones('1.0', '1.0.0')).toThrow('No es una versión semántica: 1.0');
  });

  it('dice si a la base de datos le faltan migraciones o tiene de más', () => {
    expect(compatibilidad(['a', 'b'], ['a', 'b'])).toEqual({ estado: 'al_dia', faltan: [], desconocidas: [] });
    expect(compatibilidad(['a', 'b', 'c'], ['a'])).toEqual({ estado: 'faltan', faltan: ['b', 'c'], desconocidas: [] });
    expect(compatibilidad(['a'], ['a', 'z'])).toEqual({ estado: 'desconocidas', faltan: [], desconocidas: ['z'] });
    expect(compatibilidad(['a'], null).estado).toBe('sin_registro');
  });

  it('avisa de una ruta en retirada con las cabeceras de las normas', () => {
    const o = {
      que: 'La lista antigua de máquinas',
      tipo: 'api' as const,
      metodo: 'GET',
      ruta: '/activos/{id}/viejo',
      desde: '2027-01-01',
      retirada: '2027-07-01',
      sustituto: '/api/v1/activos/{id}',
    };
    // 2027-01-01T00:00:00Z son 1.798.761.600 s desde 1970 (RFC 9745: «@» y los segundos).
    expect(cabecerasRetirada(o)).toEqual({
      Deprecation: '@1798761600',
      Sunset: 'Thu, 01 Jul 2027 00:00:00 GMT',
      Link: '</api/v1/activos/{id}>; rel="successor-version"',
    });
    expect(retiradaDe([o], 'get', '/activos/7/viejo')).toBe(o);
    expect(retiradaDe([o], 'POST', '/activos/7/viejo')).toBeUndefined();
    expect(retiradaDe([o], 'GET', '/activos/7/viejo/mas')).toBeUndefined();
  });
});
