import { numero } from '#lib/ui/formato.ts';

/** Lo que pasa al mover una orden de día o de persona, para decirlo antes de moverla. */

interface OrdenMovida {
  id: number;
  asignado_id: number | null;
  fecha_programada: string | null;
  horas_estimadas: number | null;
  limite: string | null;
  parada: string | null;
  material_llega?: string | null;
}
interface Persona {
  id: number;
  nombre: string;
  dias: { dia: string; libres: number; motivo: string | null }[];
}

export const FALTA = {
  persona: 'sin persona',
  horas: 'sin horas previstas',
  permiso: 'sin autorizar el permiso',
  gasto: 'sin aprobar el gasto',
  material: 'sin material',
  freno: 'algo la frena',
} as const;

/** Lo que le falta a una orden, en palabras. Del material dice cuándo llega, si se sabe. */
export const faltaEnPalabras = (falta: readonly (keyof typeof FALTA)[], llega: string | null): string =>
  falta.map((f) => (f === 'material' && llega ? `el material llega el ${dma(llega)}` : FALTA[f])).join(', ');

/** Por qué una orden no ha entrado en el reparto propuesto. */
export const SIN_SITIO = {
  horas: 'Pon cuántas horas lleva',
  material: 'Falta material',
  freno: 'Algo la frena',
  gasto: 'Falta aprobar el gasto',
  nadie: 'Nadie de su especialidad puede trabajar en esa máquina',
  larga: 'No cabe entera en una jornada',
  sitio: 'No queda sitio esta semana',
} as const;

export const QUE_FRENA = {
  material: 'Falta material',
  gente: 'Falta gente',
  maquina: 'No paran la máquina',
  externo: 'El servicio externo no viene',
  documentos: 'Faltan documentos',
  seguridad: 'No es seguro todavía',
  otro: 'Otra cosa',
} as const;

const dma = (f: string) => f.split('-').reverse().join('/');

/** El lunes de la semana de un día (`YYYY-MM-DD`). */
export function lunesDe(dia: string): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** ¿Toca una semana acordada? Entonces hay que decir por qué se cambia. */
export const pideMotivo = (acordadas: readonly string[], de: string | null, a: string | null): boolean =>
  [de, a].some((f) => f !== null && acordadas.includes(lunesDe(f)));

export function consecuencias(
  o: OrdenMovida,
  dia: string | null,
  persona: number | null,
  plan: { ordenes: readonly OrdenMovida[]; personas: readonly Persona[] },
): string[] {
  const r: string[] = [];
  if (o.limite && dia && dia > o.limite) r.push(`Se pasa de plazo: tenía que estar hecha el ${dma(o.limite)}.`);
  if (o.limite && !dia) r.push(`Se queda sin día y tiene que estar hecha el ${dma(o.limite)}.`);
  if (o.parada && dia !== o.fecha_programada) r.push(`Es un trabajo de la parada «${o.parada}».`);
  if (o.material_llega && dia && dia < o.material_llega)
    r.push(`El material no llega hasta el ${dma(o.material_llega)}.`);
  const quien = plan.personas.find((p) => p.id === persona);
  const suyo = quien?.dias.find((d) => d.dia === dia);
  if (quien && suyo) {
    const horas = plan.ordenes
      .filter((x) => x.id !== o.id && x.asignado_id === quien.id && x.fecha_programada === dia)
      .reduce((s, x) => s + (x.horas_estimadas ?? 0), o.horas_estimadas ?? 0);
    if (suyo.motivo) r.push(`${quien.nombre} no trabaja ese día.`);
    else if (horas > suyo.libres)
      r.push(`${quien.nombre} tendría ${numero(horas)} h de trabajo y solo ${numero(suyo.libres)} h libres.`);
  }
  return r;
}
