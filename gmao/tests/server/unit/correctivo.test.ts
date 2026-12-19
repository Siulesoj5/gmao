import { describe, expect, it } from 'vitest';
import {
  esRepetitiva,
  horasEntre,
  media,
  tiempoEntreFallos,
} from '../../../apps/server/src/features/correctivo/domain/historial.ts';
import { modalidadPara } from '../../../apps/server/src/features/ordenes/domain/cierre.ts';
import { diasEntre, estadisticasPedidos } from '../../../apps/server/src/features/proveedores/domain/estadisticas.ts';

describe('historial de averías', () => {
  it('tiempo entre fallos: horas de uso desde la avería anterior de la máquina', () => {
    expect(tiempoEntreFallos(1530.5, 1210)).toBe(320.5);
    expect(tiempoEntreFallos(1530.5, null)).toBeNull();
    expect(tiempoEntreFallos(null, 1210)).toBeNull();
  });

  it('repetitiva: el mismo elemento vuelve a fallar en 90 días o menos', () => {
    expect(esRepetitiva(7, '2026-04-01 10:00:00', '2026-01-01 09:00:00')).toBe(true); // 90 días
    expect(esRepetitiva(7, '2026-04-02 10:00:00', '2026-01-01 09:00:00')).toBe(false); // 91 días
    expect(esRepetitiva(null, '2026-01-02 10:00:00', '2026-01-01 09:00:00')).toBe(false);
    expect(esRepetitiva(7, '2026-01-02 10:00:00', null)).toBe(false);
  });

  it('horas entre dos sellos y medias sin contar los vacíos', () => {
    expect(horasEntre('2026-01-01 08:00:00', '2026-01-02 10:30:00')).toBe(26.5);
    expect(media([2, null, 4, 9])).toBe(5);
    expect(media([null])).toBeNull();
  });
});

describe('modalidades de la UNE-EN 13306:2018', () => {
  it('una avería urgente o de prioridad alta es correctivo inmediato; el resto, diferido', () => {
    expect(modalidadPara('correctiva', undefined, 1)).toBe('inmediato');
    expect(modalidadPara('correctiva', undefined, 2)).toBe('inmediato');
    expect(modalidadPara('correctiva', undefined, 3)).toBe('diferido');
    expect(modalidadPara('correctiva', 'diferido', 1)).toBe('diferido');
  });

  it('el predictivo es una modalidad del preventivo, no del correctivo', () => {
    expect(modalidadPara('preventiva', undefined, 3)).toBe('sistematico');
    expect(modalidadPara('preventiva', 'predictivo', 3)).toBe('predictivo');
    expect(() => modalidadPara('correctiva', 'predictivo', 3)).toThrow('Modalidad');
    expect(modalidadPara('mejora', undefined, 3)).toBe('');
  });
});

describe('estadísticas de pedidos de un proveedor', () => {
  const p = (o: Partial<Parameters<typeof estadisticasPedidos>[0][number]>) => ({
    estado: 'recibido',
    fecha_pedido: '2026-03-01',
    fecha_prevista: '2026-03-08',
    fecha_recepcion: '2026-03-06',
    importe: 100,
    incidencia: '',
    ...o,
  });

  it('días entre fechas sin que cuente el cambio de hora (29-03-2026)', () => {
    expect(diasEntre('2026-03-28', '2026-03-30')).toBe(2);
  });

  it('plazo medio, entregas a tiempo e incidencias', () => {
    const e = estadisticasPedidos([
      p({}), // 5 días, a tiempo
      p({ fecha_recepcion: '2026-03-11', incidencia: 'Una caja rota' }), // 10 días, tarde
      p({ fecha_recepcion: '2026-03-08', importe: 50.5 }), // 7 días, justo a tiempo
      p({ estado: 'pedido', fecha_recepcion: null, importe: 20 }),
      p({ estado: 'borrador', importe: 999 }),
      p({ estado: 'cancelado', importe: 999 }),
    ]);
    expect(e).toEqual({
      pedidos: 4,
      importe: 270.5, // 100 + 100 + 50,5 + 20
      recibidos: 3,
      plazo_medio_dias: 7.3, // (5 + 10 + 7) / 3 = 7,33
      a_tiempo_pct: 66.7, // 2 de 3
      incidencias_pct: 33.3, // 1 de 3
    });
  });

  it('sin pedidos recibidos no hay medias', () => {
    expect(estadisticasPedidos([])).toMatchObject({ pedidos: 0, plazo_medio_dias: null, a_tiempo_pct: null });
  });
});
