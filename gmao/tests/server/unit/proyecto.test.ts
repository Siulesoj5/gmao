import { describe, expect, it } from 'vitest';
import { falta, fijado, logro, prioridad } from '../../../apps/server/src/features/mejora/domain/proyecto.ts';

const nada = { responsable_id: null, partida: null, objetivo: null, causa: false, acciones: [], medidas: [] };
describe('proyectos de mejora', () => {
  it('cuánto del camino se ha hecho', () => {
    // De 20 a 10: con 15, la mitad; con 8, se ha pasado; con 22, va hacia atrás.
    expect([15, 8, 22, 20].map((v) => logro(20, 10, v))).toEqual([50, 120, -20, 0]);
    // También cuando se quiere subir: de 80 a 95, con 92, 12/15 = 80 %.
    expect(logro(80, 95, 92)).toBe(80);
    expect([logro(null, 1, 1), logro(1, null, 1), logro(1, 2, null)]).toEqual([null, null, null]);
  });
  it('por cuál empezar', () => {
    expect(prioridad({ impacto: 5, esfuerzo: 1, riesgo: 1 })).toBe(125);
    expect(prioridad({ impacto: 3, esfuerzo: 3, riesgo: 3 })).toBe(27);
    expect(prioridad({ impacto: 1, esfuerzo: 5, riesgo: 5 })).toBe(1);
  });
  it('cada fase pide lo suyo', () => {
    expect(falta('planificar', nada)).toHaveLength(4);
    expect(falta('definir', nada)).toHaveLength(2);
    expect(falta('analizar', nada)).toHaveLength(1);
    expect(falta('analizar', { ...nada, causa: true })).toEqual([]);
    expect(falta('hacer', { ...nada, acciones: [{ hecha: null }, { hecha: '2026-03-01 10:00:00' }] })).toEqual([
      'terminar 1 acción',
    ]);
  });
  it('la medida que vale es la de después de la última acción', () => {
    const acciones = [{ hecha: '2026-03-01 10:00:00' }, { hecha: '2026-03-05 10:00:00' }];
    expect(falta('comprobar', { ...nada, acciones, medidas: [{ fecha: '2026-03-04' }] })).toHaveLength(1);
    expect(falta('comprobar', { ...nada, acciones, medidas: [{ fecha: '2026-03-05' }] })).toEqual([]);
  });
  it('el objetivo se fija al acabar de planificar o de medir', () => {
    expect([fijado('pdca', 'planificar'), fijado('pdca', 'hacer')]).toEqual([false, true]);
    expect([fijado('dmaic', 'medir'), fijado('dmaic', 'analizar')]).toEqual([false, true]);
  });
});
