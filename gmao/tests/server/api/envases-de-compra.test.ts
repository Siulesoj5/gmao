import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** El proveedor vende en cajas; el almacén cuenta por unidades. */
async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador' });
  const proveedor_id = (
    await s.api('POST', '/api/proveedores', {
      as: jefe,
      body: { codigo: 'TORN', nombre: 'Tornillería', tipo: 'repuestos' },
    })
  ).data.id;
  const id = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'T-M8', descripcion: 'Tornillo M8' } })
  ).data.id;
  const vende = (envase: string, lote: number) =>
    s.api('PUT', '/api/almacen/repuestos/{id}/proveedores', {
      as: jefe,
      params: { id },
      body: { proveedores: [{ proveedor_id, envase, lote, precio: 0.5, habitual: true }] },
    });
  const pedir = async (cantidad: number) =>
    (
      await s.api('POST', '/api/almacen/pedidos', {
        as: jefe,
        body: { proveedor_id, lineas: [{ repuesto_id: id, cantidad, precio: 0.5 }] },
      })
    ).data.id;
  const ver = async (pedido: number) =>
    (await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params: { id: pedido } })).data.lineas[0]!;
  const enviar = (pedido: number) =>
    s.api('POST', '/api/almacen/pedidos/{id}/acciones', {
      as: jefe,
      params: { id: pedido },
      body: { accion: 'enviar' },
    });
  return { s, jefe, id, vende, pedir, ver, enviar };
}

describe('comprar por cajas', () => {
  it('se apunta en qué lo vende, y hace falta decir cuántas trae', async () => {
    const t = await preparar();
    expect((await t.vende('caja', 1)).status).toBe(400);
    expect((await t.vende('caja', 10)).status).toBe(200);
    const r = await t.s.api('GET', '/api/almacen/repuestos/{id}/proveedores', { as: t.jefe, params: { id: t.id } });
    expect(r.data[0]).toMatchObject({ envase: 'caja', lote: 10 });
  });

  it('el borrador enseña lo de hoy; al enviarlo se queda como estaba', async () => {
    const t = await preparar();
    await t.vende('caja', 10);
    const pedido = await t.pedir(30);
    expect(await t.ver(pedido)).toMatchObject({ cantidad: 30, envase: 'caja', por_envase: 10 });
    await t.vende('bolsa', 15);
    expect(await t.ver(pedido)).toMatchObject({ envase: 'bolsa', por_envase: 15 });
    expect((await t.enviar(pedido)).status).toBe(200);
    await t.vende('caja', 50);
    expect(await t.ver(pedido)).toMatchObject({ cantidad: 30, precio: 0.5, envase: 'bolsa', por_envase: 15 });
  });

  it('lo que se vende suelto, aunque vaya en lotes, no lleva envase', async () => {
    const t = await preparar();
    await t.vende('', 5);
    const pedido = await t.pedir(10);
    expect(await t.ver(pedido)).toMatchObject({ envase: '', por_envase: null });
    await t.enviar(pedido);
    expect(await t.ver(pedido)).toMatchObject({ envase: '', por_envase: null });
  });
});
