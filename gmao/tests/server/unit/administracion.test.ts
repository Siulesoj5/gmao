import { describe, expect, it } from 'vitest';
import { pideMotivo } from '../../../apps/server/src/features/organizaciones/domain/estados.ts';
import {
  comprobarRequisitos,
  faltaParaActivar,
} from '../../../apps/server/src/features/organizaciones/domain/puesta-en-marcha.ts';
import {
  comprobarDependencias,
  dependenciasRotas,
  NOMBRES_MODULOS,
  resolverAjustes,
  type Modulo,
} from '../../../apps/server/src/features/organizaciones/domain/herencia.ts';
import {
  aprobacionesNecesarias,
  comprobarAprobador,
} from '../../../apps/server/src/features/ordenes/domain/externos.ts';
import {
  evaluarPermisos,
  ORGANIZACION_CENTRAL,
  permisosDe,
} from '../../../apps/server/src/features/usuarios/domain/roles.ts';

/** Reglas de la administración sin base de datos. */

const base = { enSuRama: true, alcances: [], soporte: false, propios: [] } as const;

describe('evaluación de permisos', () => {
  it('cada permiso dice de dónde sale', () => {
    const r = evaluarPermisos({
      ...base,
      rol: 'tecnico',
      alcances: [{ organizacion_id: 7, permisos: ['usuarios.gestionar', 'activos.ver'] }],
    });
    expect(r.origenes['activos.ver']).toEqual([
      { tipo: 'rol', rol: 'tecnico' },
      { tipo: 'alcance', organizacion_id: 7 },
    ]);
    expect(r.origenes['usuarios.gestionar']).toEqual([{ tipo: 'alcance', organizacion_id: 7 }]);
  });

  it('una prohibición prevalece sobre el rol, un alcance o el soporte, también fuera de su rama', () => {
    const r = evaluarPermisos({
      rol: 'administrador',
      enSuRama: false,
      alcances: [{ organizacion_id: 3, permisos: ['usuarios.gestionar'] }],
      soporte: true,
      propios: [
        { permiso: 'usuarios.gestionar', concedido: false },
        { permiso: 'activos.ver', concedido: false },
      ],
    });
    expect(r.permisos).not.toContain('usuarios.gestionar');
    expect(r.permisos).not.toContain('activos.ver'); // el soporte lo daría
    expect(r.descartados).toEqual([
      { permiso: 'usuarios.gestionar', motivo: 'prohibido' },
      { permiso: 'activos.ver', motivo: 'prohibido' },
    ]);
  });

  it('un permiso propio caducado no vale, y la prohibición caducada tampoco', () => {
    const ahora = '2027-03-01 10:00:00';
    const r = evaluarPermisos({
      ...base,
      rol: 'consulta',
      ahora,
      propios: [
        { permiso: 'compras.aprobar', concedido: true, hasta: '2027-03-01 09:59:59' },
        { permiso: 'sugerencias.gestionar', concedido: true, hasta: '2027-03-01 10:00:01' },
        { permiso: 'costes.ver', concedido: false, hasta: '2027-02-01 00:00:00' },
      ],
    });
    expect(r.permisos).not.toContain('compras.aprobar');
    expect(r.permisos).toContain('sugerencias.gestionar');
    expect(r.permisos).toContain('costes.ver');
    expect(r.permisos.filter((p) => !['sugerencias.gestionar'].includes(p))).toEqual(permisosDe('consulta'));
  });

  it('los permisos centrales solo valen desde la organización central y nunca en un entorno de prueba', () => {
    const deUnaPlanta = evaluarPermisos({ ...base, rol: 'administrador', rolCentral: false });
    expect(deUnaPlanta.permisos).not.toContain('catalogos.gestionar');
    expect(deUnaPlanta.permisos).not.toContain('ajustes.gestionar');
    expect(deUnaPlanta.permisos).toContain('usuarios.gestionar');
    expect(deUnaPlanta.descartados).toContainEqual({ permiso: 'catalogos.gestionar', motivo: 'solo_central' });

    const conAlcanceCentral = evaluarPermisos({
      ...base,
      rol: 'responsable',
      rolCentral: false,
      alcances: [{ organizacion_id: ORGANIZACION_CENTRAL, permisos: ['catalogos.gestionar'] }],
    });
    expect(conAlcanceCentral.permisos).toContain('catalogos.gestionar');
    expect(conAlcanceCentral.descartados).toEqual([]);

    const enPrueba = evaluarPermisos({ ...base, rol: 'administrador', rolCentral: true, entornoPrueba: true });
    expect(enPrueba.permisos).not.toContain('catalogos.gestionar');
    expect(enPrueba.descartados).toContainEqual({ permiso: 'catalogos.gestionar', motivo: 'entorno_prueba' });
  });

  it('la administración de la plataforma no tiene ningún permiso de mantenimiento', () => {
    const r = evaluarPermisos({ ...base, rol: 'plataforma', rolCentral: true });
    expect(r.permisos).toEqual([
      'ajustes.gestionar',
      'organizaciones.gestionar',
      'auditoria.ver',
      'catalogos.gestionar',
      'derechos.gestionar',
    ]);
    for (const p of ['activos.ver', 'ordenes.ver_todas', 'usuarios.gestionar', 'costes.ver'] as const)
      expect(r.permisos).not.toContain(p);
  });

  it('el rol soporte no da nada por sí mismo', () => {
    expect(evaluarPermisos({ ...base, rol: 'soporte' }).permisos).toEqual([]);
  });
});

