/**
 * Cálculos de las vistas de máquinas: el dibujo de cada clase, los datos de cada máquina sacados de los Pareto del
 * servidor y las averías de cada mes para la gráfica de la ficha.
 */

export type Icono = 'torno' | 'fresadora' | 'neumatica' | 'maquina';

/** El dibujo que toca a cada clase de equipo (por su nombre). */
export function iconoClase(clase: string | null): Icono {
  const c = (clase ?? '').toLowerCase();
  if (c.includes('torno')) return 'torno';
  if (c.includes('fresa') || c.includes('mecanizado')) return 'fresadora';
  if (c.includes('neum') || c.includes('compresor') || c.includes('aire')) return 'neumatica';
  return 'maquina';
}

/** Las barras del Pareto por máquina vienen con clave «TOR-01 · Torno paralelo»: valor por código. */
export function porCodigo(barras: readonly { clave: string; valor: number }[]): Map<string, number> {
  return new Map(barras.map((b) => [b.clave.split(' · ')[0]!, b.valor]));
}

export type Mes = { clave: string; etiqueta: string; n: number };

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/**
 * Averías (órdenes correctivas, no canceladas) de cada uno de los últimos `meses` meses, contando el actual, por la
 * fecha del aviso. Las fechas del servidor van en UTC («2026-12-07 17:43:51»); el mes se toma de ahí.
 */
export function averiasPorMes(
  ordenes: readonly { tipo: string; estado: string; creada: string }[],
  meses = 12,
  ahora = new Date(),
): Mes[] {
  const lista: Mes[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth() - i, 1));
    const clave = d.toISOString().slice(0, 7);
    lista.push({ clave, etiqueta: MESES[d.getUTCMonth()]!, n: 0 });
  }
  const indice = new Map(lista.map((m, i) => [m.clave, i]));
  for (const o of ordenes) {
    if (o.tipo !== 'correctiva' || o.estado === 'cancelada') continue;
    const i = indice.get(o.creada.slice(0, 7));
    if (i !== undefined) lista[i]!.n++;
  }
  return lista;
}

/** «Torno › Cabezal y husillo › Plato y garras» → «Plato y garras» (el último nivel de la taxonomía). */
export const ultimoNivel = (clave: string) => clave.split(' › ').at(-1)!.trim();

/**
 * Agrupa las máquinas por su ubicación (la ruta completa, «Nave 1 › Mecanizado»), por orden alfabético y las que no
 * tienen ubicación al final. Dentro de cada grupo, por código.
 */
export function porUbicacion<T extends { ubicacion: string; codigo: string }>(lista: readonly T[]) {
  const grupos = new Map<string, T[]>();
  for (const a of lista) grupos.set(a.ubicacion, [...(grupos.get(a.ubicacion) ?? []), a]);
  return [...grupos.entries()]
    .map(([ubicacion, maquinas]) => ({
      ubicacion,
      nombre: ubicacion || 'Sin ubicación',
      maquinas: maquinas.toSorted((x, y) => x.codigo.localeCompare(y.codigo, 'es')),
    }))
    .toSorted((a, b) => (!a.ubicacion ? 1 : !b.ubicacion ? -1 : a.ubicacion.localeCompare(b.ubicacion, 'es')));
}

/**
 * Ordena las máquinas como un árbol (línea › máquina › conjunto): cada una debajo de la suya, con su profundidad. Las
 * que cuelgan de la misma van por `comparar` y, a igualdad, por código. Las que cuelgan de una máquina que no está en la lista (filtrada) salen como raíz.
 */
export function enArbol<T extends { id: number; padre_id: number | null; codigo: string }>(
  lista: readonly T[],
  comparar: (a: T, b: T) => number = () => 0,
): (T & { nivel: number })[] {
  const ids = new Set(lista.map((a) => a.id));
  const hijos = new Map<number | null, T[]>();
  for (const a of lista) {
    const padre = a.padre_id !== null && ids.has(a.padre_id) ? a.padre_id : null;
    hijos.set(padre, [...(hijos.get(padre) ?? []), a]);
  }
  const out: (T & { nivel: number })[] = [];
  const vistos = new Set<number>();
  const bajar = (padre: number | null, nivel: number) => {
    for (const a of (hijos.get(padre) ?? []).toSorted(
      (x, y) => comparar(x, y) || x.codigo.localeCompare(y.codigo, 'es'),
    )) {
      if (vistos.has(a.id)) continue;
      vistos.add(a.id);
      out.push({ ...a, nivel });
      bajar(a.id, nivel + 1);
    }
  };
  bajar(null, 0);
  return out;
}
