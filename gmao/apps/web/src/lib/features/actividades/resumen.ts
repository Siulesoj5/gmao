import type { Respuesta } from '#lib/api/client.ts';

/** Reuniones y otras tareas que no son de ninguna máquina. */
export type Actividad = Respuesta<'/api/actividades'>['actividades'][number];

/** Las horas del mes por tipo y por persona, de más a menos. En una reunión de tres, cada uno pone las suyas. */
export function horasPor(l: readonly Actividad[]) {
  const [tipos, personas] = [new Map<string, number>(), new Map<string, number>()];
  const suma = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
  for (const a of l) {
    suma(tipos, a.tipo_nombre, a.horas * a.personas.length);
    for (const p of a.personas) suma(personas, p.nombre, a.horas);
  }
  const lista = (m: Map<string, number>) =>
    [...m].map(([nombre, horas]) => ({ nombre, horas })).sort((x, y) => y.horas - x.horas);
  return {
    total: l.reduce((s, a) => s + a.horas * a.personas.length, 0),
    tipos: lista(tipos),
    personas: lista(personas),
  };
}

/** «2027-01», tantos meses más o menos. */
export function otroMes(mes: string, n: number): string {
  const d = new Date(`${mes}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

/** «Enero 2027». */
export function nombreMes(mes: string): string {
  const t = new Date(`${mes}-01T00:00:00Z`).toLocaleDateString('es-ES', { month: 'long', timeZone: 'UTC' });
  return `${t[0]!.toUpperCase()}${t.slice(1)} ${mes.slice(0, 4)}`;
}
