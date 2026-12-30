import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const eje = { nombre: 'Diámetro', tipo: 'numero' as const, unidad: 'mm', nominal: 40, min: 39.984, max: 40 };
  const crear = async (b: object = {}, as = jefe) =>
    (
      await s.api('POST', '/api/controles/planes', {
        as,
        body: {
          ...{ nombre: 'Eje rectificado', para: 'trabajo', activo_id: torno, obligatorio: true, ...b },
          caracteristicas: [eje, { nombre: 'Sin golpes', tipo: 'si_no' }],
          ...b,
        } as never,
      })
    ).data.id;
  const plan = (id: number, accion: string, as = jefe) =>
    s.api('POST', '/api/controles/planes/{id}/estado', { as, params: { id }, body: { accion } as never });
  const vigente = async (b: object = {}) => {
    const id = await crear(b);
    await plan(id, 'aprobar');
    return id;
  };
  const orden = async (tipo = 'mejora') => {
    const id = (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo: 'Rectificar', tipo, asignado_id: tec.id } as never,
      })
    ).data.id;
    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params: { id }, body: { accion: 'iniciar' } });
    return id;
  };
  const terminarOrden = (id: number) =>
    s.api('POST', '/api/ordenes/{id}/acciones', {
      ...{ as: tec, params: { id } },
      body: { accion: 'terminar', trabajo_realizado: 'Hecho', horas_trabajo: 1 },
    });
  const empezar = (b: object, as = tec) => s.api('POST', '/api/controles', { as, body: b as never });
  const ver = async (id: number, as = tec) => (await s.api('GET', '/api/controles/{id}', { as, params: { id } })).data;
  const medir = (id: number, medidas: object[], motivo = '', as = tec) =>
    s.api('POST', '/api/controles/{id}/medidas', { as, params: { id }, body: { medidas, motivo } as never });
  const terminar = (id: number, as = tec) => s.api('POST', '/api/controles/{id}/terminar', { as, params: { id } });
  const decidir = (id: number, b: object, as = jefe) =>
    s.api('POST', '/api/controles/{id}/decidir', { as, params: { id }, body: b as never });
  /** Una pieza con esa medida y sin golpes. */
  const pieza = (p: number, valor: number) => [
    { pieza: p, clave: 'c1', valor },
    { pieza: p, clave: 'c2', valor: 1 },
  ];
  return {
    s,
    admin,
    jefe,
    tec,
    torno,
    eje,
    crear,
    plan,
    vigente,
    orden,
    terminarOrden,
    empezar,
    ver,
    medir,
    terminar,
    decidir,
    pieza,
  };
}

