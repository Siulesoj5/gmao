import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import type { Falta } from './semana.ts';

/**
 * Qué se puede prometer de una orden al acordar la semana (ADR 0133).
 *
 * - `firme`: no falta nada de lo que el programa puede comprobar.
 * - `condicionada`: falta algo que puede llegar a tiempo. Alguien lo sigue y hay un día para mirarlo.
 * - `no`: falta algo de seguridad o que la persona tiene que saber o tener por obligación. Ni con prisa se promete.
 * - `sin_datos`: no se puede saber, porque no se ha dicho quién o cuántas horas.
 */
export type Compromiso = 'firme' | 'condicionada' | 'no' | 'sin_datos';

const DE: Record<Falta, Exclude<Compromiso, 'firme'>> = {
  persona: 'sin_datos',
  horas: 'sin_datos',
  habilitacion: 'no',
  seguridad: 'no',
  permiso: 'condicionada',
  gasto: 'condicionada',
  material: 'condicionada',
  visita: 'condicionada',
  freno: 'condicionada',
};

/** Manda lo más grave. */
export function compromiso(falta: readonly Falta[]): Compromiso {
  const clases = falta.map((f) => DE[f]);
  return (['no', 'sin_datos', 'condicionada'] as const).find((x) => clases.includes(x)) ?? 'firme';
}

/** El día para mirar si ya está lista: el de antes, o hoy si es para hoy mismo. */
export const diaDeControl = (fecha: string, hoy: string): string => {
  const antes = sumarDias(fecha, -1);
  return antes < hoy ? hoy : antes;
};

export interface Aviso {
  que: 'plazo' | 'no_trabaja' | 'sobrecarga' | 'misma_maquina' | 'recuento';
  /** La orden, la persona, la máquina o el almacén del que se habla. */
  de: string;
  dia: string;
  /** El plazo que se pasa. */
  limite: string | null;
  horas: number | null;
  libres: number | null;
}

/** Lo que se puede aceptar, pero diciendo por qué. Lo demás solo conviene saberlo. */
export const PIDE_RAZON: readonly Aviso['que'][] = ['plazo', 'no_trabaja', 'sobrecarga'];

interface Orden {
  id: number;
  activo_codigo: string;
  asignado_id: number | null;
  fecha_programada: string | null;
  horas_estimadas: number | null;
  limite: string | null;
}
interface Persona {
  id: number;
  nombre: string;
  dias: readonly { dia: string; libres: number; motivo: string | null }[];
}

/** Lo que conviene mirar antes de acordar: plazos, jornadas que no dan, máquinas con varios trabajos y recuentos. */
export function avisosDeSemana(x: {
  ordenes: readonly Orden[];
  personas: readonly Persona[];
  recuentos: readonly { dia: string; almacen: string; hecho: boolean }[];
}): Aviso[] {
  const nada = { limite: null, horas: null, libres: null };
  const r: Aviso[] = [];
  for (const o of x.ordenes)
    if (o.limite && o.fecha_programada! > o.limite)
      r.push({ ...nada, que: 'plazo', de: String(o.id), dia: o.fecha_programada!, limite: o.limite });
  for (const p of x.personas)
    for (const d of p.dias) {
      const suyas = x.ordenes.filter((o) => o.asignado_id === p.id && o.fecha_programada === d.dia);
      if (!suyas.length) continue;
      const horas = suyas.reduce((s, o) => s + (o.horas_estimadas ?? 0), 0);
      const a = { ...nada, de: p.nombre, dia: d.dia, horas, libres: d.libres };
      if (d.motivo) r.push({ ...a, que: 'no_trabaja' });
      else if (horas > d.libres + 0.001) r.push({ ...a, que: 'sobrecarga' });
    }
  // Dos personas distintas en la misma máquina el mismo día pueden estorbarse.
  const sitios = new Map<string, { de: string; dia: string; personas: Set<number | null> }>();
  for (const o of x.ordenes) {
    const k = `${o.activo_codigo}|${o.fecha_programada}`;
    const s = sitios.get(k) ?? { de: o.activo_codigo, dia: o.fecha_programada!, personas: new Set() };
    s.personas.add(o.asignado_id);
    sitios.set(k, s);
  }
  for (const s of sitios.values())
    if (s.personas.size > 1) r.push({ ...nada, que: 'misma_maquina', de: s.de, dia: s.dia });
  const conTrabajo = new Set(x.ordenes.map((o) => o.fecha_programada));
  const vistos = new Set<string>();
  for (const c of x.recuentos) {
    const k = `${c.almacen}|${c.dia}`;
    if (c.hecho || !conTrabajo.has(c.dia) || vistos.has(k)) continue;
    vistos.add(k);
    r.push({ ...nada, que: 'recuento', de: c.almacen, dia: c.dia });
  }
  return r;
}
