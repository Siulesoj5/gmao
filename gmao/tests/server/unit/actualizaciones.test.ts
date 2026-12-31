import { describe, expect, it } from 'vitest';
import {
  cabe,
  comprobarAnuncio,
  cuartos,
  dentro,
  localAUtc,
  relojDe,
  ventana,
} from '../../../apps/server/src/features/version/domain/actualizaciones.ts';

const MADRID = 'Europe/Madrid';
// De lunes a viernes, de 22:00 a 06:00 del día siguiente.
const noches = ventana([1, 2, 3, 4, 5], '22:00', '06:00');

describe('actualizaciones anunciadas', () => {
  it('pasa del reloj de la instalación a UTC y al revés, con el horario de invierno y el de verano', () => {
    // El 5 de enero de 2027 es martes; en invierno Madrid va una hora por delante de UTC.
    expect(localAUtc(MADRID, '2027-01-05 23:30').toISOString()).toBe('2027-01-05T22:30:00.000Z');
    expect(relojDe(MADRID, new Date('2027-01-05T22:30:00Z'))).toEqual({
      dia: 2,
      minuto: 23 * 60 + 30,
      texto: '05/01/2027 a las 23:30',
    });
    // El 6 de julio de 2027 también es martes; en verano, dos horas por delante.
    expect(localAUtc(MADRID, '2027-07-06 23:30').toISOString()).toBe('2027-07-06T21:30:00.000Z');
    // Canarias va una hora por detrás de Madrid: en invierno, la misma hora que UTC.
    expect(localAUtc('Atlantic/Canary', '2027-01-05 23:30').toISOString()).toBe('2027-01-05T23:30:00.000Z');
    expect(() => localAUtc(MADRID, '2027-02-30 10:00')).toThrow('no existe');
    expect(() => localAUtc(MADRID, '5/1/2027 10:00')).toThrow('AAAA-MM-DD');
  });

  it('una ventana cuenta sus cuartos de hora, y la que pasa de medianoche sigue al día siguiente', () => {
    // 5 noches de 8 horas, a 4 cuartos por hora: 160.
    expect(cuartos(noches).size).toBe(160);
    // El viernes por la noche sigue el sábado hasta las 06:00: el cuarto de las 05:45 del sábado es
    // ((6 − 1) × 1440 + 5 × 60 + 45) / 15 = 7545 / 15 = 503.
    expect(cuartos(noches).has(503)).toBe(true);
    // El domingo de 22:00 a 02:00 da la vuelta a la semana: el lunes a la 01:45 es el cuarto 105 / 15 = 7.
    expect(cuartos(ventana([7], '22:00', '02:00')).has(7)).toBe(true);
    expect(() => ventana([0], '22:00', '06:00')).toThrow('del 1, lunes, al 7');
    expect(() => ventana([1], '22:10', '06:00')).toThrow('cuartos de hora');
    expect(() => ventana([1], '22:00', '22:00')).toThrow('cero minutos');
  });

  it('la ventana de una organización tiene que caber en la de la instalación', () => {
    expect(cabe(ventana([2], '23:00', '01:00'), noches)).toBe(true);
    expect(cabe(ventana([2], '21:00', '23:00'), noches)).toBe(false);
    expect(cabe(ventana([6], '23:00', '01:00'), noches)).toBe(false);
    expect(cabe(ventana([6], '10:00', '12:00'), null)).toBe(true);
  });

  it('sabe si un momento cae dentro de una ventana', () => {
    expect(dentro(noches, MADRID, new Date('2027-01-05T22:30:00Z'))).toBe(true); // martes 23:30
    expect(dentro(noches, MADRID, new Date('2027-01-05T12:00:00Z'))).toBe(false); // martes 13:00
    expect(dentro(noches, MADRID, new Date('2027-01-09T04:00:00Z'))).toBe(true); // sábado 05:00, la noche del viernes
    expect(dentro(noches, MADRID, new Date('2027-01-09T05:30:00Z'))).toBe(false); // sábado 06:30
  });

  it('una actualización normal va con aviso, comprobada y en la ventana; una de emergencia, con su motivo', () => {
    const ahora = new Date('2027-01-01T10:00:00Z');
    const base = {
      tipo: 'evolutiva' as const,
      emergencia: false,
      motivo_emergencia: '',
      prevalidacion: 'Ensayo de migraciones bien en la instalación de pruebas',
      previsto: new Date('2027-01-05T22:30:00Z'),
      ahora,
      limite: noches,
      zona: MADRID,
    };
    expect(() => comprobarAnuncio(base)).not.toThrow();
    expect(() => comprobarAnuncio({ ...base, prevalidacion: '' })).toThrow('comprobado antes');
    // Menos de 24 horas de aviso.
    expect(() => comprobarAnuncio({ ...base, previsto: new Date('2027-01-01T22:30:00Z') })).toThrow('24 horas');
    expect(() => comprobarAnuncio({ ...base, previsto: new Date('2027-01-05T12:00:00Z') })).toThrow(
      'fuera de la ventana',
    );
    expect(() => comprobarAnuncio({ ...base, emergencia: true, motivo_emergencia: 'Fallo grave' })).toThrow(
      'seguridad o urgente',
    );
    expect(() => comprobarAnuncio({ ...base, tipo: 'seguridad', emergencia: true })).toThrow('su motivo');
    expect(() =>
      comprobarAnuncio({
        ...base,
        tipo: 'seguridad',
        emergencia: true,
        motivo_emergencia: 'Vulnerabilidad publicada',
        prevalidacion: '',
        previsto: ahora,
      }),
    ).not.toThrow();
  });
});
