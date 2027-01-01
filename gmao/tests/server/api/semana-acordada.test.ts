import { describe, expect, it } from 'vitest';
import { avisosDeCompromisos } from '../../../apps/server/src/features/plan/infra/avisos.ts';
import { lunesDe } from '../../../apps/server/src/features/plan/domain/semana.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

// La semana que viene, para que siempre se pueda acordar.
const lunes = sumarDias(lunesDe(new Date().toISOString().slice(0, 10)), 7);
const dia = (n: number) => sumarDias(lunes, n);

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const otro = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const orden = async (mas: object = {}) =>
    (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo: 'Cambiar correas', tipo: 'mejora', ...mas },
      })
    ).data.id;
  const poner = (id: number, body: object, as = jefe) =>
    s.request('PUT', `/api/ordenes/${id}/planificacion`, { as, body });
  const puesta = async (n: number) => {
    const id = await orden();
    const r = await poner(id, { fecha_programada: dia(n), asignado_id: tec.id, horas_estimadas: 3 });
    expect(r.status, await r.clone().text()).toBe(200);
    return id;
  };
  const acordar = (body: object = { dia: dia(2) }, as = jefe) => s.request('POST', '/api/plan/semana', { as, body });
  const semana = async () => (await s.api('GET', '/api/plan/semana', { as: jefe, query: { dia: dia(3) } })).data;
  const fechas = async (id: number) =>
    (await s.api('GET', '/api/ordenes/{id}/fechas', { as: jefe, params: { id } })).data;
  const enPlan = async (id: number) =>
    (await s.api('GET', '/api/plan', { as: jefe, query: { desde: lunes, hasta: dia(6) } })).data.ordenes.find(
      (o) => o.id === id,
    )!;
  return { s, jefe, tec, otro, torno, orden, poner, puesta, acordar, semana, fechas, enPlan };
}

