import { describe, expect, it } from 'vitest';
import { createTestServer, type TestServer } from '../support/server.ts';

/** Id de un elemento mantenible de la taxonomía: clase › subunidad › elemento. */
async function elemento(s: TestServer, clase: string, sub: string, codigo: string): Promise<number> {
  const fila = await s.db
    .prepare(
      `SELECT e.id FROM tax_elementos e JOIN tax_subunidades su ON su.id = e.subunidad_id
       JOIN tax_clases c ON c.id = su.clase_id WHERE c.codigo = ? AND su.codigo = ? AND e.codigo = ?`,
    )
    .bind(clase, sub, codigo)
    .first<{ id: number }>();
  return fila!.id;
}

async function escenario() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const operador = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-01', clase: 'TOR' });
  return { s, jefe, tecnico, operador, torno };
}

describe('órdenes de trabajo', () => {
  it('de aviso a cerrada: operador avisa, responsable aprueba y asigna, técnico repara y clasifica, responsable valida', async () => {
    const { s, jefe, tecnico, operador, torno } = await escenario();
    const rodamientos = await elemento(s, 'TOR', 'CAB', 'ROD');

    const aviso = await s.api('POST', '/api/ordenes', {
      as: operador,
      body: { activo_id: torno, titulo: 'Ruido en el cabezal', descripcion: 'Zumba a altas revoluciones' },
    });
    expect(aviso.status).toBe(201);
    const params = { id: aviso.data.id };
    expect((await s.api('GET', '/api/ordenes/{id}', { as: operador, params })).data).toMatchObject({
      estado: 'aviso',
      acciones: [],
    });

    const accion = (as: typeof jefe, body: Record<string, unknown>) =>
      s.api('POST', '/api/ordenes/{id}/acciones', { as, params, body: body as never });

    expect((await accion(jefe, { accion: 'aprobar' })).data).toEqual({ ok: true, estado: 'pendiente' });
    expect((await accion(jefe, { accion: 'asignar', asignado_id: tecnico.id })).data.estado).toBe('asignada');
    expect((await accion(tecnico, { accion: 'iniciar' })).data.estado).toBe('en_curso');

    const sinClasificar = await accion(tecnico, {
      accion: 'terminar',
      trabajo_realizado: 'Cambio',
      horas_trabajo: 2,
      horas_parada: 5,
    });
    expect(sinClasificar.status).toBe(400);

    const terminada = await accion(tecnico, {
      accion: 'terminar',
      trabajo_realizado: 'Cambio de los rodamientos delanteros del husillo',
      horas_trabajo: 3.5,
      horas_parada: 6,
      coste_materiales: 180,
      elemento_id: rodamientos,
      modo: 'VIB',
      mecanismo: '1.2',
      causa: '2',
      deteccion: 'IN',
      tipo_reparacion: 'SUS',
    });
    expect(terminada.data.estado).toBe('terminada');
    expect((await accion(tecnico, { accion: 'cerrar' })).status).toBe(403);
    expect((await accion(jefe, { accion: 'cerrar' })).data.estado).toBe('cerrada');

    const final = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params });
    expect(final.data).toMatchObject({ estado: 'cerrada', elemento_id: rodamientos, modo: 'VIB', horas_parada: 6 });
    expect(final.data.historial.map((h) => h.a)).toEqual([
      'aviso',
      'pendiente',
      'asignada',
      'en_curso',
      'terminada',
      'cerrada',
    ]);
  });

  it('el elemento del cierre tiene que ser de la clase de la máquina (no un elemento de fresadora en un torno)', async () => {
    const { s, jefe, tecnico, torno } = await escenario();
    const deFresadora = await s.db
      .prepare(
        `SELECT e.id FROM tax_elementos e JOIN tax_subunidades su ON su.id = e.subunidad_id
         JOIN tax_clases c ON c.id = su.clase_id WHERE c.codigo = 'FRE' LIMIT 1`,
      )
      .first<{ id: number }>();
    const { data } = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Avería', asignado_id: tecnico.id },
    });
    const params = { id: data.id };
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tecnico, params, body: { accion: 'iniciar' } });
    const r = await s.request('POST', `/api/ordenes/${data.id}/acciones`, {
      as: tecnico,
      body: {
        accion: 'terminar',
        trabajo_realizado: 'x',
        horas_trabajo: 1,
        horas_parada: 1,
        elemento_id: deFresadora!.id,
        modo: 'VIB',
        mecanismo: '1.2',
        causa: '2',
        deteccion: 'IN',
        tipo_reparacion: 'SUS',
      },
    });
    expect(r.status).toBe(400);
  });

  it('el responsable crea la orden ya asignada; el operador solo crea avisos correctivos', async () => {
    const { s, jefe, tecnico, operador, torno } = await escenario();
    const directa = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Nivelar bancada', tipo: 'mejora', asignado_id: tecnico.id },
    });
    expect((await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: directa.data.id } })).data).toMatchObject(
      {
        estado: 'asignada',
        tipo: 'mejora',
      },
    );
    const aviso = await s.api('POST', '/api/ordenes', {
      as: operador,
      body: { activo_id: torno, titulo: 'Quiero que sea mejora', tipo: 'mejora', asignado_id: tecnico.id },
    });
    expect((await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: aviso.data.id } })).data).toMatchObject({
      estado: 'aviso',
      tipo: 'correctiva',
      asignado_id: null,
    });
  });

  it('el operador solo ve sus avisos; la consulta lo ve todo pero no avisa', async () => {
    const { s, jefe, operador, torno } = await escenario();
    const otro = await s.persona({ rol: 'operador' });
    const consulta = await s.persona({ rol: 'consulta' });
    await s.api('POST', '/api/ordenes', { as: operador, body: { activo_id: torno, titulo: 'Mío' } });
    const ajeno = await s.api('POST', '/api/ordenes', { as: otro, body: { activo_id: torno, titulo: 'De otro' } });
    await s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id: torno, titulo: 'Del responsable' } });

    expect((await s.api('GET', '/api/ordenes', { as: operador })).data.map((o) => o.titulo)).toEqual(['Mío']);
    expect((await s.request('GET', `/api/ordenes/${ajeno.data.id}`, { as: operador })).status).toBe(404);
    expect((await s.api('GET', '/api/ordenes', { as: consulta })).data).toHaveLength(3);
    expect(
      (await s.request('POST', '/api/ordenes', { as: consulta, body: { activo_id: torno, titulo: 'x' } })).status,
    ).toBe(403);
  });
});
