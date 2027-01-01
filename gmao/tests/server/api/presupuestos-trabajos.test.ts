import { expect, it } from 'vitest';
import { totales } from '../../../apps/server/src/features/costes/domain/trabajos.ts';
import { createTestServer } from '../support/server.ts';

it('cada porcentaje se aplica una vez y sobre su base', () => {
  const lineas = [
    { cantidad: 10, precio: 30 },
    { cantidad: 2, precio: 350 },
  ];
  // 300 + 700 = 1.000; −10 % = 900; +13 % y +5 % de 900 = 117 y 45; coste 1.062; +10 % = 1.168,20; +21 % = 245,32.
  expect(totales(lineas, { descuento: 10, indirectos: 13, imprevistos: 5, margen: 10, impuesto: 21 })).toEqual({
    ...{ lineas: 1000, descuento: 100, indirectos: 117, imprevistos: 45, coste: 1062, margen: 106.2, precio: 1168.2 },
    ...{ impuesto: 245.32, total: 1413.52, sin_precio: 0 },
  });
  const nada = { descuento: 0, indirectos: 0, imprevistos: 0, margen: 0, impuesto: 0 };
  expect(totales([{ cantidad: 1, precio: null }], nada)).toMatchObject({ coste: 0, sin_precio: 1 });
});

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const otro = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina();
  const unidad = (
    await s.api('POST', '/api/costes/unidades', {
      as: admin,
      body: { codigo: 'PINTAR', nombre: 'Pintar', unidad: 'm²', precio_manual: 20, motivo_precio: 'Acordado' },
    })
  ).data.id;
  const params = { id: unidad };
  const aprobarUnidad = () => s.api('POST', '/api/costes/unidades/{id}/aprobar', { as: admin, params });
  await aprobarUnidad();
  const lineas = [
    { clase: 'unidad' as const, unidad_obra_id: unidad, cantidad: 10, capitulo: 'Pintura' },
    { clase: 'mano_obra' as const, concepto: 'Desmontar', cantidad: 4, unidad: 'h', precio: 25 },
  ];
  const crear = (body: object = {}) =>
    s.api('POST', '/api/costes/trabajos', {
      as: admin,
      body: { nombre: 'Reforma del torno', activo_id: torno, lineas, ...body },
    });
  const ver = async (id: number) =>
    (await s.api('GET', '/api/costes/trabajos/{id}', { as: admin, params: { id } })).data;
  const enviar = (id: number) => s.api('POST', '/api/costes/trabajos/{id}/enviar', { as: admin, params: { id } });
  const decidir = (id: number, accion: 'aprobar' | 'rechazar' | 'retirar', as = otro, version = 1) =>
    s.api('POST', '/api/costes/trabajos/{id}/decidir', {
      as,
      params: { id },
      body: { accion, version, motivo: 'Visto' },
    });
  const borrador = (id: number, body: object) =>
    s.api('PUT', '/api/costes/trabajos/{id}/borrador', { as: admin, params: { id }, body: { lineas, ...body } });
  return { s, admin, otro, tec, torno, unidad, aprobarUnidad, lineas, crear, ver, enviar, decidir, borrador };
}

it('se escribe, lo aprueba otra persona y un cambio hace otra versión', async () => {
  const t = await taller();
  const { id } = (await t.crear()).data;
  expect((await t.ver(id)).versiones[0]).toMatchObject({ estado: 'borrador', totales: { coste: 300 } });
  expect((await t.decidir(id, 'aprobar')).status).toBe(409);
  expect((await t.enviar(id)).data.aprobado).toBe(false);
  expect((await t.borrador(id, {})).status).toBe(409);
  expect((await t.decidir(id, 'aprobar', t.admin)).status).toBe(403);
  expect((await t.decidir(id, 'aprobar', t.tec)).status).toBe(403);
  expect((await t.decidir(id, 'aprobar', t.otro, 9)).status).toBe(409);
  expect((await t.decidir(id, 'aprobar')).data).toEqual({ estado: 'aprobado', faltan: 0 });

  // Cambia el precio de la unidad de obra: lo aprobado no se mueve.
  await t.s.api('PUT', '/api/costes/unidades/{id}/borrador', {
    as: t.admin,
    params: { id: t.unidad },
    body: { precio_manual: 30, motivo_precio: 'Acordado', motivo: 'Sube' },
  });
  await t.aprobarUnidad();
  expect((await t.ver(id)).versiones[0]!.totales.coste).toBe(300);
  expect((await t.borrador(id, {})).status).toBe(400);
  await t.borrador(id, { motivo: 'Precio nuevo' });
  const con = await t.ver(id);
  expect(con.versiones.map((v) => [v.version, v.estado, v.totales.coste])).toEqual([
    [2, 'borrador', 400],
    [1, 'aprobado', 300],
  ]);
  expect(con.versiones[0]!.lineas[0]!.unidad_version).toBe(2);
  await t.enviar(id);
  await t.decidir(id, 'rechazar', t.otro, 2);
  await t.borrador(id, { motivo: 'Otra vez' });
  await t.enviar(id);
  await t.decidir(id, 'aprobar', t.otro, 3);
  expect((await t.ver(id)).versiones.map((v) => v.estado)).toEqual(['aprobado', 'rechazado', 'sustituido']);
});

