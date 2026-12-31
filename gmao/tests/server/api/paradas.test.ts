import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const fresa = await s.maquina({ codigo: 'FRE-1' });
  const datos = { nombre: 'Revisión de enero', desde: '2027-01-08', hasta: '2027-01-11', activos: [torno] };
  const pedir = (method: string, ruta: string, body?: object, as = jefe) =>
    s.request(method, `/api/paradas${ruta}`, { as, body });
  const crear = async (mas: object = {}) => {
    const r = await pedir('POST', '', { ...datos, ...mas });
    expect(r.status).toBe(201);
    return (await r.json<{ id: number }>()).id;
  };
  const trabajo = async (id: number, body: object) => {
    const r = await pedir('POST', `/${id}/trabajos`, { fase: 'intervencion', nombre: 'Algo', horas: 4, ...body });
    expect(r.status, await r.clone().text()).toBe(201);
    return (await r.json<{ id: number }>()).id;
  };
  const ver = async (id: number) => (await s.api('GET', '/api/paradas/{id}', { as: jefe, params: { id } })).data;
  const orden = async (activo_id: number) =>
    (await s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id, titulo: 'Cambiar correas', tipo: 'mejora' } }))
      .data.id;
  const acordar = (id: number) => pedir('POST', `/${id}/estado`, { estado: 'acordada', nota: 'Producción' });
  return { s, jefe, tec, torno, fresa, datos, pedir, crear, trabajo, ver, orden, acordar };
}

