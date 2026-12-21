/**
 * En el móvil, las tablas de las listas (`.tabla-ancha table.fija`) se ven como filas apiladas: cada fila es un bloque
 * con lo primero arriba y el resto debajo, cada dato con el nombre de su columna delante (app.css). Esto le pone a cada
 * celda ese nombre (`data-col`), sacado de la cabecera de su columna. Las celdas que ocupan varias columnas, sin nombre.
 */
export function nombrarCeldas(raiz: ParentNode): void {
  for (const t of raiz.querySelectorAll<HTMLTableElement>('.tabla-ancha table.fija')) {
    const nombres = [...(t.tHead?.rows[0]?.cells ?? [])].map((c) => c.textContent?.trim() ?? '');
    if (!nombres.length) continue;
    for (const fila of [...t.tBodies].flatMap((cuerpo) => [...cuerpo.rows])) {
      let col = 0;
      for (const celda of fila.cells) {
        const nombre = celda.colSpan > 1 ? '' : (nombres[col] ?? '');
        if (celda.dataset.col !== nombre) celda.dataset.col = nombre;
        col += celda.colSpan;
      }
    }
  }
}

/** Mantiene los nombres al día mientras cambian las tablas. Devuelve cómo pararlo. */
export function vigilarTablas(): () => void {
  let pendiente = 0;
  const repasar = () => {
    pendiente = 0;
    nombrarCeldas(document);
  };
  const obs = new MutationObserver(() => {
    if (!pendiente) pendiente = requestAnimationFrame(repasar);
  });
  obs.observe(document.body, { childList: true, subtree: true });
  repasar();
  return () => {
    obs.disconnect();
    cancelAnimationFrame(pendiente);
  };
}