describe('la semana acordada', () => {
  it('se acuerda con lo que hay, y mover algo pide el motivo', async () => {
    const { s, tec, otro, orden, poner, puesta, acordar, semana, fechas } = await taller();
    expect((await acordar(undefined, tec)).status).toBe(403);
    expect((await acordar()).status).toBe(409);
    expect((await acordar({ dia: sumarDias(lunes, -14) })).status).toBe(409);
    const a = await puesta(1);
    const coja = await orden({ fecha_programada: dia(2) });
    const r = await acordar();
    expect(r.status).toBe(409);
    expect(await r.text()).toContain(`la orden ${coja}`);
    expect((await poner(coja, { fecha_programada: null })).status).toBe(200);
    expect(await (await acordar()).json()).toEqual({ ordenes: 1, firmes: 1 });
    expect(await semana()).toMatchObject({
      ...{ lunes, hechas: 0, cumplimiento: 0, horas: { total: 0, urgentes: 0, parte: null } },
      ordenes: [{ id: a, fecha: dia(1), persona: tec.nombre, resultado: 'pendiente' }],
    });

    expect((await poner(a, { fecha_programada: dia(4) })).status).toBe(400);
    expect((await poner(a, { fecha_programada: dia(9) })).status).toBe(400);
    expect((await poner(coja, { fecha_programada: dia(4) })).status).toBe(400);
    expect((await poner(a, { asignado_id: otro.id })).status).toBe(400);
    expect((await poner(a, { fecha_programada: dia(4), motivo: 'NADA' })).status).toBe(400);
    // Cambiar las horas, o decir el mismo día, no es moverla.
    expect((await poner(a, { fecha_programada: dia(1), horas_estimadas: 4 })).status).toBe(200);
    const cambio = { fecha_programada: dia(4), motivo: 'MAT', nota: 'La correa llega el jueves' };
    expect((await poner(a, cambio)).status).toBe(200);
    expect((await fechas(a)).cambios).toMatchObject([
      { de: dia(1), a: dia(4), motivo: 'Falta material', nota: 'La correa llega el jueves' },
      { de: null, a: dia(1), de_persona: null, a_persona: tec.nombre, motivo: null },
    ]);
    const { results } = await s.db
      .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%cambia de día%'")
      .bind(tec.id)
      .all();
    expect(results).toHaveLength(1);
    expect(await semana()).toMatchObject({
      ordenes: [{ fecha: dia(1), horas: 3, ahora: dia(4) }],
      motivos: [{ motivo: 'Falta material', n: 1 }],
    });
  });

  it('mide con lo acordado antes de empezar y cuenta las canceladas', async () => {
    const { s, tec, puesta, acordar, semana } = await taller();
    const [a, b, c, d] = [await puesta(0), await puesta(1), await puesta(2), await puesta(3)];
    expect((await acordar()).status).toBe(201);
    const acabar = (id: number, estado: string, fin: string | null) =>
      s.db.prepare('UPDATE ordenes SET estado = ?, fin = ? WHERE id = ?').bind(estado, fin, id).run();
    await acabar(a, 'cerrada', `${dia(0)} 10:00:00`);
    await acabar(b, 'terminada', `${dia(5)} 10:00:00`);
    await acabar(c, 'cancelada', null);
    await acabar(d, 'cerrada', `${dia(8)} 10:00:00`);
    const parte = (id: number, horas: number) =>
      s.db
        .prepare('INSERT INTO orden_partes (orden_id, usuario_id, fecha, horas) VALUES (?, ?, ?, ?)')
        .bind(id, tec.id, dia(1), horas)
        .run();
    await parte(a, 6);
    await s.db.prepare("UPDATE ordenes SET tipo = 'correctiva', prioridad = 1 WHERE id = ?").bind(b).run();
    await parte(b, 2);
    expect(await semana()).toMatchObject({
      ...{ hechas: 2, en_su_dia: 1, cumplimiento: 50, horas: { total: 8, urgentes: 2, parte: 25 } },
      ordenes: [{ resultado: 'hecha' }, { resultado: 'hecha' }, { resultado: 'cancelada' }, { resultado: 'tarde' }],
    });
    // Otra organización no la ve.
    const fuera = await s.persona({ rol: 'responsable', organizacion_id: await s.organizacion({ codigo: 'OTRA' }) });
    const suya = await s.api('GET', '/api/plan/semana', { as: fuera, query: { dia: lunes } });
    expect(suya.data).toMatchObject({ acuerdos: [], ordenes: [] });
  });

  it('si otra persona la ha movido antes, no se mueve', async () => {
    const { poner, puesta, tec, enPlan } = await taller();
    const id = await puesta(1);
    const vista = { fecha_programada: dia(1), asignado_id: tec.id };
    expect((await poner(id, { fecha_programada: dia(2), vista })).status).toBe(200);
    expect((await poner(id, { fecha_programada: dia(3), vista })).status).toBe(409);
    expect((await enPlan(id)).fecha_programada).toBe(dia(2));
  });
});

