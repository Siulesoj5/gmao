import { describe, expect, it } from 'vitest';
import { bloqueoEscritura } from '../../../apps/server/src/features/sesion/domain/reglas.ts';
import {
  evaluarPermisos,
  PERMISOS_SOPORTE_ESCRITURA,
} from '../../../apps/server/src/features/usuarios/domain/roles.ts';

const soporte = (soporteEscritura?: Parameters<typeof evaluarPermisos>[0]['soporteEscritura']) =>
  evaluarPermisos({ rol: 'soporte', enSuRama: false, alcances: [], soporte: true, soporteEscritura, propios: [] });

describe('escritura del soporte', () => {
  it('sin autorización expresa, solo lo de consulta', () => {
    expect(soporte().permisos).not.toContain('ordenes.avisar');
    expect(soporte([]).permisos).toEqual(soporte().permisos);
  });

  it('suma solo lo autorizado, y nunca administración, auditoría ni lo común', () => {
    const p = soporte(['ordenes.avisar', 'usuarios.gestionar', 'auditoria.ver', 'catalogos.gestionar']).permisos;
    expect(p).toContain('ordenes.avisar');
    for (const x of [
      'usuarios.gestionar',
      'auditoria.ver',
      'catalogos.gestionar',
      'organizaciones.gestionar',
    ] as const) {
      expect(p).not.toContain(x);
      expect(PERMISOS_SOPORTE_ESCRITURA).not.toContain(x);
    }
    // Sin acceso de soporte, la escritura guardada no da nada.
    const sinAcceso = evaluarPermisos({
      ...{ rol: 'soporte', enSuRama: false, alcances: [], soporte: false, propios: [] },
      soporteEscritura: ['ordenes.avisar'],
    });
    expect(sinAcceso.permisos).toEqual([]);
  });

  it('el servidor deja escribir al soporte solo si se le ha autorizado', () => {
    const x = { soloLectura: false, soporte: true };
    expect(bloqueoEscritura('POST', '/api/ordenes', x)).toBe('Con el acceso de soporte solo se puede mirar');
    expect(bloqueoEscritura('POST', '/api/ordenes', { ...x, soporteEscribe: true })).toBeNull();
    expect(bloqueoEscritura('GET', '/api/ordenes', x)).toBeNull();
    // Una organización en solo lectura sigue en solo lectura, también para el soporte.
    expect(bloqueoEscritura('POST', '/api/ordenes', { ...x, soporteEscribe: true, soloLectura: true })).toMatch(
      /solo lectura/,
    );
  });
});
