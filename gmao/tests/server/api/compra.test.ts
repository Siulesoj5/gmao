import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/**
 * Lista de compra: varios proveedores por repuesto, equivalentes y preparar los pedidos de lo marcado (uno por
 * proveedor, en borrador, añadiendo al borrador que ya hubiera).
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const proveedor = async (codigo: string, nombre: string, plazo: number) =>
    (
      await s.api('POST', '/api/proveedores', {
        as: admin,
        body: { codigo, nombre, tipo: 'repuestos', plazo_entrega_dias: plazo },
      })
    ).data.id;
  const rodavent = await proveedor('RODAV', 'Rodavent Transmisiones', 2);
  const mecanorte = await proveedor('MECAN', 'Mecanorte Turia', 3);
  // Punto de pedido 4, máximo 10 y nada en el almacén: hay que pedir 10.
  const rep = (
    await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: {
        codigo: '6205-SKF',
        descripcion: 'Rodamiento 6205-2RS',
        fabricante: 'SKF',
        referencia_fabricante: '6205-2RSH',
        proveedor_id: rodavent,
        referencia_proveedor: 'RV-62052',
        punto_pedido: 4,
        stock_maximo: 10,
      },
    })
  ).data.id;
  const nsk = (
    await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: '6205-NSK', descripcion: 'Rodamiento 6205 NSK', fabricante: 'NSK' },
    })
  ).data.id;
  const gen = await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>();
  return { s, admin, jefe, tec, rodavent, mecanorte, rep, nsk, alm: gen!.id };
}

describe('proveedores del repuesto', () => {
  it('el proveedor de la ficha es el habitual de la lista', async () => {
    const { s, jefe, rep, rodavent } = await preparar();
    const r = await s.api('GET', '/api/almacen/repuestos/{id}/proveedores', { as: jefe, params: { id: rep } });
    expect(r.data).toEqual([
      expect.objectContaining({
        proveedor_id: rodavent,
        marca: 'SKF',
        referencia_fabricante: '6205-2RSH',
        referencia_proveedor: 'RV-62052',
        habitual: true,
        plazo_dias: 2, // el del proveedor
        plazo_propio: null,
        lote: 1,
      }),
    ]);
  });

  it('se sustituye la lista; el habitual pasa a la ficha y no puede haber dos', async () => {
    const { s, jefe, tec, rep, rodavent, mecanorte } = await preparar();
    const params = { id: rep };
    const poner = (as: typeof jefe, proveedores: unknown[]) =>
      s.request('PUT', `/api/almacen/repuestos/${rep}/proveedores`, { as, body: { proveedores } });
    expect((await poner(tec, [])).status).toBe(403);
    expect(
      (
        await poner(jefe, [
          { proveedor_id: rodavent, habitual: true },
          { proveedor_id: mecanorte, habitual: true },
        ])
      ).status,
    ).toBe(400);
    expect(
      (
        await poner(jefe, [
          { proveedor_id: rodavent, marca: 'SKF', precio: 8.75 },
          { proveedor_id: mecanorte, marca: 'SKF', precio: 8.2, plazo_dias: 3, habitual: true },
          { proveedor_id: rodavent, marca: 'FAG', referencia_fabricante: '6205-C', precio: 7.95, lote: 10 },
        ])
      ).status,
    ).toBe(200);
    const l = await s.api('GET', '/api/almacen/repuestos/{id}/proveedores', { as: jefe, params });
    expect(l.data.map((o) => [o.marca, o.habitual, o.lote])).toEqual([
      ['SKF', true, 1],
      ['FAG', false, 10],
      ['SKF', false, 1],
    ]);
    const ficha = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params });
    expect(ficha.data.proveedor_id).toBe(mecanorte);
  });

  it('los equivalentes valen en los dos sentidos y dicen lo que hay disponible', async () => {
    const { s, admin, jefe, rep, nsk, alm } = await preparar();
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: nsk, almacen_id: alm, cantidad: 8, precio: 7, hueco: 'B-12' },
    });
    expect(
      (
        await s.request('PUT', `/api/almacen/repuestos/${rep}/equivalentes/${rep}`, {
          as: jefe,
          body: { sentido: 'ambos' },
        })
      ).status,
    ).toBe(400);
    await s.api('PUT', '/api/almacen/repuestos/{id}/equivalentes/{otro}', {
      as: admin,
      params: { id: rep, otro: nsk },
      body: { sentido: 'ambos' },
    });
    const desdeNsk = await s.api('GET', '/api/almacen/repuestos/{id}/equivalentes', { as: jefe, params: { id: nsk } });
    expect(desdeNsk.data.equivalentes).toEqual([expect.objectContaining({ id: rep, disponible: 0 })]);
    const desdeSkf = await s.api('GET', '/api/almacen/repuestos/{id}/equivalentes', { as: jefe, params: { id: rep } });
    expect(desdeSkf.data.equivalentes).toEqual([expect.objectContaining({ id: nsk, disponible: 8, hueco: 'B-12' })]);
  });
});

describe('lista de compra', () => {
  it('lo que hay que pedir sale con sus opciones y los equivalentes con existencias', async () => {
    const { s, admin, jefe, rep, nsk, alm, rodavent } = await preparar();
    await s.api('PUT', '/api/almacen/repuestos/{id}/equivalentes/{otro}', {
      as: admin,
      params: { id: rep, otro: nsk },
      body: { sentido: 'ambos' },
    });
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id: nsk, almacen_id: alm, cantidad: 3, precio: 7 },
    });
    const c = await s.api('GET', '/api/almacen/compra', { as: jefe });
    expect(c.data.lineas).toEqual([
      expect.objectContaining({
        repuesto_id: rep,
        cantidad_sugerida: 10,
        disponible: 0,
        dias_cobertura: 0,
        opciones: [expect.objectContaining({ proveedor_id: rodavent, habitual: true })],
        equivalentes: [expect.objectContaining({ id: nsk, disponible: 3 })],
      }),
    ]);
    expect(c.data.proveedores).toEqual([
      expect.objectContaining({ id: rodavent, plazo_entrega_dias: 2, borrador_id: null }),
    ]);
  });

  it('prepara un borrador por proveedor, redondea al lote y añade al borrador que ya había', async () => {
    const { s, jefe, tec, rep, nsk, rodavent, mecanorte } = await preparar();
    await s.api('PUT', '/api/almacen/repuestos/{id}/proveedores', {
      as: jefe,
      params: { id: rep },
      body: {
        proveedores: [
          { proveedor_id: rodavent, marca: 'SKF', precio: 8.75, habitual: true },
          { proveedor_id: mecanorte, marca: 'SKF', precio: 8.2, lote: 4 },
        ],
      },
    });
    const preparar1 = (as: typeof jefe, lineas: unknown[]) =>
      s.request('POST', '/api/almacen/compra', { as, body: { lineas } });
    expect((await preparar1(tec, [{ repuesto_id: rep, proveedor_id: rodavent, cantidad: 1 }])).status).toBe(403);

    const r = await s.api('POST', '/api/almacen/compra', {
      as: jefe,
      body: {
        lineas: [
          // 10 en lotes de 4 → 12, al precio pactado de 8,20 €.
          { repuesto_id: rep, proveedor_id: mecanorte, cantidad: 10 },
          { repuesto_id: nsk, proveedor_id: rodavent, cantidad: 2, precio: 7 },
        ],
      },
    });
    expect(r.status).toBe(201);
    expect(r.data.pedidos.map((p) => [p.proveedor_id, p.nuevo, p.lineas])).toEqual([
      [mecanorte, true, 1],
      [rodavent, true, 1],
    ]);
    const deMecanorte = await s.api('GET', '/api/almacen/pedidos/{id}', {
      as: jefe,
      params: { id: r.data.pedidos[0]!.id },
    });
    expect(deMecanorte.data).toMatchObject({ estado: 'borrador', importe: 98.4 }); // 12 · 8,20
    expect(deMecanorte.data.lineas).toEqual([expect.objectContaining({ repuesto_id: rep, cantidad: 12, precio: 8.2 })]);

    // Otra vez a Mecanorte: se añade al mismo borrador y la cantidad se suma.
    const otra = await s.api('POST', '/api/almacen/compra', {
      as: jefe,
      body: { lineas: [{ repuesto_id: rep, proveedor_id: mecanorte, cantidad: 3 }] },
    });
    expect(otra.data.pedidos[0]).toMatchObject({ id: r.data.pedidos[0]!.id, nuevo: false });
    const suma = await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params: { id: r.data.pedidos[0]!.id } });
    expect(suma.data.lineas[0]!.cantidad).toBe(16); // 12 + 4 (3 en lotes de 4)
    const lista = await s.api('GET', '/api/almacen/compra', { as: jefe });
    expect(lista.data.proveedores.find((p) => p.id === mecanorte)?.borrador_id).toBe(r.data.pedidos[0]!.id);
  });

  it('el pedido mínimo del proveedor se guarda solo si viene', async () => {
    const { s, admin, rodavent } = await preparar();
    const cambiar = (body: Record<string, unknown>) =>
      s.api('PUT', '/api/proveedores/{id}', {
        as: admin,
        params: { id: rodavent },
        body: { codigo: 'RODAV', nombre: 'Rodavent Transmisiones', tipo: 'repuestos', ...body },
      });
    await cambiar({ pedido_minimo: 50 });
    await cambiar({ telefono: '960000000' });
    const p = await s.api('GET', '/api/proveedores/{id}', { as: admin, params: { id: rodavent } });
    expect(p.data.pedido_minimo).toBe(50);
  });
});