describe('controles de calidad', () => {
  it('sin el control obligatorio la orden no se termina; bien medido, sí', async () => {
    const t = await taller();
    const plan_id = await t.crear();
    const libre = await t.orden();
    // Mientras nadie apruebe el plan, no obliga a nada.
    expect((await t.terminarOrden(libre)).status).toBe(200);
    await t.plan(plan_id, 'aprobar');
    const orden_id = await t.orden();
    expect((await t.terminarOrden(orden_id)).status).toBe(409);
    const id = (await t.empezar({ plan_id, orden_id })).data.id;
    expect((await t.empezar({ plan_id, orden_id })).status).toBe(409);
    expect((await t.terminar(id)).status).toBe(409);
    expect((await t.medir(id, [{ pieza: 1, clave: 'c1' }])).status).toBe(400);
    expect((await t.medir(id, [{ pieza: 2, clave: 'c1', valor: 40 }])).status).toBe(400);
    await t.medir(id, t.pieza(1, 40.01));
    expect((await t.ver(id)).resumen).toEqual({
      resultado: 'no_conforme',
      faltan: 0,
      malas: 1,
      dudosas: 0,
      sigue: false,
    });

    // Corregir pide el motivo y no borra lo de antes.
    const bien = [{ pieza: 1, clave: 'c1', valor: 39.99 }];
    expect((await t.medir(id, bien)).status).toBe(400);
    expect((await t.medir(id, bien, 'Leí mal el nonio')).status).toBe(200);
    const x = await t.ver(id);
    expect(x.medidas.find((m) => m.clave === 'c1')).toMatchObject({ valor: 39.99, motivo: 'Leí mal el nonio' });
    expect(x.corregidas).toMatchObject([{ valor: 40.01, resultado: 'no_conforme' }]);

    expect((await t.terminar(id)).status).toBe(200);
    expect(await t.ver(id)).toMatchObject({ estado: 'decidido', decision: 'aceptado', aceptada: 1 });
    expect((await t.medir(id, bien, 'x')).status).toBe(409);
    expect((await t.terminarOrden(orden_id)).status).toBe(200);
  });

  it('si sale mal lo decide quien planifica: abre la no conformidad y solo él deja repetirlo', async () => {
    const t = await taller();
    const plan_id = await t.vigente();
    const orden_id = await t.orden();
    const id = (await t.empezar({ plan_id, orden_id })).data.id;
    await t.medir(id, t.pieza(1, 41));
    await t.terminar(id);
    expect(await t.ver(id)).toMatchObject({ estado: 'por_decidir', resultado: 'no_conforme' });
    expect((await t.terminarOrden(orden_id)).status).toBe(409);
    expect((await t.decidir(id, { decision: 'rechazado', motivo: 'x' }, t.tec)).status).toBe(403);
    expect((await t.decidir(id, { decision: 'aceptado' })).status).toBe(400);
    expect((await t.decidir(id, { decision: 'rechazado' })).status).toBe(400);
    const no = { decision: 'rechazado', motivo: 'Pasa 1 mm', abrir_no_conformidad: true };
    expect((await t.decidir(id, no)).status).toBe(200);
    const nc = (await t.ver(id)).no_conformidad_id!;
    const ficha = (await t.s.api('GET', '/api/no-conformidades/{id}', { as: t.jefe, params: { id: nc } })).data;
    expect(ficha).toMatchObject({ origen: 'trabajo', orden_id, activo_id: t.torno, descripcion: 'Pasa 1 mm' });
    expect((await t.terminarOrden(orden_id)).status).toBe(409);

    expect((await t.empezar({ plan_id, orden_id, motivo: 'Vuelto a rectificar' })).status).toBe(403);
    expect((await t.empezar({ plan_id, orden_id }, t.jefe)).status).toBe(400);
    const otro = (await t.empezar({ plan_id, orden_id, motivo: 'Vuelto a rectificar' }, t.jefe)).data.id;
    expect(await t.ver(otro)).toMatchObject({ repite_id: id, repite_motivo: 'Vuelto a rectificar' });
    await t.medir(otro, t.pieza(1, 41));
    await t.terminar(otro);
    expect((await t.decidir(otro, { decision: 'concesion', motivo: 'Solo para esta máquina' })).status).toBe(200);
    expect((await t.terminarOrden(orden_id)).status).toBe(200);
  });

  it('con visto bueno lo da otra persona, y cambiar el plan no toca lo empezado', async () => {
    const t = await taller();
    const plan_id = await t.vigente({ visto_bueno: true });
    const orden_id = await t.orden();
    const id = (await t.empezar({ plan_id, orden_id }, t.jefe)).data.id;
    await t.s.api('PUT', '/api/controles/planes/{id}', {
      ...{ as: t.jefe, params: { id: plan_id } },
      body: { caracteristicas: [{ nombre: 'Rugosidad', tipo: 'numero', max: 0.8 }] },
    });
    const planes = async () => (await t.s.api('GET', '/api/controles/planes', { as: t.jefe })).data[0]!.versiones;
    expect((await planes()).map((v) => [v.numero, v.estado])).toEqual([
      [1, 'vigente'],
      [2, 'borrador'],
    ]);
    await t.plan(plan_id, 'aprobar');
    expect((await planes()).map((v) => [v.numero, v.estado])).toEqual([[2, 'vigente']]);
    expect((await t.ver(id)).caracteristicas).toHaveLength(2);
    await t.medir(id, t.pieza(1, 39.99), '', t.jefe);
    await t.terminar(id, t.jefe);
    expect(await t.ver(id)).toMatchObject({ estado: 'por_decidir', resultado: 'conforme' });
    expect((await t.decidir(id, { decision: 'aceptado' })).status).toBe(403);
    expect((await t.decidir(id, { decision: 'aceptado' }, t.admin)).status).toBe(200);
  });

  it('si los planes los aprueba otra persona, los de control también', async () => {
    const t = await taller();
    await t.s.db
      .prepare(`INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'aprobar_planes', '1')`)
      .run();
    const id = await t.crear();
    expect((await t.plan(id, 'aprobar')).status).toBe(403);
    expect((await t.plan(id, 'aprobar', t.admin)).status).toBe(200);
  });

  it('de lo que llega solo entra lo que el control da por bueno', async () => {
    const t = await taller();
    const { s, admin } = t;
    const art = (
      await s.api('POST', '/api/almacen/repuestos', {
        as: admin,
        body: { codigo: 'P-1', descripcion: 'Pasador', revisar_al_recibir: true } as never,
      })
    ).data.id;
    const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<number>('id'))!;
    const prov = (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'ACE', nombre: 'Aceros' } }))
      .data.id;
    const pedido = (
      await s.api('POST', '/api/almacen/pedidos', {
        as: admin,
        body: { proveedor_id: prov, lineas: [{ repuesto_id: art, cantidad: 100, precio: 1 }] },
      })
    ).data.id;
    const params = { id: pedido };
    await s.api('POST', '/api/almacen/pedidos/{id}/acciones', { as: admin, params, body: { accion: 'enviar' } });
    const linea = (await s.api('GET', '/api/almacen/pedidos/{id}', { as: admin, params })).data.lineas[0]!.id;
    await s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
      ...{ as: admin, params },
      body: { almacen_id: gen, lineas: [{ linea_id: linea, cantidad: 100 }] },
    });
    const revision_id = (await s.api('GET', '/api/almacen/revisiones', { as: admin })).data[0]!.id;
    const aceptar = (aceptada: number) =>
      s.api('POST', '/api/almacen/revisiones/{id}/decision', {
        ...{ as: admin, params: { id: revision_id } },
        body: { aceptada, comentario: 'Los demás, torcidos', destino: 'devolver' },
      });
    const plan_id = await t.vigente({
      ...{ nombre: 'Pasadores', para: 'recepcion', activo_id: null, repuesto_id: art, caracteristicas: [t.eje] },
      muestreo: {
        modo: 'tabla',
        filas: [
          { hasta: 90, n: 13, ac: 1 },
          { hasta: 150, n: 20, ac: 1 },
        ],
      },
    });
    expect((await aceptar(100)).status).toBe(409);
    const id = (await t.empezar({ plan_id, revision_id })).data.id;
    const x = await t.ver(id);
    expect(x).toMatchObject({ cantidad: 100, admite: 1 });
    expect(x.piezas).toHaveLength(20);
    // Dos malas de veinte, y solo se admite una.
    await t.medir(
      id,
      x.piezas.map((pieza, i) => ({ pieza, clave: 'c1', valor: i < 2 ? 41 : 39.99 })),
    );
    await t.terminar(id);
    expect((await t.decidir(id, { decision: 'parcial', aceptada: 100, motivo: 'x' })).status).toBe(400);
    expect((await t.decidir(id, { decision: 'parcial', aceptada: 80, motivo: 'Miradas todas' })).status).toBe(200);
    expect((await aceptar(90)).status).toBe(409);
    expect((await aceptar(80)).status).toBe(200);
  });

  it('si la primera tanda sale dudosa se miran más, contando todas juntas', async () => {
    const t = await taller();
    const plan = (mas: object[], b: object = {}) => ({
      ...{ caracteristicas: [t.eje], obligatorio: false },
      muestreo: { modo: 'fija', filas: [{ hasta: null, n: 5, ac: 0, re: 2, mas }], ...b },
    });
    const norma = { nombre: 'ISO 2859-1:1999', nivel: 'II', severidad: 'normal', aql: 4 };
    expect(await t.crear(plan([{ n: 5, ac: 0, re: 2 }]))).toBeUndefined();
    const plan_id = await t.vigente(plan([{ n: 6, ac: 1, re: 2 }], { norma }));
    const planes = (await t.s.api('GET', '/api/controles/planes', { as: t.jefe })).data;
    expect(planes.find((p) => p.id === plan_id)!.versiones[0]!.muestreo).toMatchObject({ norma, cuenta: 'piezas' });
    const otra = (id: number) =>
      t.s.api('POST', '/api/controles/{id}/otra-tanda', { as: t.tec, params: { id } }).then((r) => r.status);
    const probar = async (malas: number, malasDespues: number) => {
      const id = (await t.empezar({ plan_id, orden_id: await t.orden(), cantidad: 60 })).data.id;
      const x = await t.ver(id);
      expect(x).toMatchObject({
        etapa: 0,
        admite: 0,
        etapas: [
          { n: 5, re: 2 },
          { n: 6, ac: 1 },
        ],
      });
      expect(await otra(id)).toBe(409);
      const mide = (ps: number[], n: number) =>
        t.medir(
          id,
          ps.map((pieza, i) => ({ pieza, clave: 'c1', valor: i < n ? 41 : 39.99 })),
        );
      await mide(x.piezas, malas);
      if (malas !== 1) return t.ver(id);
      expect((await t.terminar(id)).status).toBe(409);
      expect(await otra(id)).toBe(200);
      expect(await otra(id)).toBe(409);
      const y = await t.ver(id);
      expect(y).toMatchObject({ etapa: 1, admite: 1, resumen: { faltan: 6, sigue: false } });
      expect(new Set(y.piezas).size).toBe(11);
      expect(y.piezas.slice(0, 5)).toEqual(x.piezas);
      await mide(y.piezas.slice(5), malasDespues);
      expect((await t.terminar(id)).status).toBe(200);
      return t.ver(id);
    };
    expect((await probar(0, 0)).resumen).toMatchObject({ resultado: 'conforme', sigue: false });
    expect((await probar(2, 0)).resumen).toMatchObject({ resultado: 'no_conforme', sigue: false });
    expect(await probar(1, 0)).toMatchObject({ resultado: 'conforme', estado: 'decidido' });
    expect(await probar(1, 1)).toMatchObject({ resultado: 'no_conforme', estado: 'por_decidir' });
  });

  it('con un aparato sin calibrar no vale la medida', async () => {
    const t = await taller();
    const aparato = (
      await t.s.api('POST', '/api/instrumentos', {
        as: t.jefe,
        body: {
          ...{ codigo: 'VIB-01', nombre: 'Vibrómetro', magnitud: 'VIBV', error_maximo: 0.2 },
          ...{ cada_meses: 12, cada_motivo: 'Fabricante' },
        } as never,
      })
    ).data.id;
    const plan_id = await t.vigente({
      caracteristicas: [{ nombre: 'Vibración', tipo: 'numero', max: 4.5, magnitud: 'VIBV', exige_aparato: true }],
    });
    const id = (await t.empezar({ plan_id, orden_id: await t.orden() })).data.id;
    const m = { pieza: 1, clave: 'c1', valor: 2 };
    expect((await t.medir(id, [m])).status).toBe(400);
    expect((await t.medir(id, [{ ...m, instrumento_id: aparato }])).status).toBe(400);
    // Decir que no se ha podido medir sí vale, y no da el control por bueno.
    expect((await t.medir(id, [{ ...m, valor: null, texto: 'El aparato está fuera' }])).status).toBe(200);
    expect((await t.ver(id)).resumen.resultado).toBe('indeterminado');
  });

  it('aprobar un plan queda apuntado en el registro de actividad', async () => {
    const t = await taller();
    const id = await t.vigente();
    const apunte = await t.s.db
      .prepare("SELECT objeto, usuario_id FROM auditoria WHERE accion = 'controles.plan'")
      .all();
    expect(apunte.results).toEqual([{ objeto: `control_plan:${id}`, usuario_id: t.jefe.id }]);
  });

  it('quien consulta no mide, y lo de otra organización no se ve', async () => {
    const t = await taller();
    const plan_id = await t.vigente();
    const id = (await t.empezar({ plan_id, orden_id: await t.orden() })).data.id;
    const lector = await t.s.persona({ rol: 'consulta' });
    expect((await t.ver(id, lector)).puede_medir).toBe(false);
    expect((await t.medir(id, t.pieza(1, 40), '', lector)).status).toBe(403);
    await t.s.db.prepare("INSERT INTO organizaciones (id, codigo, nombre) VALUES (9, 'OTRA', 'Otra')").run();
    await t.s.db.prepare('UPDATE controles SET organizacion_id = 9').run();
    await t.s.db.prepare('UPDATE control_planes SET organizacion_id = 9').run();
    expect((await t.s.request('GET', `/api/controles/${id}`, { as: t.jefe })).status).toBe(404);
    expect((await t.s.api('GET', '/api/controles/planes', { as: t.jefe })).data).toEqual([]);
  });
});
