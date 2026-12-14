import { describe, expect, it } from 'vitest';
import { seccionesPara } from '#lib/features/marco/menu.ts';

const nombres = (permisos: string[]) => seccionesPara(permisos).map((s) => s.nombre);

describe('menú según los permisos', () => {
  it('el operador ve sus avisos, las máquinas y la taxonomía; no los indicadores ni la gestión', () => {
    expect(nombres(['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver'])).toEqual([
      'Inicio',
      'Órdenes de trabajo',
      'Máquinas',
      'Taxonomía de fallos',
    ]);
  });

  it('la consulta ve las órdenes aunque no pueda avisar', () => {
    expect(nombres(['activos.ver', 'ordenes.ver_todas', 'preventivo.ver', 'taxonomia.ver', 'indicadores.ver'])).toEqual(
      ['Inicio', 'Órdenes de trabajo', 'Máquinas', 'Preventivo', 'Indicadores', 'Taxonomía de fallos'],
    );
  });

  it('solo con los permisos de administración salen Personas y Configuración', () => {
    expect(nombres(['usuarios.gestionar', 'ajustes.gestionar'])).toEqual(['Inicio', 'Personas', 'Configuración']);
  });
});
