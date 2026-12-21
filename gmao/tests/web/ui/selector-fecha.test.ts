import { describe, expect, it } from 'vitest';
import { cuadricula, fechaATexto, mesDe, moverMes, textoAFecha } from '#lib/ui/selector-fecha.ts';

describe('calendario propio', () => {
  it('diciembre de 2026 empieza en martes: la cuadrícula abre con el lunes 30 de noviembre', () => {
    const c = cuadricula(2026, 11, '2026-12-21', '2026-12-21');
    expect(c).toHaveLength(42);
    expect(c[0]).toMatchObject({ fecha: '2026-11-30', fuera: true });
    expect(c[1]).toMatchObject({ fecha: '2026-12-01', fuera: false });
    const hoy = c.find((d) => d.hoy)!;
    expect(hoy).toMatchObject({ fecha: '2026-12-21', elegido: true, findesemana: false });
    // El 26 de diciembre de 2026 es sábado.
    expect(c.find((d) => d.fecha === '2026-12-26')?.findesemana).toBe(true);
  });

  it('marca los días fuera de mínimo y máximo', () => {
    const c = cuadricula(2026, 11, '', '2026-12-21', '2026-12-10', '2026-12-20');
    expect(c.find((d) => d.fecha === '2026-12-09')?.noVale).toBe(true);
    expect(c.find((d) => d.fecha === '2026-12-15')?.noVale).toBe(false);
    expect(c.find((d) => d.fecha === '2026-12-21')?.noVale).toBe(true);
  });

  it('pasa de año al mover de mes y abre en el mes de la fecha puesta o en el de hoy', () => {
    expect(moverMes(2026, 11, 1)).toEqual([2027, 0]);
    expect(moverMes(2027, 0, -1)).toEqual([2026, 11]);
    expect(mesDe('2027-03-08', '2026-12-21')).toEqual([2027, 2]);
    expect(mesDe('', '2026-12-21')).toEqual([2026, 11]);
  });
});

describe('texto de los campos de fecha', () => {
  it('se ve como día/mes/año', () => {
    expect(fechaATexto('2026-12-05')).toBe('05/12/2026');
    expect(fechaATexto('')).toBe('');
    expect(fechaATexto(null)).toBe('');
  });
  it('se puede escribir a mano y se comprueba que el día existe', () => {
    expect(textoAFecha('5/12/2026')).toBe('2026-12-05');
    expect(textoAFecha('05-12-26')).toBe('2026-12-05');
    expect(textoAFecha('29.2.2028')).toBe('2028-02-29');
    expect(textoAFecha('29/2/2027')).toBeNull();
    expect(textoAFecha('31/04/2026')).toBeNull();
    expect(textoAFecha('mañana')).toBeNull();
    expect(textoAFecha('  ')).toBe('');
  });
});