describe('firme o con condición', () => {
  it('lo que le falta algo se acuerda diciendo quién lo sigue, y se avisa el día de mirarlo', async () => {
    const { s, jefe, tec, otro, puesta, acordar, semana } = await taller();
    const [firme, coja] = [await puesta(1), await puesta(2)];
    await s.request('POST', `/api/ordenes/${coja}/frenos`, {
      as: tec,
      body: { que: 'material', detalle: 'No hay correa' },
    });
    const antes = (as = jefe) => s.api('GET', '/api/plan/semana/antes', { as, query: { dia: dia(3) } });
    expect((await s.request('GET', `/api/plan/semana/antes?dia=${lunes}`, { as: tec })).status).toBe(403);
    expect((await antes()).data.ordenes).toMatchObject([
      { id: firme, compromiso: 'firme', falta: [] },
      { id: coja, compromiso: 'condicionada', falta: ['freno'], control: dia(1) },
    ]);
    const con = (mas: object = {}) =>
      acordar({
        ...{ dia: lunes, nota: 'Va justo' },
        condiciones: [
          { orden_id: coja, responsable_id: otro.id, control: dia(1), riesgo: 'Pasa a la otra semana', ...mas },
        ],
      });
    expect((await acordar({ dia: lunes, nota: 'Va justo' })).status).toBe(400);
    expect((await con({ control: dia(3) })).status).toBe(400);
    expect((await con({ responsable_id: 999 })).status).toBe(400);
    expect((await con({ riesgo: ' ' })).status).toBe(400);
    expect(await (await con()).json()).toEqual({ ordenes: 2, firmes: 1 });
    expect((await semana()).ordenes).toMatchObject([
      { id: firme, falta: [], control: null, responsable: null },
      { id: coja, falta: ['freno'], control: dia(1), responsable: otro.nombre, riesgo: 'Pasa a la otra semana' },
    ]);
    const aviso = await s.db.prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?').bind(otro.id).first();
    expect(aviso).toEqual({ enlace: `/ordenes/${coja}` });

    expect(await avisosDeCompromisos(s.db, dia(0))).toEqual([]);
    expect(await avisosDeCompromisos(s.db, dia(1))).toMatchObject([{ para: [otro.id], enlace: `/ordenes/${coja}` }]);
    expect(await avisosDeCompromisos(s.db, dia(3))).toEqual([]);
    // Si se acuerda otra vez, vale lo último.
    await con({ responsable_id: tec.id });
    expect(await avisosDeCompromisos(s.db, dia(1))).toMatchObject([{ para: [tec.id] }]);
    await s.db.prepare("UPDATE ordenes SET estado = 'en_curso' WHERE id = ?").bind(coja).run();
    expect(await avisosDeCompromisos(s.db, dia(1))).toEqual([]);
  });

  it('lo que no es seguro o no puede hacer esa persona no se acuerda ni se empieza, aunque corra prisa', async () => {
    const { s, tec, torno, puesta, acordar, enPlan } = await taller();
    const id = await puesta(1);
    await s.db.prepare("UPDATE ordenes SET prioridad = 1, tipo = 'correctiva' WHERE id = ?").bind(id).run();
    const { results } = await s.db
      .prepare(
        "INSERT INTO orden_frenos (orden_id, que, detalle) VALUES (?, 'seguridad', 'Falta la barandilla') RETURNING id",
      )
      .bind(id)
      .run<{ id: number }>();
    const nota = { dia: lunes, nota: 'Corre prisa' };
    const r = await acordar(nota);
    expect(r.status).toBe(409);
    expect(await r.text()).toContain(`la orden ${id}`);
    const empezar = await s.request('POST', `/api/ordenes/${id}/acciones`, { as: tec, body: { accion: 'iniciar' } });
    expect(empezar.status).toBe(409);
    expect(await empezar.text()).toContain('Falta la barandilla');
    await s.request('POST', `/api/ordenes/${id}/frenos/${results[0]!.id}/resolver`, { as: tec });

    // Lo que tiene hoy le caduca antes del día en que toca.
    await s.db.prepare("INSERT INTO tipos_habilitacion (codigo, nombre) VALUES ('ALT-X', 'Altura')").run();
    await s.db.prepare("INSERT INTO activo_habilitaciones (activo_id, tipo) VALUES (?, 'ALT-X')").bind(torno).run();
    await s.db
      .prepare("INSERT INTO usuario_habilitaciones (usuario_id, tipo, estado, caduca) VALUES (?, 'ALT-X', 'valida', ?)")
      .bind(tec.id, dia(0))
      .run();
    expect(await enPlan(id)).toMatchObject({ falta: ['habilitacion'], le_falta: ['Altura'] });
    expect((await acordar(nota)).status).toBe(409);
    await s.db.prepare('UPDATE usuario_habilitaciones SET caduca = ? WHERE usuario_id = ?').bind(dia(1), tec.id).run();
    expect((await acordar(nota)).status).toBe(201);
  });

  it('si una jornada no da, se acuerda diciendo por qué', async () => {
    const { puesta, acordar } = await taller();
    for (let n = 0; n < 4; n++) await puesta(3);
    expect((await acordar({ dia: lunes })).status).toBe(400);
    expect((await acordar({ dia: lunes, nota: 'Viene gente de la otra nave' })).status).toBe(201);
  });
});

