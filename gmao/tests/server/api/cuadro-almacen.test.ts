import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (hace: number) => new Date(Date.now() - hace * 86_400_000).toISOString().slice(0, 10);

it('las cifras del almacén salen de sus datos, por partes y comparadas con antes', async () => {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const admin = await s.persona({ rol: 'administrador' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<number>('id'))!;
  const prov = (
    await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'SUR', nombre: 'Sur', homologado: true } })
  ).data.id;
  const articulo = async (
    codigo: string,
    minimo: number,
    proveedor_id: number | null,
    movs: [string, number, number][],
  ) => {
    const { id } = (await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo, descripcion: codigo } }))
      .data;
    await s.db
      .prepare('UPDATE repuestos SET precio = 10, stock_minimo = ?, proveedor_id = ? WHERE id = ?')
      .bind(minimo, proveedor_id, id)
      .run();
    for (const [tipo, n, hace] of movs)
      await s.db
        .prepare(
          'INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, creado) VALUES (?, ?, ?, ?, 10, ?)',
        )
        .bind(id, gen, tipo, n, `${dia(hace)} 10:00:00`)
        .run();
    await s.db
      .prepare('INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)')
      .bind(
        id,
        gen,
        movs.reduce((t, m) => t + m[1], 0),
      )
      .run();
    return id;
  };
  // Se agota una vez antes y otra en el último mes, y queda a cero.
  const filtro = await articulo('FILTRO', 2, prov, [
    ['entrada', 4, 50],
    ['salida', -4, 40],
    ['entrada', 6, 20],
    ['salida', -6, 10],
  ]);
  await articulo('CORREA', 1, null, [
    ['entrada', 20, 100],
    ['salida', -5, 15],
  ]);
  const pedido = (prevista: string, recibido: string | null) =>
    s.db.batch([
      s.db
        .prepare(
          `INSERT INTO pedidos (proveedor_id, estado, fecha_pedido, fecha_prevista, fecha_recepcion) VALUES (?, ?, ?, ?, ?)`,
        )
        .bind(prov, recibido ? 'recibido' : 'pedido', dia(25), prevista, recibido),
      s.db
        .prepare(
          'INSERT INTO pedido_lineas (pedido_id, repuesto_id, cantidad) VALUES ((SELECT MAX(id) FROM pedidos), ?, 1)',
        )
        .bind(filtro),
    ]);
  await pedido(dia(20), dia(20));
  await pedido(dia(20), dia(10));
  await pedido(dia(3), null);

  const ver = async (query: object = {}) => {
    const r = await s.api('GET', '/api/almacen/cuadro', { as: jefe, query: { meses: 1, ...query } });
    return Object.fromEntries(r.data.cifras.map((x) => [x.clave, [x.valor, x.antes, x.base]]));
  };
  const todo = await ver();
  expect(todo).toMatchObject({
    articulos: [1, null, null],
    valor: [150, null, null],
    bajo: [1, null, 2],
    agotados: [1, null, 2],
    tarde: [1, null, null],
    // 6 filtros y 5 correas a 10 €. Antes, 4 filtros.
    gastado: [110, 40, null],
    roturas: [1, 1, 2],
    sin_roturas: [50, 50, 2],
    exactitud: [null, null, 0],
    a_tiempo: [50, null, 2],
    espera: [10, null, 2],
  });
  // Había 200 € y quedan 150: media 175. 110 € en 30 días son 1338,33 al año.
  expect(todo['rotacion']![0]).toBe(7.65);
  expect(await ver({ proveedor_id: prov })).toMatchObject({ gastado: [60, 40, null], valor: [0, null, null] });
  // De un solo almacén no se sabe si falta: los mínimos son de toda la casa.
  expect(await ver({ almacen_id: gen })).toMatchObject({ gastado: [110, 40, null], bajo: [null, null, null] });
  expect((await ver({ clase: 'A' }))['gastado']).toEqual([0, 0, null]);
});
