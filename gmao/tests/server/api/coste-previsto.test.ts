import { expect, it } from 'vitest';
import { tarifaDe } from '../../../apps/server/src/features/costes/domain/coste.ts';
import {
  costeCadaVez,
  hayQueMirar,
  separacion,
} from '../../../apps/server/src/features/preventivo/domain/coste-previsto.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

it('cada vez cuesta horas por tarifa más materiales, y lo que no se sabe falta, no vale cero', () => {
  // 1,5 h × 30 €/h = 45 €; 2 filtros × 12 € = 24 €.
  const propio = { horas: 1.5, externo: false, coste_servicio: null, tarifa: 30 };
  expect(costeCadaVez({ ...propio, materiales: [{ cantidad: 2, precio: 12 }] })).toEqual({
    ...{ mano_obra: 45, materiales: 24, servicio: 0, total: 69, falta: [] },
  });
  expect(costeCadaVez({ ...propio, tarifa: null, materiales: [{ cantidad: 1, precio: 0 }] }).falta).toEqual([
    'tarifa',
    'precio',
  ]);
  expect(costeCadaVez({ ...propio, horas: null, materiales: [] }).falta).toEqual(['horas']);
  // Un proveedor: sus horas no son del equipo.
  expect(costeCadaVez({ ...propio, externo: true, materiales: [] })).toMatchObject({ total: 0, falta: ['servicio'] });
  expect(costeCadaVez({ ...propio, externo: true, coste_servicio: 200, materiales: [] })).toMatchObject({
    ...{ mano_obra: 0, servicio: 200, total: 200, falta: [] },
  });
});

it('la tarifa es la media de la especialidad o, si no hay nadie, la de todos', () => {
  const equipo = [
    { especialidad: 'mecanica', coste_hora: 20 },
    { especialidad: 'mecanica', coste_hora: 30 },
    { especialidad: 'electrica', coste_hora: 40 },
  ];
  expect(tarifaDe(equipo, 'mecanica')).toBe(25);
  expect(tarifaDe(equipo, 'soldadura')).toBe(30);
  expect(tarifaDe([], 'mecanica')).toBeNull();
  expect([separacion(3, 2), separacion(1, 2), separacion(1, 0), separacion(null, 2)]).toEqual([50, -50, null, null]);
  expect([hayQueMirar(2, 50), hayQueMirar(3, 50), hayQueMirar(3, 19, null)]).toEqual([false, true, false]);
});

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  await s.db
    .prepare("UPDATE usuarios SET coste_hora = 30, horas_semana = 35, especialidad = 'mecanica' WHERE id = ?")
    .bind(tec.id)
    .run();
  const torno = await s.maquina();
  const pv = (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'PV', nombre: 'P' } })).data.id;
  const rep = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'FIL-01', descripcion: 'Filtro' } })
  ).data.id;
  await s.db.prepare('UPDATE repuestos SET precio = 12 WHERE id = ?').bind(rep).run();
  const gama_id = (
    await s.api('POST', '/api/gamas', {
      as: jefe,
      body: {
        ...{ codigo: 'G', nombre: 'Filtros', especialidad: 'mecanica', horas_estimadas: 1.5, tareas: [{ texto: 'x' }] },
        repuestos: [{ repuesto_id: rep, cantidad: 2 }],
      },
    })
  ).data.id;
  const plan = async (body: object, as = jefe) =>
    s.api('POST', '/api/planes', {
      as,
      body: { activo_id: torno, frecuencia_tipo: 'dias', frecuencia_valor: 20, ultima_fecha: HOY, ...body } as never,
    });
  return { s, jefe, tec, torno, pv, rep, gama_id, plan };
}

it('suma lo que costarán los planes, por meses y por partidas', async () => {
  const t = await taller();
  await t.plan({ titulo: 'Filtros', gama_id: t.gama_id });
  await t.plan({ titulo: 'Revisión del proveedor', proveedor_id: t.pv, coste_servicio: 200 });
  await t.plan({ titulo: 'Sin gama' });
  const r = (await t.s.api('GET', '/api/planes/costes', { as: t.jefe, query: { meses: 3 } })).data;
  const veces = Math.floor((Date.parse(r.hasta) - Date.parse(HOY)) / 86_400_000 / 20);
  const suma = (k: 'mano_obra' | 'materiales' | 'servicio' | 'total' | 'sin_datos') =>
    r.meses.reduce((n, m) => n + m[k], 0);
  expect([suma('mano_obra'), suma('materiales'), suma('servicio')]).toEqual([veces * 45, veces * 24, veces * 200]);
  expect([suma('total'), suma('sin_datos')]).toEqual([veces * 269, veces]);
  expect(r.planes.map((p) => [p.titulo, p.horas, p.total, p.cada_vez.falta])).toEqual([
    ['Filtros', 1.5, veces * 69, []],
    ['Revisión del proveedor', 0, veces * 200, []],
    ['Sin gama', 0, 0, ['horas']],
  ]);
  const solo = (q: object) => t.s.api('GET', '/api/planes/costes', { as: t.jefe, query: { meses: 3, ...q } });
  expect((await solo({ especialidad: 'mecanica' })).data.planes.map((p) => p.titulo)).toEqual(['Filtros']);
  expect((await solo({ activo_id: t.torno + 1 })).data.planes).toEqual([]);
  expect((await solo({ meses: 13 })).status).toBe(400);
  // Las horas del proveedor no cargan al equipo en la previsión.
  const p = (await t.s.api('GET', '/api/planes/prevision', { as: t.jefe, query: { meses: 3 } })).data;
  expect(p.meses.reduce((n, m) => n + m.horas, 0)).toBeCloseTo(veces * 1.5);
});

