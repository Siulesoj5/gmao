import { beforeAll, describe, expect, it } from 'vitest';
import { precioMedio as precioMedioApp } from '../../apps/server/src/features/almacen/domain/valoracion.ts';
import { precioMedio } from '../../scripts/datos-sinteticos/almacen.mjs';
import { generarAlmacen } from '../../scripts/datos-sinteticos/almacen.mjs';
import { ARTICULOS, TRABAJOS } from '../../scripts/datos-sinteticos/catalogo-almacen.mjs';
import { MAQUINAS } from '../../scripts/datos-sinteticos/catalogo.mjs';
import { generar } from '../../scripts/datos-sinteticos/generar.mjs';

describe('precio medio ponderado del generador', () => {
  it('valor a mano: 10 a 2 € más 30 a 4 € son 40 a 3,50 €, igual que en la aplicación', () => {
    expect(precioMedio(10, 2, 30, 4)).toBe(3.5); // (20 + 120) / 40
    expect(precioMedio(0, 9, 5, 4)).toBe(4);
    expect(precioMedio(7, 3.1234, 2, 5.5)).toBe(precioMedioApp(7, 3.1234, 2, 5.5));
  });
});

describe('catálogo del almacén', () => {
  it('los códigos y las referencias de fabricante no se repiten, y mínimo ≤ punto de pedido ≤ máximo', () => {
    expect(new Set(ARTICULOS.map((a) => a.codigo)).size).toBe(ARTICULOS.length);
    const refs = ARTICULOS.filter((a) => a.referencia).map((a) => `${a.fabricante}|${a.referencia}`.toLowerCase());
    expect(new Set(refs).size).toBe(refs.length);
    for (const a of ARTICULOS) {
      expect(a.critico, a.codigo).toBeLessThanOrEqual(a.minimo);
      expect(a.minimo, a.codigo).toBeLessThanOrEqual(a.punto);
      expect(a.punto, a.codigo).toBeLessThanOrEqual(a.maximo);
    }
  });

  it('todos los trabajos del taller tienen definido su material, con artículos que existen y van en esa máquina', () => {
    const porCodigo = new Map(ARTICULOS.map((a) => [a.codigo, a]));
    for (const m of MAQUINAS) {
      const textos = [...m.fallos.flatMap((f) => f.trabajo), ...m.mejoras.map((x) => x[1] as string)];
      for (const texto of textos) {
        const t = TRABAJOS.find((x) => texto.startsWith(x.inicio));
        expect(t, texto).toBeDefined();
        for (const codigo of Object.keys({ ...t!.usa(m.codigo), ...t!.espera })) {
          const a = porCodigo.get(codigo);
          expect(a, codigo).toBeDefined();
          if (a!.maquinas.length) expect(a!.maquinas, `${codigo} en ${m.codigo}: ${texto}`).toContain(m.codigo);
        }
      }
    }
  });
});

describe('almacén generado', () => {
  let db: ReturnType<typeof generar>['db'];
  let salida: ReturnType<typeof generarAlmacen>;
  let costesAntes: unknown[];
  const filas = <T>(sql: string) => db.prepare(sql).all() as T[];
  const COSTES = 'SELECT id, coste_materiales FROM ordenes ORDER BY id';

  beforeAll(() => {
    ({ db } = generar({ contrasena: 'Prueba.Local-2026' }));
    costesAntes = filas(COSTES);
    salida = generarAlmacen(db);
  }, 60_000);

  it('las existencias son la suma de los movimientos y nunca quedan en negativo', () => {
    expect(
      filas(`SELECT e.repuesto_id FROM existencias e WHERE e.cantidad < 0 OR abs(e.cantidad - COALESCE(
        (SELECT SUM(m.cantidad) FROM movimientos m WHERE m.repuesto_id = e.repuesto_id AND m.almacen_id = e.almacen_id), 0)) > 1e-6`),
    ).toEqual([]);
    expect(
      filas(`SELECT id FROM (SELECT id, SUM(cantidad) OVER (PARTITION BY repuesto_id ORDER BY creado, id) AS queda
        FROM movimientos) WHERE queda < -1e-6`),
    ).toEqual([]);
  });

  it('cada salida cae dentro del trabajo de su orden y la hace la persona asignada', () => {
    expect(
      filas(`SELECT m.id FROM movimientos m JOIN ordenes o ON o.id = m.orden_id
        WHERE m.creado < o.inicio OR m.creado > o.fin OR m.usuario_id IS NOT o.asignado_id`),
    ).toEqual([]);
    expect(filas("SELECT id FROM movimientos WHERE tipo = 'salida' AND orden_id IS NULL")).toEqual([]);
  });

  it('lo recibido en los pedidos es lo que entró, y el estado del pedido cuadra', () => {
    expect(
      filas(`SELECT l.id FROM pedido_lineas l WHERE abs(l.recibida - COALESCE((SELECT SUM(m.cantidad) FROM movimientos m
        WHERE m.pedido_id = l.pedido_id AND m.repuesto_id = l.repuesto_id), 0)) > 1e-6`),
    ).toEqual([]);
    expect(
      filas(`SELECT p.id FROM pedidos p JOIN pedido_lineas l ON l.pedido_id = p.id GROUP BY p.id
        HAVING (p.estado = 'recibido') <> (SUM(l.recibida) = SUM(l.cantidad))
          OR (p.estado IN ('pedido', 'borrador', 'cancelado') AND SUM(l.recibida) > 0)`),
    ).toEqual([]);
    const estados = filas<{ estado: string }>('SELECT DISTINCT estado FROM pedidos').map((p) => p.estado);
    expect(estados.sort()).toEqual(['borrador', 'cancelado', 'parcial', 'pedido', 'recibido']);
  });

  it('toda orden que esperó un repuesto (salvo las de un tercero) recibió un pedido mientras esperaba', () => {
    const sin = filas<{ trabajo: string }>(
      `SELECT o.trabajo_realizado AS trabajo FROM ordenes o
       JOIN ordenes_historial e ON e.orden_id = o.id AND e.a = 'en_espera'
       JOIN ordenes_historial f ON f.orden_id = o.id AND f.de = 'en_espera'
       WHERE o.estado IN ('terminada', 'cerrada') AND NOT EXISTS (SELECT 1 FROM movimientos s JOIN movimientos m
         ON m.repuesto_id = s.repuesto_id AND m.pedido_id IS NOT NULL AND m.creado BETWEEN e.creado AND f.creado
         WHERE s.orden_id = o.id AND s.tipo = 'salida')`,
    );
    for (const o of sin) expect(TRABAJOS.find((t) => o.trabajo.startsWith(t.inicio))?.externo, o.trabajo).toBe(true);
  });

  it('sin datos de empresas reales en los proveedores: dominios reservados y sin NIF ni teléfono', () => {
    expect(filas("SELECT id FROM proveedores WHERE email NOT LIKE '%.example' OR nif <> '' OR telefono <> ''")).toEqual(
      [],
    );
  });

  it('no deja referencias rotas y quitar-almacen.sql lo deja todo como estaba', () => {
    expect(filas('PRAGMA foreign_key_check')).toEqual([]);
    db.exec(salida.quitar);
    expect(filas(COSTES)).toEqual(costesAntes);
    for (const t of ['repuestos', 'proveedores', 'pedidos', 'pedido_lineas', 'movimientos', 'existencias']) {
      expect(filas(`SELECT * FROM ${t}`), t).toEqual([]);
    }
    expect(filas('SELECT codigo FROM almacenes')).toEqual([{ codigo: 'GEN' }]);
  });
});
