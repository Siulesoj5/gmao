import { describe, expect, it } from 'vitest';
import {
  caducadaPorInactividad,
  cuentaComoActividad,
  esSensible,
  estadoSegundoFactor,
  permitidaSinSegundoFactor,
  segundoFactorObligatorio,
  verificadaHacePoco,
} from '../../../apps/server/src/features/sesion/domain/proteccion.ts';
import {
  aBase32,
  deBase32,
  esCodigoRecuperacion,
  hotp,
  limpiarCodigo,
  nuevoCodigoRecuperacion,
  nuevoSecreto,
  pasoDe,
  pasoDelCodigo,
  uriAlta,
} from '../../../apps/server/src/features/sesion/domain/totp.ts';
import { cifrar, descifrar } from '../../../apps/server/src/shared/cifrado.ts';

/** El secreto de los ejemplos de las dos RFC. */
const SECRETO_RFC = new TextEncoder().encode('12345678901234567890');

describe('códigos de un solo uso', () => {
  it('da los valores de la RFC 4226 (apéndice D)', async () => {
    const esperados = [
      '755224',
      '287082',
      '359152',
      '969429',
      '338314',
      '254676',
      '287922',
      '162583',
      '399871',
      '520489',
    ];
    expect(await Promise.all(esperados.map((_, i) => hotp(SECRETO_RFC, i)))).toEqual(esperados);
  });

  it('da los valores de la RFC 6238 (apéndice B, SHA-1, 8 cifras)', async () => {
    const casos: [segundos: number, codigo: string][] = [
      [59, '94287082'],
      [1111111109, '07081804'],
      [1111111111, '14050471'],
      [1234567890, '89005924'],
      [2000000000, '69279037'],
      [20000000000, '65353130'],
    ];
    for (const [s, codigo] of casos) expect(await hotp(SECRETO_RFC, pasoDe(s * 1000), 8)).toBe(codigo);
  });

  it('Base32 de la RFC 4648 (apartado 10), de ida y vuelta', () => {
    const texto = (s: string) => new TextEncoder().encode(s);
    expect(aBase32(texto('foobar'))).toBe('MZXW6YTBOI');
    expect(aBase32(texto('fooba'))).toBe('MZXW6YTB');
    expect(aBase32(texto('f'))).toBe('MY');
    expect(new TextDecoder().decode(deBase32('MZXW6YTBOI'))).toBe('foobar');
    const s = nuevoSecreto();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(aBase32(deBase32(s))).toBe(s);
  });

  it('vale el código de ahora, el anterior y el siguiente, y ninguno ya usado', async () => {
    const secreto = aBase32(SECRETO_RFC);
    // Segundo 59: paso 1. Los códigos de los pasos 0 a 3 son los de la RFC 4226.
    expect(await pasoDelCodigo(secreto, '755224', 59_000, -1)).toBe(0);
    expect(await pasoDelCodigo(secreto, '287082', 59_000, 0)).toBe(1);
    expect(await pasoDelCodigo(secreto, '359152', 59_000, 0)).toBe(2);
    expect(await pasoDelCodigo(secreto, '969429', 59_000, 0)).toBeNull();
    expect(await pasoDelCodigo(secreto, '287082', 59_000, 1)).toBeNull();
    expect(await pasoDelCodigo(secreto, '28708', 59_000, 0)).toBeNull();
  });

  it('el alta lleva el emisor y el email, y los códigos de recuperación se leen con guiones o sin ellos', () => {
    expect(uriAlta('ABC', 'ana@taller.test', 'GMAO')).toBe(
      'otpauth://totp/GMAO:ana%40taller.test?secret=ABC&issuer=GMAO&algorithm=SHA1&digits=6&period=30',
    );
    const codigo = nuevoCodigoRecuperacion();
    expect(codigo).toMatch(/^([A-Z2-7]{4}-){3}[A-Z2-7]{4}$/);
    expect(esCodigoRecuperacion(limpiarCodigo(` ${codigo.toLowerCase()} `))).toBe(true);
    expect(esCodigoRecuperacion(limpiarCodigo('123 456'))).toBe(false);
  });
});

