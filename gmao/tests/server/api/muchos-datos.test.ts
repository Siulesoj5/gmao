import { describe, expect, it } from 'vitest';
import {
  generarCondicionales,
  generarPreventivas,
} from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { consultasHechas } from '../support/d1.ts';
import { MAX_CONSULTAS } from '../support/lecturas.ts';
import { createTestServer } from '../support/server.ts';

// Un taller de verdad tiene decenas de puntos, planes y líneas de pedido. El servidor de pruebas hace fallar cualquier
// petición que pase de las consultas que deja D1, así que basta con hacerlas con 60 de cada.
const N = 60;
const cada = <T>(f: (i: number) => T): T[] => Array.from({ length: N }, (_, i) => f(i + 1));

describe('con muchos datos', () => {
  it('los puntos de medida y la tarea de cada hora, con sus lecturas', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    const magnitud = (await s.db.prepare('SELECT codigo FROM magnitudes LIMIT 1').first<string>('codigo'))!;
    await s.db.batch(
      cada((i) =>
        s.db
          .prepare(
            `INSERT INTO puntos_medida (id, activo_id, nombre, magnitud, sentido, valor_alarma)
             VALUES (?, ?, ?, ?, 'sube', 10)`,
          )
          .bind(i, torno, `Punto ${String(i).padStart(2, '0')}`, magnitud),
      ),
    );
    await s.db.batch(
      cada((i) => i).flatMap((i) =>
        ['2026-12-01', '2026-12-03', '2026-12-02'].map((f, k) =>
          s.db.prepare('INSERT INTO lecturas (punto_id, fecha, valor) VALUES (?, ?, ?)').bind(i, f, i / 100 + k),
        ),
      ),
    );
    const { status, data } = await s.api('GET', '/api/puntos', { as: jefe });
    expect(status).toBe(200);
    expect(data).toHaveLength(N);
    // De la más antigua a la más reciente, y cada punto con las suyas.
    expect(data[6]!.ultimas_medidas).toEqual([0.07, 2.07, 1.07]);

    const antes = consultasHechas(s.db);
    expect(await generarCondicionales(s.db, '2026-12-04')).toBe(0);
    expect(consultasHechas(s.db) - antes).toBeLessThan(5);
  });

  it('60 planes que tocan a la vez crean sus 60 órdenes, cada una con su historial', async () => {
    const s = createTestServer();
    const torno = await s.maquina();
    await s.db.batch(
      cada((i) =>
        s.db
          .prepare(
            `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha)
             VALUES (?, ?, 'dias', 30, '2026-01-01')`,
          )
          .bind(torno, `Plan ${i}`),
      ),
    );
    const antes = consultasHechas(s.db);
    expect(await generarPreventivas(s.db, '2026-12-04')).toBe(N);
    expect(consultasHechas(s.db) - antes).toBeLessThan(MAX_CONSULTAS);
    const r = await s.db
      .prepare(
        `SELECT COUNT(*) AS n, COUNT(DISTINCT h.orden_id) AS con_historial, COUNT(DISTINCT o.plan_id) AS planes
         FROM ordenes o LEFT JOIN ordenes_historial h ON h.orden_id = o.id`,
      )
      .first();
    expect(r).toEqual({ n: N, con_historial: N, planes: N });
  });

  it('cargar 60 repuestos desde Excel, pedirlos todos y recibirlos', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'administrador' });
    const proveedor = (await s.db
      .prepare("INSERT INTO proveedores (codigo, nombre) VALUES ('PRV', 'Proveedor') RETURNING id")
      .first<number>('id'))!;
    const carga = await s.api('POST', '/api/importar/repuestos', {
      as: jefe,
      body: { filas: cada((i) => ({ codigo: `R-${i}`, descripcion: `Repuesto ${i}`, proveedor: 'PRV', precio: i })) },
    });
    expect(carga.data).toMatchObject({ creadas: N, errores: [] });

    const { data: repuestos } = await s.api('GET', '/api/almacen/repuestos', { as: jefe });
    const pedido = await s.api('POST', '/api/almacen/pedidos', {
      as: jefe,
      body: { proveedor_id: proveedor, lineas: repuestos.map((r) => ({ repuesto_id: r.id, cantidad: 2 })) },
    });
    expect(pedido.status).toBe(201);
    const params = { id: pedido.data.id };
    await s.api('POST', '/api/almacen/pedidos/{id}/acciones', { as: jefe, params, body: { accion: 'enviar' } });
    const { data: p } = await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params });
    const almacen = (await s.db.prepare('SELECT id FROM almacenes LIMIT 1').first<number>('id'))!;
    const recibido = await s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
      as: jefe,
      params,
      body: { almacen_id: almacen, lineas: p.lineas.map((l) => ({ linea_id: l.id, cantidad: 2 })) },
    });
    expect(recibido.data).toMatchObject({ estado: 'recibido' });
    const total = await s.db.prepare('SELECT SUM(cantidad) AS n FROM existencias').first<number>('n');
    expect(total).toBe(2 * N);
  });

  it('con más de 500 órdenes, las abiertas salen aunque las cerradas sean más urgentes', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    await s.db
      .prepare(
        `WITH RECURSIVE n (i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 600)
         INSERT INTO ordenes (activo_id, tipo, prioridad, estado, titulo) SELECT ?, 'correctiva', 1, 'cerrada', 'Vieja ' || i FROM n`,
      )
      .bind(torno)
      .run();
    await s.db
      .prepare(
        "INSERT INTO ordenes (activo_id, tipo, prioridad, estado, titulo) VALUES (?, 'mejora', 4, 'pendiente', 'Abierta')",
      )
      .bind(torno)
      .run();
    const { data } = await s.api('GET', '/api/ordenes', { as: jefe });
    expect(data).toHaveLength(500);
    expect(data[0]).toMatchObject({ titulo: 'Abierta' });
  });
});
