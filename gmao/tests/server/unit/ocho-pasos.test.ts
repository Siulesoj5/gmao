import { describe, expect, it } from 'vitest';
import {
  faltaParaCerrar,
  ochoPasos,
  type ParaCerrar,
  type ParaOchoPasos,
} from '../../../apps/server/src/features/calidad/domain/cierre.ts';

const hecho: ParaOchoPasos = {
  ...{ equipo: [{ lidera: true }, { lidera: false }], evidencia: 'Medido con micrómetro', contencion: 'Apartadas' },
  ...{
    analisis_id: 1,
    analisis_abierto: false,
    causa: 'Punta gastada',
    prevencion: 'Cambiarla cada 200',
    lecciones: 'x',
  },
  acciones: [{ estado: 'hecha', eficacia: 'eficaz', criterio: '30 días sin fallos', responsable_id: 3 }],
};
const sin = (b: Partial<ParaOchoPasos>) => ochoPasos({ ...hecho, ...b }).flatMap((f, i) => (f === null ? [] : [i + 1]));

describe('los ocho pasos', () => {
  it('cada dato que falta deja sin hacer su paso y no otro', () => {
    expect(sin({})).toEqual([]);
    expect(sin({ equipo: [{ lidera: true }] })).toEqual([1]);
    expect(sin({ equipo: [{ lidera: false }, { lidera: false }] })).toEqual([1]);
    expect(sin({ evidencia: '' })).toEqual([2]);
    expect(sin({ contencion: '' })).toEqual([3]);
    for (const b of [{ analisis_id: null }, { analisis_abierto: true }, { causa: '' }]) expect(sin(b)).toEqual([4]);
    expect(sin({ acciones: [{ ...hecho.acciones[0]!, criterio: '' }] })).toEqual([5]);
    expect(sin({ acciones: [{ ...hecho.acciones[0]!, eficacia: 'no_eficaz' }] })).toEqual([6]);
    expect(sin({ acciones: [] })).toEqual([5, 6]);
    expect(sin({ prevencion: '' })).toEqual([7]);
    expect(sin({ lecciones: '' })).toEqual([8]);
  });

  it('para cerrar no se dice dos veces lo mismo', () => {
    const acciones = [{ ...hecho.acciones[0]!, estado: 'pendiente' as const, eficacia: '' }];
    const x: ParaCerrar = {
      ...{ gravedad: 'mayor', contencion: '', disposicion: 'desecho', necesita_accion: 0, analisis_abierto: true },
      ...{ sin_autorizar: false, sin_mirar: 0, sin_contestar: 0, sin_resolver: 0, acciones },
      pasos: ochoPasos({ ...hecho, contencion: '', analisis_abierto: true, acciones }),
    };
    expect(faltaParaCerrar(x)).toEqual([
      'apuntar qué se hizo nada más verlo',
      'terminar 1 acción',
      'cerrar el análisis de la causa',
    ]);
  });
});
