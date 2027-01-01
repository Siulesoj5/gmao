import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller(extra: object = {}) {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const norte = (
    await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'NORTE', nombre: 'Taller Norte', homologado: true, ...extra },
    })
  ).data.id;
  const { id } = (
    await s.api('POST', '/api/ordenes', {
      ...{ as: jefe, body: { activo_id: torno, titulo: 'Rectificar el husillo', tipo: 'mejora', asignado_id: tec.id } },
    })
  ).data;
  await s.db.prepare("UPDATE ordenes SET ejecucion = 'mixta', proveedor_id = ? WHERE id = ?").bind(norte, id).run();
  const params = { id };
  const ver = async () => (await s.api('GET', '/api/ordenes/{id}/servicios', { as: jefe, params })).data;
  const visita = (body: object = {}, as = jefe) =>
    s.api('POST', '/api/ordenes/{id}/visitas', {
      ...{ as, params, body: { dia: sumarDias(HOY, 1), hora: '09:00', horas: 3, ...body } as never },
    });
  const cambiar = (n: number, body: object) =>
    s.api('PUT', '/api/ordenes/{id}/visitas/{visita}', {
      as: jefe,
      params: { id, visita: n },
      body: { dia: sumarDias(HOY, 1), hora: '09:00', horas: 3, ...body } as never,
    });
  const paso = (n: number, a: string, motivo = '') =>
    s.api('POST', '/api/ordenes/{id}/visitas/{visita}/paso', {
      ...{ as: jefe, params: { id, visita: n }, body: { a, motivo } as never },
    });
  const recibir = (body: object, as = jefe) =>
    s.api('POST', '/api/ordenes/{id}/recepcion', { as, params, body: body as never });
  return { s, jefe, tec, id, params, ver, visita, cambiar, paso, recibir };
}
const textos = async (s: Awaited<ReturnType<typeof taller>>['s'], quien: number) =>
  (
    await s.db.prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?').bind(quien).all<{ texto: string }>()
  ).results.map((x) => x.texto);

describe('visitas', () => {
  it('se apunta, se avisa a quien le recibe, se cambia con su motivo y se dice si vino', async () => {
    const t = await taller();
    expect((await t.visita({}, t.tec)).status).toBe(403);
    expect((await t.visita({ dia: sumarDias(HOY, -3) })).status).toBe(400);
    expect((await t.visita({ hora: '25:00' })).status).toBe(400);
    expect((await t.visita({ responsable_id: t.tec.id, confirmada: true })).status).toBe(201);
    expect((await textos(t.s, t.tec.id)).some((x) => x.startsWith('Recibes a Taller Norte'))).toBe(true);
    const [v] = (await t.ver()).visitas;
    expect(v).toMatchObject({ estado: 'confirmada', avisos: [], primer_dia: sumarDias(HOY, 1), cambios: [] });
    // Cambiar solo la nota no pide motivo ni la deja sin confirmar.
    expect((await t.cambiar(v!.id, { nota: 'Puente grúa libre' })).status).toBe(200);
    expect((await t.ver()).visitas[0]!.estado).toBe('confirmada');
    // Moverla sí.
    expect((await t.cambiar(v!.id, { dia: sumarDias(HOY, 5) })).status).toBe(400);
    const mover = { dia: sumarDias(HOY, 5), de: 'proveedor', motivo: 'No le llega la pieza' };
    expect((await t.cambiar(v!.id, mover)).status).toBe(200);
    const [w] = (await t.ver()).visitas;
    expect(w).toMatchObject({ estado: 'propuesta', dia: sumarDias(HOY, 5), primer_dia: sumarDias(HOY, 1) });
    expect(w!.cambios).toMatchObject([{ de: 'proveedor', motivo: 'No le llega la pieza' }]);
    expect((await t.paso(v!.id, 'hecha')).status).toBe(409);
    expect((await t.paso(v!.id, 'anulada')).status).toBe(400);
    await t.s.db.prepare('UPDATE visitas_proveedor SET dia = ?').bind(HOY).run();
    expect((await t.paso(v!.id, 'no_vino')).status).toBe(200);
    expect((await t.paso(v!.id, 'hecha')).status).toBe(409);
  });

  it('dice si ese día no estará homologado o falta quien le recibe, y sale en el plan', async () => {
    const t = await taller({ homologado_hasta: HOY });
    await t.s.db
      .prepare('INSERT INTO ausencias (organizacion_id, usuario_id, desde, hasta) VALUES (1, ?, ?, ?)')
      .bind(t.tec.id, sumarDias(HOY, 1), sumarDias(HOY, 3))
      .run();
    await t.visita({ responsable_id: t.tec.id });
    expect((await t.ver()).visitas[0]!.avisos).toEqual(['homologacion', 'ausente']);
    const plan = await t.s.api('GET', '/api/plan', { as: t.jefe, query: { semana: sumarDias(HOY, 1) } as never });
    expect(plan.data.visitas).toMatchObject([{ orden_id: t.id, proveedor: 'Taller Norte', activo_codigo: 'TOR-01' }]);
  });

  it('avisa el día antes, y solo una vez', async () => {
    const t = await taller();
    await t.visita({ responsable_id: t.tec.id });
    await revisarAvisos(t.s.db, HOY);
    await revisarAvisos(t.s.db, HOY);
    expect((await textos(t.s, t.jefe.id)).filter((x) => x.includes('no lo ha confirmado'))).toHaveLength(1);
    expect((await textos(t.s, t.tec.id)).filter((x) => x.startsWith('Mañana a las 09:00 recibes'))).toHaveLength(1);
  });

  it('una orden que hace el taller no lleva visitas', async () => {
    const t = await taller();
    await t.s.db.prepare("UPDATE ordenes SET ejecucion = 'interna'").run();
    expect((await t.visita()).status).toBe(409);
  });
});

describe('aceptar el trabajo', () => {
  it('lo que se pide no se cambia después de mirarlo, y con algo por arreglar no se cierra', async () => {
    const t = await taller();
    const pedir = (criterios: string) =>
      t.s.api('PUT', '/api/ordenes/{id}/criterios', { as: t.jefe, params: t.params, body: { criterios } });
    expect((await pedir('Gira sin ruido')).status).toBe(200);
    expect((await t.recibir({ resultado: 'todo', comprobado: 'Gira' }, t.tec)).status).toBe(403);
    expect((await t.recibir({ resultado: 'parte', comprobado: 'Gira' })).status).toBe(400);
    const ayer = sumarDias(HOY, -1);
    const mal = { resultado: 'parte', comprobado: 'Gira, con ruido', falta: 'El ruido', antes_de: ayer };
    expect((await t.recibir(mal)).status).toBe(201);
    expect((await pedir('Otra cosa')).status).toBe(409);
    await revisarAvisos(t.s.db, HOY);
    expect((await textos(t.s, t.jefe.id)).some((x) => x.includes('no ha arreglado a tiempo'))).toBe(true);

    await t.s.db.prepare("UPDATE ordenes SET estado = 'terminada', fin = datetime('now')").run();
    const cerrar = () =>
      t.s.api('POST', '/api/ordenes/{id}/acciones', {
        ...{ as: t.jefe, params: t.params, body: { accion: 'cerrar', comentario: 'Hecho' } as never },
      });
    expect((await cerrar()).status).toBe(409);
    expect((await t.recibir({ resultado: 'todo', comprobado: 'Ya no hace ruido' })).status).toBe(201);
    expect((await t.ver()).recepciones.map((x) => x.resultado)).toEqual(['todo', 'parte']);
    expect((await cerrar()).status).toBe(200);
  });
});
