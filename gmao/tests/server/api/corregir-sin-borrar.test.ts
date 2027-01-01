import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const { id } = (
    await s.api('POST', '/api/ordenes', {
      ...{ as: jefe, body: { activo_id: torno, tipo: 'preventiva', titulo: 'Revisar', asignado_id: tec.id } },
    })
  ).data;
  const apuntar = async (horas: number, as = tec) =>
    (await s.api('POST', '/api/ordenes/{id}/partes', { as, params: { id }, body: { horas } })).data.id;
  const corregir = (parte: number, body: object, as = tec) =>
    s.api('PUT', '/api/ordenes/{id}/partes/{parte}', {
      ...{ as, params: { id, parte }, body: { motivo: 'Me equivoqué', ...body } },
    });
  const deshacer = (parte: number) =>
    s.api('DELETE', '/api/ordenes/{id}/partes/{parte}', { as: tec, params: { id, parte } });
  const aprobar = (as = jefe) => s.api('POST', '/api/ordenes/{id}/partes/aprobar', { as, params: { id } });
  const ver = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
  const pasaUnRato = (tabla: string) => s.db.prepare(`UPDATE ${tabla} SET creado = '2026-01-01 08:00:00'`).run();
  return { s, jefe, tec, torno, id, apuntar, corregir, deshacer, aprobar, ver, pasaUnRato };
}

describe('corregir sin borrar', () => {
  it('unas horas recién apuntadas se deshacen; después se corrigen y queda lo que ponía', async () => {
    const t = await taller();
    expect((await t.deshacer(await t.apuntar(9))).status).toBe(200);
    const parte = await t.apuntar(3.5);
    await t.pasaUnRato('orden_partes');
    expect((await t.deshacer(parte)).status).toBe(409);
    expect((await t.corregir(parte, { motivo: '' })).status).toBe(400);
    expect((await t.corregir(parte, { horas: 3.5 })).status).toBe(400);
    expect((await t.corregir(parte, { horas: 2 })).status).toBe(200);
    const dia = HOY.split('-').reverse().join('/');
    let o = await t.ver();
    expect(o.partes).toMatchObject([{ horas: 2 }]);
    expect(o.correcciones).toMatchObject([
      { antes: `3,5 h el ${dia}`, despues: `2 h el ${dia}`, motivo: 'Me equivoqué' },
    ]);
    expect((await t.corregir(parte, { quitar: true })).status).toBe(200);
    o = await t.ver();
    expect([o.partes, o.correcciones.length, o.correcciones[0]!.despues]).toEqual([[], 2, null]);
  });

  it('las horas las da por buenas otra persona, y después solo las cambia quien planifica', async () => {
    const t = await taller();
    const parte = await t.apuntar(3);
    await t.s.db.prepare('INSERT INTO orden_ayudantes VALUES (?, ?)').bind(t.id, t.jefe.id).run();
    await t.apuntar(1, t.jefe);
    expect((await t.aprobar(t.tec)).status).toBe(403);
    expect((await t.aprobar()).data).toEqual({ aprobadas: 1 });
    // Las suyas no se las aprueba nadie más que otra persona.
    expect((await t.aprobar()).status).toBe(409);
    expect((await t.corregir(parte, { horas: 2 })).status).toBe(409);
    expect((await t.deshacer(parte)).status).toBe(409);
    expect((await t.corregir(parte, { horas: 2 }, t.jefe)).status).toBe(200);
    const o = await t.ver();
    expect(o.partes.find((p) => p.id === parte)).toMatchObject({ horas: 2, aprobado: null });
  });

  it('si la orden ya está terminada, sus horas siguen a los partes', async () => {
    const t = await taller();
    const parte = await t.apuntar(3);
    await t.s.db.prepare("UPDATE ordenes SET estado = 'terminada', horas_trabajo = 3").run();
    await t.corregir(parte, { horas: 5 }, t.jefe);
    expect((await t.ver()).horas_trabajo).toBe(5);
    await t.s.db.prepare("UPDATE ordenes SET estado = 'cerrada'").run();
    expect((await t.corregir(parte, { horas: 4 }, t.jefe)).status).toBe(409);
  });

  it('una medida se corrige, puede pedir una orden y dice cuál está abierta', async () => {
    const t = await taller();
    const punto = (
      await t.s.api('POST', '/api/puntos', {
        ...{ as: t.jefe },
        body: { activo_id: t.torno, nombre: 'Rodamiento', magnitud: 'VIBV', valor_alarma: 7 } as never,
      })
    ).data.id;
    await t.s.api('POST', '/api/puntos/{id}/lecturas', { as: t.tec, params: { id: punto }, body: { valor: 0.9 } });
    await t.pasaUnRato('lecturas');
    const ver = async () => (await t.s.api('GET', '/api/puntos/{id}', { as: t.jefe, params: { id: punto } })).data;
    const params = { id: punto, lectura: (await ver()).lecturas[0]!.id };
    const corregir = (body: object, as = t.jefe) =>
      t.s.api('PUT', '/api/puntos/{id}/lecturas/{lectura}', { as, params, body: { motivo: 'Era 9', ...body } });
    expect((await t.s.api('DELETE', '/api/puntos/{id}/lecturas/{lectura}', { as: t.jefe, params })).status).toBe(409);
    expect((await corregir({ valor: 9 }, t.tec)).status).toBe(403);
    const orden = (await corregir({ valor: 9 })).data.orden_id;
    expect(orden).not.toBeNull();
    // Quitarla no toca la orden que ya salió.
    expect((await corregir({ quitar: true })).data.orden_id).toBe(orden);
    const p = await ver();
    expect([p.lecturas, p.correcciones.length, p.correcciones[1]!.motivo]).toEqual([[], 2, 'Era 9']);
  });

  it('volver a apuntar o quitar la producción de un turno deja escrito lo que había', async () => {
    const t = await taller();
    const registrar = (piezas: number) =>
      t.s.api('POST', '/api/produccion', {
        ...{ as: t.jefe },
        body: { activo_id: t.torno, fecha: HOY, minutos_planificados: 480, piezas, piezas_buenas: piezas } as never,
      });
    const { id } = (await registrar(100)).data;
    await registrar(90);
    await t.pasaUnRato('produccion');
    await registrar(90);
    await registrar(80);
    await t.s.api('DELETE', '/api/produccion/{id}', { as: t.jefe, params: { id } });
    const { results } = await t.s.db.prepare('SELECT antes, despues FROM correcciones ORDER BY id').all();
    expect(results.map((x) => [/, (\d+) piezas/.exec(String(x.antes))![1], x.despues === null])).toEqual([
      ...[
        ['90', false],
        ['80', true],
      ],
    ]);
  });
});
