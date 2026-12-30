import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalInteger, optionalNumber, optionalText, text } from '../../../shared/http.ts';

/** Los datos técnicos que se piden a cada clase de máquina, sin base de datos (ADR 0032). */
export const TIPOS_CAMPO = ['texto', 'numero', 'fecha', 'si_no', 'opcion'] as const;
export type TipoCampo = (typeof TIPOS_CAMPO)[number];

export interface Campo {
  clave: string;
  nombre: string;
  tipo: TipoCampo;
  /** Solo en los números. */
  unidad: string;
  minimo: number | null;
  maximo: number | null;
  decimales: number;
  /** Solo en las opciones. */
  opciones: string[];
  ayuda: string;
}

const numero = (clave: string, nombre: string, unidad: string, decimales = 0): Campo => ({
  ...{ clave, nombre, tipo: 'numero', unidad, minimo: 0, maximo: null, decimales },
  ...{ opciones: [], ayuda: '' },
});
export const PLANTILLA_INICIAL: Campo[] = [
  numero('potencia', 'Potencia', 'kW', 2),
  numero('tension', 'Tensión', 'V'),
  numero('intensidad', 'Intensidad', 'A', 1),
  numero('presion', 'Presión', 'bar', 1),
  numero('velocidad', 'Velocidad máxima', 'rpm'),
  numero('masa', 'Masa', 'kg'),
];

/** Los que ya tiene la ficha del modelo: se enseñan mientras la máquina no tenga el suyo. */
export const DEL_MODELO: Readonly<Record<string, { columna: string; unidad: string }>> = {
  potencia: { columna: 'potencia_kw', unidad: 'kW' },
  tension: { columna: 'tension_v', unidad: 'V' },
  presion: { columna: 'presion_bar', unidad: 'bar' },
  velocidad: { columna: 'velocidad_max_rpm', unidad: 'rpm' },
  masa: { columna: 'masa_kg', unidad: 'kg' },
};

const claveDe = (nombre: string): string =>
  nombre
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'dato';

export function leerCampos(v: unknown): Campo[] {
  if (!Array.isArray(v) || !v.length) return fail(400, 'Falta la lista de datos');
  if (v.length > 40) fail(400, 'Como mucho, 40 datos');
  const usadas = new Set((v as Record<string, unknown>[]).map((x) => x?.clave).filter(Boolean));
  const campos = (v as Record<string, unknown>[]).map((x): Campo => {
    const nombre = text(x?.nombre, 'el nombre de un dato', 60);
    const tipo = oneOf(x.tipo, TIPOS_CAMPO, `«${nombre}»: tipo`);
    let clave = optionalText(x.clave, 44);
    if (!clave) {
      const base = claveDe(nombre);
      clave = base;
      for (let n = 2; usadas.has(clave); n++) clave = `${base}_${n}`;
      usadas.add(clave);
    }
    if (!/^[a-z0-9_]+$/.test(clave)) fail(400, `«${nombre}»: la clave no es válida`);
    const esNumero = tipo === 'numero';
    const minimo = esNumero ? optionalNumber(x.minimo, `«${nombre}»: mínimo`, -1e12, 1e12) : null;
    const maximo = esNumero ? optionalNumber(x.maximo, `«${nombre}»: máximo`, -1e12, 1e12) : null;
    if (minimo !== null && maximo !== null && minimo >= maximo)
      fail(400, `«${nombre}»: el mínimo tiene que ser menor que el máximo`);
    const opciones =
      tipo === 'opcion' && Array.isArray(x.opciones)
        ? [...new Set(x.opciones.map((o) => optionalText(o, 60)).filter(Boolean))]
        : [];
    if (tipo === 'opcion' && (opciones.length < 2 || opciones.length > 30))
      fail(400, `«${nombre}»: pon entre 2 y 30 opciones`);
    return {
      ...{ clave, nombre, tipo, minimo, maximo, opciones },
      unidad: esNumero ? optionalText(x.unidad, 15) : '',
      decimales: esNumero ? (optionalInteger(x.decimales, `«${nombre}»: decimales`, 0, 4) ?? 0) : 0,
      ayuda: optionalText(x.ayuda, 200),
    };
  });
  const repetido = (f: (c: Campo) => string) => new Set(campos.map(f)).size !== campos.length;
  if (repetido((c) => c.clave) || repetido((c) => c.nombre.toLowerCase())) fail(400, 'Hay dos datos iguales');
  return campos;
}

/** Dos datos son el mismo si se llaman igual por dentro y se miden igual: 5 kW no son 5 CV. */
export const mismoDato = (
  a: Pick<Campo, 'clave' | 'tipo' | 'unidad'>,
  b: Pick<Campo, 'clave' | 'tipo' | 'unidad'>,
): boolean => a.clave === b.clave && a.tipo === b.tipo && a.unidad === b.unidad;

/** Comprueba un valor y lo deja como se guarda. */
export function leerValor(c: Campo, v: unknown): string {
  const t = typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
  if (!t) return fail(400, `Falta «${c.nombre}»`);
  switch (c.tipo) {
    case 'numero': {
      const n = optionalNumber(t, c.nombre, c.minimo ?? -1e12, c.maximo ?? 1e12)!;
      const redondo = Number(n.toFixed(c.decimales));
      if (Math.abs(redondo - n) > 1e-9)
        fail(400, `${c.nombre}: ${c.decimales ? `como mucho, ${c.decimales} decimales` : 'sin decimales'}`);
      return String(redondo);
    }
    case 'fecha':
      return isoDate(t) ?? fail(400, `${c.nombre}: fecha no válida`);
    case 'si_no':
      return t === '1' || t === '0' ? t : fail(400, `${c.nombre}: responde sí o no`);
    case 'opcion':
      return c.opciones.includes(t) ? t : fail(400, `${c.nombre}: elige una de la lista`);
    default:
      return t.slice(0, 200);
  }
}
