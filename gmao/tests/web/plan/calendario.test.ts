import { describe, expect, it } from 'vitest';
import { calendario, doblar } from '#lib/features/plan/calendario.ts';

const AHORA = new Date('2027-01-01T10:20:30.400Z');
const evento = {
  id: 'orden-7@gmao',
  dia: '2027-02-28',
  titulo: 'TOR-1: aceite, filtro',
  detalle: 'A;B\nC',
  enlace: 'https://x/7',
};

describe('el plan en el calendario', () => {
  it('cada orden ocupa su día entero y lleva siempre el mismo identificador', () => {
    expect(calendario('Mantenimiento', [evento], AHORA).split('\r\n')).toEqual([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//GMAO//Plan semanal//ES',
      'X-WR-CALNAME:Mantenimiento',
      'BEGIN:VEVENT',
      'UID:orden-7@gmao',
      'DTSTAMP:20270101T102030Z',
      'DTSTART;VALUE=DATE:20270228',
      'DTEND;VALUE=DATE:20270301',
      'SUMMARY:TOR-1: aceite\\, filtro',
      'DESCRIPTION:A\\;B\\nC',
      'URL:https://x/7',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ]);
  });
  it('dobla las líneas largas sin partir una letra, contando octetos', () => {
    const linea = `SUMMARY:${'ñ'.repeat(100)}`;
    const trozos = doblar(linea).split('\r\n');
    expect(Math.max(...trozos.map((t) => new TextEncoder().encode(t).length))).toBeLessThanOrEqual(75);
    expect(trozos.slice(1).every((t) => t.startsWith(' '))).toBe(true);
    expect(trozos.map((t, i) => (i ? t.slice(1) : t)).join('')).toBe(linea);
  });
});
