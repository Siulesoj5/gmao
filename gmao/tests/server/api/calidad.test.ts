import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const otro = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const nueva = {
    ...{ titulo: 'Eje fuera de medida', origen: 'trabajo' as const, detectada: HOY },
    ...{ descripcion: 'El eje rectificado mide 0,05 mm de más', requisito: 'Plano 12: 40 h6' },
  };
  const apuntar = async (b: object = {}, as = jefe) =>
    (await s.api('POST', '/api/no-conformidades', { as, body: { ...nueva, activo_id: torno, ...b } })).data.id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/no-conformidades/{id}', { as, params: { id } })).data;
  const tratar = (id: number, b: object = {}, as = jefe) =>
    s.api('PUT', '/api/no-conformidades/{id}', {
      ...{ as, params: { id } },
      body: {
        ...{ titulo: nueva.titulo, descripcion: nueva.descripcion, requisito: nueva.requisito },
        ...{ gravedad: 'mayor', contencion: 'Apartado', disposicion: 'retrabajo', necesita_accion: true, ...b },
      } as never,
    });
  const pasar = (id: number, body: object, as = jefe) =>
    s.api('POST', '/api/no-conformidades/{id}/estado', { as, params: { id }, body: body as never });
  const encargar = (id: number, b: object = {}) =>
    s.api('POST', '/api/acciones', {
      as: jefe,
      body: {
        ...{ no_conformidad_id: id, titulo: 'Calibrar el micrómetro', criterio: 'Diez ejes seguidos en medida' },
        ...{ responsable_id: tec.id, fecha_limite: sumarDias(HOY, 10), ...b },
      },
    });
  const accion = (id: number, body: object, as = jefe) =>
    s.api('PUT', '/api/acciones/{id}', { as, params: { id }, body: body as never });
  return { s, jefe, otro, tec, torno, nueva, apuntar, ver, tratar, pasar, encargar, accion };
}

