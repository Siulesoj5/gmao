import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const PNG = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d));
const PASOS = [
  { texto: 'Cómo está la correa', tipo: 'opcion', opciones: [{ texto: 'Bien' }, { texto: 'Rota', mal: true }] },
  { texto: 'Foto de la rotura', exige_foto: true, si_paso: 1, si_es: 'Rota', apartado: 'Correa' },
  { texto: 'Qué se ha oído', tipo: 'texto', si_paso: 2, si_es: 'mal' },
  { texto: 'Cuándo se engrasó', tipo: 'fecha', opcional: true, ayuda: 'Está en la pegatina' },
];

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const gama = (tareas: object[]) =>
    s.api('POST', '/api/gamas', { as: jefe, body: { codigo: 'G-1', nombre: 'Correas', tareas: tareas as never } });
  const orden = async (tareas: object[] = PASOS) => {
    const gama_id = (await gama(tareas)).data.id;
    const body = { activo_id: torno, tipo: 'preventiva', titulo: 'Revisar', asignado_id: tec.id, gama_id };
    const { id } = (await s.api('POST', '/api/ordenes', { as: jefe, body: body as never })).data;
    await accion(id, 'iniciar');
    return id;
  };
  const accion = (id: number, accion: string, mas: object = {}) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as: tec, body: { accion, ...mas } });
  const terminar = (id: number) =>
    accion(id, 'terminar', { trabajo_realizado: 'Revisada la correa', horas_trabajo: 1 });
  const ver = async (id: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data.tareas;
  const contestar = async (id: number, paso: number, body: object) =>
    s.api('PUT', '/api/ordenes/{id}/tareas/{tarea}', {
      ...{ as: tec, params: { id, tarea: (await ver(id))[paso - 1]!.id } },
      body,
    });
  const foto = (id: number, tarea_id: number) =>
    s.api('POST', '/api/adjuntos', {
      as: tec,
      body: { entidad: 'orden', entidad_id: id, tarea_id, nombre: 'rota.png', tipo: 'image/png', datos: PNG },
    });
  return { s, jefe, tec, gama, orden, accion, terminar, ver, contestar, foto };
}

describe('pasos que preguntan algo más que bien o mal', () => {
  it('la gama los guarda y los rechaza si no se entienden', async () => {
    const { s, jefe, gama } = await taller();
    const mal = async (...tareas: object[]) => expect((await gama(tareas)).status).toBe(400);
    await mal({ texto: 'Elegir', tipo: 'opcion', opciones: [{ texto: 'Una' }] });
    await mal({ texto: 'Elegir', tipo: 'opcion', opciones: [{ texto: 'Una' }, { texto: 'una' }] });
    await mal({ texto: 'A', si_paso: 1, si_es: 'ok' });
    await mal({ texto: 'A', si_paso: 2, si_es: 'ok' }, { texto: 'B' });
    await mal({ texto: 'A' }, { texto: 'B', si_paso: 1, si_es: 'Rota' });
    await mal({ texto: 'A', tipo: 'texto' }, { texto: 'B', si_paso: 1, si_es: 'ok' });
    const { id } = (await gama(PASOS)).data;
    const g = (await s.api('GET', '/api/gamas/{id}', { as: jefe, params: { id } })).data;
    expect(g.tareas[0]!.opciones).toEqual([
      { texto: 'Bien', mal: 0 },
      { texto: 'Rota', mal: 1 },
    ]);
    expect(g.tareas[1]).toMatchObject({ posicion: 2, exige_foto: 1, si_paso: 1, si_es: 'Rota', apartado: 'Correa' });
    expect(g.tareas[3]).toMatchObject({ tipo: 'fecha', opcional: 1, ayuda: 'Está en la pegatina' });
  });

  it('si la correa está bien, se termina sin los pasos que dependen de que no lo esté', async () => {
    const t = await taller();
    const id = await t.orden();
    expect((await t.terminar(id)).status).toBe(409);
    expect((await t.contestar(id, 1, { respuesta: 'Floja' })).status).toBe(400);
    expect((await t.contestar(id, 2, { resultado: 'ok' })).status).toBe(409);
    expect((await t.contestar(id, 1, { respuesta: 'Bien' })).data.resultado).toBe('ok');
    expect((await t.contestar(id, 2, { resultado: 'ok' })).status).toBe(409);
    expect((await t.terminar(id)).status).toBe(200);
    expect((await t.ver(id)).map((x) => [x.resultado, x.respuesta])).toEqual([
      ['ok', 'Bien'],
      ['na', ''],
      ['na', ''],
      ['', ''],
    ]);
  });

  it('si está rota, salen los demás, y el que pide foto no vale sin ella', async () => {
    const t = await taller();
    const id = await t.orden();
    expect((await t.contestar(id, 1, { respuesta: 'Rota' })).data.resultado).toBe('mal');
    await t.contestar(id, 2, { resultado: 'mal' });
    expect((await t.terminar(id)).status).toBe(409);
    await t.contestar(id, 3, { respuesta: 'Un golpe seco' });
    await t.contestar(id, 4, { respuesta: '2026-12-01' });
    const sin = await t.terminar(id);
    expect([sin.status, await sin.text()]).toEqual([409, expect.stringContaining('Foto de la rotura')]);
    const paso = (await t.ver(id))[1]!.id;
    expect((await t.foto(id, paso + 1000)).status).toBe(400);
    expect((await t.foto(id, paso)).status).toBe(201);
    expect((await t.ver(id))[1]!.fotos).toBe(1);
    expect((await t.terminar(id)).status).toBe(200);
    expect((await t.ver(id)).map((x) => x.respuesta)).toEqual(['Rota', '', 'Un golpe seco', '2026-12-01']);
    const e = (await t.s.api('GET', '/api/ordenes/{id}/expediente', { as: t.jefe, params: { id } })).data;
    const filas = JSON.stringify(e.apartados.map((a) => a.filas));
    expect(filas).toContain('Un golpe seco');
  });

  it('cambiar de idea descarta lo que se contestó en los pasos que ya no tocan', async () => {
    const t = await taller();
    const id = await t.orden();
    await t.contestar(id, 1, { respuesta: 'Rota' });
    await t.contestar(id, 2, { resultado: 'mal' });
    await t.contestar(id, 3, { respuesta: 'Un golpe seco' });
    await t.contestar(id, 1, { respuesta: 'Bien' });
    expect((await t.terminar(id)).status).toBe(200);
    expect((await t.ver(id))[2]).toMatchObject({ resultado: 'na', respuesta: '', comentario: 'No hacía falta' });
  });

  it('a otra orden pasa lo que queda, sin lo que ya no hace falta', async () => {
    const t = await taller();
    const seguir = async (id: number) =>
      (
        await t.s.api('POST', '/api/ordenes/{id}/continuacion', {
          ...{ as: t.jefe, params: { id }, body: { motivo: 'Mañana más' } },
        })
      ).data.id;
    const id = await t.orden();
    await t.contestar(id, 1, { respuesta: 'Rota' });
    const otra = await seguir(id);
    expect((await t.ver(otra)).map((x) => [x.posicion, x.si_paso, x.si_es])).toEqual([
      [2, null, 'Rota'],
      [3, 2, 'mal'],
      [4, null, ''],
    ]);
    await t.accion(otra, 'asignar', { asignado_id: t.tec.id });
    expect((await t.terminar(id)).status).toBe(200);
  });
});
