import { fail } from '../../../shared/errors.ts';
import { flag, oneOf, optionalInteger, optionalNumber, optionalText, text } from '../../../shared/http.ts';
import { comprobarTabla } from './tabla.ts';

/**
 * Qué se contesta en cada paso: marcar bien o mal, medir, elegir de una lista, escribir, poner una fecha, dejar un
 * archivo, firmar o rellenar una tabla.
 */
export const TIPOS_PASO = ['check', 'medida', 'opcion', 'texto', 'fecha', 'archivo', 'firma', 'tabla'] as const;
export type TipoPaso = (typeof TIPOS_PASO)[number];

/** Lo que un paso de la orden copia de la gama, además de cuándo toca (`si_paso` y `si_es`). */
export const COLUMNAS_PASO =
  'posicion, texto, tipo, unidad, minimo, maximo, exige_aparato, apartado, ayuda, opcional, exige_foto, opciones, firma_otro, tabla';

export interface Opcion {
  texto: string;
  /** Elegirla deja el paso como «mal». */
  mal: 0 | 1;
}

export const leerOpciones = (json: string): Opcion[] => JSON.parse(json) as Opcion[];

interface Contestado {
  posicion: number;
  tipo: TipoPaso;
  si_paso: number | null;
  si_es: string;
  resultado: string;
  respuesta: string;
}

const haSalido = (p: Contestado) => (p.tipo === 'opcion' && p.resultado !== 'na' ? p.respuesta : p.resultado);

/**
 * Los pasos que tocan y los que ya se sabe que no, según lo contestado hasta ahora. Uno depende siempre de otro
 * anterior, así que basta con recorrerlos en orden. El que depende de un paso sin contestar no está en ninguno.
 * La pantalla hace la misma cuenta en `ordenes/pasos.ts`.
 */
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

function leerListaOpciones(v: unknown, n: number): Opcion[] {
  const opciones = (Array.isArray(v) ? v : []).map((o: Record<string, unknown>) => ({
    texto: text(o.texto, `cada opción de la tarea ${n}`, 80),
    mal: flag(o.mal, false) as 0 | 1,
  }));
  if (opciones.length < 2 || opciones.length > 20) fail(400, `La tarea ${n} necesita entre 2 y 20 opciones`);
  if (new Set(opciones.map((o) => o.texto.toLowerCase())).size !== opciones.length)
    fail(400, `La tarea ${n} tiene una opción repetida`);
  return opciones;
}

/** Qué puede salir en los que no son de elegir: un archivo no está mal, y una firma no se salta. */
const SALE: Record<Exclude<TipoPaso, 'opcion' | 'texto' | 'fecha'>, string[]> = {
  ...{ check: ['ok', 'mal', 'na'], medida: ['ok', 'mal', 'na'], tabla: ['ok', 'mal', 'na'] },
  ...{ archivo: ['ok', 'na'], firma: ['ok', 'mal'] },
};

/** Los pasos de una gama, tal como llegan del formulario, ya comprobados. Falta ver si la unidad está en su tabla. */
export function leerPasos(v: unknown) {
  const lista = (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  if (lista.length > 100) fail(400, 'Como mucho, 100 tareas por gama');
  const pasos = lista.map((t, i) => {
    const n = i + 1;
    const tipo = oneOf(t.tipo ?? 'check', TIPOS_PASO, `Tipo de la tarea ${n}`);
    const medida = tipo === 'medida';
    const minimo = optionalNumber(t.minimo, `Mínimo de la tarea ${n}`, -1e9, 1e9);
    const maximo = optionalNumber(t.maximo, `Máximo de la tarea ${n}`, -1e9, 1e9);
    if (minimo !== null && maximo !== null && minimo > maximo) fail(400, `En la tarea ${n}, el mínimo pasa del máximo`);
    const si_paso = optionalInteger(t.si_paso, `De qué paso depende la tarea ${n}`, 1, 100);
    const unidad = medida ? optionalText(t.unidad, 20) : '';
    const exige_aparato = medida ? flag(t.exige_aparato, false) : 0;
    if (exige_aparato && !unidad) fail(400, `Para pedir el aparato en la tarea ${n}, di en qué unidad se mide`);
    return {
      posicion: n,
      texto: text(t.texto, `el texto de la tarea ${n}`, 300),
      tipo,
      unidad,
      minimo: medida ? minimo : null,
      maximo: medida ? maximo : null,
      exige_aparato,
      apartado: optionalText(t.apartado, 80),
      ayuda: optionalText(t.ayuda, 500),
      opcional: flag(t.opcional, false),
      exige_foto: flag(t.exige_foto, false),
      opciones: tipo === 'opcion' ? leerListaOpciones(t.opciones, n) : [],
      firma_otro: tipo === 'firma' ? flag(t.firma_otro, false) : 0,
      tabla: tipo === 'tabla' ? comprobarTabla(t.tabla, n) : null,
      si_paso,
      si_es: si_paso === null ? '' : optionalText(t.si_es, 80),
    };
  });
  for (const p of pasos) {
    if (p.si_paso === null) continue;
    if (p.si_paso >= p.posicion) fail(400, `La tarea ${p.posicion} solo puede depender de una anterior`);
    const de = pasos[p.si_paso - 1]!;
    if (de.tipo === 'texto' || de.tipo === 'fecha')
      fail(400, `La tarea ${p.posicion} no puede depender de una en la que se escribe`);
    const valen = de.tipo === 'opcion' ? [...de.opciones.map((o) => o.texto), 'na'] : SALE[de.tipo];
    if (!valen.includes(p.si_es))
      fail(400, `Di qué tiene que salir en la tarea ${p.si_paso} para que toque la ${p.posicion}`);
  }
  return pasos;
}
