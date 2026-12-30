import { describe, expect, it } from 'vitest';
import {
  cifra,
  mbDe,
  comprobarAlta,
  comprobarCuota,
  comprobarModulos,
  comprobarVigencia,
  derechoEfectivo,
  type FilaDerecho,
  leerModulos,
  modulosQueSePierden,
  moduloPermitido,
  nivel,
  periodoDe,
  soloLecturaPorDerecho,
  sumarDias,
  versionVigente,
} from '../../../apps/server/src/features/derechos/domain/reglas.ts';
import { ApiException } from '../../../apps/server/src/shared/errors.ts';

/**
 * Reglas de los derechos de uso y las cuotas, sin base de datos. Las fechas están contadas a mano en el calendario
 * (marzo tiene 31 días; 2028 es bisiesto).
 */
const fila = (o: Partial<FilaDerecho> = {}): FilaDerecho => ({
  id: 1,
  organizacion_id: 10,
  version: 1,
  modalidad: 'comercial',
  ficticia: 0,
  modulos: '*',
  desde: '2026-01-01',
  hasta: '2026-03-31',
  dias_gracia: 15,
  estado: 'activo',
  efectivo_desde: '2026-01-01',
  ...o,
});

const error = (f: () => unknown): { status: number; message: string } => {
  try {
    f();
  } catch (e) {
    if (e instanceof ApiException) return { status: e.status, message: e.message };
    throw e;
  }
  throw new Error('No ha fallado');
};

describe('fechas', () => {
  it('suma días cruzando meses, años y el 29 de febrero', () => {
    expect(sumarDias('2026-03-31', 15)).toBe('2026-04-15');
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
    expect(sumarDias('2027-02-28', 1)).toBe('2027-03-01');
    expect(sumarDias('2026-05-10', 0)).toBe('2026-05-10');
  });

  it('el periodo de medición es el mes', () => {
    expect(periodoDe('2026-04-15')).toBe('2026-04');
  });

  it('la vigencia: fechas de verdad y el fin no antes del inicio', () => {
    expect(() => comprobarVigencia('2026-01-01', '2026-01-01')).not.toThrow();
    expect(() => comprobarVigencia('2026-01-01', null)).not.toThrow();
    expect(error(() => comprobarVigencia('2026-02-01', '2026-01-31')).status).toBe(400);
    expect(error(() => comprobarVigencia('01/02/2026', null)).status).toBe(400);
    expect(error(() => comprobarVigencia('2026-01-01', 'mañana')).status).toBe(400);
  });
});