it('los pequeños no esperan, los grandes piden dos personas y sin precio no se manda', async () => {
  const t = await taller();
  const ajuste = (clave: string, valor: string) =>
    t.s.db
      .prepare('INSERT OR REPLACE INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, ?, ?)')
      .bind(clave, valor)
      .run();
  await ajuste('umbral_aprobacion_gasto', '301');
  const a = (await t.crear()).data.id;
  expect((await t.enviar(a)).data.aprobado).toBe(true);
  await ajuste('umbral_aprobacion_gasto', '300');
  await ajuste('umbral_doble_aprobacion', '300');
  const b = (await t.crear()).data.id;
  await t.enviar(b);
  expect((await t.decidir(b, 'aprobar')).data).toEqual({ estado: 'revision', faltan: 1 });
  expect((await t.decidir(b, 'aprobar')).status).toBe(409);
  const tercera = await t.s.persona({ rol: 'administrador' });
  expect((await t.decidir(b, 'aprobar', tercera)).data.estado).toBe('aprobado');
  const c = (await t.crear({ lineas: [{ clase: 'otro', concepto: 'Grúa', cantidad: 1, unidad: 'ud' }] })).data.id;
  expect((await t.enviar(c)).status).toBe(409);
});

it('se une a su orden más tarde, usa sus ofertas y enseña lo gastado', async () => {
  const t = await taller();
  const orden = (
    await t.s.api('POST', '/api/ordenes', {
      as: t.admin,
      body: { activo_id: t.torno, titulo: 'Reforma', tipo: 'mejora' },
    })
  ).data.id;
  const pv = (await t.s.api('POST', '/api/proveedores', { as: t.admin, body: { codigo: 'PV', nombre: 'Norte' } })).data;
  const oferta = (await t.s.db
    .prepare(
      "INSERT INTO ofertas (orden_id, proveedor_id, estado, pide, importe) VALUES (?, ?, 'recibida', 'x', 500) RETURNING id",
    )
    .bind(orden, pv.id)
    .first<number>('id'))!;
  const conOferta = { lineas: [{ clase: 'oferta', oferta_id: oferta, cantidad: 1 }] };
  expect((await t.crear(conOferta)).status).toBe(400);
  const { id } = (await t.crear()).data;
  const unir = (orden_id: number | null) =>
    t.s.api('PUT', '/api/costes/trabajos/{id}', { as: t.admin, params: { id }, body: { nombre: 'Reforma', orden_id } });
  expect((await unir(orden)).status).toBe(200);
  const sugerencias = (
    await t.s.api('GET', '/api/costes/trabajos/sugerencias', { as: t.admin, query: { orden_id: orden } })
  ).data;
  expect(sugerencias.ofertas).toEqual([expect.objectContaining({ id: oferta, importe: 500, proveedor: 'Norte' })]);
  await t.borrador(id, conOferta);
  expect((await unir(null)).status).toBe(409);
  await t.s.db.prepare("UPDATE ordenes SET estado = 'cerrada', coste_externo = 620 WHERE id = ?").bind(orden).run();
  const x = await t.ver(id);
  expect(x).toMatchObject({ activo_id: t.torno, real: { coste: 620, terminada: true } });
  expect(x.versiones[0]!.totales.coste).toBe(500);
  const copia = (
    await t.s.api('POST', '/api/costes/trabajos/{id}/copiar', { as: t.admin, params: { id }, body: { nombre: 'Otro' } })
  ).data.id;
  expect((await t.ver(copia)).versiones[0]!.lineas[0]).toMatchObject({ clase: 'servicio', oferta_id: null });
  const cancelar = () =>
    t.s.api('POST', '/api/costes/trabajos/{id}/cancelar', {
      as: t.admin,
      params: { id },
      body: { motivo: 'No se hace' },
    });
  expect([(await cancelar()).status, (await cancelar()).status, (await t.enviar(id)).status]).toEqual([200, 409, 409]);
});
