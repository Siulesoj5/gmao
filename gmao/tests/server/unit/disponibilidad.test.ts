import { describe, expect, it } from 'vitest';
import { indicadores } from '../../../apps/server/src/features/indicadores/domain/kpi.ts';

describe('disponibilidad', () => {
  const con = (horasFuncionamiento: number) =>
    indicadores({
      horasFuncionamiento,
      ...{ fallos: 1, fallosConParada: 1, horasParadaFallos: 2, horasTrabajoPreventivo: 0, horasTrabajoTotal: 0 },
    }).disponibilidad;
  it('sin horas de uso apuntadas no se puede calcular: no es cero', () => {
    expect(con(0)).toBeNull();
    // A mano: 98 / (98 + 2) = 98 %.
    expect(con(98)).toBe(98);
  });
});