describe('estado del derecho que vale hoy', () => {
  // Vigente del 1 de enero al 31 de marzo de 2026, con 15 días de gracia: hasta el 15 de abril.
  const cadena = [10];
  const estado = (hoy: string, o: Partial<FilaDerecho> = {}) => derechoEfectivo([fila(o)], cadena, hoy).estado;

  it('sin ningún derecho puesto, no se restringe nada', () => {
    const d = derechoEfectivo([], cadena, '2026-02-01');
    expect(d.estado).toBe('sin_derecho');
    expect(soloLecturaPorDerecho(d)).toBe(false);
    expect(moduloPermitido(d, 'almacen')).toBe(true);
  });

  it('vigente el primer y el último día; gracia del día siguiente al fin hasta el último de gracia; luego caducado', () => {
    expect(estado('2026-01-01')).toBe('vigente');
    expect(estado('2026-03-31')).toBe('vigente');
    expect(estado('2026-04-01')).toBe('gracia');
    expect(estado('2026-04-15')).toBe('gracia');
    expect(estado('2026-04-16')).toBe('caducado');
    expect(derechoEfectivo([fila()], cadena, '2026-04-01').fin_gracia).toBe('2026-04-15');
  });

  it('sin días de gracia, caduca el día siguiente al fin; sin fin, no caduca', () => {
    expect(estado('2026-04-01', { dias_gracia: 0 })).toBe('caducado');
    expect(estado('2030-01-01', { hasta: null })).toBe('vigente');
  });

  it('puesto ya, pero antes de su inicio, por empezar; suspendido gana a todo', () => {
    expect(estado('2025-12-31', { efectivo_desde: '2025-12-01' })).toBe('por_empezar');
    // Si ni siquiera ha llegado su fecha de efecto, aún no vale: es como si no hubiera derecho.
    expect(estado('2025-11-30', { efectivo_desde: '2025-12-01' })).toBe('sin_derecho');
    expect(estado('2026-02-01', { estado: 'suspendido' })).toBe('suspendido');
  });

  it('solo lectura con caducado, por empezar y suspendido; en gracia se sigue trabajando', () => {
    expect(soloLecturaPorDerecho({ estado: 'caducado' })).toBe(true);
    expect(soloLecturaPorDerecho({ estado: 'por_empezar' })).toBe(true);
    expect(soloLecturaPorDerecho({ estado: 'suspendido' })).toBe(true);
    expect(soloLecturaPorDerecho({ estado: 'gracia' })).toBe(false);
    expect(soloLecturaPorDerecho({ estado: 'vigente' })).toBe(false);
  });

  it('vale la última versión cuya fecha de efecto ha llegado; una programada espera a su día', () => {
    const filas = [
      fila({ version: 1, modulos: '*', efectivo_desde: '2026-01-01' }),
      fila({ version: 2, modulos: 'preventivo', efectivo_desde: '2026-02-01' }),
      fila({ version: 3, modulos: 'almacen', efectivo_desde: '2026-03-01' }),
    ];
    expect(versionVigente(filas, 10, '2026-01-31')?.version).toBe(1);
    expect(versionVigente(filas, 10, '2026-02-01')?.version).toBe(2);
    expect(versionVigente(filas, 10, '2026-03-15')?.version).toBe(3);
    expect(versionVigente(filas, 10, '2025-12-31')).toBeNull();
    expect(versionVigente(filas, 99, '2026-03-15')).toBeNull();
  });

  it('una organización sin derecho propio hereda el de la más cercana por encima', () => {
    const filas = [
      fila({ organizacion_id: 1, modulos: '*' }),
      fila({ id: 2, organizacion_id: 5, modulos: 'preventivo,rondas', hasta: null }),
    ];
    // Cadena de la 7: 7 → 5 → 1.
    const d = derechoEfectivo(filas, [7, 5, 1], '2026-02-01');
    expect(d).toMatchObject({ origen_id: 5, estado: 'vigente', modulos: ['preventivo', 'rondas'] });
    expect(moduloPermitido(d, 'rondas')).toBe(true);
    expect(moduloPermitido(d, 'almacen')).toBe(false);
    expect(derechoEfectivo(filas, [8, 1], '2026-02-01').origen_id).toBe(1);
  });

  it('la modalidad ficticia se marca', () => {
    expect(derechoEfectivo([fila({ modalidad: 'educativa', ficticia: 1 })], cadena, '2026-02-01').ficticia).toBe(true);
  });
});

