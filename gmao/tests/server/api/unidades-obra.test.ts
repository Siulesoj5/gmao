import { expect, it } from 'vitest';
import { haceCiclo, importeDe, precioCalculado } from '../../../apps/server/src/features/costes/domain/unidades.ts';
import { createTestServer } from '../support/server.ts';

it('el precio suma lo que lleva, con su merma, y sin un precio no hay total', () => {
  // 0,5 h × 30 € = 15 €; 2 kg con un 10 % de merma × 5 € = 11 €.
  const obra = { cantidad: 0.5, merma: 0, precio: 30 };
  const pintura = { cantidad: 2, merma: 10, precio: 5 };
  expect([importeDe(obra), importeDe(pintura)]).toEqual([15, 11]);
  expect(precioCalculado([obra, pintura])).toBe(26);
  expect(precioCalculado([obra, { ...pintura, precio: null }])).toBeNull();
  expect(precioCalculado([])).toBeNull();
});

it('una unidad no puede acabar dentro de sí misma', () => {
  const lleva = new Map([
    [2, [3]],
    [3, [4]],
  ]);
  expect([haceCiclo(4, [2], lleva), haceCiclo(1, [2], lleva), haceCiclo(1, [1], lleva)]).toEqual([true, false, true]);
});

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  await s.db.prepare("UPDATE usuarios SET coste_hora = 30, especialidad = 'mecanica' WHERE id = ?").bind(tec.id).run();
  const rep = (
    await s.api('POST', '/api/almacen/repuestos', {
      as: admin,
      body: { codigo: 'PIN', descripcion: 'Pintura', unidad: 'kg' },
    })
  ).data.id;
  await s.db.prepare('UPDATE repuestos SET precio = 5 WHERE id = ?').bind(rep).run();
  const crear = (body: object) =>
    s.api('POST', '/api/costes/unidades', { as: admin, body: { nombre: 'X', unidad: 'm²', ...body } as never });
  const ver = async (id: number) =>
    (await s.api('GET', '/api/costes/unidades/{id}', { as: admin, params: { id } })).data;
  const aprobar = (id: number) => s.api('POST', '/api/costes/unidades/{id}/aprobar', { as: admin, params: { id } });
  const borrador = (id: number, body: object) =>
    s.api('PUT', '/api/costes/unidades/{id}/borrador', { as: admin, params: { id }, body });
  const pintar = [
    { clase: 'mano_obra', especialidad: 'mecanica', cantidad: 0.5 },
    { clase: 'material', repuesto_id: rep, cantidad: 2000, unidad: 'g', merma: 10 },
  ];
  return { s, admin, tec, rep, crear, ver, aprobar, borrador, pintar };
}

it('al aprobarla se quedan sus precios, y cambiarla hace otra versión', async () => {
  const t = await taller();
  const { id } = (await t.crear({ codigo: 'PINTAR', recursos: t.pintar })).data;
  // 2.000 g son 2 kg: 15 + 11.
  expect((await t.ver(id)).versiones[0]).toMatchObject({ version: 1, estado: 'borrador', precio: 26 });
  expect((await t.aprobar(id)).data).toEqual({ version: 1, precio: 26 });
  await t.s.db.prepare('UPDATE repuestos SET precio = 50').run();
  await t.s.db.prepare('UPDATE usuarios SET coste_hora = 99').run();
  expect((await t.ver(id)).versiones[0]).toMatchObject({ estado: 'vigente', precio: 26, calculado: 26 });
  expect((await t.aprobar(id)).status).toBe(409);
  const recursos = [{ clase: 'servicio', concepto: 'Pintor', cantidad: 1, unidad: 'ud', precio: 40 }];
  expect((await t.borrador(id, { recursos })).status).toBe(400);
  await t.borrador(id, { recursos, motivo: 'Lo hace otra empresa' });
  await t.borrador(id, { recursos, motivo: 'Lo hace otra empresa', precio_manual: 38, motivo_precio: 'Oferta' });
  expect((await t.aprobar(id)).data).toEqual({ version: 2, precio: 38 });
  expect((await t.ver(id)).versiones.map((v) => [v.version, v.estado, v.precio, v.calculado])).toEqual([
    [2, 'vigente', 38, 40],
    [1, 'sustituida', 26, 26],
  ]);
  const lista = (await t.s.api('GET', '/api/costes/unidades', { as: t.admin })).data;
  expect(lista).toEqual([expect.objectContaining({ codigo: 'PINTAR', version: 2, precio: 38, borrador: false })]);
});

