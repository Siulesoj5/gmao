import { describe, expect, it } from 'vitest';
import { diaDeCelda, leerMedidas } from '../../../apps/server/src/features/preventivo/domain/medidas-de-hoja.ts';

const PUNTOS = [
  { id: 1, maquina: 'TOR-01', nombre: 'Vibración del husillo' },
  { id: 2, maquina: 'TOR-01', nombre: 'Temperatura' },
];
const leer = (...filas: Record<string, unknown>[]) => leerMedidas(filas, PUNTOS, '2027-01-31');

describe('medidas de una hoja', () => {
  it('entiende el día con o sin hora, y no inventa días', () => {
    expect(diaDeCelda('31/01/2027 08:30')).toBe('2027-01-31');
    expect(diaDeCelda('2027-01-31T08:30:00Z')).toBe('2027-01-31');
    expect(diaDeCelda('5/2/2027')).toBe('2027-02-05');
    expect(diaDeCelda('31/02/2027')).toBeNull();
    expect(diaDeCelda('ayer')).toBeNull();
  });

  it('busca el punto sin mirar tildes ni mayúsculas y dice qué fila está mal', () => {
    const r = leer(
      { maquina: 'tor-01', punto: 'vibracion del husillo', fecha: '30/01/2027', valor: '3,5', identificador: 77 },
      { maquina: 'TOR-01', punto: 'Temperatura' },
      { maquina: 'TOR-01', punto: 'Ruido', fecha: '30/01/2027', valor: 1 },
      { maquina: 'TOR-01', punto: 'Temperatura', fecha: '01/02/2027', valor: 1 },
      { maquina: 'TOR-01', punto: 'Temperatura', fecha: '30/01/2027', valor: 'alta' },
    );
    expect(r.buenas).toEqual([
      { fila: 2, punto_id: 1, fecha: '2027-01-30', valor: 3.5, origen_id: '77', comentario: '' },
    ]);
    expect(r.vacias).toBe(1);
    expect(r.errores.map((e) => e.fila)).toEqual([4, 5, 6]);
  });
});