describe('configuración obligatoria', () => {
  it('lo obligatorio de la organización más alta se impone aunque las de debajo tengan su valor', () => {
    const r = resolverAjustes(
      [3, 2, 1],
      [
        { organizacion_id: 1, clave: 'moneda', valor: 'USD', obligatorio: true },
        { organizacion_id: 2, clave: 'moneda', valor: 'GBP', obligatorio: true },
        { organizacion_id: 3, clave: 'moneda', valor: 'EUR' },
        { organizacion_id: 2, clave: 'umbral_aprobacion_gasto', valor: '100', obligatorio: true },
        { organizacion_id: 3, clave: 'dias_aviso_caducidad', valor: '15' },
      ],
    );
    expect(r.moneda).toEqual({ valor: 'USD', origen_id: 1, propio: false, obligatorio: true, impuesto_por: 1 });
    expect(r.umbral_aprobacion_gasto.impuesto_por).toBe(2);
    expect(r.dias_aviso_caducidad).toMatchObject({ valor: '15', propio: true, impuesto_por: null });
  });

  it('en la propia organización que lo impone se puede cambiar', () => {
    const r = resolverAjustes([1], [{ organizacion_id: 1, clave: 'moneda', valor: 'USD', obligatorio: true }]);
    expect(r.moneda).toMatchObject({ propio: true, obligatorio: true, impuesto_por: null });
  });
});

describe('dependencias de módulos', () => {
  const todos = (cambios: Partial<Record<Modulo, boolean>>) =>
    ({ ...Object.fromEntries(NOMBRES_MODULOS.map((m) => [m, true])), ...cambios }) as Record<Modulo, boolean>;

  it('detecta un módulo activado sin otro que necesita', () => {
    expect(dependenciasRotas(todos({}))).toEqual([]);
    expect(dependenciasRotas(todos({ proveedores: false }))).toEqual([{ modulo: 'externos', falta: 'proveedores' }]);
    expect(dependenciasRotas(todos({ preventivo: false }))).toEqual([{ modulo: 'rondas', falta: 'preventivo' }]);
    expect(dependenciasRotas(todos({ preventivo: false, rondas: false }))).toEqual([]);
  });

  it('el rechazo explica qué necesita qué y que no se borra nada', () => {
    expect(() => comprobarDependencias(todos({ proveedores: false }))).toThrow(
      /«Servicios externos \(órdenes externas, contratos y garantías\)» necesita «Proveedores».*No se borra ningún dato/,
    );
  });
});

describe('cambios de estado de una organización', () => {
  it('suspender, dar de baja, archivar, eliminar y reactivar piden motivo; el día a día, no', () => {
    expect(pideMotivo('activa', 'suspendida')).toBe(true);
    expect(pideMotivo('archivada', 'eliminada')).toBe(true);
    expect(pideMotivo('suspendida', 'activa')).toBe(true);
    expect(pideMotivo('alta', 'activa')).toBe(false);
    expect(pideMotivo('prueba', 'activa')).toBe(false);
  });

  it('para empezar a usarla hace falta responsable y que la de arriba esté en uso', () => {
    const ok = { responsable: true, estadoPadre: 'activa' as const, derecho: 'vigente' as const };
    expect(faltaParaActivar('alta', 'activa', ok)).toEqual([]);
    expect(faltaParaActivar('alta', 'prueba', { ...ok, responsable: false })).toEqual([
      'una persona responsable (activa)',
    ]);
    expect(faltaParaActivar('alta', 'activa', { ...ok, estadoPadre: 'archivada' })).toHaveLength(1);
    // Reactivar no lo pide (pide motivo).
    expect(faltaParaActivar('suspendida', 'activa', { ...ok, responsable: false })).toEqual([]);
    expect(() => comprobarRequisitos('activa', 'baja', '  ', ok)).toThrow(/motivo/);
    expect(() => comprobarRequisitos('alta', 'activa', '', { ...ok, responsable: false })).toThrow(/responsable/);
  });
});

describe('aprobación del gasto', () => {
  it('desde el umbral de doble aprobación hacen falta dos; con umbral 0, nunca', () => {
    expect(aprobacionesNecesarias(999.99, 1000)).toBe(1);
    expect(aprobacionesNecesarias(1000, 1000)).toBe(2);
    expect(aprobacionesNecesarias(1e6, 0)).toBe(1);
  });

  it('quien pone el presupuesto no aprueba, y nadie aprueba dos veces', () => {
    expect(() => comprobarAprobador(5, 5, [])).toThrow(/propio gasto/);
    expect(() => comprobarAprobador(6, 5, [6])).toThrow(/otra persona/);
    expect(() => comprobarAprobador(7, 5, [6])).not.toThrow();
    expect(() => comprobarAprobador(7, null, [])).not.toThrow();
  });
});
