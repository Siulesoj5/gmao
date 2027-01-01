import type { Respuesta } from '#lib/api/client.ts';

export type Paso = Respuesta<'/api/ordenes/{id}'>['tareas'][number];

/** Lo que se manda al contestar un paso. */
export interface Contestacion {
  resultado?: Paso['resultado'];
  valor?: number | null;
  respuesta?: string;
  instrumento_id?: number | null;
}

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
  return { ...t, resultado, valor, respuesta };
}

/** «Si en el paso 2 sale Mal». */
export const condicionEnTexto = (t: { si_paso: number | null; si_es: string }): string =>
  t.si_paso === null
    ? ''
    : `Solo si en el paso ${t.si_paso} sale «${({ ok: 'Bien', mal: 'Mal', na: 'No aplica' } as Record<string, string>)[t.si_es] ?? t.si_es}»`;
