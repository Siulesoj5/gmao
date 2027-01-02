import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';
import { type Fila, resultadoTabla } from './tabla.ts';

export type Paso = Respuesta<'/api/ordenes/{id}'>['tareas'][number];

/** Lo que se manda al contestar un paso. */
export interface Contestacion {
  resultado?: Paso['resultado'];
  valor?: number | null;
  respuesta?: string;
  instrumento_id?: number | null;
  filas?: Fila[];
}

/** «2–5 mm», «≤ 80 °C» o solo la unidad. */
export const limites = (t: { minimo: number | null; maximo: number | null; unidad: string }): string =>
  (t.minimo !== null && t.maximo !== null
    ? `${numero(t.minimo)}–${numero(t.maximo)} ${t.unidad}`
    : t.minimo !== null
      ? `≥ ${numero(t.minimo)} ${t.unidad}`
      : t.maximo !== null
        ? `≤ ${numero(t.maximo)} ${t.unidad}`
        : t.unidad
  ).trim();

type Contestado = Pick<Paso, 'posicion' | 'tipo' | 'si_paso' | 'si_es' | 'resultado' | 'respuesta'>;
const haSalido = (p: Contestado) => (p.tipo === 'opcion' && p.resultado !== 'na' ? p.respuesta : p.resultado);

/** Los pasos que tocan y los que ya se sabe que no, según lo contestado. Es la misma cuenta que hace el servidor. */
export function queToca<T extends Contestado>(pasos: readonly T[]): { tocan: T[]; descartados: T[] } {
  const ordenados = [...pasos].sort((a, b) => a.posicion - b.posicion);
  const tocan: T[] = [];
  const descartados: T[] = [];
  for (const p of ordenados) {
    const de = p.si_paso === null ? undefined : ordenados.find((x) => x.posicion === p.si_paso);
    if (!de) tocan.push(p);
    else if (descartados.includes(de)) descartados.push(p);
    else if (tocan.includes(de) && de.resultado !== '') (haSalido(de) === p.si_es ? tocan : descartados).push(p);
  }
  return { tocan, descartados };
}

/** Cómo queda un paso al contestarlo, para probar una gama sin guardar nada. */
export function contestado(t: Paso, c: Contestacion): Paso {
  const valor = c.valor ?? null;
  const respuesta = c.respuesta?.trim() ?? '';
  let resultado = c.resultado ?? '';
  if (t.tipo === 'medida' && valor !== null)
    resultado = (t.minimo !== null && valor < t.minimo) || (t.maximo !== null && valor > t.maximo) ? 'mal' : 'ok';
  else if (respuesta) resultado = t.opciones.find((o) => o.texto === respuesta)?.mal ? 'mal' : 'ok';
  const filas = resultado === 'na' ? [] : (c.filas ?? []);
  if (t.tabla && resultado !== 'na') resultado = resultadoTabla(t.tabla, filas);
  return { ...t, resultado, valor, respuesta, filas };
}

/** «Si en el paso 2 sale Mal». */
export const condicionEnTexto = (t: { si_paso: number | null; si_es: string }): string =>
  t.si_paso === null
    ? ''
    : `Solo si en el paso ${t.si_paso} sale «${({ ok: 'Bien', mal: 'Mal', na: 'No aplica' } as Record<string, string>)[t.si_es] ?? t.si_es}»`;
