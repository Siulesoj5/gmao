import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'operador' });
  const luis = await s.persona({ rol: 'tecnico' });
  const maquina = await s.maquina({ codigo: 'PR-01', nombre: 'Prensa' });
  const avisar = async (titulo: string, extra: object = {}, as = ana) =>
    s.api('POST', '/api/ordenes', { as, body: { activo_id: maquina, titulo, ...extra } });
  return { s, jefe, ana, luis, maquina, avisar };
}

describe('avisos a medias', () => {
  it('se guardan sin avisar a nadie, solo los ve quien los escribe y se van al enviarlos', async () => {
    const { s, jefe, ana, luis, maquina, avisar } = await taller();
    const mios = async (as: typeof ana) => (await s.api('GET', '/api/ordenes/borradores', { as })).data;
    const guardar = (body: object, as = ana) => s.api('POST', '/api/ordenes/borradores', { as, body });
    expect((await guardar({ titulo: '  ', prioridad: 2 })).status).toBe(400);
    const { data } = await guardar({
      ...{ activo_id: maquina, titulo: 'Pierde aceite', riesgo: true, sintomas: ['FUGA'], horas_estimadas: null },
    });
    expect((await mios(ana))[0]).toMatchObject({
      ...{ id: data.id, activo: 'PR-01 · Prensa' },
      datos: { activo_id: maquina, titulo: 'Pierde aceite', riesgo: true, sintomas: ['FUGA'] },
    });
    expect(await mios(jefe)).toEqual([]);
    expect((await s.api('GET', '/api/ordenes', { as: jefe })).data).toEqual([]);
    expect((await s.api('GET', '/api/notificaciones', { as: jefe })).data).toMatchObject({ sin_leer: 0 });
    const cambiar = (as: typeof ana) =>
      s.api('PUT', '/api/ordenes/borradores/{borrador}', {
        ...{ as, params: { borrador: data.id }, body: { titulo: 'Pierde mucho aceite' } },
      });
    expect((await cambiar(luis)).status).toBe(404);
    expect((await cambiar(ana)).status).toBe(200);
    expect((await mios(ana))[0]).toMatchObject({ activo: null, datos: { titulo: 'Pierde mucho aceite' } });
    // Con el número del borrador de otra persona no se borra nada.
    await avisar('Otra cosa', { borrador_id: data.id }, luis);
    expect(await mios(ana)).toHaveLength(1);
    expect((await avisar('Pierde mucho aceite', { borrador_id: data.id })).status).toBe(201);
    expect(await mios(ana)).toEqual([]);
  });

  it('como mucho 20 por persona, y los olvidados desaparecen a los 90 días', async () => {
    const { s, ana } = await taller();
    const guardar = () => s.api('POST', '/api/ordenes/borradores', { as: ana, body: { titulo: 'Algo' } });
    for (let i = 0; i < 20; i++) expect((await guardar()).status).toBe(201);
    expect((await guardar()).status).toBe(409);
    await s.db.prepare("UPDATE aviso_borradores SET cambiado = datetime('now', '-91 days') WHERE id > 5").run();
    expect((await s.api('GET', '/api/ordenes/borradores', { as: ana })).data).toHaveLength(5);
    expect((await guardar()).status).toBe(201);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM aviso_borradores').first()).toEqual({ n: 6 });
  });
});

describe('etiquetas de las órdenes', () => {
  it('las pone quien planifica, se busca por ellas y una dada de baja se conserva', async () => {
    const { s, jefe, ana, avisar } = await taller();
    const { id } = (await avisar('Ruido')).data;
    await avisar('Otra');
    const poner = (etiquetas: string[], as = jefe) =>
      s.api('PUT', '/api/ordenes/{id}/etiquetas', { as, params: { id }, body: { etiquetas } });
    expect((await poner(['REP'], ana)).status).toBe(403);
    expect((await poner(['NOEXISTE'])).status).toBe(400);
    expect((await poner(['REP', 'GAR', 'REP'])).status).toBe(200);
    const con = async (etiqueta: string) =>
      (await s.api('GET', '/api/ordenes', { as: jefe, query: { etiqueta } })).data.map((o) => o.titulo);
    expect(await con('GAR')).toEqual(['Ruido']);
    await s.db.prepare("UPDATE etiquetas_orden SET activo = 0 WHERE codigo = 'REP'").run();
    expect((await poner(['REP', 'CAL'])).status).toBe(200);
    const o = (await s.api('GET', '/api/ordenes/{id}', { as: ana, params: { id } })).data;
    expect(o.etiquetas).toEqual([
      { codigo: 'CAL', nombre: 'Calidad' },
      { codigo: 'REP', nombre: 'Se repite' },
    ]);
    expect(await con('GAR')).toEqual([]);
    await poner([]);
    expect((await poner(['REP'])).status).toBe(400);
  });
});

describe('búsquedas guardadas', () => {
  it('las comparte quien planifica, por rol, y no enseñan órdenes que no se podían ver', async () => {
    const { s, jefe, ana, luis, avisar } = await taller();
    await avisar('Ruido raro', {}, jefe);
    const guardar = (body: object, as = jefe) =>
      s.api('POST', '/api/busquedas-guardadas', { as, body: { nombre: 'Ruidos', consulta: 'q=ruido', ...body } });
    const ven = async (as: typeof ana) => (await s.api('GET', '/api/busquedas-guardadas', { as })).data;
    expect((await guardar({ para: 'todos' }, ana)).status).toBe(403);
    expect((await guardar({ consulta: 'otra=1' })).status).toBe(400);
    expect((await guardar({ consulta: 'estado=inventado' })).status).toBe(400);
    const mia = (await guardar({}, ana)).data.id;
    const suya = (await guardar({ para: 'operador', consulta: '?q=ruido&estado=todas&org=9' })).data.id;
    expect((await ven(ana)).map((b) => [b.id, b.mia, b.se_quita, b.consulta])).toEqual([
      [mia, true, true, 'q=ruido'],
      [suya, false, false, 'estado=todas&q=ruido'],
    ]);
    expect(await ven(luis)).toEqual([]);
    expect((await s.api('GET', '/api/ordenes', { as: ana, query: { q: 'ruido' } })).data).toEqual([]);
    const cambiar = (id: number, as: typeof ana) =>
      s.api('PUT', '/api/busquedas-guardadas/{id}', {
        ...{ as, params: { id }, body: { nombre: 'Otra', consulta: 'mias=1', para: '' } },
      });
    const quitar = (id: number, as: typeof ana) =>
      s.api('DELETE', '/api/busquedas-guardadas/{id}', { as, params: { id } });
    expect((await cambiar(suya, ana)).status).toBe(403);
    expect((await cambiar(mia, jefe)).status).toBe(404);
    expect((await quitar(suya, ana)).status).toBe(403);
    expect((await quitar(mia, jefe)).status).toBe(404);
    expect((await cambiar(suya, jefe)).status).toBe(200);
    expect(await ven(ana)).toHaveLength(1);
    expect((await quitar(suya, jefe)).status).toBe(200);
  });
});
