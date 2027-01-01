import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const DIA = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const otro = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const terminada = async (columnas = '') => {
    await s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, asignado_id, fin) VALUES (?, 'mejora', 'terminada', 'Poner la protección', ?, datetime('now'))`,
      )
      .bind(torno, tec.id)
      .run();
    const id = (await s.db.prepare('SELECT MAX(id) AS id FROM ordenes').first<number>('id'))!;
    if (columnas) await s.db.prepare(`UPDATE ordenes SET ${columnas} WHERE id = ?`).bind(id).run();
    return id;
  };
  const cerrar = (id: number, condiciones: object[], as = jefe) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body: { accion: 'cerrar', condiciones } });
  const ver = (id: number, as = jefe) => s.api('GET', '/api/ordenes/{id}', { as, params: { id } });
  return { s, jefe, tec, otro, terminada, cerrar, ver };
}

describe('cerrar una orden con algo pendiente', () => {
  it('pide qué, quién y para cuándo, y quien se encarga lo ve y dice que está', async () => {
    const { s, jefe, tec, otro, terminada, cerrar, ver } = await taller();
    const id = await terminada();
    const una = { que: 'Pintar la protección', responsable_id: otro.id, limite: DIA(5) };
    expect((await ver(id)).data.admite_condiciones).toBe(true);
    expect((await ver(id, otro)).status).toBe(404);
    for (const mala of [
      { que: '' },
      { responsable_id: null },
      { responsable_id: 9999 },
      { limite: '' },
      { limite: DIA(-1) },
    ])
      expect((await cerrar(id, [{ ...una, ...mala }])).status, JSON.stringify(mala)).toBe(400);
    expect((await ver(id)).data.estado).toBe('terminada');
    expect((await cerrar(id, [una])).status).toBe(200);
    const o = (await ver(id)).data;
    expect(o).toMatchObject({ estado: 'cerrada', condiciones: [{ que: una.que, hecha: null, puede: true }] });
    expect(o.historial.map((h) => h.comentario).join()).toContain('Queda pendiente: Pintar');

    const suyo = (await ver(id, otro)).data.condiciones[0]!;
    expect(suyo.puede).toBe(true);
    const lista = (as: typeof jefe) => s.api('GET', '/api/ordenes/condiciones', { as }).then((r) => r.data.length);
    const ajeno = await s.persona({ rol: 'operador' });
    expect([await lista(jefe), await lista(otro), await lista(ajeno)]).toEqual([1, 1, 0]);
    const params = { id, condicion: suyo.id };
    const hecha = (as: typeof jefe, como = 'Dos manos de amarillo') =>
      s.api('POST', '/api/ordenes/{id}/condiciones/{condicion}/hecha', { as, params, body: { como } });
    expect((await hecha(tec)).status).toBe(403);
    expect((await hecha(otro, '')).status).toBe(400);
    expect((await hecha(otro)).status).toBe(200);
    expect((await hecha(otro)).status).toBe(409);
    expect(await lista(jefe)).toBe(0);
    const e = (await s.api('GET', '/api/ordenes/{id}/expediente', { as: jefe, params: { id } })).data;
    expect(e.adendas[0]!.texto).toContain('Dos manos de amarillo');
    expect(e.apartados.filter((a) => a.cambiado)).toEqual([]);
  });

  it('en un trabajo delicado no puede quedar nada', async () => {
    const { jefe, terminada, cerrar, ver } = await taller();
    for (const c of ['riesgo = 1', "permiso = 'altura', permiso_autorizado = datetime('now')"]) {
      const id = await terminada(c);
      expect((await ver(id)).data.admite_condiciones).toBe(false);
      const r = await cerrar(id, [{ que: 'Pintar', responsable_id: jefe.id, limite: DIA(5) }]);
      expect(r.status).toBe(409);
      expect((await cerrar(id, [])).status).toBe(200);
    }
  });

  it('se cambia con un motivo y se avisa una vez al pasarse la fecha', async () => {
    const { s, jefe, otro, tec, terminada, cerrar, ver } = await taller();
    const id = await terminada();
    await cerrar(id, [{ que: 'Cambiar la etiqueta', responsable_id: otro.id, limite: DIA(1) }]);
    const params = { id, condicion: (await ver(id)).data.condiciones[0]!.id };
    const cambiar = (motivo: string, as = jefe) =>
      s.api('PUT', '/api/ordenes/{id}/condiciones/{condicion}', {
        ...{ as, params },
        body: { responsable_id: tec.id, limite: DIA(3), motivo },
      });
    expect((await cambiar('No hay etiquetas', otro)).status).toBe(403);
    expect((await cambiar('')).status).toBe(400);
    expect((await cambiar('No hay etiquetas')).status).toBe(200);
    const llegan = async () =>
      (
        await s.db
          .prepare("SELECT usuario_id FROM notificaciones WHERE texto LIKE '%tenía que estar%' ORDER BY usuario_id")
          .all<{ usuario_id: number }>()
      ).results.map((x) => x.usuario_id);
    await revisarAvisos(s.db, DIA(3));
    expect(await llegan()).toEqual([]);
    await revisarAvisos(s.db, DIA(4));
    await revisarAvisos(s.db, DIA(5));
    expect(await llegan()).toEqual([jefe.id, tec.id].sort((a, b) => a - b));
  });
});
