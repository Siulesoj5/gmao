/**
 * Camino crítico de una parada (CPM: Kelley y Walker, «Critical-Path Planning and Scheduling», 1959) con las cuatro
 * relaciones entre trabajos de la programación por precedencias (PDM), y la duración esperada de lo que no se sabe
 * cuánto lleva (PERT: Malcolm, Roseboom, Clark y Fazar, «Application of a Technique for Research and Development Program
 * Evaluation», Operations Research 7(5), 1959): t = (o + 4m + p) / 6 y varianza ((p − o) / 6)².
 *
 * Todo va en horas de trabajo desde el principio de la parada. No cuenta cuánta gente hay: dos trabajos sin relación
 * salen a la vez aunque los haga la misma persona.
 */
export type Relacion = 'FC' | 'CC' | 'FF' | 'CF';
export interface Trabajo {
  id: number;
  horas: number;
  optimista: number | null;
  pesimista: number | null;
  no_antes: number;
}
export interface Dependencia {
  antes_id: number;
  despues_id: number;
  tipo: Relacion;
  desfase: number;
}
export interface Calculado {
  inicio: number;
  fin: number;
  /** Lo que se puede retrasar sin retrasar la parada, y sin retrasar a ningún otro trabajo. */
  holgura: number;
  holgura_libre: number;
  critico: boolean;
}

const r2 = (x: number) => Math.round(x * 100) / 100;
const conPert = (t: Trabajo): t is Trabajo & { optimista: number; pesimista: number } =>
  t.optimista !== null && t.pesimista !== null;
export const duracion = (t: Trabajo): number => (conPert(t) ? (t.optimista + 4 * t.horas + t.pesimista) / 6 : t.horas);
export const varianza = (t: Trabajo): number => (conPert(t) ? ((t.pesimista - t.optimista) / 6) ** 2 : 0);

/** Los trabajos, cada uno después de los que van antes. null si alguno acaba dependiendo de sí mismo. */
export function ordenar(ids: readonly number[], deps: readonly Dependencia[]): number[] | null {
  const faltan = new Map(ids.map((id) => [id, deps.filter((d) => d.despues_id === id).length]));
  const listos = ids.filter((id) => faltan.get(id) === 0);
  const orden: number[] = [];
  for (let id = listos.shift(); id !== undefined; id = listos.shift()) {
    orden.push(id);
    for (const d of deps) {
      if (d.antes_id !== id) continue;
      const n = faltan.get(d.despues_id)! - 1;
      faltan.set(d.despues_id, n);
      if (n === 0) listos.push(d.despues_id);
    }
  }
  return orden.length === ids.length ? orden : null;
}

export function calcular(trabajos: readonly Trabajo[], deps: readonly Dependencia[]) {
  const orden = ordenar(
    trabajos.map((t) => t.id),
    deps,
  );
  if (!orden) return null;
  const dur = new Map(trabajos.map((t) => [t.id, duracion(t)]));
  const noAntes = new Map(trabajos.map((t) => [t.id, t.no_antes]));
  const ini = new Map<number, number>();
  /** Lo más pronto que puede empezar el segundo, según cuándo va el primero. */
  const desde = (d: Dependencia) => {
    const i = ini.get(d.antes_id)!;
    const origen = d.tipo === 'FC' || d.tipo === 'FF' ? i + dur.get(d.antes_id)! : i;
    return origen + d.desfase - (d.tipo === 'FF' || d.tipo === 'CF' ? dur.get(d.despues_id)! : 0);
  };
  for (const id of orden)
    ini.set(id, Math.max(0, noAntes.get(id)!, ...deps.filter((d) => d.despues_id === id).map(desde)));
  const fin = (id: number) => ini.get(id)! + dur.get(id)!;
  const total = Math.max(0, ...orden.map(fin));
  const tarde = new Map<number, number>();
  /** Lo más tarde que puede empezar el primero sin mover el inicio más tardío del segundo. */
  const hasta = (d: Dependencia) => {
    const l = tarde.get(d.despues_id)! + (d.tipo === 'FF' || d.tipo === 'CF' ? dur.get(d.despues_id)! : 0) - d.desfase;
    return d.tipo === 'FC' || d.tipo === 'FF' ? l - dur.get(d.antes_id)! : l;
  };
  for (const id of [...orden].reverse())
    tarde.set(id, Math.min(total - dur.get(id)!, ...deps.filter((d) => d.antes_id === id).map(hasta)));
  const por = new Map<number, Calculado>();
  for (const id of orden) {
    const holgura = r2(tarde.get(id)! - ini.get(id)!);
    const libre = Math.min(
      total - fin(id),
      ...deps.filter((d) => d.antes_id === id).map((d) => ini.get(d.despues_id)! - desde(d)),
    );
    por.set(id, {
      ...{ inicio: r2(ini.get(id)!), fin: r2(fin(id)), holgura, holgura_libre: r2(libre) },
      critico: holgura <= 0,
    });
  }
  // La varianza solo se suma a lo largo de un camino. Con varios críticos no hay un camino único y no se da.
  const criticos = trabajos.filter((t) => por.get(t.id)!.critico).sort((a, b) => ini.get(a.id)! - ini.get(b.id)!);
  const seguidos = criticos.every((t, i) => i === 0 || por.get(criticos[i - 1]!.id)!.fin <= por.get(t.id)!.inicio);
  const v = criticos.reduce((s, t) => s + varianza(t), 0);
  return { por, total: r2(total), desviacion: seguidos && v > 0 ? r2(Math.sqrt(v)) : null };
}

export interface Horario {
  desde: string;
  hora: string;
  horas_dia: number;
  fines_de_semana: boolean;
}
const masDias = (dia: string, n: number) =>
  new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const esFinde = (dia: string) => [0, 6].includes(new Date(`${dia}T00:00:00Z`).getUTCDay());

/**
 * El día y la hora de reloj del centro («AAAA-MM-DD HH:MM») al llegar a esas horas de trabajo. Con `esFin`, lo que acaba
 * justo al terminar la jornada acaba ese día, y no a la mañana siguiente.
 */
export function momento(horas: number, h: Horario, esFin = false): string {
  let dias = Math.floor(horas / h.horas_dia + 1e-9);
  let resto = horas - dias * h.horas_dia;
  if (esFin && dias > 0 && resto < 1e-6) {
    dias -= 1;
    resto = h.horas_dia;
  }
  let dia = h.desde;
  const saltar = () => {
    while (!h.fines_de_semana && esFinde(dia)) dia = masDias(dia, 1);
  };
  saltar();
  for (; dias > 0; dias--) {
    dia = masDias(dia, 1);
    saltar();
  }
  const minutos = Math.round(resto * 60) + Number(h.hora.slice(0, 2)) * 60 + Number(h.hora.slice(3, 5));
  const hh = (n: number) => String(n).padStart(2, '0');
  return `${masDias(dia, Math.floor(minutos / 1440))} ${hh(Math.floor(minutos / 60) % 24)}:${hh(minutos % 60)}`;
}

/** Las horas de trabajo que caben de `desde` a `hasta`. */
export function horasQueCaben(h: Horario, hasta: string): number {
  let n = 0;
  for (let dia = h.desde; dia <= hasta; dia = masDias(dia, 1)) if (h.fines_de_semana || !esFinde(dia)) n++;
  return r2(n * h.horas_dia);
}
