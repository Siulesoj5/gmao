import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Jefa' });
  const tec = await s.persona({ rol: 'tecnico', nombre: 'Técnico' });
  const { data } = await s.api('POST', '/api/no-conformidades', {
    as: jefe,
    body: {
      ...{ titulo: 'Ejes fuera de medida', origen: 'cliente', detectada: '2026-12-01' },
      ...{ descripcion: 'Mide de más', requisito: 'Plano 12' },
    },
  });
  const poner = async (body: object, as = jefe) =>
    (await s.request('PUT', `/api/no-conformidades/${data.id}/ocho-pasos`, { as, body })).status;
  const ver = async () =>
    (await s.api('GET', '/api/no-conformidades/{id}', { as: jefe, params: { id: data.id } })).data;
  return { s, jefe, tec, id: data.id, poner, ver };
}

describe('resolver una no conformidad en ocho pasos', () => {
  it('es voluntario, pide lo que falta y al dejarlo se guarda lo escrito', async () => {
    const t = await taller();
    expect((await t.ver()).ocho).toBeNull();
    expect(await t.poner({ activo: true }, t.tec)).toBe(403);
    expect(await t.poner({ activo: true })).toBe(200);
    expect((await t.ver()).falta).toContain('apuntar qué se ha aprendido');
    const equipo = [
      { usuario_id: t.jefe.id, papel: 'Calidad', lidera: true },
      { usuario_id: t.tec.id, papel: 'Conoce el torno' },
    ];
    expect(await t.poner({ activo: true, equipo, lecciones: 'Medir el primer eje' })).toBe(200);
    // Guardar otra cosa no toca lo que no se manda.
    expect(await t.poner({ activo: true, prevencion: 'Cambiar la punta antes' })).toBe(200);
    const x = await t.ver();
    expect(x.ocho).toMatchObject({
      ...{ prevencion: 'Cambiar la punta antes', lecciones: 'Medir el primer eje' },
      equipo: [
        { nombre: 'Jefa', lidera: true },
        { nombre: 'Técnico', papel: 'Conoce el torno', lidera: false },
      ],
    });
    expect(x.ocho!.pasos.filter((p) => p.falta === null).map((p) => p.paso)).toEqual([1, 7, 8]);
    const avisos = await t.s.db
      .prepare(`SELECT texto FROM notificaciones WHERE usuario_id = ? AND texto LIKE 'Estás en el equipo%'`)
      .bind(t.tec.id)
      .all();
    expect(avisos.results).toHaveLength(1);

    expect(await t.poner({ activo: false })).toBe(200);
    expect((await t.ver()).ocho).toBeNull();
    expect((await t.ver()).falta).not.toContain('hacer el análisis de la causa');
    await t.poner({ activo: true });
    expect((await t.ver()).ocho).toMatchObject({ lecciones: 'Medir el primer eje', equipo: [{}, {}] });
  });

  it('no deja cerrar sin los ocho ni meter a quien no es de la casa', async () => {
    const t = await taller();
    const otra = await t.s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await t.s.persona({ rol: 'tecnico', organizacion_id: otra });
    expect(await t.poner({ activo: true, equipo: [{ usuario_id: ajeno.id }] })).toBe(400);
    expect(await t.poner({ activo: true, equipo: [{ usuario_id: t.tec.id }, { usuario_id: t.tec.id }] })).toBe(400);
    const lideres = [t.jefe, t.tec].map((p) => ({ usuario_id: p.id, lidera: true }));
    expect(await t.poner({ activo: true, equipo: lideres })).toBe(400);
    await t.s.db
      .prepare(
        `UPDATE no_conformidades SET gravedad = 'menor', disposicion = 'desecho', necesita_accion = 0 WHERE id = ?`,
      )
      .bind(t.id)
      .run();
    const cerrar = () =>
      t.s.request('POST', `/api/no-conformidades/${t.id}/estado`, { as: t.jefe, body: { estado: 'cerrada' } });
    await t.poner({ activo: true });
    expect((await cerrar()).status).toBe(409);
    await t.poner({ activo: false });
    expect((await cerrar()).status).toBe(200);
    expect(await t.poner({ activo: true })).toBe(409);
  });
});
