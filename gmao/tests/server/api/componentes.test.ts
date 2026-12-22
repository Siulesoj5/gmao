import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function escenario() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01', clase: 'TOR' });
  await s.db.prepare('UPDATE activos SET horas_uso = 1000 WHERE id = ?').bind(torno).run();
  await s.db
    .prepare('INSERT INTO usos (activo_id, fecha, horas) VALUES (?, ?, 40), (?, ?, 60)')
    .bind(torno, dia(-20), torno, dia(-5))
    .run();
  const elemento = async (clase: string) =>
    (await s.db
      .prepare(
        `SELECT e.id FROM tax_elementos e JOIN tax_subunidades su ON su.id = e.subunidad_id
         JOIN tax_clases c ON c.id = su.clase_id WHERE c.codigo = ? LIMIT 1`,
      )
      .bind(clase)
      .first<{ id: number }>())!.id;
  const lista = async () => (await s.api('GET', '/api/componentes', { as: jefe, query: { activo_id: torno } })).data;
  return { s, jefe, tecnico, torno, elemento, lista };
}

describe('componentes montados', () => {
  it('sin las horas, se calculan con el uso apuntado hasta ese día', async () => {
    const { s, tecnico, torno, elemento, lista } = await escenario();
    const alta = await s.api('POST', '/api/componentes', {
      as: tecnico,
      body: { activo_id: torno, nombre: 'Rodamiento 7014', elemento_id: await elemento('TOR'), montado: dia(-10) },
    });
    expect(alta.status).toBe(201);
    // Hoy 1.000 h, de las que 60 son de hace cinco días: hace diez marcaba 940.
    expect((await lista())[0]).toMatchObject({ horas_montaje: 940, horas: 60, desmontado: null });

    const params = { id: alta.data.id };
    const r = await s.api('POST', '/api/componentes/{id}/desmontar', {
      as: tecnico,
      params,
      body: { desmontado: dia(-2), motivo: 'preventivo' },
    });
    expect(r.status).toBe(200);
    await s.db.prepare('UPDATE activos SET horas_uso = 1500 WHERE id = ?').bind(torno).run();
    expect((await lista())[0]).toMatchObject({ horas_desmontaje: 1000, horas: 60, motivo: 'preventivo' });
  });

  it('rechaza un elemento de otra clase, más horas que la máquina y a quien no trabaja en ellas', async () => {
    const { s, jefe, torno, elemento } = await escenario();
    const operador = await s.persona({ rol: 'operador' });
    const crear = (as: typeof jefe, mas: object = {}) =>
      s.request('POST', '/api/componentes', {
        as,
        body: { activo_id: torno, nombre: 'Correa', montado: dia(-1), ...mas },
      });
    expect((await crear(jefe, { elemento_id: await elemento('PRE') })).status).toBe(400);
    expect((await crear(jefe, { horas_montaje: 1001 })).status).toBe(400);
    expect((await crear(jefe, { montado: dia(5) })).status).toBe(400);
    expect((await crear(operador)).status).toBe(403);
    expect((await crear(jefe)).status).toBe(201);
  });

  it('al cerrar una avería sustituyendo la pieza se quita la vieja por fallo y se monta otra; reabrir no lo repite', async () => {
    const { s, jefe, tecnico, torno, elemento, lista } = await escenario();
    const pieza = await s.api('POST', '/api/componentes', {
      as: jefe,
      body: { activo_id: torno, nombre: 'Correa', numero_serie: 'S-1', montado: dia(-30), horas_montaje: 400 },
    });
    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Correa rota', asignado_id: tecnico.id },
    });
    const accion = (as: typeof jefe, body: object) =>
      s.request('POST', `/api/ordenes/${o.data.id}/acciones`, { as, body });
    const cierre = {
      accion: 'terminar',
      trabajo_realizado: 'Correa nueva',
      horas_trabajo: 1,
      horas_parada: 2,
      elemento_id: await elemento('TOR'),
      modo: 'VIB',
      mecanismo: '1.2',
      causa: '2',
      deteccion: 'IN',
      tipo_reparacion: 'SUS',
      componente_id: pieza.data.id,
    };
    await accion(tecnico, { accion: 'iniciar' });
    expect((await accion(tecnico, { ...cierre, tipo_reparacion: undefined })).status).toBe(400);
    expect((await accion(tecnico, { ...cierre, tipo_reparacion: 'XXX' })).status).toBe(400);
    expect((await accion(tecnico, cierre)).status).toBe(200);
    const tras = await lista();
    expect(tras).toHaveLength(2);
    expect(tras[0]).toMatchObject({ nombre: 'Correa', numero_serie: '', horas: 0, orden_montaje_id: o.data.id });
    expect(tras[1]).toMatchObject({ id: pieza.data.id, motivo: 'fallo', horas: 600, orden_desmontaje_id: o.data.id });
    expect((await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: o.data.id } })).data).toMatchObject({
      tipo_reparacion: 'SUS',
      tipo_reparacion_nombre: 'Sustituir',
    });

    expect((await accion(jefe, { accion: 'reabrir', comentario: 'Falta un dato' })).status).toBe(200);
    expect((await accion(tecnico, cierre)).status).toBe(200);
    expect(await lista()).toHaveLength(2);
    // Lo que apuntó una orden es su historial.
    expect((await s.request('DELETE', `/api/componentes/${tras[0]!.id}`, { as: jefe })).status).toBe(409);
  });

  it('nadie ve ni cambia las piezas de una máquina de otra organización', async () => {
    const { s, jefe, torno } = await escenario();
    const pieza = await s.api('POST', '/api/componentes', {
      as: jefe,
      body: { activo_id: torno, nombre: 'Correa', montado: dia(-1) },
    });
    const otra = await s.organizacion({ nombre: 'Otra' });
    await s.db.prepare('UPDATE activos SET organizacion_id = ? WHERE id = ?').bind(otra, torno).run();
    expect((await s.request('GET', `/api/componentes?activo_id=${torno}`, { as: jefe })).status).toBe(404);
    const quitar = await s.request('POST', `/api/componentes/${pieza.data.id}/desmontar`, {
      as: jefe,
      body: { desmontado: dia(0), motivo: 'otro' },
    });
    expect(quitar.status).toBe(404);
  });

  it('«Sustituir» no se puede dar de baja ni borrar', async () => {
    const { s } = await escenario();
    const admin = await s.persona({ rol: 'administrador' });
    const baja = await s.request('PUT', '/api/maestros/reparaciones/SUS', {
      as: admin,
      body: { nombre: 'Cambiar la pieza', activo: false },
    });
    expect(baja.status).toBe(409);
    expect((await s.request('DELETE', '/api/maestros/reparaciones/SUS', { as: admin })).status).toBe(409);
  });
});