describe('secretos guardados', () => {
  it('con clave se cifran, cada vez distinto, y con otra clave no se leen', async () => {
    const env = { CLAVE_SECRETOS: 'una clave larga' };
    const a = await cifrar(env, 'MZXW6YTB');
    expect(a).not.toContain('MZXW6YTB');
    expect(await cifrar(env, 'MZXW6YTB')).not.toBe(a);
    expect(await descifrar(env, a)).toBe('MZXW6YTB');
    await expect(descifrar({ CLAVE_SECRETOS: 'otra' }, a)).rejects.toThrow();
    await expect(descifrar({}, a)).rejects.toThrow('Falta CLAVE_SECRETOS');
  });

  it('lo guardado antes de poner la clave se sigue leyendo', async () => {
    expect(await descifrar({ CLAVE_SECRETOS: 'nueva' }, await cifrar({}, 'MZXW6YTB'))).toBe('MZXW6YTB');
  });
});

describe('cuándo se pide', () => {
  const seguridad = { segundo_factor_para_todos: false, minutos_inactividad: 480 };
  const emergencia = { designada: false, en_alguna: false, hasta: null };
  const sin = { administra: [], permisos: [], seguridad, emergencia };

  it('es obligatorio para quien administra, y para los demás si lo pide la organización', () => {
    for (const rol of ['administrador', 'plataforma', 'soporte'] as const)
      expect(segundoFactorObligatorio({ rol, tecnica: 0 }, sin)).toBe(true);
    const tecnico = { rol: 'tecnico', tecnica: 0 } as const;
    expect(segundoFactorObligatorio(tecnico, sin)).toBe(false);
    expect(segundoFactorObligatorio(tecnico, { ...sin, administra: [3] })).toBe(true);
    expect(segundoFactorObligatorio(tecnico, { ...sin, permisos: ['usuarios.gestionar'] })).toBe(true);
    expect(segundoFactorObligatorio(tecnico, { ...sin, emergencia: { ...emergencia, en_alguna: true } })).toBe(true);
    const paraTodos = { ...sin, seguridad: { ...seguridad, segundo_factor_para_todos: true } };
    expect(segundoFactorObligatorio(tecnico, paraTodos)).toBe(true);
    expect(segundoFactorObligatorio({ rol: 'tecnico', tecnica: 1 }, paraTodos)).toBe(false);
  });

  it('mientras falta, solo se puede ponerlo o salir', () => {
    expect(estadoSegundoFactor({ configurado: true, comprobado: false, obligatorio: false })).toBe('pendiente');
    expect(estadoSegundoFactor({ configurado: false, comprobado: false, obligatorio: true })).toBe('por_configurar');
    expect(estadoSegundoFactor({ configurado: false, comprobado: false, obligatorio: false })).toBe('no_usa');
    expect(permitidaSinSegundoFactor('pendiente', '/api/entrar/segundo-factor')).toBe(true);
    // Con la contraseña sola no se puede cambiar el segundo factor por otro.
    expect(permitidaSinSegundoFactor('pendiente', '/api/yo/segundo-factor/preparar')).toBe(false);
    expect(permitidaSinSegundoFactor('pendiente', '/api/yo/contrasena')).toBe(false);
    expect(permitidaSinSegundoFactor('por_configurar', '/api/yo/segundo-factor/preparar')).toBe(true);
    expect(permitidaSinSegundoFactor('por_configurar', '/api/ordenes')).toBe(false);
  });

  it('lo que da acceso o cambia la seguridad es sensible; el trabajo de cada día, no', () => {
    expect(esSensible('PUT', '/api/usuarios/3/permisos')).toBe(true);
    expect(esSensible('PUT', '/api/usuarios/3/permisos/')).toBe(true);
    expect(esSensible('POST', '/api/organizaciones/2/entornos-prueba')).toBe(true);
    expect(esSensible('GET', '/api/usuarios/3/permisos')).toBe(false);
    expect(esSensible('POST', '/api/ordenes')).toBe(false);
  });

  it('la confirmación vale 10 minutos y la inactividad cuenta desde la última vez', () => {
    const ahora = Date.parse('2027-03-08T10:00:00Z');
    expect(verificadaHacePoco('2027-03-08 09:50:01', ahora)).toBe(true);
    expect(verificadaHacePoco('2027-03-08 09:50:00', ahora)).toBe(false);
    expect(verificadaHacePoco(null, ahora)).toBe(false);
    expect(caducadaPorInactividad('2027-03-08 09:45:00', 15, ahora)).toBe(true);
    expect(caducadaPorInactividad('2027-03-08 09:45:01', 15, ahora)).toBe(false);
    expect(caducadaPorInactividad(null, 15, ahora)).toBe(false);
    expect(cuentaComoActividad('GET', '/api/notificaciones')).toBe(false);
    expect(cuentaComoActividad('GET', '/api/ordenes')).toBe(true);
  });
});
