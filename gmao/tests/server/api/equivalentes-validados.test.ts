import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const fresa = await s.maquina({ codigo: 'FRE-1' });
  await s.db.exec(`INSERT INTO repuestos (id, codigo, descripcion) VALUES
    (71, 'R-1', 'Rodamiento SKF'), (72, 'R-2', 'Rodamiento FAG'), (73, 'R-3', 'Aceite')`);
  await s.db.exec("UPDATE repuestos SET unidad = 'l' WHERE id = 73");
  const alm = (await s.db.prepare('SELECT id FROM almacenes LIMIT 1').first<{ id: number }>())!.id;
  await s.db.prepare('INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (72, ?, 5)').bind(alm).run();
  /** Una orden que necesita dos R-1, y no hay ninguno. */
  const orden = async (activo = torno) => {
    const r = await s.db
      .prepare("INSERT INTO ordenes (activo_id, tipo, estado, titulo) VALUES (?, 'correctiva', 'pendiente', 'Cambiar')")
      .bind(activo)
      .run();
    const id = Number(r.meta.last_row_id);
    await s.db.prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, 71, 2)').bind(id).run();
    return id;
  };
  const proponer = async (b: object = {}, as = jefe, id = 71, otro = 72) =>
    (
      await s.request('PUT', `/api/almacen/repuestos/${id}/equivalentes/${otro}`, {
        as,
        body: { sentido: 'sirve', ...b },
      })
    ).status;
  const decidir = async (accion: string, as = admin, motivo = 'Mismas medidas') =>
    (await s.request('POST', '/api/almacen/repuestos/71/equivalentes/72/estado', { as, body: { accion, motivo } }))
      .status;
  const ver = async (id = 71) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}/equivalentes', { as: jefe, params: { id } })).data.equivalentes;
  const falta = async (id: number) =>
    (await s.api('GET', '/api/ordenes/{id}/equivalentes', { as: jefe, params: { id } })).data;
  const usar = async (id: number, condiciones = '', as = jefe) =>
    (
      await s.request('POST', `/api/ordenes/${id}/equivalentes`, {
        as,
        body: { repuesto_id: 71, equivalente_id: 72, condiciones },
      })
    ).status;
  return { s, admin, jefe, tec, torno, fresa, orden, proponer, decidir, ver, falta, usar };
}

describe('repuestos equivalentes', () => {
  it('uno lo propone y otro lo da por bueno; hasta entonces no se ofrece', async () => {
    const t = await taller();
    const o = await t.orden();
    expect(await t.proponer({}, t.tec)).toBe(403);
    expect(await t.proponer({ hasta: '2020-01-01' })).toBe(400);
    expect(await t.proponer({}, t.jefe, 71, 73)).toBe(409);
    expect(await t.proponer({ condiciones: 'Hasta 3000 rpm' })).toBe(200);
    expect((await t.ver())[0]).toMatchObject({ estado: 'propuesta', vale: false, sentido: 'sirve' });
    expect(await t.falta(o)).toEqual([]);
    expect(await t.decidir('validar', t.jefe)).toBe(403);
    expect(await t.decidir('revocar')).toBe(409);
    expect(await t.decidir('validar')).toBe(200);
    expect((await t.falta(o))[0]).toMatchObject({
      ...{ codigo: 'R-1', pide: 2, hay: 0 },
      equivalentes: [{ codigo: 'R-2', disponible: 5, condiciones: 'Hasta 3000 rpm', solo_en: '' }],
    });
    // Cambiarlo obliga a decidir otra vez.
    expect(await t.proponer()).toBe(200);
    expect(await t.falta(o)).toEqual([]);
  });

  it('solo vale en su sentido, visto desde los dos lados', async () => {
    const t = await taller();
    await t.proponer({}, t.admin);
    expect((await t.ver(72))[0]).toMatchObject({ codigo: 'R-1', sentido: 'al_reves', vale: true });
    expect(await t.falta(await t.orden())).toHaveLength(1);
    await t.proponer({}, t.admin, 72, 71);
    expect((await t.ver())[0]).toMatchObject({ sentido: 'al_reves' });
    expect(await t.falta(await t.orden())).toEqual([]);
  });

  it('solo en sus máquinas y hasta su fecha', async () => {
    const t = await taller();
    await t.proponer({ activos: [t.torno] }, t.admin);
    expect(await t.falta(await t.orden())).toHaveLength(1);
    expect(await t.falta(await t.orden(t.fresa))).toEqual([]);
    await t.s.db.exec("UPDATE repuesto_equivalentes SET hasta = '2020-01-01'");
    expect((await t.ver())[0]).toMatchObject({ vale: false, maquinas: [{ codigo: 'TOR-1' }] });
    expect(await t.falta(await t.orden())).toEqual([]);
  });

  it('se usa aceptando las condiciones, y al dejar de valer dice qué órdenes lo llevan', async () => {
    const t = await taller();
    const o = await t.orden();
    await t.proponer({ condiciones: 'Hasta 3000 rpm' }, t.admin);
    expect(await t.usar(o, 'Hasta 3000 rpm', t.tec)).toBe(403);
    expect(await t.usar(o)).toBe(409);
    expect(await t.usar(o, 'Hasta 3000 rpm')).toBe(201);
    const { data } = await t.s.api('GET', '/api/ordenes/{id}', { as: t.jefe, params: { id: o } });
    expect(data.reservas).toMatchObject([{ codigo: 'R-2', cantidad: 2, en_lugar_de: 'R-1' }]);
    expect(await t.usar(o, 'Hasta 3000 rpm')).toBe(404);
    expect((await t.ver())[0]!.ordenes).toEqual([o]);
    // Ya hay 2 reservados de 5: para otras dos órdenes de 2 solo llega para una.
    expect(await t.usar(await t.orden(), 'Hasta 3000 rpm')).toBe(201);
    expect(await t.usar(await t.orden(), 'Hasta 3000 rpm')).toBe(409);
    expect(await t.decidir('revocar', t.admin, '')).toBe(400);
    expect(await t.decidir('revocar', t.admin, 'Se calienta')).toBe(200);
    expect((await t.ver())[0]).toMatchObject({ estado: 'revocada', motivo: 'Se calienta', vale: false });
    const sigue = await t.s.api('GET', '/api/ordenes/{id}', { as: t.jefe, params: { id: o } });
    expect(sigue.data.reservas).toHaveLength(1);
  });
});
