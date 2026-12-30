import { describe, expect, it } from 'vitest';
import { avisosDe, detalle, type Entrega, pendientesDe, type Persona } from '#lib/features/entregas/vista.ts';

const e = {
  quedan: 1,
  vuelve: null,
  cambiar: null,
  respuesta: 'recibido',
  respondido: '2027-03-01 10:00:00',
} as Entrega;
const p = { sigue: true, tiene: 1, no_vueltas: 0, por_cambiar: 0, no_conformes: 0, faltan: [] as string[] };
const persona = (x: object) => ({ ...p, sin_responder: 0, sin_comprobar: 0, ...x }) as Persona;

describe('lo que tiene cada persona, en pantalla', () => {
  it('avisa en rojo desde el día siguiente al que tenía que volver, y no si ya no lo tiene', () => {
    const tono = (x: object) => avisosDe({ ...e, vuelve: '2027-03-10', ...x }, '2027-03-10')[0]!;
    expect(tono({})).toEqual({ texto: 'Vuelve el 10/03/2027', tono: '' });
    expect(tono({ vuelve: '2027-03-09' }).tono).toBe('alerta');
    expect(tono({ quedan: 0, vuelve: '2027-03-09' }).tono).toBe('bien');
  });

  it('dice la cantidad solo cuando hace falta', () => {
    const x = { codigo: 'C-1', cantidad: 1, unidad: 'ud', talla: '42', lote: null };
    expect(detalle(x)).toBe('C-1 · talla 42');
    expect(detalle({ ...x, cantidad: 2, talla: '', lote: 'S-1' })).toBe('C-1 · 2 ud · S-1');
  });

  it('cuenta lo pendiente de cada persona', () => {
    expect(pendientesDe(persona({}))).toEqual([]);
    expect(pendientesDe(persona({ sigue: false, faltan: ['Casco'], sin_responder: 2 })).map((c) => c.texto)).toEqual([
      'Ya no está: tiene que devolverlo',
      'Le falta: Casco',
      '2 sin decir si los ha recibido',
    ]);
  });
});
