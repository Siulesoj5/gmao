import { describe, expect, it } from 'vitest';
import {
  cuentasMes,
  fraseResumen,
  limitesMes,
  mesAnterior,
  valorar,
  variacion,
  type OrdenMes,
} from '#lib/features/informe/mes.ts';

const o = (tipo: OrdenMes['tipo'], creada: string, fin: string | null, estado = fin ? 'terminada' : 'asignada') => ({
  tipo,
  estado,
  creada: `${creada} 08:00:00`,
  fin: fin ? `${fin} 12:00:00` : null,
});

describe('informe mensual', () => {
  it('límites del mes, con febrero bisiesto y diciembre', () => {
    expect(limitesMes('2024-02')).toEqual({ desde: '2024-02-01', hasta: '2024-02-29' });
    expect(limitesMes('2026-02')).toEqual({ desde: '2026-02-01', hasta: '2026-02-28' });
    expect(limitesMes('2026-12')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(mesAnterior('2026-01')).toBe('2025-12');
    expect(mesAnterior('2026-11')).toBe('2026-10');
  });

  it('cuenta abiertas, terminadas y pendientes de noviembre (comprobado a mano)', () => {
    const ordenes = [
      o('correctiva', '2026-10-20', '2026-11-03'), // de octubre, terminada en noviembre
      o('correctiva', '2026-11-05', '2026-11-06'), // abierta y terminada en noviembre
      o('correctiva', '2026-11-28', null), // abierta en noviembre, sigue pendiente
      o('preventiva', '2026-11-01', '2026-11-10'), // preventiva hecha
      o('preventiva', '2026-11-15', '2026-12-02'), // preventiva de noviembre hecha en diciembre: pendiente a fin de mes
      o('mejora', '2026-09-01', null), // de antes, sigue pendiente
      o('correctiva', '2026-11-10', null, 'cancelada'), // cancelada: no cuenta
      o('correctiva', '2026-12-01', null), // de diciembre: no cuenta
      o('correctiva', '2026-10-01', '2026-10-15'), // terminada antes: no cuenta
    ];
    const c = cuentasMes(ordenes, '2026-11');
    expect(c.recibidas).toEqual({ correctiva: 2, preventiva: 2, mejora: 0, total: 4 });
    expect(c.terminadas).toEqual({ correctiva: 2, preventiva: 1, mejora: 0, total: 3 });
    // Pendientes el 30/11: la correctiva del 28, la preventiva del 15 y la mejora de septiembre.
    expect(c.pendientes).toEqual({ correctiva: 1, preventiva: 1, mejora: 1, total: 3 });
    // 1 de las 2 preventivas de noviembre se hizo en noviembre: 50 %.
    expect(c.cumplimientoPreventivo).toBe(50);
  });

  it('sin preventivas en el mes no hay cumplimiento', () => {
    expect(cuentasMes([o('correctiva', '2026-11-05', null)], '2026-11').cumplimientoPreventivo).toBeNull();
  });

  it('variación con signo y en español', () => {
    expect(variacion(12.5, 10)).toBe('+2,5');
    expect(variacion(8, 10, 0)).toBe('−2');
    expect(variacion(3, 3)).toBe('=');
    expect(variacion(null, 3)).toBe('—');
  });
});

describe('valoración y resumen del informe', () => {
  it('con objetivo dice si se cumple; sin él, si mejora', () => {
    expect(valorar(97.9, 97.6, 97, true)).toEqual({ texto: 'cumple', bien: true });
    expect(valorar(58, 55, 65, true)).toEqual({ texto: 'no cumple', bien: false });
    expect(valorar(3.4, 3.7, 4, false)).toEqual({ texto: 'cumple', bien: true });
    expect(valorar(186, 174, null, true)).toEqual({ texto: 'mejora', bien: true });
    expect(valorar(9, 7, null, false)).toEqual({ texto: 'empeora', bien: false });
    expect(valorar(5, 5, null, false)).toEqual({ texto: 'igual', bien: null });
    expect(valorar(null, 5, 4, false)).toBeNull();
  });

  it('el resumen junta las frases con comas y una «y» al final', () => {
    expect(
      fraseResumen(
        { disponibilidad: 97.9, mttr: 3.4, porcentaje_preventivo: 58, fallos: 5 },
        { mttr: 3.7, fallos: 5 },
        { disponibilidad: 97, preventivo: 65 },
      ),
    ).toBe(
      'La disponibilidad está en el objetivo o por encima, el tiempo medio de reparación baja frente al mes anterior y el preventivo sigue por debajo del 65 %.',
    );
    expect(
      fraseResumen(
        { disponibilidad: null, mttr: null, porcentaje_preventivo: null, fallos: 0 },
        { mttr: null, fallos: 0 },
        { disponibilidad: 97, preventivo: 65 },
      ),
    ).toBe('No hay datos suficientes este mes para sacar conclusiones.');
  });
});
