import { describe, expect, it } from 'vitest';
import { demasiadosFallos } from '../../../apps/server/src/features/sesion/domain/limites.ts';
import {
  permitidaConContrasenaTemporal,
  permitidaViendoComo,
  RUTAS_PUBLICAS,
  tocaApuntarConexion,
} from '../../../apps/server/src/features/sesion/domain/reglas.ts';

describe('reglas de la sesión', () => {
  it('solo unas pocas rutas no necesitan sesión', () => {
    expect([...RUTAS_PUBLICAS].sort()).toEqual([
      '/api/acerca',
      '/api/entrar',
      '/api/estado-inicial',
      '/api/invitaciones/aceptar',
      '/api/invitaciones/consultar',
      '/api/pantalla',
      '/api/primera-cuenta',
      '/api/salud',
    ]);
  });

  it('con la contraseña inicial solo se puede ver la cuenta, cambiar la contraseña o salir', () => {
    expect(permitidaConContrasenaTemporal('/api/yo/contrasena')).toBe(true);
    expect(permitidaConContrasenaTemporal('/api/ordenes')).toBe(false);
  });

  it('viendo como otra persona solo se lee', () => {
    expect(permitidaViendoComo('GET', '/api/ordenes')).toBe(true);
    expect(permitidaViendoComo('POST', '/api/ordenes')).toBe(false);
    expect(permitidaViendoComo('DELETE', '/api/ver-como')).toBe(true);
  });

  it('la última conexión se apunta como mucho cada 5 minutos', () => {
    const ahora = Date.parse('2027-03-08T10:00:00Z');
    expect(tocaApuntarConexion(null, ahora)).toBe(true);
    expect(tocaApuntarConexion('2027-03-08 09:56:00', ahora)).toBe(false);
    expect(tocaApuntarConexion('2027-03-08 09:55:00', ahora)).toBe(true);
  });

  it('5 fallos con un email o 30 desde una conexión bloquean la entrada', () => {
    expect(demasiadosFallos(4, 29)).toBe(false);
    expect(demasiadosFallos(5, 0)).toBe(true);
    expect(demasiadosFallos(0, 30)).toBe(true);
  });
});
