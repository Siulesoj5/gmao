import { describe, expect, it } from 'vitest';
import {
  leerPersonalizacion,
  type NivelPersonalizacion,
  resolverInterfaz,
  RUTAS_MENU,
} from '../../../apps/server/src/features/organizaciones/domain/interfaz.ts';

const nivel = (
  organizacion_id: number,
  perfil: string,
  ocultas: NivelPersonalizacion['ocultas'],
  inicio: NivelPersonalizacion['inicio'] = null,
): NivelPersonalizacion => ({ organizacion_id, perfil, ocultas, inicio });

/** Las ocultas salen en el orden del menú. */
const orden = (r: string) => (RUTAS_MENU as readonly string[]).indexOf(r);

describe('personalización de la interfaz por niveles', () => {
  it('solo pantallas que existen, «Mi resumen» siempre y el inicio a la vista', () => {
    expect(leerPersonalizacion({ ocultas: ['/costes', '/activos'], inicio: '/ordenes' })).toEqual({
      // En el orden del menú.
      ocultas: ['/activos', '/costes'],
      inicio: '/ordenes',
    });
    expect(leerPersonalizacion({})).toEqual({ ocultas: [], inicio: null });
    expect(() => leerPersonalizacion({ ocultas: ['/no-existe'] })).toThrow('No hay ninguna pantalla');
    expect(() => leerPersonalizacion({ ocultas: ['/'] })).toThrow('no se puede ocultar');
    expect(() => leerPersonalizacion({ ocultas: ['/costes'], inicio: '/costes' })).toThrow('no puede estar oculta');
  });

  it('lo de arriba se suma, el perfil se aplica después de todos y el inicio lo pone el nivel más cercano', () => {
    // Central (1) → Planta (2) → Taller (3).
    const niveles = [
      nivel(1, '', ['/costes'], '/panel'),
      nivel(2, '', ['/proyectos']),
      nivel(2, 'operador', ['/indicadores'], '/ordenes'),
      nivel(3, '', [], '/activos'),
    ];
    expect(resolverInterfaz([3, 2, 1], niveles, 'operador')).toEqual({
      ocultas: ['/proyectos', '/indicadores', '/costes'].sort((a, b) => orden(a) - orden(b)),
      inicio: '/activos',
    });
    // Otro perfil no recibe lo del operador.
    expect(resolverInterfaz([2, 1], niveles, 'tecnico')).toEqual({
      ocultas: ['/proyectos', '/costes'].sort((a, b) => orden(a) - orden(b)),
      inicio: '/panel',
    });
    // En la planta, el operador abre en órdenes (su perfil va después de todos en el mismo nivel).
    expect(resolverInterfaz([2, 1], niveles, 'operador').inicio).toBe('/ordenes');
    // Si un nivel de abajo oculta la pantalla de inicio, no vale.
    expect(resolverInterfaz([2, 1], [...niveles, nivel(2, 'tecnico', ['/panel'])], 'tecnico').inicio).toBeNull();
  });
});