describe('no conformidades', () => {
  it('quien solo consulta las ve, pero no las apunta; un técnico sí', async () => {
    const t = await taller();
    const lector = await t.s.persona({ rol: 'consulta' });
    const r = await t.s.request('POST', '/api/no-conformidades', {
      as: lector,
      body: { ...t.nueva, activo_id: t.torno },
    });
    expect(r.status).toBe(403);
    expect(await t.s.db.prepare('SELECT COUNT(*) AS n FROM no_conformidades').first<number>('n')).toBe(0);
    expect(await t.apuntar({}, t.tec)).toBeGreaterThan(0);
  });

  it('no se cierra hasta que otra persona comprueba que la acción ha funcionado', async () => {
    const t = await taller();
    const id = await t.apuntar();
    expect((await t.ver(id)).falta).toHaveLength(3);
    expect((await t.pasar(id, { estado: 'cerrada' })).status).toBe(409);
    expect((await t.tratar(id)).status).toBe(200);
    expect((await t.encargar(id, { criterio: '' })).status).toBe(400);
    const a = (await t.encargar(id, { responsable_id: t.otro.id })).data.id;
    expect((await t.accion(a, { estado: 'hecha' }, t.otro)).status).toBe(200);
    expect((await t.accion(a, { eficacia: 'eficaz' }, t.otro)).status).toBe(403);
    const suelta = (await t.encargar(id, { responsable_id: null })).data.id;
    await t.accion(suelta, { estado: 'hecha' });
    expect((await t.accion(suelta, { eficacia: 'eficaz' })).status).toBe(403);
    expect((await t.accion(suelta, { eficacia: 'eficaz' }, t.otro)).status).toBe(200);
    expect((await t.pasar(id, { estado: 'cerrada' })).status).toBe(409);
    expect((await t.accion(a, { eficacia: 'eficaz' })).status).toBe(200);
    expect((await t.ver(id)).falta).toEqual([]);
    expect((await t.pasar(id, { estado: 'cerrada' })).status).toBe(200);
    expect((await t.tratar(id)).status).toBe(409);
    expect((await t.encargar(id)).status).toBe(400);
    expect((await t.pasar(id, { estado: 'abierta', texto: '' })).status).toBe(400);
    expect((await t.pasar(id, { estado: 'abierta', texto: 'Ha vuelto a pasar' })).status).toBe(200);
    expect((await t.ver(id)).cambios.map((x) => x.que)).toEqual(['reabierta', 'cerrada', 'cambiada', 'creada']);
  });

  it('una acción no se valora antes de hacerla ni se toca con la no conformidad cerrada', async () => {
    const t = await taller();
    const id = await t.apuntar();
    await t.tratar(id);
    const a = (await t.encargar(id)).data.id;
    expect((await t.accion(a, { eficacia: 'eficaz' })).status).not.toBe(200);
    await t.accion(a, { estado: 'hecha' });
    expect((await t.accion(a, { responsable_id: t.otro.id })).status).toBe(409);
    await t.accion(a, { eficacia: 'eficaz' });
    await t.pasar(id, { estado: 'cerrada' });
    expect((await t.accion(a, { eficacia: 'no_eficaz' })).status).toBe(409);
  });

  it('alargar el plazo de una acción pide el motivo y guarda la primera fecha', async () => {
    const t = await taller();
    const id = await t.apuntar();
    const a = (await t.encargar(id)).data.id;
    expect((await t.accion(a, { fecha_limite: sumarDias(HOY, 20) })).status).toBe(400);
    for (const d of [20, 30])
      expect((await t.accion(a, { fecha_limite: sumarDias(HOY, d), prorroga_motivo: `Motivo ${d}` })).status).toBe(200);
    expect((await t.ver(id)).acciones[0]).toMatchObject({
      ...{ fecha_original: sumarDias(HOY, 10), fecha_limite: sumarDias(HOY, 30), prorroga_motivo: 'Motivo 30' },
    });
  });

  it('decir que no hace falta quitar la causa, o aceptarlo así, pide explicarlo', async () => {
    const t = await taller();
    const id = await t.apuntar();
    expect((await t.tratar(id, { necesita_accion: false })).status).toBe(400);
    expect((await t.tratar(id, { disposicion: 'concesion' })).status).toBe(400);
    const motivos = { necesita_motivo: 'Caso aislado', disposicion_detalle: 'Solo este eje, montado con ajuste' };
    expect((await t.tratar(id, { necesita_accion: false, disposicion: 'concesion', ...motivos })).status).toBe(200);
    // Por defecto lo puede autorizar quien lo propone: en un taller pequeño no hay nadie más.
    expect((await t.s.request('POST', `/api/no-conformidades/${id}/autorizacion`, { as: t.jefe })).status).toBe(200);
    expect((await t.pasar(id, { estado: 'cerrada' })).status).toBe(200);
  });

  it('una repetida pasa sus acciones a la que sigue', async () => {
    const t = await taller();
    const [buena, copia] = [await t.apuntar(), await t.apuntar()];
    await t.encargar(copia);
    expect((await t.pasar(copia, { estado: 'duplicada', duplicada_de: copia })).status).toBe(400);
    expect((await t.pasar(copia, { estado: 'duplicada', duplicada_de: buena })).status).toBe(200);
    expect((await t.ver(buena)).acciones).toHaveLength(1);
    expect((await t.ver(copia)).duplicada_de).toBe(buena);
  });

  it('desde una orden queda unida a su máquina, y el técnico no decide', async () => {
    const t = await taller();
    const orden = (
      await t.s.api('POST', '/api/ordenes', {
        as: t.jefe,
        body: { activo_id: t.torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: t.tec.id },
      })
    ).data.id;
    const id = await t.apuntar({ orden_id: orden, activo_id: null });
    expect(await t.ver(id)).toMatchObject({ activo_id: t.torno, orden_id: orden, estado: 'abierta' });
    expect((await t.tratar(id, {}, t.tec)).status).toBe(403);
    const manana = await t.s.api('POST', '/api/no-conformidades', {
      ...{ as: t.jefe, body: { ...t.nueva, detectada: sumarDias(HOY, 1) } },
    });
    expect(manana.status).toBe(400);
  });

  it('avisa a quien la lleva cuando pasa la fecha', async () => {
    const t = await taller();
    const id = await t.apuntar();
    await t.tratar(id, { responsable_id: t.otro.id, fecha_objetivo: sumarDias(HOY, -1) });
    await revisarAvisos(t.s.env.DB, HOY);
    const { data } = await t.s.api('GET', '/api/notificaciones', { as: t.otro });
    expect(data.lista.filter((n) => n.enlace === `/no-conformidades/${id}`).map((n) => n.texto)).toContainEqual(
      expect.stringContaining('tenía que estar cerrada'),
    );
  });

  it('hay que mirar todo lo que pueda estar igual antes de cerrarla', async () => {
    const t = await taller();
    const [igual, baja, otra] = [
      await t.s.maquina({ codigo: 'TOR-02' }),
      await t.s.maquina({ codigo: 'TOR-03' }),
      await t.s.maquina({ codigo: 'FRE-01' }),
    ];
    await t.s.db
      .prepare(`UPDATE activos SET fabricante = 'Pinacho', modelo = 'SP200' WHERE id IN (?, ?, ?)`)
      .bind(t.torno, igual, baja)
      .run();
    await t.s.db.prepare(`UPDATE activos SET estado = 'baja' WHERE id = ?`).bind(baja).run();
    const id = await t.apuntar();
    await t.tratar(id, { necesita_accion: false, necesita_motivo: 'Fue un despiste', impacto_seguridad: 'no' });
    const mas = (b: object, as = t.jefe) => t.s.request('POST', `/api/no-conformidades/${id}/alcance`, { as, body: b });
    expect((await mas({ iguales: true }, t.tec)).status).toBe(403);
    expect(await (await mas({ iguales: true })).json()).toEqual({ anadidas: 1 });
    expect((await mas({ iguales: true })).status).toBe(409);
    expect((await mas({ tipo: 'maquina', de_id: t.torno })).status).toBe(400);
    expect((await mas({ tipo: 'maquina', de_id: 9999 })).status).toBe(400);
    expect((await mas({ tipo: 'lote', texto: '' })).status).toBe(400);
    expect((await mas({ tipo: 'lote', texto: 'Lote 2407' })).status).toBe(201);
    let x = await t.ver(id);
    expect(x).toMatchObject({ impacto_seguridad: 'no', impacto_coste: null });
    expect(x.lista.map((z) => z.nombre)).toEqual([expect.stringContaining('TOR-02'), 'Lote 2407']);
    expect(x.falta).toEqual(['mirar si le pasa lo mismo a 2 cosas de la lista']);
    expect((await t.pasar(id, { estado: 'cerrada' })).status).toBe(409);
    const decir = (linea: number, body: object, as = t.tec) =>
      t.s.request('PUT', `/api/no-conformidades/${id}/alcance/${linea}`, { as, body });
    const [a, b] = x.lista.map((z) => z.id) as [number, number];
    expect((await decir(a, { resultado: 'afectado' })).status).toBe(400);
    expect((await decir(a, { resultado: 'afectado', nota: 'Mide 0,04 de más' })).status).toBe(200);
    expect((await decir(b, { resultado: 'bien' }, await t.s.persona({ rol: 'consulta' }))).status).toBe(403);
    expect((await decir(b, { resultado: 'bien' })).status).toBe(200);
    // Lo ya mirado no se borra.
    expect((await t.s.request('DELETE', `/api/no-conformidades/${id}/alcance/${a}`, { as: t.jefe })).status).toBe(409);
    x = await t.ver(id);
    expect(x.falta).toEqual([]);
    // Sale también en la ficha de la otra máquina, y no en la de una que no tiene que ver.
    const de = async (activo_id: number) =>
      (await t.s.api('GET', '/api/no-conformidades', { as: t.jefe, query: { activo_id } })).data.map((n) => n.id);
    expect(await de(igual)).toEqual([id]);
    expect(await de(otra)).toEqual([]);
    expect((await t.pasar(id, { estado: 'cerrada' })).status).toBe(200);
    expect((await decir(a, { resultado: null })).status).toBe(409);
  });

  it('aceptarlo así lo autoriza otra persona, y si cambia lo que se acepta hay que volver a autorizarlo', async () => {
    const t = await taller();
    await t.s.db
      .prepare(
        `INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'validar_otra_persona', '1')`,
      )
      .run();
    const id = await t.apuntar();
    const con = { disposicion: 'concesion', disposicion_detalle: 'Solo estas 4', necesita_accion: false };
    await t.tratar(id, { ...con, necesita_motivo: 'Pieza única' });
    expect((await t.ver(id)).falta).toEqual(['autorizar que se acepte así']);
    const autorizar = (as = t.otro) => t.s.request('POST', `/api/no-conformidades/${id}/autorizacion`, { as });
    expect((await autorizar(t.tec)).status).toBe(403);
    expect((await autorizar(t.jefe)).status).toBe(403);
    expect((await autorizar()).status).toBe(200);
    expect((await autorizar()).status).toBe(409);
    expect(await t.ver(id)).toMatchObject({ falta: [], autorizada_por: expect.any(String) });
    await t.tratar(id, { ...con, necesita_motivo: 'Pieza única', disposicion_detalle: 'Las 40' });
    expect(await t.ver(id)).toMatchObject({ falta: ['autorizar que se acepte así'], autorizada: null });
  });

  it('enseña las enlazadas y las parecidas, y junta lo de las repetidas', async () => {
    const t = await taller();
    const fresa = await t.s.maquina({ codigo: 'FRE-01' });
    const [vieja, antes, una, otra] = [
      await t.apuntar({ detectada: sumarDias(HOY, -400) }),
      await t.apuntar({ detectada: sumarDias(HOY, -30) }),
      await t.apuntar(),
      await t.apuntar({ activo_id: fresa }),
    ];
    expect((await t.ver(una)).otras).toMatchObject([{ id: antes, relacion: 'parecida' }]);
    const mas = (id: number, b: object) =>
      t.s.request('POST', `/api/no-conformidades/${id}/alcance`, { as: t.jefe, body: b });
    expect((await mas(una, { tipo: 'relacionada', de_id: una })).status).toBe(400);
    expect((await mas(una, { tipo: 'relacionada', de_id: vieja })).status).toBe(201);
    expect((await t.ver(vieja)).otras).toMatchObject([{ id: una, relacion: 'relacionada' }]);
    // Enlazar no obliga a mirar nada.
    expect((await t.ver(una)).falta.join()).not.toContain('mirar');
    await mas(otra, { tipo: 'lote', texto: 'Lote 7' });
    await mas(otra, { tipo: 'maquina', de_id: t.torno });
    expect((await t.pasar(otra, { estado: 'duplicada', duplicada_de: una })).status).toBe(200);
    const x = await t.ver(una);
    expect(x.otras.map((o) => [o.id, o.relacion])).toEqual([
      [otra, 'repetida'],
      [vieja, 'relacionada'],
      [antes, 'parecida'],
    ]);
    expect(x.lista.map((z) => [z.tipo, z.resultado])).toEqual([
      ['lote', null],
      ['maquina', 'afectado'],
    ]);
    const linea = x.otras[1]!.linea!;
    expect(
      (await t.s.request('DELETE', `/api/no-conformidades/${vieja}/alcance/${linea}`, { as: t.jefe })).status,
    ).toBe(200);
    expect((await t.ver(una)).otras).toHaveLength(2);
  });
});
