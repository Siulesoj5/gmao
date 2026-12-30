import { describe, expect, it } from 'vitest';
import {
  conflictos,
  faltaParaCerrar,
  faltaParaInforme,
  type Punto,
} from '../../../apps/server/src/features/calidad/domain/auditoria.ts';

const punto = (p: Partial<Punto>): Punto => ({
  ...{ resultado: null, evidencia: '', no_conformidad_id: null, no_conformidad_estado: null },
  ...{ accion_id: null, accion_estado: null, accion_eficacia: null, ...p },
});

describe('quién puede auditar (ISO 9001:2015, 9.2.2)', () => {
  const ana = { id: 1, nombre: 'Ana', formacion: null };
  const luis = { id: 2, nombre: 'Luis', formacion: { caduca: '2027-03-01' } };
  it('avisa de quien lleva lo que se audita', () => {
    expect(conflictos({ auditores: [ana, luis], responsable_id: 1, habilitacion: null, fecha: '2027-01-10' })).toEqual([
      'Ana lleva lo que se audita',
    ]);
  });
  it('avisa de la formación que falta o que estará caducada ese día', () => {
    const x = { auditores: [ana, luis], responsable_id: null, habilitacion: 'Auditor interno' };
    expect(conflictos({ ...x, fecha: '2027-03-01' })).toHaveLength(1);
    expect(conflictos({ ...x, fecha: '2027-03-02' })[1]).toContain('caducado');
  });
});

describe('qué falta', () => {
  it('para el informe: contestar todo, con lo que se vio y las no conformidades abiertas', () => {
    expect(faltaParaInforme([])).toEqual(['apuntar al menos un punto revisado']);
    expect(
      faltaParaInforme([
        punto({}),
        punto({}),
        punto({ resultado: 'conforme' }),
        punto({ resultado: 'no_aplica' }),
        punto({ resultado: 'no_conformidad', evidencia: 'Tres latas caducadas' }),
      ]),
    ).toEqual([
      'contestar 2 puntos de la lista',
      'apuntar qué se vio en 1 punto',
      'abrir la no conformidad de 1 punto',
    ]);
  });
  it('para cerrar: no conformidades cerradas y acciones hechas y valoradas', () => {
    const accion = (accion_estado: string, accion_eficacia = '') =>
      punto({ resultado: 'mejora', evidencia: 'x', accion_id: 1, accion_estado, accion_eficacia });
    const nc = (no_conformidad_estado: string) =>
      punto({ resultado: 'no_conformidad', evidencia: 'x', no_conformidad_id: 1, no_conformidad_estado });
    expect(faltaParaCerrar([nc('abierta'), nc('abierta'), accion('hecha')])).toEqual([
      'cerrar 2 no conformidades',
      'terminar 1 acción y decir si ha funcionado',
    ]);
    expect(faltaParaCerrar([nc('cerrada'), accion('hecha', 'eficaz'), accion('descartada')])).toEqual([]);
  });
});
