import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const otroJefe = await s.persona({ rol: 'responsable' });
  const activo_id = await s.maquina();
  const averia = async (titulo: string, as = jefe) =>
    (await s.api('POST', '/api/ordenes', { as, body: { activo_id, titulo, estado_observado: 'parada' } })).data.id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/ordenes/{id}/vinculos', { as, params: { id } })).data;
  const unir = (id: number, body: Record<string, unknown>, as = jefe) =>
    s.api('POST', '/api/ordenes/{id}/vinculos', { as, params: { id }, body: body as { tipo: 'reparacion' } });
  const estado = (id: number, e: string) =>
    s.db.prepare('UPDATE ordenes SET estado = ? WHERE id = ?').bind(e, id).run();
  const hacer = (id: number, accion: string, comentario = '') =>
    s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params: { id },
      body: { accion: accion as 'cerrar', comentario },
    });
  const parteDe = (id: number) =>
    s.db.prepare('SELECT parte_de FROM ordenes WHERE id = ?').bind(id).first<number | null>('parte_de');
  const avisos = async () =>
    (
      await s.db
        .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND tipo = 'parte_por_validar'")
        .bind(otroJefe.id)
        .all<{ texto: string }>()
    ).results.map((x) => x.texto);
  return { s, jefe, averia, ver, unir, estado, hacer, parteDe, avisos };
}

describe('varias órdenes para una avería', () => {
  it('crea una que la frena: no se cierra hasta cerrar la otra, y entonces avisa', async () => {
    const t = await taller();
    const a = await t.averia('No arranca');
    const r = await t.unir(a, { tipo: 'diagnostico', frena: true });
    expect(r.status).toBe(201);
    const x = r.data.id;
    expect((await t.ver(a)).ordenes).toMatchObject([
      { orden_id: x, titulo: 'Averiguar qué pasa: No arranca', tipo: 'diagnostico', frena: true, estado: 'pendiente' },
    ]);
    expect((await t.ver(x)).averias).toMatchObject([{ orden_id: a }]);
    // El fallo se cuenta una vez.
    expect(await t.parteDe(x)).toBe(a);

    expect((await t.hacer(a, 'cancelar', 'Ya no')).status).toBe(409);
    await t.estado(a, 'terminada');
    expect((await t.hacer(a, 'cerrar')).status).toBe(409);
    await t.estado(x, 'terminada');
    expect((await t.hacer(a, 'cerrar', 'Da igual')).status).toBe(409);
    expect((await t.hacer(x, 'cerrar')).status).toBe(200);
    expect(await t.avisos()).toContain(`Ya están cerradas las órdenes que esperaba la avería ${a}: No arranca`);
    expect((await t.hacer(a, 'cerrar')).status).toBe(200);
    // Cerrada, ya no se cambia.
    const [v] = (await t.ver(a)).ordenes;
    const quitar = await t.s.api('POST', '/api/ordenes/{id}/vinculos/{vinculo}/quitar', {
      as: t.jefe,
      params: { id: a, vinculo: v!.id },
      body: { motivo: 'No' },
    });
    expect(quitar.status).toBe(409);
  });

  it('si la que hacía falta se cancela, avisa y pide explicarlo al cerrar', async () => {
    const t = await taller();
    const a = await t.averia('Pierde aceite');
    const x = (await t.unir(a, { tipo: 'reparacion', frena: true })).data.id;
    expect((await t.hacer(x, 'cancelar', 'No hay recambio')).status).toBe(200);
    expect((await t.avisos()).join()).toContain(`Se ha cancelado la orden ${x}`);
    await t.estado(a, 'terminada');
    expect((await t.hacer(a, 'cerrar')).status).toBe(409);
    expect((await t.hacer(a, 'cerrar', 'Lo arregló el fabricante')).status).toBe(200);
  });

  it('una orden vale para varias averías, sin repetir, sin vueltas y sin otras organizaciones', async () => {
    const t = await taller();
    const [a, b, x] = [await t.averia('Ruido'), await t.averia('Vibra'), await t.averia('Cambiar rodamiento')];
    expect((await t.unir(a, { orden_id: x, tipo: 'reparacion', frena: true })).status).toBe(201);
    expect((await t.unir(b, { orden_id: x, tipo: 'reparacion' })).status).toBe(201);
    expect((await t.ver(x)).averias.map((v) => v.orden_id)).toEqual([a, b]);
    expect((await t.unir(a, { orden_id: x, tipo: 'verificacion' })).status).toBe(409);
    expect((await t.unir(a, { orden_id: a, tipo: 'reparacion' })).status).toBe(400);
    expect((await t.unir(x, { orden_id: a, tipo: 'reparacion' })).status).toBe(409);
    // Vuelta larga: x depende de y, y luego y no puede depender de a.
    const y = (await t.unir(x, { tipo: 'verificacion' })).data.id;
    expect((await t.unir(y, { orden_id: a, tipo: 'reparacion' })).status).toBe(409);

    const org = await t.s.organizacion();
    const fuera = await t.s.persona({ rol: 'responsable', organizacion_id: org });
    expect((await t.unir(a, { tipo: 'reparacion' }, fuera)).status).toBe(404);

    // Al separarla de la primera, sigue siendo parte de la segunda.
    const v = (await t.ver(a)).ordenes[0]!;
    const quitar = (body: { motivo: string }) =>
      t.s.api('POST', '/api/ordenes/{id}/vinculos/{vinculo}/quitar', {
        as: t.jefe,
        params: { id: a, vinculo: v.id },
        body,
      });
    expect((await quitar({ motivo: '' })).status).toBe(400);
    expect((await quitar({ motivo: 'Era otra cosa' })).status).toBe(200);
    expect(await t.parteDe(x)).toBe(b);
  });

  it('las relacionadas no frenan ni dejan de contar como fallo, y quien solo avisó no las ve', async () => {
    const t = await taller();
    const op = await t.s.persona({ rol: 'operador' });
    const [a, b] = [await t.averia('Se para', op), await t.averia('Salta el térmico')];
    expect((await t.unir(a, { tipo: 'relacionada' })).status).toBe(400);
    expect((await t.unir(a, { orden_id: b, tipo: 'relacionada', frena: true })).status).toBe(201);
    expect((await t.ver(b)).relacionadas).toMatchObject([{ orden_id: a, frena: false }]);
    expect(await t.parteDe(b)).toBeNull();
    expect(await t.ver(a, op)).toEqual({ ordenes: [], averias: [], relacionadas: [], puede_anadir: false });
    expect((await t.unir(a, { tipo: 'reparacion' }, op)).status).toBe(403);
  });

  it('al unir un aviso repetido, sus órdenes pasan a la avería que sigue', async () => {
    const t = await taller();
    const op = await t.s.persona({ rol: 'operador' });
    const [a, b] = [await t.averia('No arranca', op), await t.averia('No se enciende')];
    const x = (await t.unir(a, { tipo: 'diagnostico', frena: true })).data.id;
    await t.unir(a, { orden_id: b, tipo: 'relacionada' });
    const r = await t.s.api('POST', '/api/ordenes/{id}/unir', { as: t.jefe, params: { id: a }, body: { orden_id: b } });
    expect(r.status).toBe(200);
    expect(await t.ver(b)).toMatchObject({ ordenes: [{ orden_id: x, frena: true }], relacionadas: [] });
    expect(await t.parteDe(x)).toBe(b);
  });
});