describe('lo que frena una orden', () => {
  it('lo dice quien trabaja en ella y lo resuelve quien lo mueve', async () => {
    const { s, jefe, tec, otro, puesta, fechas, enPlan } = await taller();
    const id = await puesta(1);
    expect((await enPlan(id)).falta).toEqual([]);
    const pedir = (ruta: string, as: typeof jefe, body: object = {}) =>
      s.request('POST', `/api/ordenes/${id}/frenos${ruta}`, { as, body });
    const freno = { que: 'material', detalle: 'No hay correa', responsable_id: otro.id, previsto: dia(0) };
    expect((await pedir('', otro, freno)).status).toBe(403);
    expect((await pedir('', tec, { ...freno, que: 'nada' })).status).toBe(400);
    expect((await pedir('', tec, { ...freno, responsable_id: 999 })).status).toBe(400);
    expect((await pedir('', tec, freno)).status).toBe(201);
    expect((await enPlan(id)).falta).toEqual(['freno']);
    const [f] = (await fechas(id)).frenos;
    expect(f).toMatchObject({ detalle: 'No hay correa', responsable: otro.nombre, resuelto: null });
    const aviso = await s.db.prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?').bind(otro.id).first();
    expect(aviso).toEqual({ enlace: `/ordenes/${id}` });
    expect((await pedir('/999/resolver', jefe)).status).toBe(404);
    expect((await pedir(`/${f!.id}/resolver`, otro)).status).toBe(200);
    expect((await pedir(`/${f!.id}/resolver`, jefe)).status).toBe(409);
    expect((await enPlan(id)).falta).toEqual([]);
  });

  it('avisa si lo reservado no está en el almacén', async () => {
    const { s, puesta, enPlan } = await taller();
    const id = await puesta(1);
    const r = await s.db
      .prepare("INSERT INTO repuestos (codigo, descripcion) VALUES ('COR-1', 'Correa') RETURNING id")
      .first<{ id: number }>();
    await s.db
      .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, ?, 2)')
      .bind(id, r!.id)
      .run();
    expect((await enPlan(id)).falta).toEqual(['material']);
    const al = await s.db.prepare('SELECT id FROM almacenes LIMIT 1').first<{ id: number }>();
    await s.db
      .prepare('INSERT INTO existencias (repuesto_id, almacen_id, cantidad) VALUES (?, ?, 2)')
      .bind(r!.id, al!.id)
      .run();
    expect((await enPlan(id)).falta).toEqual([]);
  });

  it('dice qué día llega lo que falta, y calla si con lo pedido no basta', async () => {
    const { s, puesta, enPlan } = await taller();
    const id = await puesta(1);
    const r = await s.db
      .prepare("INSERT INTO repuestos (codigo, descripcion) VALUES ('COR-1', 'Correa') RETURNING id")
      .first<number>('id');
    await s.db
      .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, ?, 3)')
      .bind(id, r)
      .run();
    const proveedor = await s.db
      .prepare("INSERT INTO proveedores (codigo, nombre) VALUES ('P', 'P') RETURNING id")
      .first<number>('id');
    const pedir = async (cantidad: number, dia: string, estado = 'pedido') => {
      const p = await s.db
        .prepare(
          'INSERT INTO pedidos (proveedor_id, organizacion_id, estado, fecha_prevista) VALUES (?, 1, ?, ?) RETURNING id',
        )
        .bind(proveedor, estado, dia)
        .first<number>('id');
      await s.db
        .prepare('INSERT INTO pedido_lineas (pedido_id, repuesto_id, cantidad) VALUES (?, ?, ?)')
        .bind(p, r, cantidad)
        .run();
    };
    await pedir(2, '2030-01-10');
    await pedir(5, '2030-01-01', 'borrador');
    expect(await enPlan(id)).toMatchObject({ falta: ['material'], material_llega: null });
    await pedir(1, '2030-01-20');
    expect((await enPlan(id)).material_llega).toBe('2030-01-20');
  });
});
