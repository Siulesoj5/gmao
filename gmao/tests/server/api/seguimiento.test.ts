import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const { id } = (
    await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Cambiar correas', tipo: 'preventiva', asignado_id: tec.id },
    })
  ).data;
  const params = { id };
  const accion = (accion: string, mas: object = {}, as = tec) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body: { accion, ...mas } });
  const ver = async (cual = id) =>
    (await s.api('GET', '/api/ordenes/{id}/seguimiento', { as: jefe, params: { id: cual } })).data;
  const deshacer = (as = tec) => s.api('POST', '/api/ordenes/{id}/deshacer', { as, params });
  return { s, jefe, tec, torno, id, params, accion, ver, deshacer };
}

describe('esperas de una orden', () => {
  it('piden un motivo, se cierran al seguir y deshacer no deja esperas falsas', async () => {
    const { s, id, accion, ver, deshacer } = await taller();
    await accion('iniciar');
    expect((await accion('pausar')).status).toBe(400);
    expect((await accion('pausar', { motivo_espera: 'otro' })).status).toBe(400);
    expect((await accion('pausar', { motivo_espera: 'personal' })).status).toBe(200);
    expect((await deshacer()).status).toBe(200);
    expect((await ver()).esperas).toEqual([]);
    await accion('pausar', { motivo_espera: 'material', comentario: 'Faltan las correas' });
    await s.db
      .prepare("UPDATE orden_esperas SET desde = datetime('now', '-90 minutes') WHERE orden_id = ?")
      .bind(id)
      .run();
    await accion('reanudar');
    const [e] = (await ver()).esperas;
    expect(e).toMatchObject({ motivo: 'material', detalle: 'Faltan las correas' });
    expect(e!.horas).toBeCloseTo(1.5, 1);
    expect(e!.hasta).not.toBeNull();
    await deshacer();
    expect((await ver()).esperas[0]!.hasta).toBeNull();
  });

  it('cancelar pide explicarlo y cierra la espera', async () => {
    const { jefe, accion, ver } = await taller();
    await accion('iniciar');
    await accion('pausar', { motivo_espera: 'proveedor' });
    expect((await accion('cancelar', {}, jefe)).status).toBe(400);
    expect((await accion('cancelar', { comentario: 'Se vende la máquina' }, jefe)).status).toBe(200);
    expect((await ver()).esperas[0]!.hasta).not.toBeNull();
  });
});

describe('dejar trabajo para otra orden', () => {
  it('pasa las tareas sin marcar, enlaza las dos y no cuenta como otra avería', async () => {
    const { s, jefe, tec, torno, id, params, accion, ver } = await taller();
    const tarea = s.db.prepare('INSERT INTO orden_tareas (orden_id, posicion, texto, resultado) VALUES (?, ?, ?, ?)');
    await s.db.batch([tarea.bind(id, 1, 'Quitar tapa', 'ok'), tarea.bind(id, 2, 'Tensar', '')]);
    const continuar = (as = jefe, motivo = 'Falta tensar') =>
      s.api('POST', '/api/ordenes/{id}/continuacion', { as, params, body: { motivo } });
    expect((await continuar()).status).toBe(409);
    await accion('iniciar');
    expect((await continuar(tec)).status).toBe(403);
    expect((await continuar(jefe, '')).status).toBe(400);
    await s.db.prepare("UPDATE ordenes SET tipo = 'correctiva' WHERE id = ?").bind(id).run();
    const otra = (await continuar()).data.id;
    const orden = async (n: number) => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: n } })).data;
    expect((await orden(otra)).tareas.map((t) => [t.texto, t.resultado])).toEqual([['Tensar', '']]);
    expect((await orden(id)).tareas.map((t) => [t.resultado, t.comentario])).toEqual([
      ['ok', ''],
      ['na', `Pasa a la orden ${otra}`],
    ]);
    expect(await orden(otra)).toMatchObject({ estado: 'pendiente', tipo: 'correctiva', maquina_parada: 0 });
    expect((await ver()).siguen.map((x) => x.id)).toEqual([otra]);
    expect((await ver(otra)).sigue_a).toBe(id);

    await s.db
      .prepare("UPDATE ordenes SET estado = 'cerrada', fin = datetime('now'), horas_parada = 1 WHERE activo_id = ?")
      .bind(torno)
      .run();
    const hoy = new Date().toISOString().slice(0, 10);
    const r = await s.api('GET', '/api/indicadores/resumen', {
      as: jefe,
      query: { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy, activo_id: torno },
    });
    expect(r.data.fallos).toBe(1);
  });
});

