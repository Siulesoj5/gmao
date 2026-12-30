import { describe, expect, it } from 'vitest';
import {
  comprobarCategoria,
  comprobarConservacion,
  motivoBloqueo,
} from '../../../apps/server/src/features/organizaciones/domain/retencion.ts';

/** Retención y bloqueos: reglas sin base de datos. */
describe('retención', () => {
  it('el cierre conserva al menos lo que pide la política más larga', () => {
    const politicas = [
      { categoria: 'auditoria', dias: 365 },
      { categoria: 'ordenes', dias: 1825 },
    ];
    expect(() => comprobarConservacion(1824, politicas)).toThrow(/Órdenes de trabajo.*1825 días/);
    expect(() => comprobarConservacion(1825, politicas)).not.toThrow();
    expect(() => comprobarConservacion(0, [])).not.toThrow();
  });

  it('solo las categorías conocidas', () => {
    expect(comprobarCategoria('personas')).toBe('personas');
    expect(() => comprobarCategoria('toString')).toThrow();
    expect(() => comprobarCategoria(undefined)).toThrow();
  });
});

describe('bloqueos', () => {
  const b = (id: number, organizacion_id: number, expediente = '') => ({
    id,
    organizacion_id,
    categoria: null,
    motivo: `Motivo ${id}`,
    expediente,
  });

  it('alcanzan a la organización si son suyos o de una de arriba', () => {
    // Planta 3 cuelga de la empresa 2, que cuelga del grupo 1.
    expect(motivoBloqueo([b(1, 1, 'INV-7')], [3, 2, 1])).toBe('Motivo 1 (expediente INV-7)');
    expect(motivoBloqueo([b(1, 4)], [3, 2, 1])).toBeNull();
    expect(motivoBloqueo([b(1, 3), b(2, 2)], [3, 2, 1])).toBe('Motivo 1; Motivo 2');
    expect(motivoBloqueo([], [3])).toBeNull();
  });
});
