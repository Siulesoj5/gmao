import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const otro = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const id = (
    await s.api('POST', '/api/no-conformidades', {
      as: tec,
      body: {
        ...{ titulo: 'Eje fuera de medida', origen: 'trabajo', detectada: '2026-12-01', activo_id: torno },
        ...{ descripcion: 'Mide de más', requisito: 'Plano 12' },
      },
    })
  ).data.id;
  const params = { id };
  const pedir = async (clase: string, texto: string, as = jefe) =>
    (await s.api('POST', '/api/no-conformidades/{id}/peticiones', { as, params, body: { clase, texto } as never }))
      .status;
  const ver = async (as = jefe) => (await s.api('GET', '/api/no-conformidades/{id}', { as, params })).data;
  const contestar = async (peticion: number, estado: string, respuesta = '', as = otro) =>
    (
      await s.api('PUT', '/api/no-conformidades/{id}/peticiones/{peticion}', {
        ...{ as, params: { id, peticion } },
        body: { estado, respuesta } as never,
      })
    ).status;
  const avisado = async (u: { id: number }, texto: string) =>
    (
      await s.db
        .prepare('SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE ?')
        .bind(u.id, `%${texto}%`)
        .first<{ n: number }>()
    )?.n;
  return { s, jefe, otro, tec, torno, id, pedir, ver, contestar, avisado };
}

describe('pedir algo a otros por una no conformidad', () => {
  it('un técnico pide parar la máquina, y no se da por hecho mientras siga en servicio', async () => {
    const t = await taller();
    expect(await t.pedir('compra', 'Un micrómetro', t.tec)).toBe(403);
    expect(await t.pedir('parar', 'No usarla hasta medir el husillo', t.tec)).toBe(201);
    expect(await t.avisado(t.jefe, 'Hay que parar la máquina')).toBe(1);
    const [p] = (await t.ver(t.tec)).peticiones;
    expect(p).toMatchObject({ activo_codigo: 'TOR-01', puede_contestar: false, puede_retirar: true });
    expect((await t.ver()).falta).toContain('que contesten a 1 petición');
    expect(await t.contestar(p!.id, 'hecha', '', t.tec)).toBe(403);
    expect(await t.contestar(p!.id, 'hecha')).toBe(409);
    await t.s.db.prepare("UPDATE activos SET estado = 'parada' WHERE id = ?").bind(t.torno).run();
    expect(await t.contestar(p!.id, 'hecha')).toBe(200);
    expect(await t.contestar(p!.id, 'rechazada', 'Tarde')).toBe(409);
    expect(await t.avisado(t.tec, 'Hecho lo que pediste')).toBe(1);
    expect((await t.ver()).falta.join()).not.toContain('petición');
  });

  it('una orden se crea al decir que sí, y decir que no pide el motivo', async () => {
    const t = await taller();
    await t.pedir('orden', 'Ajustar el husillo');
    await t.pedir('procedimiento', 'Medir al final');
    const [doc, orden] = (await t.ver()).peticiones;
    expect(await t.contestar(orden!.id, 'hecha')).toBe(200);
    const hecha = (await t.ver()).peticiones.find((z) => z.id === orden!.id)!;
    expect(
      (await t.s.api('GET', '/api/ordenes/{id}', { as: t.jefe, params: { id: hecha.orden_id! } })).data,
    ).toMatchObject({ titulo: 'Ajustar el husillo', activo_id: t.torno, estado: 'pendiente' });
    expect(await t.contestar(doc!.id, 'rechazada')).toBe(400);
    expect(await t.contestar(doc!.id, 'rechazada', 'Ya lo dice el paso 7')).toBe(200);
    expect(await t.avisado(t.jefe, 'Ya lo dice el paso 7')).toBe(1);
  });

  it('lo urgente que nadie contesta se vuelve a avisar al día siguiente, y lo que ya no hace falta se retira', async () => {
    const t = await taller();
    await t.pedir('apartar', 'Lote 2407', t.tec);
    await t.s.db.prepare("UPDATE no_conformidad_peticiones SET pedida = '2026-12-01 08:00:00'").run();
    await revisarAvisos(t.s.db, '2026-12-02');
    await revisarAvisos(t.s.db, '2026-12-02');
    expect(await t.avisado(t.jefe, 'Nadie ha contestado')).toBe(1);
    const [p] = (await t.ver()).peticiones;
    expect(await t.contestar(p!.id, 'retirada', '', t.tec)).toBe(200);
    expect((await t.ver()).peticiones[0]!.estado).toBe('retirada');
  });
});
