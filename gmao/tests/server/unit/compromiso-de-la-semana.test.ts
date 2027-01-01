import { describe, expect, it } from 'vitest';
import { avisosDeSemana, compromiso, diaDeControl } from '../../../apps/server/src/features/plan/domain/compromiso.ts';

describe('qué se puede prometer de una orden', () => {
  it('manda lo más grave', () => {
    expect(compromiso([])).toBe('firme');
    expect(compromiso(['material', 'permiso'])).toBe('condicionada');
    expect(compromiso(['material', 'horas'])).toBe('sin_datos');
    expect(compromiso(['persona', 'material', 'seguridad'])).toBe('no');
    expect(compromiso(['habilitacion'])).toBe('no');
  });

  it('se mira el día de antes, o hoy si ya es tarde', () => {
    expect(diaDeControl('2027-01-08', '2027-01-04')).toBe('2027-01-07');
    expect(diaDeControl('2027-01-04', '2027-01-04')).toBe('2027-01-04');
  });
});

describe('lo que conviene mirar', () => {
  const orden = (id: number, mas: object = {}) => ({
    ...{ id, activo_codigo: 'TOR-1', asignado_id: 1, fecha_programada: '2027-01-05', horas_estimadas: 5, limite: null },
    ...mas,
  });
  const persona = (id: number, libres: number, motivo: string | null = null) => ({
    ...{ id, nombre: `P${id}`, dias: [{ dia: '2027-01-05', libres, motivo }] },
  });
  const ver = (ordenes: ReturnType<typeof orden>[], personas = [persona(1, 8)], recuentos: never[] = []) =>
    avisosDeSemana({ ordenes, personas, recuentos }).map((a) => [a.que, a.de]);

  it('plazos, jornadas que no dan y quien no trabaja', () => {
    expect(ver([orden(1)])).toEqual([]);
    expect(ver([orden(1, { limite: '2027-01-05' })])).toEqual([]);
    expect(ver([orden(1, { limite: '2027-01-04' })])).toEqual([['plazo', '1']]);
    expect(ver([orden(1, { horas_estimadas: 3 }), orden(2)])).toEqual([]);
    expect(ver([orden(1), orden(2)])).toEqual([['sobrecarga', 'P1']]);
    expect(ver([orden(1)], [persona(1, 0, 'libra')])).toEqual([['no_trabaja', 'P1']]);
  });

  it('dos personas en la misma máquina, y los recuentos solo si hay trabajo ese día', () => {
    expect(ver([orden(1), orden(2, { asignado_id: 2 })], [persona(1, 8), persona(2, 8)])).toEqual([
      ['misma_maquina', 'TOR-1'],
    ]);
    const cuenta = (dia: string, hecho = false) => ({ dia, almacen: 'Central', hecho });
    const con = (...recuentos: ReturnType<typeof cuenta>[]) =>
      avisosDeSemana({ ordenes: [orden(1)], personas: [persona(1, 8)], recuentos }).map((a) => a.que);
    expect(con(cuenta('2027-01-05'), cuenta('2027-01-05'))).toEqual(['recuento']);
    expect(con(cuenta('2027-01-06'), cuenta('2027-01-05', true))).toEqual([]);
  });
});
