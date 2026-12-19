import { describe, expect, it } from 'vitest';
import { gruposPara, seccionesPara } from '#lib/features/marco/menu.ts';

const nombres = (permisos: string[]) => seccionesPara(permisos).map((s) => s.nombre);

describe('menú según los permisos', () => {
  it('el operador ve sus avisos, las máquinas y la codificación; no los indicadores ni la gestión', () => {
    expect(nombres(['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver'])).toEqual([
      'Inicio',
      'Órdenes de trabajo',
      'Máquinas',
      'Codificación de averías',
    ]);
  });

  it('la consulta ve las órdenes, el correctivo, el historial, el almacén y los proveedores aunque no pueda avisar', () => {
    expect(
      nombres([
        'activos.ver',
        'ordenes.ver_todas',
        'preventivo.ver',
        'taxonomia.ver',
        'indicadores.ver',
        'almacen.ver',
        'proveedores.ver',
      ]),
    ).toEqual([
      'Inicio',
      'Órdenes de trabajo',
      'Correctivo',
      'Preventivo',
      'Historial de averías',
      'Máquinas',
      'Almacén',
      'Proveedores',
      'Indicadores',
      'Codificación de averías',
    ]);
  });

  it('solo con los permisos de administración salen Tablas maestras, Personas y Configuración', () => {
    expect(nombres(['maestros.gestionar', 'usuarios.gestionar', 'ajustes.gestionar'])).toEqual([
      'Inicio',
      'Tablas maestras',
      'Personas',
      'Configuración',
    ]);
  });

  it('agrupa las secciones en el orden del menú y no deja grupos vacíos', () => {
    const grupos = gruposPara(['ordenes.avisar', 'activos.ver', 'usuarios.gestionar']);
    expect(grupos.map((g) => [g.grupo, g.secciones.map((s) => s.nombre)])).toEqual([
      [null, ['Inicio']],
      ['Mantenimiento', ['Órdenes de trabajo']],
      ['Recursos', ['Máquinas']],
      ['Administración', ['Personas']],
    ]);
  });
});
