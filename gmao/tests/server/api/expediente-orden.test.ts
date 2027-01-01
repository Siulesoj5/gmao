import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const m = await s.maquina();
  const r = await s.db
    .prepare(
      `INSERT INTO ordenes (activo_id, tipo, estado, titulo, modalidad, asignado_id, creada, inicio, fin,
         trabajo_realizado, horas_trabajo) VALUES (?, 'preventiva', 'terminada', 'Engrase', 'sistematico', ?,
         '2026-12-01 08:00:00', '2026-12-01 09:00:00', '2026-12-01 10:00:00', 'Engrasadas las guías', 1)`,
    )
    .bind(m, tec.id)
    .run();
  const id = Number(r.meta.last_row_id);
  await s.db
    .prepare(
      `INSERT INTO orden_tareas (orden_id, posicion, texto, tipo, unidad, resultado, valor, usuario_id, hecho)
       VALUES (?, 1, 'Presión', 'medida', 'bar', 'ok', 6.2, ?, '2026-12-01 09:30:00')`,
    )
    .bind(id, tec.id)
    .run();
  const cerrar = () =>
    s.api('POST', '/api/ordenes/{id}/acciones', { as: jefe, params: { id }, body: { accion: 'cerrar' } });
  const ver = async (as = jefe) => s.api('GET', '/api/ordenes/{id}/expediente', { as, params: { id } });
  const cambiados = async () => (await ver()).data.apartados.filter((a) => a.cambiado).map((a) => a.clave);
  const aclarar = (as = tec) =>
    s.api('POST', '/api/ordenes/{id}/adendas', { as, params: { id }, body: { texto: 'Eran 6,4 bar' } });
  return { s, jefe, tec, id, cerrar, ver, cambiados, aclarar };
}

describe('expediente de una orden', () => {
  it('junta lo que se hizo y dice qué ha cambiado desde que se cerró', async () => {
    const t = await taller();
    expect((await t.ver()).data).toMatchObject({ sello: null, puede_anadir: false });
    expect((await t.cerrar()).status).toBe(200);
    const { data } = await t.ver();
    expect(data.sello).toMatchObject({ usuario: expect.any(String) });
    expect(data.apartados.map((a) => a.clave)).toEqual(['trabajo', 'tareas', 'historial']);
    const tareas = data.apartados.find((a) => a.clave === 'tareas')!;
    expect(tareas.filas[0]!.slice(0, 3)).toEqual(['Presión', 'Bien', 6.2]);
    for (const a of data.apartados) for (const f of a.filas) expect(f).toHaveLength(a.columnas.length);
    // Cambiar de nombre a una persona no cambia lo que pasó.
    await t.s.db.prepare("UPDATE usuarios SET nombre = 'Otro nombre' WHERE id = ?").bind(t.tec.id).run();
    expect(await t.cambiados()).toEqual([]);
    await t.s.db.prepare('UPDATE orden_tareas SET valor = 6.4 WHERE orden_id = ?').bind(t.id).run();
    expect(await t.cambiados()).toEqual(['tareas']);
    await t.s.db.prepare('DELETE FROM orden_tareas WHERE orden_id = ?').bind(t.id).run();
    expect(await t.cambiados()).toEqual(['tareas']);
  });

  it('una orden cerrada se aclara añadiendo, y solo quien trabajó en ella o planifica', async () => {
    const t = await taller();
    expect((await t.aclarar()).status).toBe(409);
    await t.cerrar();
    expect((await t.aclarar()).status).toBe(201);
    const otro = await t.s.persona({ rol: 'tecnico' });
    expect((await t.aclarar(otro)).status).toBe(403);
    expect((await t.ver()).data.adendas).toMatchObject([{ texto: 'Eran 6,4 bar' }]);
    expect(await t.cambiados()).toEqual([]);
    const fuera = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect((await t.ver(fuera)).status).toBe(404);
  });
});
