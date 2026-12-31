import { describe, expect, it } from 'vitest';
import { medir, type OrdenPlan, proponer, sinHueco } from '../../../apps/server/src/features/plan/domain/propuesta.ts';

const L = '2027-01-04';
const M = '2027-01-05';
const orden = (id: number, mas: Partial<OrdenPlan> = {}): OrdenPlan => ({
  ...{ id, activo_id: 1, prioridad: 3, estado: 'pendiente', especialidad: '', asignado_id: null },
  ...{ fecha_programada: null, horas_estimadas: 4, limite: null, parada: null, falta: [], ...mas },
});
const persona = (id: number, especialidad = 'mecanica', horas = [8, 8]) => ({
  ...{ id, especialidad, dias: [L, M].map((dia, i) => ({ dia, libres: horas[i]! })) },
});
const op = { hoy: L, reserva: 0, mover: false, noPuede: () => false };

describe('hueco para urgencias', () => {
  it('valor a mano: con el 25 % de una jornada de 8 h se llenan 6', () => {
    expect(sinHueco(8, 25)).toBe(6);
  });
});

describe('medir un plan', () => {
  it('a mano: 10 h en una jornada de 8 son 2 de más; 7 de 8 con el 25 % se comen el hueco', () => {
    const en = { asignado_id: 1, fecha_programada: L };
    const r = medir(
      [
        orden(1, { ...en, horas_estimadas: 6 }),
        orden(2, { ...en, limite: '2027-01-03' }),
        orden(3, { asignado_id: 1, fecha_programada: M, horas_estimadas: 7 }),
        orden(4, { prioridad: 1, limite: M }),
      ],
      [persona(1)],
      { desde: L, hasta: M, reserva: 25 },
    );
    expect(r).toEqual({
      ...{ puestas: 3, horas: 17, sin_poner: 1, urgentes_sin_poner: 1, tarde: 2 },
      ...{ jornadas_llenas: 1, horas_de_mas: 2, sin_hueco: 1 },
    });
  });
});

describe('proponer un reparto', () => {
  it('llena por orden de urgencia, respeta el hueco y lo urgente sí lo ocupa', () => {
    const r = proponer([orden(1, { prioridad: 1, horas_estimadas: 8 }), orden(2), orden(3), orden(4)], [persona(1)], {
      ...op,
      reserva: 25,
    });
    // El lunes entero para la urgente; el martes solo caben 6 h de 8, así que entra una de 4.
    expect(r.cambios).toEqual([
      { id: 1, fecha: L, persona: 1 },
      { id: 2, fecha: M, persona: 1 },
    ]);
    expect(r.sin_sitio).toEqual([
      { id: 3, motivo: 'sitio' },
      { id: 4, motivo: 'sitio' },
    ]);
  });

  it('elige por especialidad y habilitación, y dice por qué no pone las demás', () => {
    const r = proponer(
      [
        orden(1, { especialidad: 'electrica' }),
        orden(2, { especialidad: 'mecanica', activo_id: 9 }),
        orden(3, { horas_estimadas: null, falta: ['horas'] }),
        orden(4, { falta: ['material'] }),
        orden(5, { horas_estimadas: 20 }),
      ],
      [persona(1), persona(2, 'electrica')],
      { ...op, noPuede: (p, activo) => p === 1 && activo === 9 },
    );
    expect(r.cambios).toEqual([{ id: 1, fecha: L, persona: 2 }]);
    expect(r.sin_sitio.map((x) => x.motivo)).toEqual(['nadie', 'horas', 'material', 'larga']);
  });

  it('para meter lo urgente mueve lo demás, menos lo empezado y lo de una parada', () => {
    const lunes = { asignado_id: 1, fecha_programada: L };
    const ordenes = [
      orden(1, { prioridad: 1 }),
      orden(2, { ...lunes, estado: 'en_curso', horas_estimadas: 2 }),
      orden(3, { ...lunes, estado: 'asignada', parada: 'Agosto', horas_estimadas: 2 }),
      orden(4, { ...lunes, estado: 'asignada' }),
    ];
    // Sin mover, el lunes está lleno y la urgente va al martes.
    expect(proponer(ordenes, [persona(1)], op).cambios).toEqual([{ id: 1, fecha: M, persona: 1 }]);
    expect(proponer(ordenes, [persona(1)], { ...op, mover: true }).cambios).toEqual([
      { id: 1, fecha: L, persona: 1 },
      { id: 4, fecha: M, persona: 1 },
    ]);
    // Lo que ya no cabe se queda sin día, pero sigue siendo de quien era.
    expect(proponer(ordenes, [persona(1, 'mecanica', [8, 0])], { ...op, mover: true })).toEqual({
      cambios: [
        { id: 1, fecha: L, persona: 1 },
        { id: 4, fecha: null, persona: 1 },
      ],
      sin_sitio: [{ id: 4, motivo: 'sitio' }],
    });
  });
});