it('rechaza lo que no cuadra: magnitudes distintas, precios sin explicar y unidades en círculo', async () => {
  const t = await taller();
  const mal = async (body: object) => (await t.crear({ codigo: 'MAL', ...body })).status;
  expect(await mal({ recursos: [{ clase: 'material', repuesto_id: t.rep, cantidad: 1, unidad: 'm' }] })).toBe(409);
  expect(await mal({ recursos: [], precio_manual: 5 })).toBe(400);
  expect(await mal({ recursos: [] })).toBe(400);
  expect(await mal({ recursos: t.pintar, unidad: 'inventada' })).toBe(400);
  const a = (await t.crear({ codigo: 'A', recursos: t.pintar })).data.id;
  expect((await t.crear({ codigo: 'a', recursos: t.pintar })).status).toBe(409);
  const b = (await t.crear({ codigo: 'B', recursos: [{ clase: 'unidad', componente_id: a, cantidad: 3 }] })).data.id;
  const deB = [{ clase: 'unidad' as const, componente_id: b, cantidad: 1 }];
  expect((await t.borrador(a, { recursos: deB })).status).toBe(409);
  // B no tiene precio hasta que se aprueba A.
  expect((await t.aprobar(b)).status).toBe(409);
  await t.aprobar(a);
  expect((await t.aprobar(b)).data.precio).toBe(78);
  expect((await t.ver(a)).usada_en.map((x) => x.codigo)).toEqual(['B']);
  const copia = (
    await t.s.api('POST', '/api/costes/unidades/{id}/copiar', {
      as: t.admin,
      params: { id: a },
      body: { codigo: 'A2', nombre: 'Otra' },
    })
  ).data.id;
  expect((await t.ver(copia)).versiones).toEqual([
    expect.objectContaining({ version: 1, estado: 'borrador', precio: 26 }),
  ]);
});

it('trae un catálogo de una hoja, mirando antes y sin repetir', async () => {
  const t = await taller();
  await t.crear({ codigo: 'YA', recursos: t.pintar });
  const traer = async (filas: Record<string, unknown>[], validar: boolean) =>
    (await t.s.api('POST', '/api/costes/unidades/importar', { as: t.admin, body: { filas, validar } })).data;
  const buenas = [
    { codigo: 'YA', nombre: 'Ya está', unidad: 'm', precio: 1 },
    { codigo: 'TUBO', nombre: 'Cambiar tubo', unidad: 'M', precio: '12,50' },
  ];
  const mala = { codigo: 'TUBO', nombre: 'Repetida', unidad: 'm', precio: 3 };
  expect(await traer([...buenas, mala, { codigo: 'SIN' }], false)).toMatchObject({
    ...{ nuevas: 1, repetidas: 1 },
    errores: [{ fila: 4 }, { fila: 5 }],
  });
  const cuantas = async () => (await t.s.api('GET', '/api/costes/unidades', { as: t.admin })).data.length;
  await traer(buenas, true);
  expect(await cuantas()).toBe(1);
  expect(await traer(buenas, false)).toEqual({ nuevas: 1, repetidas: 1, errores: [] });
  expect(await cuantas()).toBe(2);
  const tubo = (await t.s.api('GET', '/api/costes/unidades', { as: t.admin })).data.find((x) => x.codigo === 'TUBO')!;
  expect((await t.aprobar(tubo.id)).data.precio).toBe(12.5);
});
