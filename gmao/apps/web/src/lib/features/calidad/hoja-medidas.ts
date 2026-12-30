import type { paths } from '@gmao/contracts';
import { aObjetos, type Celda } from '#lib/features/importar/hoja.ts';
import type { Caracteristica, FichaControl } from './controles.ts';

type Medida =
  paths['/api/controles/{id}/medidas']['post']['requestBody']['content']['application/json']['medidas'][number];
export interface Aparato {
  id: number;
  codigo: string;
  magnitud: string;
  sirve: boolean;
}
export interface Leida {
  medidas: Medida[];
  /** Lo que está mal, con el número de fila que se ve en la hoja. */
  errores: { fila: number; texto: string }[];
  /** Filas sin rellenar: siguen pendientes. */
  vacias: number;
  /** Filas iguales a lo que ya estaba apuntado. */
  iguales: number;
}

export const TITULOS = [
  'Pieza',
  'Qué se mide',
  'Unidad',
  'Medida',
  'Aparato',
  'Incertidumbre',
  'Por qué no se ha podido',
];
const ALIAS: Record<string, string> = {
  ...{ que_se_mide: 'que', caracteristica: 'que', cota: 'que', valor: 'medida', resultado: 'medida' },
  ...{ instrumento: 'aparato', por_que_no_se_ha_podido: 'motivo', n_pieza: 'pieza' },
};

const plano = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Un número escrito con coma o con punto decimal. Con los dos no se adivina cuál es cuál. */
export function leerNumero(v: Celda): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = String(v ?? '').trim();
  return /^[+-]?\d+([.,]\d+)?(e[+-]?\d+)?$/i.test(t) ? Number(t.replace(',', '.')) : null;
}

/** Cómo se llama en la hoja: si en el plan hay dos con el mismo nombre, la segunda lleva «(2)». */
function nombres(cs: readonly Caracteristica[]): Map<Caracteristica, string> {
  const veces = new Map<string, number>();
  return new Map(
    cs.map((c) => {
      const n = (veces.get(plano(c.nombre)) ?? 0) + 1;
      veces.set(plano(c.nombre), n);
      return [c, n > 1 ? `${c.nombre} (${n})` : c.nombre];
    }),
  );
}

/** La hoja para rellenar: una fila por cada medida que falta, con su pieza y su unidad ya puestas. */
export function hojaVacia(x: Pick<FichaControl, 'piezas' | 'caracteristicas' | 'medidas'>): (string | number)[][] {
  const como = nombres(x.caracteristicas);
  const hechas = new Set(x.medidas.map((m) => `${m.pieza}/${m.clave}`));
  return x.piezas.flatMap((p) =>
    x.caracteristicas
      .filter((c) => !hechas.has(`${p}/${c.clave}`))
      .map((c) => [p, como.get(c)!, c.tipo === 'numero' ? c.unidad : '', '', '', '', '']),
  );
}

/** Lo que pone en la casilla de la medida, según lo que se pida. Lanza el problema en palabras. */
function loMedidoEn(c: Caracteristica, v: Celda, unidad: string): Pick<Medida, 'valor' | 'texto'> {
  if (c.tipo === 'numero') {
    // Sin unidad no se sabe si 25 son milímetros o pulgadas.
    if (unidad !== c.unidad)
      throw new Error(
        unidad
          ? `está en ${unidad} y se pide ${c.unidad ? `en ${c.unidad}` : 'sin unidad'}`
          : `falta la unidad (${c.unidad})`,
      );
    const valor = leerNumero(v);
    if (valor === null) throw new Error(`«${String(v)}» no es un número`);
    return { valor, texto: '' };
  }
  const t = v === true ? 'si' : v === false ? 'no' : plano(String(v));
  if (c.tipo === 'si_no') {
    if (['si', 's', '1'].includes(t)) return { valor: 1, texto: '' };
    if (['no', 'n', '0'].includes(t)) return { valor: 0, texto: '' };
    throw new Error('pon sí o no');
  }
  if (c.tipo === 'texto') return { valor: null, texto: String(v).trim() };
  const opcion = c.opciones.find((o) => plano(o) === t);
  if (!opcion) throw new Error(`«${String(v)}» no es una de las respuestas: ${c.opciones.join(', ')}`);
  return { valor: null, texto: opcion };
}

