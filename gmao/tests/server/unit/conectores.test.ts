import { describe, expect, it } from 'vitest';
import {
  comprobarCambioEstado,
  comprobarCampos,
  comprobarClave,
  comprobarEvento,
  CONECTORES,
  permisosQueFaltan,
  prioridadDeAlarma,
} from '../../../apps/server/src/features/integraciones/domain/conectores.ts';

/** Catálogo de conectores: qué eventos y datos admite cada uno, y las reglas comunes a todos. */
describe('eventos de un conector', () => {
  it('admite solo sus tipos y sus campos; lo que no está definido se descarta', () => {
    expect(comprobarEvento('sensores', 'medida', { punto: 3, valor: 4.5, otro: 'x' })).toEqual({
      tipo: 'medida',
      datos: { punto: 3, valor: 4.5 },
    });
    expect(() => comprobarEvento('sensores', 'parar_maquina', {})).toThrow(/solo medida, alarma/);
    expect(() => comprobarEvento('sensores', 'medida', { punto: 3 })).toThrow(/falta valor/);
    expect(() => comprobarEvento('sensores', 'medida', { punto: 1.5, valor: 1 })).toThrow(/entero/);
    expect(() => comprobarEvento('sensores', 'medida', { punto: '3', valor: 1 })).toThrow(/número/);
    expect(() => comprobarEvento('sensores', 'alarma', { maquina: 'T', mensaje: 'x', gravedad: 5 })).toThrow(
      /entre 1 y 4/,
    );
    expect(() => comprobarEvento('sensores', 'medida', { punto: 1, valor: 1, fecha: '2026-13-40' })).toThrow(/fecha/);
  });

  it('la configuración se valida igual: sí/no tiene que ser sí o no', () => {
    expect(comprobarCampos(CONECTORES.sensores.configuracion, { avisos: true }, 'Configuración')).toEqual({
      avisos: true,
    });
    expect(comprobarCampos(CONECTORES.sensores.configuracion, undefined, 'Configuración')).toEqual({});
    expect(() => comprobarCampos(CONECTORES.sensores.configuracion, { avisos: 'sí' }, 'Configuración')).toThrow();
    expect(() => comprobarCampos(CONECTORES.sensores.configuracion, [], 'Configuración')).toThrow(/objeto/);
  });
});

describe('reglas comunes', () => {
  it('la clave del evento es corta y sin espacios', () => {
    expect(comprobarClave('scada:2026-12-30.0001')).toBe('scada:2026-12-30.0001');
    expect(() => comprobarClave('con espacios')).toThrow();
    expect(() => comprobarClave('x'.repeat(101))).toThrow();
    expect(() => comprobarClave(12)).toThrow();
  });

  it('permisos que faltan a la cuenta técnica, revocar sin vuelta y prioridad del aviso', () => {
    expect(permisosQueFaltan('sensores', ['ordenes.avisar'])).toEqual(['preventivo.medir']);
    expect(permisosQueFaltan('sensores', ['ordenes.avisar', 'preventivo.medir', 'activos.ver'])).toEqual([]);
    expect(() => comprobarCambioEstado('revocada', 'activa')).toThrow(/no vuelve/);
    expect(() => comprobarCambioEstado('activa', 'activa')).toThrow(/ya está/);
    expect(() => comprobarCambioEstado('pausada', 'activa')).not.toThrow();
    expect(prioridadDeAlarma(undefined)).toBe(3);
    expect(prioridadDeAlarma(1)).toBe(1);
  });
});
