import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const orden = (
    await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Cambiar el control numérico', tipo: 'mejora' },
    })
  ).data.id;
  await s.db
    .prepare("UPDATE ordenes SET estado = 'cerrada', fin = ?, coste_externo = 9000 WHERE id = ?")
    .bind(`${HOY} 08:00:00`, orden)
    .run();
  const proponer = (as = jefe, motivo = 'Alarga la vida del torno') =>
    s.request('POST', `/api/costes/ordenes/${orden}/inversion`, { as, body: { motivo } });
  const decidir = (body: object, as = admin) =>
    s.request('POST', `/api/costes/ordenes/${orden}/inversion/decidir`, { as, body });
  const ver = async () =>
    (await s.api('GET', '/api/costes/ordenes/{id}/inversion', { as: admin, params: { id: orden } })).data;
  const costes = async () =>
    (await s.api('GET', '/api/costes', { as: admin, query: { anio: Number(HOY.slice(0, 4)) } })).data;
  return { s, admin, jefe, tec, orden, proponer, decidir, ver, costes };
}

describe('gasto o inversión', () => {
  // A mano: la orden cuesta 9000 y el gasto suelto 1000, los dos inversión. Gastado, 10000; inversión, 10000.
  it('no cuenta como inversión hasta que lo acepta quien lleva los costes', async () => {
    const t = await taller();
    expect((await t.proponer(t.tec)).status).toBe(403);
    expect((await t.proponer(t.jefe, '')).status).toBe(400);
    expect((await t.proponer()).status).toBe(201);
    expect((await t.proponer()).status).toBe(409);
    expect(await t.costes()).toMatchObject({ real: 9000, inversion: 0 });
    const avisos = await t.s.db
      .prepare("SELECT usuario_id FROM notificaciones WHERE tipo = 'inversion_propuesta'")
      .all<{ usuario_id: number }>();
    expect(avisos.results.map((x) => x.usuario_id)).toContain(t.admin.id);
    expect((await t.decidir({ si: true }, t.tec)).status).toBe(403);
    expect((await t.decidir({})).status).toBe(400);
    expect((await t.decidir({ si: true })).status).toBe(200);
    expect((await t.decidir({ si: false, respuesta: 'No' })).status).toBe(409);
    await t.s.api('POST', '/api/costes/cargos', {
      as: t.admin,
      body: {
        ...{ fecha: HOY, clase: 'gasto', partida: 'externo', concepto: 'Cimentación', importe: 1000 },
        inversion: true,
      },
    });
    expect(await t.costes()).toMatchObject({ real: 10_000, inversion: 10_000 });
  });

  it('decir que no pide por qué, y se puede volver a proponer', async () => {
    const t = await taller();
    await t.proponer();
    expect((await t.decidir({ si: false })).status).toBe(400);
    expect((await t.decidir({ si: false, respuesta: 'Es una reparación normal' })).status).toBe(200);
    expect(await t.ver()).toMatchObject({
      puede_proponer: true,
      inversion: { estado: 'no', respuesta: 'Es una reparación normal' },
    });
    expect((await t.proponer(t.jefe, 'Ahora hace piezas más grandes')).status).toBe(201);
    expect(await t.ver()).toMatchObject({ puede_decidir: true, inversion: { estado: 'propuesta', respuesta: '' } });
    expect(await t.costes()).toMatchObject({ inversion: 0 });
  });

  it('lo que vuelve no es una inversión', async () => {
    const t = await taller();
    const body = {
      ...{ fecha: HOY, clase: 'recuperacion', partida: 'externo', concepto: 'Abono', importe: 5 },
      inversion: true,
    };
    expect((await t.s.request('POST', '/api/costes/cargos', { as: t.admin, body })).status).toBe(400);
  });
});