describe('documentos con los que se trabaja', () => {
  it('se guarda la revisión del día en que se empezó y se dice si ya no es la que vale', async () => {
    const { s, torno, accion, ver, deshacer } = await taller();
    const otra = await s.maquina({ clase: 'SIE' });
    const doc = s.db.prepare(
      "INSERT INTO documentos (id, organizacion_id, codigo, titulo, tipo, procedencia) VALUES (?, 1, ?, ?, 'manual', 'propio')",
    );
    const rev = s.db.prepare(
      `INSERT INTO documento_revisiones (documento_id, numero, estado, cambios, vigor_desde)
       VALUES (?, ?, 'publicada', 'x', '2026-01-01')`,
    );
    const para = s.db.prepare('INSERT INTO documento_ambitos (documento_id, activo_id) VALUES (?, ?)');
    await s.db.batch([
      ...[doc.bind(1, 'M-1', 'Manual del torno'), doc.bind(2, 'M-2', 'Manual de la sierra')],
      ...[rev.bind(1, 1), rev.bind(2, 1), para.bind(1, torno), para.bind(2, otra)],
    ]);
    await accion('iniciar');
    await deshacer();
    expect((await ver()).documentos).toEqual([]);
    await accion('iniciar');
    expect((await ver()).documentos).toEqual([
      { id: 1, codigo: 'M-1', titulo: 'Manual del torno', numero: 1, vigente: 1 },
    ]);
    await s.db.prepare("UPDATE documento_revisiones SET vigor_hasta = '2026-02-01' WHERE documento_id = 1").run();
    await rev.bind(1, 2).run();
    expect((await ver()).documentos[0]).toMatchObject({ numero: 1, vigente: 2 });
  });
});

describe('validar el trabajo', () => {
  it('si la organización lo pide, lo valida alguien que no ha trabajado en él', async () => {
    const { s, jefe, id, accion } = await taller();
    const otro = await s.persona({ rol: 'responsable' });
    await s.db.batch([
      s.db.prepare("UPDATE ordenes SET estado = 'terminada', asignado_id = ? WHERE id = ?").bind(jefe.id, id),
      s.db.prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'validar_otra_persona', '1')",
      ),
    ]);
    expect((await accion('cerrar', {}, jefe)).status).toBe(403);
    expect((await accion('cerrar', {}, otro)).status).toBe(200);
  });

  it('un trabajo con peligro lo valida otra persona, y si no hay nadie más, quien lo hizo lo explica', async () => {
    const { s, jefe, id, accion } = await taller();
    const poner = (campos: string) =>
      s.db
        .prepare(`UPDATE ordenes SET estado = 'terminada', asignado_id = ?, ${campos} WHERE id = ?`)
        .bind(jefe.id, id)
        .run();
    const validacion = async (as = jefe) =>
      (await s.api('GET', '/api/ordenes/{id}', { as, params: { id } })).data.validacion;
    await poner('riesgo = 0');
    expect(await validacion()).toBe('libre');
    await poner('riesgo = 1');
    expect(await validacion()).toBe('explicar');
    expect((await accion('cerrar', {}, jefe)).status).toBe(409);
    const otro = await s.persona({ rol: 'responsable' });
    expect(await validacion()).toBe('otra');
    expect(await validacion(otro)).toBe('libre');
    expect((await accion('cerrar', { comentario: 'Probado' }, jefe)).status).toBe(403);
    // Quien puso horas también ha trabajado en ella.
    await s.db
      .prepare("INSERT INTO orden_partes (orden_id, usuario_id, fecha, horas) VALUES (?, ?, '2026-01-01', 1)")
      .bind(id, otro.id)
      .run();
    expect(await validacion(otro)).toBe('explicar');
    await s.db.prepare("UPDATE relaciones SET estado = 'revocada' WHERE usuario_id = ?").bind(otro.id).run();
    expect((await accion('cerrar', { comentario: 'Probado una hora en carga' }, jefe)).status).toBe(200);
  });

  it('se puede quitar, y entonces quien lo hizo lo valida', async () => {
    const { s, jefe, id, accion } = await taller();
    await s.persona({ rol: 'responsable' });
    await s.db.batch([
      s.db
        .prepare("UPDATE ordenes SET estado = 'terminada', riesgo = 1, asignado_id = ? WHERE id = ?")
        .bind(jefe.id, id),
      s.db.prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'validar_con_peligro', '0')",
      ),
    ]);
    expect((await accion('cerrar', {}, jefe)).status).toBe(200);
  });
});
