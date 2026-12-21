import { describe, expect, it } from 'vitest';
import { nombrarCeldas } from '#lib/ui/tablas-movil.ts';

describe('tablas en el móvil', () => {
  it('cada celda lleva el nombre de su columna; las que ocupan varias, ninguno', () => {
    document.body.innerHTML = `<div class="tabla-ancha"><table class="fija">
      <thead><tr><th>Orden</th><th>Prioridad</th><th>Asignada a</th></tr></thead>
      <tbody><tr><td>1954</td><td>Urgente</td><td>Sin asignar</td></tr><tr><td colspan="3">Nada más</td></tr></tbody>
    </table></div>`;
    nombrarCeldas(document);
    const celdas = [...document.querySelectorAll('td')].map((c) => c.dataset.col);
    expect(celdas).toEqual(['Orden', 'Prioridad', 'Asignada a', '']);
  });
});
