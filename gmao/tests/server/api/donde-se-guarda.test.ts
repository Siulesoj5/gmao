import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function almacen() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const nuevo = async (codigo: string, b: object = {}) =>
    (await s.api('POST', '/api/almacen/almacenes', { as: jefe, body: { codigo, nombre: codigo, ...b } })).data.id;
  const central = await nuevo('CENTRAL', { temp_min: 0, temp_max: 40 });
  const frio = await nuevo('FRIO', { temp_min: 5, temp_max: 20, peligros: ['salud', 'inflamable', 'inflamable'] });
  const { data } = await s.api('POST', '/api/almacen/repuestos', {
    as: jefe,
    body: { codigo: 'COLA', descripcion: 'Adhesivo' },
  });
  const params = { id: data.id };
  const poner = async (body: object, as = jefe) =>
    (await s.request('PUT', `/api/almacen/repuestos/${data.id}/guardado`, { as, body })).status;
  const entrar = (almacen_id: number, b: object = {}) =>
    s.request('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: data.id, almacen_id, cantidad: 4, ...b },
    });
  const ver = async () => (await s.api('GET', '/api/almacen/repuestos/{id}/guardado', { as: jefe, params })).data;
  const mal = async (query = {}) => (await s.api('GET', '/api/almacen/sitio', { as: jefe, query })).data;
  return { s, jefe, tec, central, frio, cola: data.id, poner, entrar, ver, mal };
}

describe('dónde se puede guardar cada cosa', () => {
  it('fuera de su temperatura hay que decir por qué, y queda en el movimiento', async () => {
    const t = await almacen();
    expect(await t.poner({ temp_max: 25 }, t.tec)).toBe(403);
    expect(await t.poner({ temp_min: 30, temp_max: 25 })).toBe(400);
    expect(await t.poner({ temp_max: 25, nota: 'Tumbado' })).toBe(200);
    expect(await t.mal({ almacen_id: t.central, lineas: `${t.cola}x4` })).toMatchObject([{ impide: false }]);
    const r = await t.entrar(t.central);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toContain('no puede pasar de 25 °C');
    expect((await t.entrar(t.central, { sitio_motivo: 'Se gasta hoy' })).status).toBe(201);
    const ficha = await t.s.api('GET', '/api/almacen/repuestos/{id}', { as: t.jefe, params: { id: t.cola } });
    expect(ficha.data.movimientos[0]!.comentario).toBe('Se guarda ahí porque: Se gasta hoy');
    expect(await t.mal()).toMatchObject([{ codigo: 'COLA', almacen: 'CENTRAL' }]);

    // Al llevarlo a su sitio deja de salir, y el motivo no se pide.
    const mover = await t.s.request('POST', '/api/almacen/traslados', {
      as: t.jefe,
      body: { repuesto_id: t.cola, de_id: t.central, a_id: t.frio, cantidad: 4 },
    });
    expect(mover.status).toBe(201);
    expect(await t.mal()).toEqual([]);
  });

  it('lo peligroso no entra donde no están preparados, ni diciendo por qué', async () => {
    const t = await almacen();
    await t.poner({ peligros: ['inflamable'] });
    expect((await t.entrar(t.central, { sitio_motivo: 'Da igual' })).status).toBe(409);
    expect((await t.entrar(t.frio)).status).toBe(201);
    const { data } = await t.s.api('GET', '/api/almacen/almacenes', { as: t.jefe });
    expect(data.find((a) => a.id === t.frio)!.peligros).toEqual(['inflamable', 'salud']);
  });

  it('lo que cabe se cuenta con lo que ya hay, también al recibir un pedido', async () => {
    const t = await almacen();
    expect(await t.poner({ sitios: [{ almacen_id: t.central, cabe: 6 }] })).toBe(200);
    expect(await t.poner({ sitios: [{ almacen_id: 999, cabe: 6 }] })).toBe(400);
    expect((await t.entrar(t.central)).status).toBe(201);
    expect((await t.ver()).sitios.find((x) => x.almacen_id === t.central)).toMatchObject({ cantidad: 4, cabe: 6 });
    expect((await t.entrar(t.central)).status).toBe(409);
    const prov = await t.s.db
      .prepare(`INSERT INTO proveedores (codigo, nombre) VALUES ('P', 'P') RETURNING id`)
      .first<number>('id');
    const pedido = await t.s.api('POST', '/api/almacen/pedidos', {
      as: t.jefe,
      body: { proveedor_id: prov!, lineas: [{ repuesto_id: t.cola, cantidad: 3, precio: 1 }] },
    });
    const params = { id: pedido.data.id };
    await t.s.db.prepare(`UPDATE pedidos SET estado = 'pedido' WHERE id = ?`).bind(params.id).run();
    const { data } = await t.s.api('GET', '/api/almacen/pedidos/{id}', { as: t.jefe, params });
    const recibir = async (b: object) =>
      (
        await t.s.request('POST', `/api/almacen/pedidos/${params.id}/recepcion`, {
          as: t.jefe,
          body: { almacen_id: t.central, lineas: [{ linea_id: data.lineas[0]!.id, cantidad: 3 }], ...b },
        })
      ).status;
    expect(await recibir({})).toBe(409);
    expect(await recibir({ sitio_motivo: 'En el pasillo' })).toBe(200);
  });
});
