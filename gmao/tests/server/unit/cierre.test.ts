import { describe, expect, it } from 'vitest';
import {
  comprobarInicio,
  conservarHasta,
  faltaParaEliminar,
  type FilaCierre,
  pasosCierre,
} from '../../../apps/server/src/features/organizaciones/domain/cierre.ts';

/** Cierre de una organización: el plazo de conservación, cuándo se puede empezar y qué falta para eliminarla. */
const empezado: FilaCierre = {
  iniciado: '2026-12-30 09:00:00',
  motivo: 'Cierre de la planta',
  conservar_hasta: '2027-12-30',
  accesos_revocados: null,
  integraciones_paradas: null,
  exportacion_autorizada: null,
  exportado: null,
};

describe('plazo de conservación', () => {
  it('suma días de calendario, con los bisiestos (comprobado a mano)', () => {
    expect(conservarHasta('2026-12-30', 365)).toBe('2027-12-30'); // 2027 no es bisiesto
    expect(conservarHasta('2028-02-28', 1)).toBe('2028-02-29'); // 2028 sí
    expect(conservarHasta('2027-02-28', 1)).toBe('2027-03-01');
    expect(conservarHasta('2026-12-30', 0)).toBe('2026-12-30');
  });
});

describe('empezar el cierre', () => {
  it('no se empieza en alta (se elimina sin más) ni si alguna de debajo sigue en uso', () => {
    expect(() => comprobarInicio('activa', [])).not.toThrow();
    expect(() => comprobarInicio('baja', [])).not.toThrow();
    expect(() => comprobarInicio('alta', [])).toThrow(/no se puede cerrar/);
    expect(() => comprobarInicio('activa', ['Planta Este', 'Planta Oeste'])).toThrow(/Planta Este, Planta Oeste/);
  });
});

describe('pasos del cierre y lo que falta para eliminar', () => {
  it('sin empezar falta todo; recién empezado faltan los cuatro obligatorios, la exportación no frena', () => {
    expect(faltaParaEliminar(null)).toEqual(['empezar el cierre']);
    const pasos = pasosCierre('baja', empezado, { accesos: 3, integraciones: 1 }, '2026-12-30');
    expect(pasos.map((p) => [p.clave, p.obligatorio, p.hecho])).toEqual([
      ['accesos', true, false],
      ['integraciones', true, false],
      ['exportacion', false, false],
      ['archivo', true, false],
      ['conservacion', true, false],
    ]);
    expect(pasos[0]!.detalle).toBe('Quedan 3 accesos abiertos');
    expect(pasos[1]!.detalle).toBe('Queda 1 cuenta técnica o llave activa');
    expect(pasosCierre('baja', empezado, { accesos: 0, integraciones: 0 }, '2026-12-30')[0]!.detalle).toMatch(
      /falta confirmarlo/,
    );
    expect(faltaParaEliminar(pasos)).toEqual([
      'revocar los accesos',
      'parar las integraciones',
      'archivarla',
      'que pase el plazo de conservación (hasta el 30/12/2027)',
    ]);
  });

  it('revocado sin que quede nada abierto, archivada y con el plazo cumplido ese mismo día, se puede eliminar', () => {
    const hecho = { ...empezado, accesos_revocados: '2026-12-30', integraciones_paradas: '2026-12-30' };
    expect(faltaParaEliminar(pasosCierre('archivada', hecho, { accesos: 0, integraciones: 0 }, '2027-12-30'))).toEqual(
      [],
    );
    // Un día antes del plazo, aún no.
    expect(
      faltaParaEliminar(pasosCierre('archivada', hecho, { accesos: 0, integraciones: 0 }, '2027-12-29')),
    ).toHaveLength(1);
    // Si después de revocar alguien vuelve a tener acceso, el paso deja de estar hecho.
    expect(pasosCierre('archivada', hecho, { accesos: 1, integraciones: 0 }, '2027-12-30')[0]!.hecho).toBe(false);
  });
});
