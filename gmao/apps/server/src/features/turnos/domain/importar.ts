import { fail } from '../../../shared/errors.ts';
import { isoDate } from '../../../shared/http.ts';
import { leerTramos, type Tramo } from '../../calendario/domain/calendario.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';

/** Leer una hoja de turnos: una fila por persona y día. */

/** El día, escrito 2027-01-31, 31/01/2027 o 31-1-2027. */
export function leerDia(v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : '';
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  const iso = m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : t;
  if (!iso) fail(400, 'Falta el día');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) fail(400, `«${t}» no es un día: escríbelo así, 31/01/2027`);
  return isoDate(iso) ?? fail(400, 'Falta el día');
}

const LIBRA = new Set(['libra', 'libre', 'descanso', 'l', 'd', '0', 'no']);

export interface TurnoConNombre {
  nombre: string;
  semanas: Tramo[][][];
}

/**
 * Las horas de un día: «6:00-14:00», «8 a 13 y 15 a 18», «libra» o el nombre de un turno. De un turno cuentan las horas
 * que tiene ese día de la semana; si es de los que rotan, no se sabe qué semana toca y hay que escribir las horas.
 */
export function leerHoras(v: unknown, dia: string, turnos: readonly TurnoConNombre[]): Tramo[] {
  const t = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  if (!t) fail(400, 'Faltan las horas: si ese día no trabaja, escribe «libra»');
  const n = normalizar(t);
  const turno = turnos.find((x) => normalizar(x.nombre) === n);
  if (turno) {
    if (turno.semanas.length > 1) fail(400, `El turno «${turno.nombre}» rota: escribe las horas de ese día`);
    return turno.semanas[0]![(new Date(dia).getUTCDay() + 6) % 7]!;
  }
  if (LIBRA.has(n)) return [];
  const hora = String.raw`(\d{1,2})(?:[:.h](\d{2}))?\s*h?`;
  const uno = new RegExp(String.raw`^(?:de\s+)?${hora}\s*(?:-|–|a|/)\s*${hora}$`, 'i');
  const tramos = t.split(/\s*(?:\by\b|,|;|\+)\s*/i).map((x) => {
    const m = uno.exec(x.trim());
    if (!m) fail(400, `«${t}» no son unas horas ni un turno: escribe, por ejemplo, 6:00-14:00`);
    const h = (a: string, b: string | undefined) => `${(a === '24' ? '0' : a).padStart(2, '0')}:${b ?? '00'}`;
    return { de: h(m[1]!, m[2]), a: h(m[3]!, m[4]) };
  });
  return leerTramos(tramos, 'Ese día');
}
