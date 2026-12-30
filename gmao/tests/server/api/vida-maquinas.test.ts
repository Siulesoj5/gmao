import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const hoy = new Date().toISOString().slice(0, 10);

async function escenario() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const id = await s.maquina({ clase: 'TOR' });
  await s.db.batch([
    s.db.prepare("INSERT INTO ubicaciones (id, nombre) VALUES (901, 'Nave 1')"),
    s.db.prepare("INSERT INTO ubicaciones (id, nombre, padre_id) VALUES (902, 'Torneado', 901)"),
    s.db.prepare("UPDATE activos SET codigo = 'TOR-1', ubicacion_id = 901 WHERE id = ?").bind(id),
  ]);
  const ficha = async () => (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id } })).data;
  const guardar = async (cambios: object) => {
    const a = await ficha();
    return s.api('PUT', '/api/activos/{id}', {
      as: jefe,
      params: { id },
      body: { codigo: a.codigo, nombre: a.nombre, clase_id: a.clase_id, ubicacion_id: a.ubicacion_id, ...cambios },
    });
  };
  const eventos = async () => (await s.api('GET', '/api/activos/{id}/eventos', { as: tec, params: { id } })).data;
  return { s, jefe, tec, id, ficha, guardar, eventos };
}

describe('vida de las máquinas', () => {
  it('un traslado pide motivo y queda en el historial con su fecha', async () => {
    const { guardar, eventos } = await escenario();
    expect((await guardar({ ubicacion_id: 902 })).status).toBe(400);
    expect((await guardar({ ubicacion_id: 902, motivo: 'Obras', fecha_cambio: '2999-01-01' })).status).toBe(400);
    expect((await guardar({ ubicacion_id: 902, motivo: 'Obras', fecha_cambio: '2026-01-15' })).status).toBe(200);
    // Lo que no es de su vida no deja rastro.
    expect((await guardar({ notas: 'Aceite cambiado' })).status).toBe(200);
    expect(await eventos()).toEqual([
      expect.objectContaining({
        tipo: 'traslado',
        fecha: '2026-01-15',
        antes: 'Nave 1',
        despues: 'Nave 1 › Torneado',
        motivo: 'Obras',
      }),
    ]);
  });

  it('el código antiguo sigue llevando a la máquina, no se le da a otra y se puede recuperar', async () => {
    const { s, jefe, id, guardar } = await escenario();
    expect((await guardar({ codigo: 'TOR-9' })).status).toBe(400);
    expect((await guardar({ codigo: 'TOR-9', motivo: 'Nueva numeración' })).status).toBe(200);
    const porCodigo = (codigo: string) =>
      s.api('GET', '/api/activos/codigo/{codigo}', { as: jefe, params: { codigo } });
    expect((await porCodigo('tor-1')).data).toMatchObject({ id, codigo: 'TOR-9' });
    const otra = await s.api('POST', '/api/activos', {
      as: jefe,
      body: { codigo: 'TOR-1', nombre: 'Otra', clase_id: 1 },
    });
    expect(otra.status).toBe(409);
    expect((await guardar({ codigo: 'TOR-1', motivo: 'Se deshace' })).status).toBe(200);
    expect((await porCodigo('TOR-9')).data).toMatchObject({ id, codigo: 'TOR-1' });
  });

  it('no deja guardar encima del cambio de otra persona', async () => {
    const { ficha, guardar } = await escenario();
    const { version } = await ficha();
    expect((await guardar({ nombre: 'Uno', version })).status).toBe(200);
    expect((await guardar({ nombre: 'Dos', version })).status).toBe(409);
    expect((await ficha()).nombre).toBe('Uno');
  });

  it('la baja avisa de lo pendiente, para los planes y bloquea órdenes; la vuelta no los pone en marcha', async () => {
    const { s, jefe, tec, id, ficha, guardar, eventos } = await escenario();
    const orden = () => s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id: id, titulo: 'Ruido' } });
    expect((await orden()).status).toBe(201);
    await s.db
      .prepare(
        `INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha)
         VALUES (?, 'Engrase', 'dias', 30, '2026-01-01')`,
      )
      .bind(id)
      .run();
    const params = { id };
    expect((await s.api('GET', '/api/activos/{id}/pendientes', { as: jefe, params })).data).toEqual({
      ordenes: 1,
      planes: 1,
      partes: 0,
    });
    const baja = (as: typeof jefe, mas: object = {}) =>
      s.api('POST', '/api/activos/{id}/baja', {
        as,
        params,
        body: { motivo: 'Obsoleta', destino: 'Desguace', ...mas },
      });
    expect((await guardar({ estado: 'baja' })).status).toBe(400);
    expect((await baja(tec, { con_pendientes: true })).status).toBe(403);
    expect((await baja(jefe)).status).toBe(409);
    expect((await baja(jefe, { con_pendientes: true })).status).toBe(200);
    expect((await baja(jefe, { con_pendientes: true })).status).toBe(409);
    expect((await orden()).status).toBe(409);
    expect((await guardar({ notas: 'Vendida por piezas' })).status).toBe(200);
    expect((await ficha()).estado).toBe('baja');

    const volver = (body: { motivo: string; fecha?: string }) =>
      s.api('POST', '/api/activos/{id}/reactivar', { as: jefe, params, body });
    expect((await volver({ motivo: '' })).status).toBe(400);
    expect((await volver({ motivo: 'Hace falta', fecha: '2020-01-01' })).status).toBe(400);
    expect((await volver({ motivo: 'Hace falta' })).status).toBe(200);
    expect((await volver({ motivo: 'Hace falta' })).status).toBe(409);
    expect(await s.db.prepare('SELECT activo FROM planes WHERE activo_id = ?').bind(id).first()).toEqual({ activo: 0 });
    expect((await eventos()).map((e) => [e.tipo, e.fecha, e.motivo])).toEqual([
      ['reactivacion', hoy, 'Hace falta'],
      ['baja', hoy, 'Obsoleta'],
    ]);
  });

  it('el historial de una máquina de otra organización no se ve', async () => {
    const { s, jefe, id } = await escenario();
    await s.db.prepare("INSERT INTO organizaciones (id, codigo, nombre) VALUES (77, 'OTRA', 'Otra')").run();
    await s.db.prepare('UPDATE activos SET organizacion_id = 77 WHERE id = ?').bind(id).run();
    for (const ruta of ['/api/activos/{id}/eventos', '/api/activos/{id}/pendientes'] as const)
      expect((await s.api('GET', ruta, { as: jefe, params: { id } })).status).toBe(404);
  });
});
