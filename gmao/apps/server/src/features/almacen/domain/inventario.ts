/** Resumen de un inventario cerrado. Lo propio y lo de otros no se suma: solo lo propio es patrimonio del taller. */

export interface LineaInventario {
  /** Nulo si es nuestro. */
  dueno: string | null;
  libro: number;
  diferencia: number | null;
  precio: number;
}

const dinero = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Cuánto vale lo que había, según de quién es. Primero lo propio. */
export function porDueno(lineas: readonly LineaInventario[]) {
  const suma = new Map<string | null, { lineas: number; libro: number; falta: number; sobra: number }>();
  for (const l of lineas) {
    const s = suma.get(l.dueno) ?? { lineas: 0, libro: 0, falta: 0, sobra: 0 };
    const dif = (l.diferencia ?? 0) * l.precio;
    s.lineas++;
    s.libro += l.libro * l.precio;
    if (dif < 0) s.falta -= dif;
    else s.sobra += dif;
    suma.set(l.dueno, s);
  }
  return [...suma]
    .sort(([a], [b]) => (a === null ? -1 : b === null ? 1 : a.localeCompare(b, 'es')))
    .map(([dueno, s]) => ({
      dueno,
      lineas: s.lineas,
      libro: dinero(s.libro),
      valor: dinero(s.libro + s.sobra - s.falta),
      falta: dinero(s.falta),
      sobra: dinero(s.sobra),
    }));
}
