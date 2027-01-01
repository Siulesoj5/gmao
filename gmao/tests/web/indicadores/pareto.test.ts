import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { geometriaPareto, recortar, trazadoBarra, vitales } from '#lib/features/indicadores/grafica.ts';
import Pareto from '#lib/features/indicadores/Pareto.svelte';

const DOS = [
  { clave: 'TOR-01', valor: 2, porcentaje: 66.7, acumulado: 66.7 },
  { clave: 'FRE-01', valor: 1, porcentaje: 33.3, acumulado: 100 },
];

describe('geometría del Pareto', () => {
  // Lienzo de 720 × 320 con márgenes 16 (arriba), 56 (derecha), 40 (abajo) y 44 (izquierda):
  // zona útil de 620 × 264; el 0 % está en y = 280 y el 100 % en y = 16.
  it('dos barras: franjas de 310 px, barras de 24 px centradas, alturas en % del total', () => {
    const g = geometriaPareto(DOS);
    const [a, b] = g.barras;
    expect(a).toMatchObject({ franja: { x: 44, ancho: 310 }, cx: 199, x: 187, ancho: 24 });
    // 66,7 % → y = 16 + 264 × (1 − 0,667) = 103,912; alto = 280 − 103,912 = 176,088
    expect(a!.y).toBeCloseTo(103.912, 6);
    expect(a!.alto).toBeCloseTo(176.088, 6);
    // El acumulado de la última barra siempre es el 100 %: arriba del todo.
    expect(b).toMatchObject({ cx: 509, cy: 16 });
    // La referencia del 80 %: 16 + 264 × 0,2 = 68,8
    expect(g.y80).toBeCloseTo(68.8, 6);
    expect(g.base).toBe(280);
  });

  it('con muchas categorías la barra es el 60 % de la franja', () => {
    const muchas = Array.from({ length: 62 }, (_, i) => ({
      clave: `c${i}`,
      valor: 1,
      porcentaje: 1.6,
      acumulado: 1.6 * (i + 1),
    }));
    // 620 / 62 = 10 px de franja → barra de 6 px
    expect(geometriaPareto(muchas).barras[0]!.ancho).toBeCloseTo(6, 6);
  });

  it('la barra tiene el extremo redondeado (4 px) y la base recta; si es más baja que el radio, se ajusta', () => {
    expect(trazadoBarra(10, 20, 24, 100)).toBe('M10,120V24Q10,20 14,20H30Q34,20 34,24V120Z');
    expect(trazadoBarra(0, 0, 24, 2)).toBe('M0,2V2Q0,0 2,0H22Q24,0 24,2V2Z');
  });

  it('cuántas categorías hacen el 80 %', () => {
    expect(vitales(DOS)).toBe(2);
    expect(
      vitales([
        { clave: 'a', valor: 8, porcentaje: 80, acumulado: 80 },
        { clave: 'b', valor: 2, porcentaje: 20, acumulado: 100 },
      ]),
    ).toBe(1);
  });

  it('recorta las etiquetas largas para que quepan en la franja', () => {
    expect(recortar('Rodamientos del husillo', 70)).toBe('Rodamient…');
    expect(recortar('TOR-01', 70)).toBe('TOR-01');
  });
});

describe('<Pareto>', () => {
  it('se puede leer como tabla, con el valor, el porcentaje y el acumulado', async () => {
    render(Pareto, { barras: DOS, unidad: 'averías', titulo: 'Averías por máquina' });
    expect(screen.getByRole('group').getAttribute('aria-label')).toBe(
      'Averías por máquina: 2 de 2 categorías suman el 80 %',
    );
    await fireEvent.click(screen.getByRole('button', { name: 'Ver como tabla' }));
    const filas = screen.getAllByRole('row').map((r) => r.textContent);
    expect(filas[1]).toBe('TOR-01266,7 %66,7 %');
  });

  it('al pasar por una barra enseña su detalle', async () => {
    render(Pareto, { barras: DOS, unidad: 'averías', titulo: 'Averías por máquina' });
    await fireEvent.focus(screen.getByRole('button', { name: /FRE-01/ }));
    expect(screen.getByText('Acumulado: 100 %')).toBeTruthy();
  });

  it('sin datos lo dice', () => {
    render(Pareto, { barras: [], unidad: 'h', titulo: 'Horas' });
    expect(screen.getByText('No hay averías en este periodo.')).toBeTruthy();
  });
});
