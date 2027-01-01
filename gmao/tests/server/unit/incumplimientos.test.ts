import { describe, expect, it } from 'vitest';
import {
  faltasDePedido,
  faltasDeRecepcion,
  faltasDeTiempo,
} from '../../../apps/server/src/features/proveedores/domain/incumplimientos.ts';

const AHORA = '2027-01-10 12:00:00';
const base = { avisado: '2027-01-08 08:00:00', espera_horas: 0, horas_llegada: 4, horas_solucion: 24 };

describe('lo que no ha cumplido un proveedor', () => {
  it('los plazos, sin lo que ha esperado por culpa nuestra', () => {
    // Llega a las 6 h de las 4 pactadas. Resuelve a las 30 h, pero 8 las esperó: cuentan 22 de 24.
    const t = { ...base, llega: '2027-01-08 14:00:00', resuelve: '2027-01-09 14:00:00', espera_horas: 8 };
    expect(faltasDeTiempo(t, AHORA)).toEqual([
      { clase: 'plazo', que: 'Tardó en llegar 6 h', acordado: 'Llegar en 4 h', fecha: '2027-01-08' },
    ]);
  });
  it('lo que sigue abierto cuenta hasta ahora, y sin nada pactado no hay falta', () => {
    const t = { ...base, llega: '2027-01-08 09:00:00', resuelve: null };
    expect(faltasDeTiempo(t, AHORA).map((x) => x.que)).toEqual(['Sigue sin resolverlo y han pasado 52 h']);
    expect(faltasDeTiempo({ ...t, horas_llegada: null, horas_solucion: null }, AHORA)).toEqual([]);
  });
  it('un trabajo rechazado o a medias es un defecto', () => {
    const r = { resultado: 'rechazado' as const, falta: 'Vibra', criterios: 'Menos de 2,8 mm/s', creado: AHORA };
    expect(faltasDeRecepcion(r)).toMatchObject([{ clase: 'defecto', que: 'Trabajo rechazado: Vibra' }]);
    expect(faltasDeRecepcion({ ...r, resultado: 'todo' })).toEqual([]);
  });
  it('un pedido puede llegar tarde y además mal', () => {
    const p = {
      fecha_pedido: '2026-12-01',
      fecha_prevista: '2026-12-10',
      fecha_recepcion: '2026-12-15',
      incidencia: '',
    };
    expect(faltasDePedido({ ...p, incidencia: 'Dos rotos' }, '2027-01-10').map((x) => x.clase)).toEqual([
      'plazo',
      'defecto',
    ]);
    expect(faltasDePedido({ ...p, fecha_recepcion: '2026-12-10' }, '2027-01-10')).toEqual([]);
    expect(faltasDePedido({ ...p, fecha_recepcion: null }, '2026-12-10')).toEqual([]);
    expect(faltasDePedido({ ...p, fecha_recepcion: null }, '2026-12-11')[0]!.que).toBe('El material no ha llegado');
  });
});
