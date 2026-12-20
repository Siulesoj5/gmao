import { describe, expect, it } from 'vitest';
import { gruposPara, seccionesPara } from '#lib/features/marco/menu.ts';

const nombres = (permisos: string[]) => seccionesPara(permisos).map((s) => s.nombre);

describe('menú según los permisos', () => {
  it('el operador ve sus avisos, las máquinas, la producción y la codificación; no los indicadores ni la gestión', () => {
    expect(
      nombres(['activos.ver', 'uso.registrar', 'ordenes.avisar', 'taxonomia.ver', 'produccion.registrar']),
    ).toEqual(['Inicio', 'Órdenes de trabajo', 'Máquinas', 'Producción y OEE', 'Codificación de averías']);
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
        'costes.ver',
      ]),
    ).toEqual([
      'Inicio',
      'Órdenes de trabajo',
      'Correctivo',
      'Preventivo',
      'Historial de averías',
      'Causa raíz y mejora',
      'Máquinas',
      'Almacén',
      'Proveedores',
      'Producción y OEE',
      'Indicadores',
      'Costes y presupuesto',
      'Informe mensual',
      'Codificación de averías',
    ]);
  });

  it('quien planifica ve el plan semanal y quien mide, las rondas', () => {
    expect(nombres(['ordenes.planificar', 'preventivo.medir'])).toEqual(['Inicio', 'Plan semanal', 'Rondas de medida']);
  });

  it('solo con los permisos de administración salen Tablas maestras, Personas y Configuración', () => {
    expect(nombres(['maestros.gestionar', 'usuarios.gestionar', 'ajustes.gestionar'])).toEqual([
      'Inicio',
      'Tablas maestras',
      'Personas',
      'Configuración',
    ]);
  });

  it('el panel, el buzón de sugerencias y la administración de organizaciones salen con su permiso', () => {
    expect(nombres(['panel.ver', 'sugerencias.enviar', 'organizaciones.gestionar'])).toEqual([
      'Inicio',
      'Panel de control',
      'Buzón de sugerencias',
      'Organizaciones',
    ]);
  });

  it('con un módulo apagado en la organización, sus secciones no salen', () => {
    const todos = ['almacen.ver', 'proveedores.ver', 'preventivo.ver', 'sugerencias.enviar'];
    expect(seccionesPara(todos, ['proveedores', 'preventivo']).map((s) => s.nombre)).toEqual([
      'Inicio',
      'Preventivo',
      'Proveedores',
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
