import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador', nombre: 'Jefa' });
  const proveedor_id = (
    await s.api('POST', '/api/proveedores', { as: jefe, body: { codigo: 'P1', nombre: 'Uno', tipo: 'repuestos' } })
  ).data.id;
  const repuesto = async (codigo: string, descripcion: string) =>
    (await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo, descripcion } })).data.id;
  const id = await repuesto('R-1', 'Correa dentada');
  const poner = (precio: number | null, mas: object = {}, rep = id) =>
    s.api('PUT', '/api/almacen/repuestos/{id}/proveedores', {
      as: jefe,
      params: { id: rep },
      body: { proveedores: [{ proveedor_id, precio, habitual: true }], ...mas },
    });
  const ver = async (rep = id) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}/precios', { as: jefe, params: { id: rep } })).data;
  return { s, jefe, id, repuesto, poner, ver };
}

describe('precios de compra', () => {
  it('guarda cada cambio con su fecha, su origen, quién lo apuntó y cuánto sube', async () => {
    const t = await preparar();
    expect((await t.poner(10, { precios_desde: '2026-01-01', precios_origen: 'Tarifa 2026' })).status).toBe(200);
    expect((await t.poner(12.5, { precios_origen: 'Por teléfono' })).status).toBe(200);
    const l = await t.ver();
    expect(l).toHaveLength(2);
    // De 10 a 12,5 sube un 25 %.
    expect(l[0]).toMatchObject({ precio: 12.5, cambio_pct: 25, origen: 'Por teléfono', usuario: 'Jefa' });
    expect(l[1]).toMatchObject({ precio: 10, cambio_pct: null, desde: '2026-01-01', origen: 'Tarifa 2026' });
  });

  it('guardar lo mismo no apunta nada; quitar el precio sí', async () => {
    const t = await preparar();
    await t.poner(null);
    expect(await t.ver()).toHaveLength(0);
    await t.poner(10);
    await t.poner(10, { precios_origen: 'Otra vez' });
    expect(await t.ver()).toHaveLength(1);
    await t.poner(null);
    expect((await t.ver())[0]).toMatchObject({ precio: null, cambio_pct: null });
  });

  it('no vale una fecha que no ha llegado ni una anterior a lo ya apuntado', async () => {
    const t = await preparar();
    expect((await t.poner(10, { precios_desde: '2999-01-01' })).status).toBe(400);
    await t.poner(10);
    expect((await t.poner(11, { precios_desde: '2020-01-01' })).status).toBe(409);
    expect(await t.ver()).toHaveLength(1);
  });

  it('al juntar dos repuestos, el que queda apunta los precios que recibe', async () => {
    const t = await preparar();
    const otro = await t.repuesto('R-2', 'Ventilador de armario');
    await t.poner(7, {}, otro);
    const r = await t.s.api('POST', '/api/almacen/repetidos/juntar', {
      as: t.jefe,
      body: { queda_id: t.id, quita_id: otro, motivo: 'Es la misma pieza' },
    });
    expect(r.status).toBe(201);
    expect(await t.ver()).toMatchObject([{ precio: 7, origen: 'Al juntar dos repetidos' }]);
    expect(await t.ver(otro)).toHaveLength(1);
  });
});
