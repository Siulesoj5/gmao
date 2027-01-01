import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function campana() {
  const s = await createTestServer();
  const tec = await s.persona({ rol: 'tecnico' });
  const otro = await s.persona({ rol: 'tecnico' });
  const m = await s.maquina();
  const orden = Number(
    (
      await s.db
        .prepare("INSERT INTO ordenes (activo_id, tipo, estado, titulo) VALUES (?, 'correctiva', 'asignada', 'Fuga')")
        .bind(m)
        .run()
    ).meta.last_row_id,
  );
  const poner = async (tipo: string, enlace = '', creada = '2026-12-20 08:00:00') =>
    Number(
      (
        await s.db
          .prepare('INSERT INTO notificaciones (usuario_id, tipo, texto, enlace, creada) VALUES (?, ?, ?, ?, ?)')
          .bind(tec.id, tipo, tipo, enlace, creada)
          .run()
      ).meta.last_row_id,
    );
  const ver = async (as = tec) => (await s.api('GET', '/api/notificaciones', { as })).data;
  const historial = async (query = {}, as = tec) =>
    (await s.api('GET', '/api/notificaciones/historial', { as, query })).data;
  const aplazar = (id: number, hasta: string | null, motivo = 'Espero la pieza', as = tec) =>
    s.api('PUT', '/api/notificaciones/{id}/aplazar', { as, params: { id }, body: { hasta, motivo } });
  return { s, tec, otro, orden, poner, ver, historial, aplazar };
}
const dentroDe = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();

describe('avisos para más tarde', () => {
  it('salen primero los no leídos, de más a menos urgente', async () => {
    const t = await campana();
    const urgente = await t.poner('averia_urgente');
    const documento = await t.poner('documento');
    const leido = await t.poner('plazo');
    const asignada = await t.poner('asignada');
    await t.s.api('POST', '/api/notificaciones/leidas', { as: t.tec, body: { ids: [leido] } });
    const d = await t.ver();
    expect(d.lista.map((n) => n.id)).toEqual([urgente, asignada, documento, leido]);
    expect(d.lista[0]).toMatchObject({ gravedad: 'critica', se_puede_aplazar: false });
    expect(d.sin_leer).toBe(3);
  });

  it('hasta su hora no sale ni se marca como leído con los demás; después vuelve sin leer', async () => {
    const t = await campana();
    const id = await t.poner('asignada');
    await t.poner('documento');
    expect((await t.aplazar(id, dentroDe(2))).status).toBe(200);
    expect((await t.ver()).lista.map((n) => n.tipo)).toEqual(['documento']);
    await t.s.api('POST', '/api/notificaciones/leidas', { as: t.tec, body: {} });
    expect((await t.ver()).sin_leer).toBe(0);
    expect((await t.historial({ ver: 'aplazados' })).lista).toMatchObject([{ id, aplazada_motivo: 'Espero la pieza' }]);
    await t.s.db
      .prepare("UPDATE notificaciones SET aplazada_hasta = datetime('now', '-1 minute') WHERE id = ?")
      .bind(id)
      .run();
    expect(await t.ver()).toMatchObject({ sin_leer: 1, lista: [{ id, leida: null }, { tipo: 'documento' }] });
  });

  it('se puede volver a tener ya, y solo cada uno el suyo', async () => {
    const t = await campana();
    const id = await t.poner('asignada');
    await t.aplazar(id, dentroDe(2));
    expect((await t.aplazar(id, null, '', t.otro)).status).toBe(404);
    expect((await t.aplazar(id, null, '')).status).toBe(200);
    expect((await t.ver()).sin_leer).toBe(1);
    expect((await t.historial({}, t.otro)).total).toBe(0);
  });

  it('no deja aplazar lo urgente, ni sin motivo, ni hacia atrás, ni más de 90 días', async () => {
    const t = await campana();
    const urgente = await t.poner('averia_urgente');
    const id = await t.poner('asignada');
    expect((await t.aplazar(urgente, dentroDe(1))).status).toBe(409);
    expect((await t.aplazar(id, dentroDe(1), ' ')).status).toBe(400);
    expect((await t.aplazar(id, dentroDe(-1))).status).toBe(400);
    expect((await t.aplazar(id, dentroDe(91))).status).toBe(400);
  });

  it('los tipos quitados no salen en la campana, pero siguen en la lista', async () => {
    const t = await campana();
    await t.poner('documento');
    const quitar = (fuera: string[]) =>
      t.s.api('PUT', '/api/notificaciones/preferencias', { as: t.tec, body: { fuera } });
    expect((await quitar(['averia_urgente'])).status).toBe(400);
    expect((await quitar(['inventado'])).status).toBe(400);
    expect((await quitar(['documento', 'documento'])).status).toBe(200);
    expect(await t.ver()).toEqual({ sin_leer: 0, lista: [] });
    expect((await t.historial()).total).toBe(1);
    const { data } = await t.s.api('GET', '/api/notificaciones/preferencias', { as: t.tec });
    expect(data.filter((x) => !x.en_campana).map((x) => x.tipo)).toEqual(['documento']);
    await quitar([]);
    expect((await t.ver()).sin_leer).toBe(1);
  });

  it('dice que ya está hecho mientras la orden lo esté, y filtra', async () => {
    const t = await campana();
    const id = await t.poner('asignada', `/ordenes/${t.orden}`);
    await t.poner('documento', '', '2026-12-25 23:30:00');
    const hechos = async () => (await t.historial({ ver: 'resueltos' })).lista.map((n) => n.id);
    const estado = (e: string) => t.s.db.prepare('UPDATE ordenes SET estado = ?').bind(e).run();
    expect(await hechos()).toEqual([]);
    await estado('cerrada');
    expect(await hechos()).toEqual([id]);
    await estado('en_curso');
    expect(await hechos()).toEqual([]);
    expect((await t.historial({ gravedad: 'informativa' })).total).toBe(1);
    expect((await t.historial({ tipo: 'asignada' })).total).toBe(1);
    expect((await t.historial({ desde: '2026-12-21', hasta: '2026-12-25' })).lista).toMatchObject([
      { tipo: 'documento' },
    ]);
  });
});
