import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const tareas = [{ texto: 'Holgura del carro', tipo: 'medida' as const, maximo: 0.5 }, { texto: 'Correa' }];
  const gama_id = (await s.api('POST', '/api/gamas', { as: jefe, body: { codigo: 'G', nombre: 'Revisión', tareas } }))
    .data.id;
  const body = { activo_id: torno, tipo: 'preventiva', titulo: 'Revisar', asignado_id: tec.id, gama_id };
  const { id } = (await s.api('POST', '/api/ordenes', { as: jefe, body: body as never })).data;
  const accion = (accion: string, mas: object = {}, as = tec) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body: { accion, ...mas } });
  const ver = async (n = id) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: n } })).data;
  const ids = (await ver()).tareas.map((t) => t.id);
  const marcar = (i: number, body: object) =>
    s.api('PUT', '/api/ordenes/{id}/tareas/{tarea}', { as: tec, params: { id, tarea: ids[i]! }, body });
  const decidir = (i: number, queda: 'arreglado' | 'orden' | 'asi', nota = '', as = tec) =>
    s.api('POST', '/api/ordenes/{id}/tareas/{tarea}/queda', {
      ...{ as, params: { id, tarea: ids[i]! }, body: { queda, nota } },
    });
  await accion('iniciar');
  await marcar(0, { valor: 0.8 });
  await marcar(1, { resultado: 'mal' });
  return { s, jefe, tec, torno, id, accion, ver, marcar, decidir };
}

describe('lo que sale mal en un paso', () => {
  it('no se cierra la orden sin decidirlo, y de un paso puede salir otra orden', async () => {
    const t = await taller();
    expect((await t.accion('terminar', { trabajo_realizado: 'Revisado', horas_trabajo: 1 })).status).toBe(200);
    const sin = await t.accion('cerrar', {}, t.jefe);
    expect([sin.status, await sin.text()]).toEqual([409, expect.stringContaining('Holgura del carro')]);
    const otra = (await t.decidir(0, 'orden')).data.orden_id!;
    expect(await t.ver(otra)).toMatchObject({
      ...{ tipo: 'correctiva', estado: 'aviso', activo_id: t.torno, titulo: 'Arreglar: Holgura del carro' },
      descripcion: expect.stringContaining(`en la orden ${t.id} (Revisar): 0,8`),
    });
    const { sale_de } = (await t.s.api('GET', '/api/ordenes/{id}/seguimiento', { as: t.jefe, params: { id: otra } }))
      .data;
    expect(sale_de).toEqual({ orden_id: t.id, texto: 'Holgura del carro' });
    expect((await t.decidir(0, 'arreglado')).status).toBe(409);
    expect((await t.decidir(1, 'asi')).status).toBe(400);
    expect((await t.decidir(1, 'asi', 'Se cambia en la parada')).status).toBe(200);
    expect((await t.accion('cerrar', {}, t.jefe)).status).toBe(200);
    expect((await t.decidir(1, 'arreglado')).status).toBe(409);
    const e = (await t.s.api('GET', '/api/ordenes/{id}/expediente', { as: t.jefe, params: { id: t.id } })).data;
    expect(JSON.stringify(e.apartados)).toContain('Se deja así: Se cambia en la parada');
  });

  it('si la pide quien planifica nace aprobada, y corregir el paso quita lo decidido', async () => {
    const t = await taller();
    const otra = (await t.decidir(0, 'orden', '', t.jefe)).data.orden_id!;
    expect((await t.ver(otra)).estado).toBe('pendiente');
    await t.decidir(1, 'arreglado');
    expect((await t.ver()).tareas.map((x) => x.queda)).toEqual(['orden', 'arreglado']);
    await t.marcar(1, { resultado: 'ok' });
    expect((await t.ver()).tareas[1]!.queda).toBe('');
    expect((await t.decidir(1, 'arreglado')).status).toBe(409);
  });

  it('solo lo decide quien trabaja en la orden o planifica', async () => {
    const t = await taller();
    const otro = await t.s.persona({ rol: 'tecnico' });
    expect((await t.decidir(1, 'arreglado', '', otro)).status).toBe(403);
  });
});
