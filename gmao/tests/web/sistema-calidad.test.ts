import { expect, it } from 'vitest';
import {
  alcanceDeHoy,
  estadoObjetivo,
  estadoRequisito,
  type Proceso,
  recibeDe,
  type Sistema,
  tonoDe,
} from '#lib/features/sistema-calidad/vista.ts';

it('vale el último alcance que ya ha empezado', () => {
  const a = (id: number, desde: string) => ({ id, desde }) as Sistema['alcances'][number];
  const alcances = [a(3, '2027-01-01'), a(2, '2026-06-01'), a(1, '2026-01-01')];
  expect(alcanceDeHoy({ alcances, hoy: '2026-12-30' })?.id).toBe(2);
  expect(alcanceDeHoy({ alcances: [], hoy: '2026-12-30' })).toBeNull();
});

it('un proceso recibe lo que otros le dan', () => {
  const p = (id: number, da_a: Proceso['da_a']) => ({ id, da_a }) as Proceso;
  const ps = [p(1, [{ proceso_id: 2, que: 'Piezas' }]), p(2, []), p(3, [{ proceso_id: 1, que: 'Avisos' }])];
  expect(recibeDe(2, ps).map((r) => [r.de.id, r.que])).toEqual([[1, 'Piezas']]);
});

it('cómo está un requisito', () => {
  const x = { aplica: true, desde: null, hasta: null, revisar: null };
  const estado = (b: object) => estadoRequisito({ ...x, ...b }, '2026-12-30').nombre;
  expect([
    ...[estado({}), estado({ aplica: false, revisar: '2020-01-01' }), estado({ hasta: '2026-12-29' })],
    ...[estado({ hasta: '2026-12-30' }), estado({ desde: '2027-01-01' }), estado({ revisar: '2026-12-29' })],
  ]).toEqual(['En vigor', 'No aplica', 'Ya no vale', 'En vigor', 'Todavía no', 'Toca repasarlo']);
});

it('un riesgo alto es malo y una oportunidad alta, buena', () => {
  expect([tonoDe({ tipo: 'riesgo', nivel: 'alto' }), tonoDe({ tipo: 'oportunidad', nivel: 'alto' })]).toEqual([
    ...['alerta', 'bien'],
  ]);
});

it('no haber llegado todavía no es haber fallado', () => {
  const nombre = (estado: 'abierto' | 'cumplido' | 'no_cumplido' | 'retirado', llega: boolean | null, plazo: string) =>
    estadoObjetivo({ estado, llega, plazo }, '2026-12-30').nombre;
  expect([
    ...[nombre('abierto', true, '2027-06-01'), nombre('abierto', false, '2026-12-30')],
    ...[nombre('abierto', false, '2026-12-29'), nombre('abierto', null, '2026-12-29')],
    ...[nombre('cumplido', true, '2026-01-01'), nombre('no_cumplido', false, '2026-01-01')],
  ]).toEqual([
    ...['Se está cumpliendo', 'Todavía no', 'Se acabó el plazo', 'Sin datos', 'Conseguido', 'No se consiguió'],
  ]);
});