describe('módulos de un derecho', () => {
  it('«*» o nada es todos; la lista se normaliza en el orden de los módulos y sin repetidos', () => {
    expect(comprobarModulos('*')).toBe('*');
    expect(comprobarModulos(null)).toBe('*');
    expect(comprobarModulos(['almacen', 'preventivo', 'almacen'])).toBe('preventivo,almacen');
    expect(comprobarModulos([])).toBe('');
    expect(leerModulos('preventivo,almacen,no_existe')).toEqual(['preventivo', 'almacen']);
    expect(leerModulos('*')).toBeNull();
  });

  it('un módulo que no existe es un error; uno sin el que necesita, también, diciendo cuál', () => {
    expect(error(() => comprobarModulos(['magia'])).status).toBe(400);
    expect(error(() => comprobarModulos('preventivo')).status).toBe(400);
    const e = error(() => comprobarModulos(['rondas', 'externos']));
    expect(e.status).toBe(409);
    expect(e.message).toContain('«Rondas de medida» necesita «Preventivo y basado en la condición»');
    expect(e.message).toContain(
      '«Servicios externos (órdenes externas, contratos y garantías)» necesita «Proveedores»',
    );
  });

  it('lo que se pierde al pasar de un derecho a otro', () => {
    expect(modulosQueSePierden(null, null)).toEqual([]);
    expect(modulosQueSePierden(['preventivo', 'almacen'], ['preventivo'])).toEqual(['almacen']);
    expect(modulosQueSePierden(['preventivo'], null)).toEqual([]);
    expect(modulosQueSePierden(null, ['preventivo', 'rondas'])).not.toContain('rondas');
    expect(modulosQueSePierden(null, ['preventivo', 'rondas'])).toContain('almacen');
  });
});

describe('cuotas', () => {
  const cuota = { organizacion_id: 10, metrica: 'personas' as const, aviso: 8, limite: 10, duro: true };

  it('normal por debajo del aviso, aviso desde el aviso, lleno desde el límite', () => {
    expect(nivel(7, cuota)).toBe('normal');
    expect(nivel(8, cuota)).toBe('aviso');
    expect(nivel(9, cuota)).toBe('aviso');
    expect(nivel(10, cuota)).toBe('lleno');
    expect(nivel(11, cuota)).toBe('lleno');
    expect(nivel(1000, { aviso: null, limite: null })).toBe('normal');
  });

  it('con 9 de 10 se da de alta una más; con 10, no (409) y diciendo que no se ha borrado nada', () => {
    expect(() => comprobarAlta('personas', 9, [cuota])).not.toThrow();
    const e = error(() => comprobarAlta('personas', 10, [cuota]));
    expect(e.status).toBe(409);
    expect(e.message).toContain('(10 de 10)');
    expect(e.message).toContain('no se ha borrado nada');
  });

  it('una carga de 3 con 8 de 10 se pasa; de 2, no', () => {
    expect(() => comprobarAlta('personas', 8, [cuota], 2)).not.toThrow();
    const e = error(() => comprobarAlta('personas', 8, [cuota], 3));
    expect(e.status).toBe(409);
    expect(e.message).toContain('Con 3 más');
  });

  it('un límite que solo informa no bloquea; una cuota de otra métrica no cuenta', () => {
    expect(() => comprobarAlta('personas', 50, [{ ...cuota, duro: false }])).not.toThrow();
    expect(() => comprobarAlta('maquinas', 50, [cuota])).not.toThrow();
  });

  it('una cuota son enteros entre 0 y 1.000.000, con el aviso no por encima del límite', () => {
    expect(comprobarCuota(8, '10')).toEqual({ aviso: 8, limite: 10 });
    expect(comprobarCuota('', null)).toEqual({ aviso: null, limite: null });
    expect(error(() => comprobarCuota(11, 10)).status).toBe(400);
    expect(error(() => comprobarCuota(-1, 10)).status).toBe(400);
    expect(error(() => comprobarCuota(1.5, 10)).status).toBe(400);
    expect(error(() => comprobarCuota(null, 2_000_000)).status).toBe(400);
  });
});

describe('almacenamiento en MB', () => {
  it('1 MB son 1.048.576 bytes y se enseña hacia arriba a una décima', () => {
    expect(mbDe(1_048_576)).toBe(1);
    expect(mbDe(2_097_152)).toBe(2);
    // 1.153.434 / 1.048.576 = 1,1000004: hacia arriba a una décima, 1,2.
    expect(cifra(mbDe(1_153_434))).toBe('1,2');
    expect(cifra(mbDe(524_288))).toBe('0,5');
    expect(cifra(3)).toBe('3');
  });
});