describe('paradas programadas', () => {
  it('calcula cuándo toca cada trabajo y no admite vueltas', async () => {
    const { tec, datos, pedir, crear, trabajo, ver } = await taller();
    expect((await pedir('POST', '', datos, tec)).status).toBe(403);
    expect((await pedir('POST', '', { ...datos, activos: [] })).status).toBe(400);
    expect((await pedir('POST', '', { ...datos, hasta: '2027-01-01' })).status).toBe(400);
    const id = await crear();
    const a = await trabajo(id, { fase: 'preparacion', nombre: 'Vaciar', horas: 8 });
    const b = await trabajo(id, { nombre: 'Cambiar', horas: 6, antes: [{ id: a }] });
    const c = await trabajo(id, { fase: 'retorno', nombre: 'Devolver', horas: 0, antes: [{ id: b }] });
    const p = await ver(id);
    expect(p).toMatchObject({ horas: 14, caben: 16, estado: 'propuesta' });
    expect(p.trabajos.map((t) => [t.desde, t.hasta])).toEqual([
      ['2027-01-08 08:00', '2027-01-08 16:00'],
      ['2027-01-11 08:00', '2027-01-11 14:00'],
      ['2027-01-11 14:00', '2027-01-11 14:00'],
    ]);
    const cambio = { fase: 'preparacion', nombre: 'Vaciar', horas: 8, antes: [{ id: c }] };
    expect((await pedir('PUT', `/${id}/trabajos/${a}`, cambio)).status).toBe(409);
    expect((await pedir('PUT', `/${id}/trabajos/${a}`, { ...cambio, antes: [{ id: a }] })).status).toBe(409);
    expect((await pedir('PUT', `/${id}/trabajos/${a}`, { ...cambio, antes: [{ id: 999 }] })).status).toBe(400);
    expect((await pedir('DELETE', `/${id}/trabajos/${b}`)).status).toBe(200);
    expect((await ver(id)).trabajos.map((t) => t.antes)).toEqual([[], []]);
  });

  it('una orden solo está en una parada, y es de una máquina que para', async () => {
    const { torno, fresa, pedir, crear, trabajo, ver, orden, datos } = await taller();
    const id = await crear();
    const suya = await orden(torno);
    expect((await ver(id)).candidatas).toMatchObject([{ id: suya }]);
    const poner = (parada: number, orden_id: number) =>
      pedir('POST', `/${parada}/trabajos`, { fase: 'intervencion', nombre: 'x', horas: 1, orden_id });
    expect((await poner(id, await orden(fresa))).status).toBe(409);
    await trabajo(id, { orden_id: suya });
    expect((await ver(id)).candidatas).toEqual([]);
    expect((await poner(await crear({ nombre: 'Otra' }), suya)).status).toBe(409);
    expect((await pedir('PUT', `/${id}`, { ...datos, activos: [fresa] })).status).toBe(409);
  });

  it('al acordarla guarda las fechas, sale en el plan y pone el día en las órdenes', async () => {
    const { s, jefe, tec, torno, datos, pedir, crear, trabajo, ver, orden, acordar } = await taller();
    const id = await crear({ responsable_id: tec.id });
    expect((await acordar(id)).status).toBe(409);
    const a = await trabajo(id, { nombre: 'Vaciar', horas: 8 });
    const o = await orden(torno);
    const b = await trabajo(id, { orden_id: o, antes: [{ id: a }] });
    expect((await pedir('POST', `/${id}/programar`)).status).toBe(409);
    expect((await pedir('POST', `/${id}/estado`, { estado: 'acordada' })).status).toBe(400);
    expect((await acordar(id)).status).toBe(200);
    const aviso = await s.db.prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?').bind(tec.id).first();
    expect(aviso).toEqual({ enlace: `/paradas/${id}` });

    const semana = async () =>
      (await s.api('GET', '/api/plan', { as: jefe, query: { desde: '2027-01-04', hasta: '2027-01-17' } })).data
        .ventanas;
    const [v] = await semana();
    expect(v).toMatchObject({ activo_id: torno, desde: '2027-01-08', hasta: '2027-01-11', parada_id: id });
    expect((await s.request('DELETE', `/api/plan/ventanas/${v!.id}`, { as: jefe })).status).toBe(404);
    expect(await (await pedir('POST', `/${id}/programar`)).json()).toEqual({ ordenes: 1 });
    const { data } = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: o } });
    expect(data.fecha_programada).toBe('2027-01-11');

    // Cambiar las fechas pide decir por qué, y lo acordado no cambia hasta que se acuerda otra cosa.
    const luego = { ...datos, desde: '2027-01-13', hasta: '2027-01-15' };
    expect((await pedir('PUT', `/${id}`, luego)).status).toBe(400);
    expect((await pedir('PUT', `/${id}`, { ...luego, motivo: 'Pedido urgente' })).status).toBe(200);
    expect((await semana())[0]).toMatchObject({ desde: '2027-01-13' });
    expect((await ver(id)).bases[0]!.trabajos[0]).toMatchObject({ trabajo_id: a, inicio: '2027-01-08 08:00' });
    expect((await pedir('POST', `/${id}/bases`, { motivo: 'Pedido urgente' })).status).toBe(201);
    expect((await ver(id)).bases[1]!.trabajos[0]).toMatchObject({ inicio: '2027-01-13 08:00' });
    expect((await pedir('POST', `/${id}/trabajos/${b}/hecho`, { hecho: true })).status).toBe(409);
    expect((await pedir('POST', `/${id}/trabajos/${a}/hecho`, { hecho: true })).status).toBe(200);
    expect((await ver(id)).trabajos[0]!.real_fin).not.toBeNull();
    expect((await pedir('DELETE', `/${id}`)).status).toBe(409);

    // Terminar con trabajos sin hacer pide explicarlo.
    const fin = { estado: 'terminada', real_desde: '2027-01-13', real_hasta: '2027-01-16' };
    expect((await pedir('POST', `/${id}/estado`, fin)).status).toBe(400);
    expect((await pedir('POST', `/${id}/estado`, { ...fin, nota: 'Las correas, en marzo' })).status).toBe(200);
    expect(await semana()).toEqual([]);
    expect((await pedir('POST', `/${id}/trabajos`, {})).status).toBe(409);
  });

  it('se copian los trabajos de otra, sin sus órdenes ni lo hecho', async () => {
    const { torno, pedir, crear, trabajo, ver, orden } = await taller();
    const de = await crear();
    const a = await trabajo(de, { nombre: 'Vaciar', orden_id: await orden(torno) });
    await trabajo(de, { nombre: 'Cambiar', antes: [{ id: a, tipo: 'CC', desfase: 2 }] });
    const p = await ver(await crear({ nombre: 'La de julio', copiar_de: de }));
    expect(p.trabajos.map((t) => [t.nombre, t.orden_id])).toEqual([
      ['Vaciar', null],
      ['Cambiar', null],
    ]);
    expect(p.trabajos[1]!.antes).toMatchObject([{ id: p.trabajos[0]!.id, tipo: 'CC', desfase: 2 }]);
    const mala = { nombre: 'x', desde: '2027-01-08', hasta: '2027-01-08', activos: [torno], copiar_de: 999 };
    expect((await pedir('POST', '', mala)).status).toBe(400);
  });
});