describe('datos técnicos de un repuesto', () => {
  it('se guardan los de un rodamiento, con sus frecuencias, y se pueden quitar', async () => {
    const { s, jefe, tecnico } = await escenario();
    const id = (await s.db
      .prepare("INSERT INTO repuestos (codigo, descripcion) VALUES ('6205', 'Rodamiento 6205') RETURNING id")
      .first<{ id: number }>())!.id;
    const params = { id };
    const ruta = '/api/almacen/repuestos/{id}/datos-tecnicos' as const;
    const rodamiento = {
      tipo: 'rigido_bolas' as const,
      diametro_interior: 25,
      diametro_exterior: 52,
      elementos: 9,
      diametro_elemento: 7.94,
      diametro_paso: 39.04,
    };
    expect((await s.api('GET', ruta, { as: tecnico, params })).data).toEqual({ rodamiento: null, husillo: null });
    expect((await s.api('PUT', ruta, { as: jefe, params, body: { rodamiento } })).status).toBe(200);
    const d = (await s.api('GET', ruta, { as: tecnico, params })).data;
    expect(d.rodamiento).toMatchObject({ ...rodamiento, carga_dinamica: null });
    expect(d.rodamiento!.frecuencias!.pista_exterior).toBeCloseTo(3.585, 3);
    const url = `/api/almacen/repuestos/${id}/datos-tecnicos`;
    const dos = { rodamiento, husillo: { diametro_nominal: 32, paso: 10 } };
    expect((await s.request('PUT', url, { as: jefe, body: dos })).status).toBe(400);
    expect((await s.request('PUT', url, { as: tecnico, body: {} })).status).toBe(403);
    await s.api('PUT', ruta, { as: jefe, params, body: { husillo: dos.husillo } });
    expect((await s.api('GET', ruta, { as: tecnico, params })).data).toMatchObject({
      rodamiento: null,
      husillo: { diametro_nominal: 32, paso: 10, clase_tolerancia: null },
    });
  });
});
