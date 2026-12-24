import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

type Servidor = ReturnType<typeof createTestServer>;

const organizacion = async (s: Servidor, codigo: string, padre: number | null) =>
  (await s.db
    .prepare(
      `INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, estado)
       VALUES (?, ?, 'PLANTA', ?, 'activa') RETURNING id`,
    )
    .bind(codigo, `Planta ${codigo}`, padre)
    .first<{ id: number }>())!.id;

const ficha = (s: Servidor, id: number) =>
  s.db
    .prepare(
      `UPDATE relaciones SET puesto = 'Mecánica de taller', telefono = '600 111 222', funciones = 'Tornos', notas = 'Nota'
       WHERE usuario_id = ?`,
    )
    .bind(id)
    .run();

describe('la ficha breve de una persona', () => {
  it('cualquier compañero ve quién es y su correo, y nada de lo que solo ve quien gestiona', async () => {
    const s = createTestServer();
    const marta = await s.persona({ rol: 'tecnico', nombre: 'Marta', especialidad: 'electrica' });
    await ficha(s, marta.id);
    const operador = await s.persona({ rol: 'operador' });
    const { status, data } = await s.api('GET', '/api/personas/{id}', { as: operador, params: { id: marta.id } });
    expect(status).toBe(200);
    expect(data).toMatchObject({
      nombre: 'Marta',
      rol: 'tecnico',
      puesto: 'Mecánica de taller',
      especialidad: 'Eléctrica',
      funciones: 'Tornos',
      email: marta.email,
      telefono: null,
      ultima_conexion: null,
      gestionable: false,
      baja: false,
    });
    for (const campo of ['notas', 'coste_hora', 'estado_cuenta']) expect(data).not.toHaveProperty(campo);
  });

  it('el teléfono lo ve quien planifica; la ficha completa solo la abre quien gestiona personas', async () => {
    const s = createTestServer();
    const marta = await s.persona({ rol: 'tecnico' });
    await ficha(s, marta.id);
    const pedir = async (rol: 'responsable' | 'administrador') =>
      (await s.api('GET', '/api/personas/{id}', { as: await s.persona({ rol }), params: { id: marta.id } })).data;
    expect(await pedir('responsable')).toMatchObject({ telefono: '600 111 222', gestionable: false });
    expect(await pedir('administrador')).toMatchObject({ telefono: '600 111 222', gestionable: true });
  });

  it('de quien ya no trabaja aquí no se enseña cómo contactar', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const p = await s.persona();
    await ficha(s, p.id);
    await s.db.prepare("UPDATE relaciones SET estado = 'baja' WHERE usuario_id = ?").bind(p.id).run();
    const { data } = await s.api('GET', '/api/personas/{id}', { as: admin, params: { id: p.id } });
    expect(data).toMatchObject({ baja: true, email: null, telefono: null, gestionable: false });
  });

  it('las de otra planta no existen; las de la organización de arriba, sí', async () => {
    const s = createTestServer();
    const norte = await organizacion(s, 'NORTE', 1);
    const sur = await organizacion(s, 'SUR', 1);
    const delNorte = await s.persona({ organizacion_id: norte });
    const delSur = await s.persona({ organizacion_id: sur });
    const central = await s.persona({ rol: 'administrador' });
    const pedir = (id: number) => s.request('GET', `/api/personas/${id}`, { as: delNorte });
    expect((await pedir(delSur.id)).status).toBe(404);
    expect((await pedir(99999)).status).toBe(404);
    expect((await pedir(central.id)).status).toBe(200);
  });

  it('sin sesión no se ve nada', async () => {
    const s = createTestServer();
    const p = await s.persona();
    expect((await s.request('GET', `/api/personas/${p.id}`)).status).toBe(401);
  });
});

describe('quién es quién en las respuestas', () => {
  it('el historial de una orden dice de quién es cada paso', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const activo_id = await s.maquina();
    const orden = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id, titulo: 'Ruido', tipo: 'correctiva', prioridad: 3 },
    });
    const { data } = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: orden.data.id } });
    expect(data.historial[0]).toMatchObject({ usuario: jefe.nombre, usuario_id: jefe.id });
  });

  it('una sugerencia anónima no lleva el número de quien la envió', async () => {
    const s = createTestServer();
    const operador = await s.persona({ rol: 'operador' });
    const jefe = await s.persona({ rol: 'responsable' });
    const insertar = (anonima: number) =>
      s.db
        .prepare(
          `INSERT INTO sugerencias (organizacion_id, usuario_id, categoria, texto, anonima) VALUES (1, ?, 'mejora', 'x', ?)`,
        )
        .bind(operador.id, anonima)
        .run();
    await insertar(1);
    await insertar(0);
    const { data } = await s.api('GET', '/api/sugerencias', { as: jefe });
    expect(data.find((x) => x.anonima)).toMatchObject({ autor: null, autor_id: null });
    expect(data.find((x) => !x.anonima)).toMatchObject({ autor: operador.nombre, autor_id: operador.id });
  });

  it('las tablas de datos dicen qué celdas son personas', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const { data } = await s.api('GET', '/api/datos/{tabla}', { as: admin, params: { tabla: 'usuarios' } });
    expect(data.filas[0]!.celdas[0]).toBe(admin.nombre);
    expect(data.filas[0]!.personas[0]).toBe(admin.id);
    expect(data.filas[0]!.personas[1]).toBeNull();
  });
});