/**
 * Comprueba la hoja entera antes de guardar nada: cada fila es una medida de una pieza. Lo que ya estaba apuntado no se
 * cambia desde aquí, porque corregir pide decir por qué.
 */
export function leerMedidas(
  x: Pick<FichaControl, 'piezas' | 'caracteristicas' | 'medidas'>,
  filas: Celda[][],
  aparatos: readonly Aparato[],
): Leida {
  const r: Leida = { medidas: [], errores: [], vacias: 0, iguales: 0 };
  const objetos = aObjetos(filas, ALIAS);
  for (const [campo, titulo] of [
    ['pieza', 'Pieza'],
    ['que', 'Qué se mide'],
    ['medida', 'Medida'],
  ] as const)
    if (!objetos[0] || !(campo in objetos[0])) r.errores.push({ fila: 1, texto: `Falta la columna «${titulo}»` });
  if (r.errores.length) return r;
  const como = nombres(x.caracteristicas);
  const vistas = new Set<string>();
  objetos.forEach((o, i) => {
    const de = (campo: string): Celda => o[campo] ?? null;
    const texto = (campo: string) => String(de(campo) ?? '').trim();
    const motivo = texto('motivo');
    if (!texto('medida') && !motivo) return void r.vacias++;
    try {
      const pieza = leerNumero(de('pieza'));
      if (pieza === null || !x.piezas.includes(pieza))
        throw new Error(`la pieza ${texto('pieza') || 'sin número'} no es de las que hay que mirar`);
      const c = x.caracteristicas.find((k) => plano(como.get(k)!) === plano(texto('que')));
      if (!c) throw new Error(`«${texto('que')}» no está en el plan de control`);
      if (vistas.has(`${pieza}/${c.clave}`)) throw new Error(`${c.nombre} de la pieza ${pieza} está dos veces`);
      vistas.add(`${pieza}/${c.clave}`);
      if (texto('medida') && motivo) throw new Error('tiene medida y también por qué no se ha podido');
      const m = motivo ? { valor: null, texto: motivo } : loMedidoEn(c, de('medida'), texto('unidad'));
      if (motivo && c.tipo === 'lista') throw new Error('elige una de las respuestas');
      if (m.texto && m.texto.length > 500) throw new Error('el texto es demasiado largo');
      const conAparato = c.tipo === 'numero' && m.valor !== null;
      const codigo = conAparato ? texto('aparato') : '';
      const aparato = codigo ? aparatos.find((a) => plano(a.codigo) === plano(codigo)) : undefined;
      if (codigo && !aparato) throw new Error(`el aparato ${codigo} no existe`);
      if (aparato && aparato.magnitud !== c.magnitud) throw new Error(`${aparato.codigo} no mide eso`);
      if (aparato && !aparato.sirve) throw new Error(`con ${aparato.codigo} no se puede medir ahora`);
      if (conAparato && c.exige_aparato && !aparato) throw new Error('di con qué aparato se ha medido');
      const incertidumbre = conAparato && texto('incertidumbre') ? leerNumero(de('incertidumbre')) : null;
      if (conAparato && texto('incertidumbre') && (incertidumbre === null || incertidumbre < 0))
        throw new Error('la incertidumbre no es un número');
      const ya = x.medidas.find((y) => y.pieza === pieza && y.clave === c.clave);
      if (ya) {
        if (ya.valor === m.valor && ya.texto === m.texto) return void r.iguales++;
        throw new Error(`${c.nombre} de la pieza ${pieza} ya está apuntada con otro valor. Corrígela en su pieza`);
      }
      r.medidas.push({ pieza, clave: c.clave, ...m, incertidumbre, instrumento_id: aparato?.id ?? null });
    } catch (e) {
      r.errores.push({ fila: i + 2, texto: (e as Error).message });
    }
  });
  return r;
}