it('separa lo gastado, lo que ya tiene orden y lo que queda del año, sin contarlo dos veces', async () => {
  const t = await taller();
  await t.plan({ titulo: 'Filtros', gama_id: t.gama_id, ultima_fecha: sumarDias(HOY, -400), frecuencia_valor: 400 });
  const ver = async () => (await t.s.api('GET', '/api/planes/costes', { as: t.jefe })).data.anio;
  expect(await ver()).toMatchObject({ real: 0, en_marcha: 0, previsto: 69 });
  const id = (await t.s.db.prepare('SELECT id FROM planes').first<number>('id'))!;
  const orden = (await t.s.api('POST', '/api/planes/{id}/orden', { as: t.jefe, params: { id } })).data.id;
  expect(await ver()).toMatchObject({ real: 0, en_marcha: 69, previsto: 0 });
  await t.s.db
    .prepare(
      "UPDATE ordenes SET estado = 'cerrada', fin = ?, horas_trabajo = 2, asignado_id = ?, coste_materiales = 24 WHERE id = ?",
    )
    .bind(`${HOY} 10:00:00`, t.tec.id, orden)
    .run();
  await t.s.db.prepare('UPDATE planes SET ultima_fecha = ?').bind(HOY).run();
  // 2 h × 30 €/h + 24 € de material.
  expect(await ver()).toMatchObject({ real: 84, en_marcha: 0, previsto: 0 });
  const d = (await t.s.api('GET', '/api/planes/desviaciones', { as: t.jefe })).data;
  expect(d).toEqual([
    expect.objectContaining({
      ...{ titulo: 'Filtros', veces: 1, mirar: false },
      horas: { previsto: 1.5, real: 2, separacion: 33 },
      coste: { previsto: 69, real: 84, separacion: 22 },
      materiales: [expect.objectContaining({ codigo: 'FIL-01', previsto: 2, real: 0 })],
    }),
  ]);
});

it('probar otra frecuencia no toca los planes y avisa de los obligatorios', async () => {
  const t = await taller();
  await t.plan({ titulo: 'Filtros', gama_id: t.gama_id, origen: 'norma' });
  const plan_id = (await t.s.db.prepare('SELECT id FROM planes').first<number>('id'))!;
  const probar = (body: object, as = t.jefe) => t.s.api('POST', '/api/planes/probar', { as, body: body as never });
  const r = (
    await probar({ meses: 3, horas_semana: 70, cambios: [{ plan_id, frecuencia_tipo: 'dias', frecuencia_valor: 10 }] })
  ).data;
  const dias = (Date.parse(r.meses[2]!.mes + '-28') - Date.parse(HOY)) / 86_400_000;
  expect(dias).toBeGreaterThan(50);
  const [p] = r.planes;
  expect(p).toMatchObject({ obligado: true, antes: { coste: p!.antes.veces * 69 } });
  expect(p!.despues.veces).toBeGreaterThanOrEqual(p!.antes.veces * 2);
  expect(r.horas_semana).toBe(35);
  expect(r.meses[1]!.despues.capacidad).toBe(r.meses[1]!.antes.capacidad * 2);
  expect(await t.s.db.prepare('SELECT frecuencia_valor FROM planes').first('frecuencia_valor')).toBe(20);
  const cambio = { plan_id, frecuencia_tipo: 'dias', frecuencia_valor: 10 };
  expect((await probar({ cambios: [{ ...cambio, plan_id: 999 }] })).status).toBe(404);
  expect((await probar({ cambios: [{ ...cambio, frecuencia_valor: 0 }] })).status).toBe(400);
  expect((await probar({ cambios: [] }, t.tec)).status).toBe(403);
});

it('lo que cobra el proveedor solo lo ve y lo cambia quien ve los costes', async () => {
  const t = await taller();
  expect((await t.plan({ titulo: 'X', coste_servicio: 50 })).status).toBe(400);
  const { id } = (await t.plan({ titulo: 'Revisión', proveedor_id: t.pv, coste_servicio: 200 })).data;
  const ver = async (as = t.jefe) =>
    (await t.s.api('GET', '/api/planes/{id}', { as, params: { id } })).data.coste_servicio;
  expect([await ver(), await ver(t.tec)]).toEqual([200, null]);
  const cuerpo = { titulo: 'Revisión', frecuencia_tipo: 'dias' as const, frecuencia_valor: 20 };
  const cambiar = (body: object) =>
    t.s.api('PUT', '/api/planes/{id}', { as: t.jefe, params: { id }, body: { ...cuerpo, ...body } });
  await cambiar({ proveedor_id: t.pv });
  expect(await ver()).toBe(200);
  await cambiar({ proveedor_id: t.pv, coste_servicio: 250 });
  expect(await ver()).toBe(250);
  await cambiar({ proveedor_id: null });
  expect(await ver()).toBeNull();
  for (const ruta of ['/api/planes/costes', '/api/planes/desviaciones'] as const)
    expect((await t.s.api('GET', ruta, { as: t.tec })).status).toBe(403);
});
