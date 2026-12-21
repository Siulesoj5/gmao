import { describe, expect, it } from 'vitest';
import { createTestServer, type TestServer } from '../support/server.ts';

/** Dos peticiones iguales a la vez: las dos comprueban antes de que ninguna guarde. Solo una tiene que entrar. */
describe('dos peticiones a la vez', () => {
  async function conRepuesto(existencias: number) {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'administrador' });
    const repuesto = (await s.db
      .prepare("INSERT INTO repuestos (codigo, descripcion) VALUES ('R-1', 'Correa') RETURNING id")
      .first<number>('id'))!;
    const almacen = (await s.db.prepare('SELECT id FROM almacenes LIMIT 1').first<number>('id'))!;
    await s.db
      .prepare('INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, ?)')
      .bind(repuesto, almacen, existencias)
      .run();
    const quedan = () => s.db.prepare('SELECT SUM(cantidad) AS n FROM existencias').first<number>('n');
    return { s, jefe, repuesto, almacen, quedan };
  }
  /** Hace las dos peticiones y no deja guardar a ninguna hasta que las dos han hecho ya sus comprobaciones. */
  async function aLaVez<T extends { status: number }>(s: TestServer, hacer: (() => Promise<T>)[]): Promise<number[]> {
    const batch = s.db.batch.bind(s.db);
    let abrir = () => {};
    const todas = new Promise<void>((r) => (abrir = r));
    let esperando = 0;
    s.db.batch = (async (stmts: D1PreparedStatement[]) => {
      const guarda = stmts.some((x) => /^\s*(INSERT|UPDATE)/.test((x as unknown as { sql: string }).sql));
      if (guarda && ++esperando >= hacer.length) abrir();
      if (guarda) await todas;
      return batch(stmts);
    }) as typeof s.db.batch;
    try {
      return estados(await Promise.all(hacer.map((f) => f())));
    } finally {
      s.db.batch = batch;
    }
  }
  const estados = (rs: { status: number }[]) => rs.map((r) => r.status).sort();

  it('sacar la última unidad del almacén: no se quedan existencias negativas', async () => {
    const { s, jefe, repuesto, almacen, quedan } = await conRepuesto(1);
    const { data } = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: await s.maquina(), titulo: 'Cambiar la correa', asignado_id: jefe.id },
    });
    const sacar = () =>
      s.api('POST', '/api/ordenes/{id}/materiales', {
        as: jefe,
        params: { id: data.id },
        body: { repuesto_id: repuesto, almacen_id: almacen, cantidad: 1 },
      });
    expect(await aLaVez(s, [sacar, sacar])).toEqual([201, 409]);
    expect(await quedan()).toBe(0);

    const devolver = () =>
      s.api('POST', '/api/ordenes/{id}/materiales', {
        as: jefe,
        params: { id: data.id },
        body: { repuesto_id: repuesto, almacen_id: almacen, cantidad: 1, devolver: true },
      });
    expect(await aLaVez(s, [devolver, devolver])).toEqual([201, 409]);
    expect(await quedan()).toBe(1);
  });

  it('recibir un pedido: entra una vez en el almacén', async () => {
    const { s, jefe, repuesto, almacen, quedan } = await conRepuesto(0);
    const proveedor = (await s.db
      .prepare("INSERT INTO proveedores (codigo, nombre) VALUES ('PRV', 'Proveedor') RETURNING id")
      .first<number>('id'))!;
    const { data } = await s.api('POST', '/api/almacen/pedidos', {
      as: jefe,
      body: { proveedor_id: proveedor, lineas: [{ repuesto_id: repuesto, cantidad: 5 }] },
    });
    const params = { id: data.id };
    await s.api('POST', '/api/almacen/pedidos/{id}/acciones', { as: jefe, params, body: { accion: 'enviar' } });
    const { data: p } = await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params });
    const recibir = () =>
      s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
        as: jefe,
        params,
        body: { almacen_id: almacen, lineas: [{ linea_id: p.lineas[0]!.id, cantidad: 5 }] },
      });
    expect(await aLaVez(s, [recibir, recibir])).toEqual([200, 409]);
    expect(await quedan()).toBe(5);
  });

  it('empezar y cancelar una orden: gana una y el historial lo cuenta una vez', async () => {
    const { s, jefe } = await conRepuesto(0);
    const { data } = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: await s.maquina(), titulo: 'Ruido', asignado_id: jefe.id },
    });
    const hacer = (accion: 'iniciar' | 'cancelar') =>
      s.api('POST', '/api/ordenes/{id}/acciones', {
        as: jefe,
        params: { id: data.id },
        body: { accion, comentario: 'Prueba' },
      });
    expect(await aLaVez(s, [() => hacer('iniciar'), () => hacer('cancelar')])).toEqual([200, 409]);
    const { data: o } = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: data.id } });
    expect(o.historial).toHaveLength(2);
    expect(o.historial[1]!.a).toBe(o.estado);
  });
});
