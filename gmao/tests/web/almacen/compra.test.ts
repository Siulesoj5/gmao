import { describe, expect, it } from 'vitest';
import { elegirOpcion, faltaParaMinimo, redondearALote, urgencia } from '#lib/features/almacen/compra.ts';

const op = (id: number, precio: number | null, plazo: number | null, habitual = false) => ({
  id,
  proveedor_id: id,
  precio,
  plazo_dias: plazo,
  lote: 1,
  habitual,
});

describe('a quién pedir', () => {
  // Rodavent 8,75 € y 2 días (habitual); Mecanorte 8,20 € y 3 días; otra marca a 7,95 € sin plazo apuntado.
  const opciones = [op(1, 8.75, 2, true), op(2, 8.2, 3), op(3, 7.95, null)];

  it('el habitual, el más barato o el que antes entrega', () => {
    expect(elegirOpcion(opciones, 'habitual', 9)?.id).toBe(1);
    expect(elegirOpcion(opciones, 'barato', 9)?.id).toBe(3);
    // Sin plazo cuenta como el más lento: gana el de 2 días.
    expect(elegirOpcion(opciones, 'rapido', 9)?.id).toBe(1);
  });

  it('sin precio cuenta el precio medio, y los empates los gana el habitual', () => {
    // Sin precio y con precio medio 7 €, la opción 4 es la más barata.
    expect(elegirOpcion([...opciones, op(4, null, 5)], 'barato', 7)?.id).toBe(4);
    // Dos a 2 días: gana el habitual.
    expect(elegirOpcion([op(5, 5, 2), op(6, 9, 2, true)], 'rapido', 0)?.id).toBe(6);
    // Sin habitual, «habitual» elige el más barato.
    expect(elegirOpcion([op(7, 9, 1), op(8, 4, 9)], 'habitual', 0)?.id).toBe(8);
    expect(elegirOpcion([], 'barato', 0)).toBeNull();
  });
});

describe('cantidades y avisos', () => {
  it('redondea hacia arriba al lote', () => {
    expect(redondearALote(13, 10)).toBe(20);
    expect(redondearALote(20, 10)).toBe(20);
    expect(redondearALote(10, 4)).toBe(12);
    expect(redondearALote(0.7, 0.25)).toBe(0.75);
    expect(redondearALote(7, 1)).toBe(7);
  });

  it('lo que falta para el pedido mínimo', () => {
    expect(faltaParaMinimo(49.6, 50)).toBe(0.4);
    expect(faltaParaMinimo(60, 50)).toBe(0);
    expect(faltaParaMinimo(10, null)).toBe(0);
  });
});

describe('urgencia de cada línea', () => {
  const l = (disponible: number, nivel: string, dias_cobertura: number | null) => ({
    disponible,
    nivel,
    dias_cobertura,
  });
  it('de más a menos urgente, siempre con texto', () => {
    expect(urgencia(l(0, 'critico', 0))).toMatchObject({ texto: 'Sin existencias', tono: 'alerta' });
    expect(urgencia(l(1, 'critico', 3))).toMatchObject({ texto: 'Bajo el stock crítico', tono: 'alerta' });
    expect(urgencia(l(2, 'seguridad', 6))).toMatchObject({ tono: 'aviso' });
    // 9 días: dos semanas o menos, aviso; 40 días, sin color.
    expect(urgencia(l(3, 'pedir', 9))).toMatchObject({ texto: 'Se acaba en ~9 días', tono: 'aviso', orden: 9 });
    expect(urgencia(l(4, 'pedir', 40))).toMatchObject({ tono: 'gris', orden: 40 });
    expect(urgencia(l(4, 'pedir', null))).toMatchObject({ texto: 'Sin consumo reciente' });
  });
});
