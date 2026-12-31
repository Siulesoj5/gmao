import { fail } from '../../../shared/errors.ts';
import { optionalText } from '../../../shared/http.ts';

/**
 * Qué prioridad sale de la gravedad y la urgencia de una avería, y en cuánto tiempo hay que atenderla. Los plazos los
 * pone cada organización: el programa no trae ninguno.
 */

/** Lo que hay que hacer a tiempo: mirar el aviso, empezar el trabajo y dejarlo arreglado. */
export const HITOS = ['revisar', 'empezar', 'resolver'] as const;
export type Hito = (typeof HITOS)[number];

/** Una fila por gravedad y una columna por urgencia, de más a menos. */
export const MATRIZ_INICIAL = '1112' + '1223' + '2334' + '3344';

/** Un plazo de más de un año no avisa de nada. */
export const HORAS_MAXIMAS = 8760;

export interface Plazo {
  prioridad: number;
  hito: Hito;
  horas: number;
  /** Solo cuenta el horario del taller. */
  laboral: boolean;
  /** De qué especialidad son. Vacía: de las que no tienen los suyos. */
  especialidad: string;
}

export const matrizANumeros = (m: string): number[][] =>
  [0, 4, 8, 12].map((i) => [...m.slice(i, i + 4)].map((x) => Number(x)));

/** La prioridad que sale de la tabla, o null si falta evaluar algo: lo que no se sabe no se toma por leve. */
export const prioridadSugerida = (
  m: string,
  gravedad: number | null,
  urgencia: number | null,
  tope: number | null = null,
): number | null =>
  gravedad === null || urgencia === null ? null : conTope(Number(m[(gravedad - 1) * 4 + urgencia - 1]), tope);

/** Una máquina crítica puede subir la prioridad, nunca bajarla. */
export const conTope = (prioridad: number, tope: number | null): number =>
  tope === null ? prioridad : Math.min(prioridad, tope);

/** Cuándo vence un plazo si no corre durante las esperas. Una espera que empieza ya fuera de plazo no lo arregla. */
export function conPausas(
  vence: string,
  esperas: readonly { desde: string; hasta: string }[],
  sumar: (vence: string, desde: string, hasta: string) => string,
): string {
  return esperas.reduce((v, e) => (e.desde < v ? sumar(v, e.desde, e.hasta) : v), vence);
}

/** Comprueba la tabla: algo más grave o más urgente no puede salir con menos prioridad. */
export function leerMatriz(v: unknown): string {
  const filas = Array.isArray(v) ? (v as unknown[]) : [];
  const m = filas.map((f) => (Array.isArray(f) ? f.join('') : '')).join('');
  if (filas.length !== 4 || !/^[1-4]{16}$/.test(m)) fail(400, 'La tabla de prioridades tiene que estar completa');
  for (let g = 0; g < 4; g++)
    for (let u = 0; u < 4; u++) {
      const x = Number(m[g * 4 + u]);
      if ((g < 3 && Number(m[(g + 1) * 4 + u]) < x) || (u < 3 && Number(m[g * 4 + u + 1]) < x))
        fail(400, 'En la tabla, algo más grave o más urgente no puede tener menos prioridad');
    }
  return m;
}

function comprobarOrden(plazos: Plazo[]): void {
  for (const a of plazos)
    for (const b of plazos) {
      if (a.prioridad === b.prioridad && HITOS.indexOf(a.hito) < HITOS.indexOf(b.hito) && a.horas > b.horas)
        fail(400, 'Revisar va antes que empezar, y empezar antes que resolver: comprueba las horas');
      if (a.prioridad === b.prioridad && a.laboral !== b.laboral)
        fail(400, 'Los plazos de una misma prioridad se cuentan todos igual');
      if (a.hito === b.hito && a.prioridad < b.prioridad && a.horas > b.horas)
        fail(400, 'Lo más prioritario no puede tener más tiempo que lo que lo es menos');
    }
}

/** Comprueba los plazos: cada paso va después del anterior y lo más prioritario no espera más. */
export function leerPlazos(v: unknown): Plazo[] {
  const plazos: Plazo[] = (Array.isArray(v) ? v : []).map((x: Record<string, unknown>) => {
    const prioridad = Number(x.prioridad);
    const hito = HITOS.find((h) => h === x.hito) ?? fail(400, 'Ese plazo no existe');
    const horas = Number(x.horas);
    if (![1, 2, 3, 4].includes(prioridad)) fail(400, 'La prioridad de un plazo no es válida');
    if (!(horas >= 0.25 && horas <= HORAS_MAXIMAS))
      fail(400, `Un plazo va de un cuarto de hora a ${HORAS_MAXIMAS} horas`);
    return { prioridad, hito, horas, laboral: x.laboral === true, especialidad: optionalText(x.especialidad, 40) };
  });
  if (new Set(plazos.map((p) => `${p.especialidad} ${p.prioridad}${p.hito}`)).size !== plazos.length)
    fail(400, 'Hay un plazo repetido');
  // Cada especialidad se mira junto con los generales que le valen.
  const generales = plazos.filter((p) => !p.especialidad);
  comprobarOrden(generales);
  for (const e of new Set(plazos.map((p) => p.especialidad))) {
    if (!e) continue;
    const suyos = plazos.filter((p) => p.especialidad === e);
    const falta = (g: Plazo) => !suyos.some((p) => p.prioridad === g.prioridad && p.hito === g.hito);
    comprobarOrden([...suyos, ...generales.filter(falta)]);
  }
  return plazos;
}

/**
 * Cambiar la prioridad pide explicarlo si se aparta de lo que sale de la tabla, o si se baja o se quita un peligro
 * declarado.
 */
export function pideMotivo(
  antes: { prioridad: number; riesgo: boolean },
  despues: { prioridad: number; riesgo: boolean },
  sugerida: number | null,
): boolean {
  if (antes.riesgo && (!despues.riesgo || despues.prioridad > antes.prioridad)) return true;
  if (despues.riesgo && despues.prioridad > 1) return true;
  return sugerida !== null && despues.prioridad !== sugerida && despues.prioridad !== antes.prioridad;
}
