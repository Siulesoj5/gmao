import { describe, expect, it } from 'vitest';
import { BLOQUES, menuPara } from '#lib/features/marco/menu.ts';
import { RUTAS_MENU } from '../../../apps/server/src/features/organizaciones/domain/interfaz.ts';

const rutas = (b: ReturnType<typeof menuPara>) => b.flat().flatMap((s) => s.paginas.map((p) => p.ruta));

describe('menú personalizado por la organización', () => {
  it('el servidor conoce exactamente las pantallas del menú', () => {
    const delMenu = BLOQUES.flat().flatMap((s) => s.paginas.map((p) => p.ruta));
    expect([...delMenu].sort()).toEqual([...RUTAS_MENU].sort());
  });

  it('las ocultas no salen, y una sección sin pantallas desaparece', () => {
    const permisos = ['activos.ver', 'ordenes.avisar', 'costes.ver'];
    expect(rutas(menuPara(permisos))).toContain('/costes');
    const sin = rutas(menuPara(permisos, undefined, ['/costes', '/ordenes']));
    expect(sin).not.toContain('/costes');
    expect(sin).not.toContain('/ordenes');
    expect(sin).toContain('/activos');
    expect(
      menuPara(permisos, undefined, ['/ordenes'])
        .flat()
        .map((s) => s.nombre),
    ).not.toContain('Órdenes de trabajo');
  });
});
