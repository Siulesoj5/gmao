import { expect, it } from 'vitest';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina();
  const as = jefe;
  const pv = (
    await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'PV', nombre: 'P', plazo_entrega_dias: 7 } })
  ).data;
  const rep = (
    await s.api('POST', '/api/almacen/repuestos', {
      as,
      body: { codigo: 'FIL-01', descripcion: 'Filtro', proveedor_id: pv.id },
    })
  ).data.id;
  const alm = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  await s.api('POST', '/api/almacen/movimientos', {
    as,
    body: { tipo: 'entrada', repuesto_id: rep, almacen_id: alm, cantidad: 3, precio: 12 },
  });
  const gama_id = (
    await s.api('POST', '/api/gamas', {
      as,
      body: {
        ...{ codigo: 'G', nombre: 'Filtros', especialidad: 'mecanica', horas_estimadas: 1.5, tareas: [{ texto: 'x' }] },
        repuestos: [{ repuesto_id: rep, cantidad: 2 }],
      },
    })
  ).data.id;
  const plan = (body: object) =>
    s.api('POST', '/api/planes', {
      as,
      body: { activo_id: torno, frecuencia_tipo: 'dias', frecuencia_valor: 20, ...body } as never,
    });
  const ver = async (quien = jefe, meses = 3) =>
    (await s.api('GET', '/api/planes/prevision', { as: quien, query: { meses } })).data;
  return { s, jefe, tec, rep, gama_id, plan, ver };
}

it('suma las horas de cada mes y dice cuándo faltará material y cuándo pedirlo', async () => {
  const t = await taller();
  await t.plan({ titulo: 'Filtros', gama_id: t.gama_id, ultima_fecha: HOY });
  await t.plan({ titulo: 'Por horas', frecuencia_tipo: 'horas', frecuencia_valor: 100 });
  await t.plan({ titulo: 'Sin gama', frecuencia_valor: 1000, ultima_fecha: sumarDias(HOY, -1000) });
  const p = await t.ver();
  // Cada 20 días desde hoy, hasta el final del periodo.
  const dias = Math.floor((Date.parse(p.hasta) - Date.parse(HOY)) / 86_400_000 / 20);
  const suma = (n: number[]) => n.reduce((a, b) => a + b, 0);
  expect(p.meses).toHaveLength(3);
  expect(suma(p.meses.map((m) => m.veces))).toBe(dias + 1);
  expect(suma(p.meses.map((m) => m.horas))).toBeCloseTo(dias * 1.5);
  expect(p.especialidades.map((e) => [e.especialidad, suma(e.horas)])).toEqual([['mecanica', dias * 1.5]]);
  expect(p.planes.map((x) => [x.titulo, x.primera, x.horas])).toEqual([
    ['Filtros', sumarDias(HOY, 20), 1.5],
    ['Sin gama', HOY, null],
  ]);
  expect(p.sin_uso.map((x) => x.titulo)).toEqual(['Por horas']);
  // Hay 3: la primera vez saca 2, y a la segunda, a los 40 días, falta 1. El proveedor tarda 7.
  expect(p.repuestos).toEqual([
    expect.objectContaining({
      ...{ codigo: 'FIL-01', necesario: dias * 2, disponible: 3, en_camino: 0, faltan: dias * 2 - 3 },
      ...{ falta_el: sumarDias(HOY, 40), pedir_antes: sumarDias(HOY, 33) },
    }),
  ]);
});

it('no cuenta dos veces el material de una orden ya abierta', async () => {
  const t = await taller();
  await t.plan({ titulo: 'Filtros', gama_id: t.gama_id, ultima_fecha: sumarDias(HOY, -20), fija: true });
  const antes = (await t.ver()).repuestos![0]!;
  expect(await generarPreventivas(t.s.db, HOY)).toBe(1);
  const luego = (await t.ver()).repuestos![0]!;
  expect(luego).toMatchObject({ disponible: 1, necesario: antes.necesario - 2 });
  expect([luego.faltan, luego.falta_el]).toEqual([antes.faltan, antes.falta_el]);
});

it('solo cuenta lo de su organización, y los meses van de 1 a 12', async () => {
  const t = await taller();
  await t.plan({ titulo: 'Filtros', gama_id: t.gama_id, ultima_fecha: HOY });
  for (const meses of [0, 13, 1.5])
    expect((await t.s.api('GET', '/api/planes/prevision', { as: t.jefe, query: { meses } })).status).toBe(400);
  await t.plan({ titulo: 'Parado', activo: false, ultima_fecha: HOY });
  expect((await t.ver(t.tec)).planes.map((x) => x.titulo)).toEqual(['Filtros']);
  await t.s.db.prepare("UPDATE activos SET estado = 'baja'").run();
  expect((await t.ver()).planes).toEqual([]);
});
