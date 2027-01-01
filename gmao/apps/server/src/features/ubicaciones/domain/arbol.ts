import { fail } from '../../../shared/errors.ts';

/** Las ubicaciones forman un árbol: nave → zona → puesto. Reglas sin base de datos. */

export interface NodoUbicacion {
  id: number;
  nombre: string;
  padre_id: number | null;
}

/** La ruta completa de cada ubicación, de la raíz a la hoja: «Nave 1 › Zona de torneado». */
export function rutas(filas: readonly NodoUbicacion[]): Map<number, string> {
  const porId = new Map(filas.map((f) => [f.id, f]));
  const out = new Map<number, string>();
  for (const f of filas) {
    const partes: string[] = [];
    const vistos = new Set<number>();
    for (let n: NodoUbicacion | undefined = f; n && !vistos.has(n.id); n = porId.get(n.padre_id ?? 0)) {
      vistos.add(n.id);
      partes.unshift(n.nombre);
    }
    out.set(f.id, partes.join(' › '));
  }
  return out;
}

/** Los id de una ubicación y de todo lo que cuelga de ella. */
export function descendientes(filas: readonly NodoUbicacion[], id: number): Set<number> {
  const out = new Set([id]);
  let crece = true;
  while (crece) {
    crece = false;
    for (const f of filas) {
      if (f.padre_id !== null && out.has(f.padre_id) && !out.has(f.id)) {
        out.add(f.id);
        crece = true;
      }
    }
  }
  return out;
}

/** Una ubicación no puede colgar de sí misma ni de algo que cuelga de ella (se haría un bucle). */
export function comprobarPadre(filas: readonly NodoUbicacion[], id: number, padreId: number | null): void {
  if (padreId === null) return;
  if (!filas.some((f) => f.id === padreId)) fail(400, 'Esa ubicación de arriba no existe');
  if (descendientes(filas, id).has(padreId)) fail(400, 'Una ubicación no puede ir dentro de sí misma');
}

/** Una clase de sitio. Cuanto más alto el nivel, más adentro va. */
export interface ClaseDeSitio {
  codigo: string;
  nombre: string;
  nivel: number;
}
/** Las del programa. El hueco entre niveles deja meter otras en medio. */
export const CLASES_DE_SITIO: readonly ClaseDeSitio[] = [
  { codigo: 'centro', nombre: 'Centro', nivel: 10 },
  { codigo: 'edificio', nombre: 'Edificio o nave', nivel: 20 },
  { codigo: 'planta', nombre: 'Planta', nivel: 30 },
  { codigo: 'zona', nombre: 'Zona', nivel: 40 },
  { codigo: 'linea', nombre: 'Línea', nivel: 50 },
  { codigo: 'celula', nombre: 'Célula', nivel: 60 },
  { codigo: 'instalacion', nombre: 'Instalación', nivel: 60 },
  { codigo: 'puesto', nombre: 'Puesto', nivel: 70 },
];

/**
 * Un sitio no va dentro de otro que sea de más adentro: una nave no cabe en una línea. Dos de la misma clase sí, como
 * una zona dentro de otra. De los que no dicen qué son no se sabe, así que no se miran, pero se sigue subiendo: cuenta
 * el primero de arriba que sí lo diga, y lo mismo hacia abajo.
 */
export function comprobarClase(
  filas: readonly (NodoUbicacion & { tipo: string })[],
  clases: readonly ClaseDeSitio[],
  sitio: { id: number; padre_id: number | null; tipo: string },
): void {
  const clase = (tipo: string) => clases.find((k) => k.codigo === tipo);
  const suya = clase(sitio.tipo);
  const porId = new Map(filas.map((f) => [f.id, f]));
  const arriba = (desde: number | null) => {
    const vistos = new Set<number>();
    for (let n = porId.get(desde ?? 0); n && !vistos.has(n.id); n = porId.get(n.padre_id ?? 0)) {
      vistos.add(n.id);
      if (clase(n.tipo)) return n;
    }
    return undefined;
  };
  const mal = (dentro: ClaseDeSitio, fuera: ClaseDeSitio) =>
    fail(400, `${dentro.nombre} no puede ir dentro de ${fuera.nombre.toLowerCase()}`);
  const encima = arriba(sitio.padre_id);
  const k = suya ?? null;
  if (k && encima && clase(encima.tipo)!.nivel > k.nivel) mal(k, clase(encima.tipo)!);
  // Lo que cuelga de él, con el sitio tal como va a quedar.
  const techo = k ?? (encima && clase(encima.tipo));
  if (!techo || !sitio.id) return;
  const hijos = (id: number): void => {
    for (const f of filas) {
      if (f.padre_id !== id) continue;
      const c = clase(f.tipo);
      if (!c) hijos(f.id);
      else if (c.nivel < techo.nivel) mal(c, techo);
    }
  };
  hijos(sitio.id);
}
