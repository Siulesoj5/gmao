import { describe, expect, it } from 'vitest';
import { cabe, esUrgente } from '../../../apps/server/src/features/costes/domain/disponible.ts';
import { createTestServer } from '../support/server.ts';

const ANIO = new Date().getUTCFullYear();

async function taller(parar: boolean) {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const prensa = await s.maquina({ codigo: 'PRE-01' });
  const proveedor = (
    await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'NOR', nombre: 'Norte', homologado: true },
    })
  ).data.id;
  if (parar)
    await s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'parar_sin_presupuesto', '1')",
      )
      .run();
  const presupuesto = (importe: number, activo_id: number | null = null) =>
    s.api('PUT', '/api/costes/presupuestos', { as: jefe, body: { anio: ANIO, activo_id, importe, notas: '' } });
  const encargar = async (importe: number, activo_id = torno, prioridad: 1 | 3 = 3) => {
    const { id } = (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id, titulo: 'Rectificar', tipo: 'correctiva', prioridad },
      })
    ).data;
    await s.api('PUT', '/api/ordenes/{id}/externalizacion', {
      ...{ as: jefe, params: { id } },
      body: {
        ...{ ejecucion: 'externa', proveedor_id: proveedor },
        ...{ motivo_externalizacion: 'ESPECIALISTA', presupuesto_externo: importe },
      },
    });
    return id;
  };
  const queda = async (id: number, as = admin) =>
    (await s.api('GET', '/api/ordenes/{id}/presupuesto', { as, params: { id } })).data;
  const aprobar = (id: number, motivo?: string, as = admin) =>
    s.request('POST', `/api/ordenes/${id}/aprobar-gasto`, {
      as,
      ...(motivo === undefined ? {} : { body: { motivo } }),
    });
  const costes = async () => (await s.api('GET', '/api/costes', { as: jefe, query: { anio: ANIO } })).data;
  const excesos = async () => (await s.api('GET', '/api/costes/excesos', { as: jefe, query: { anio: ANIO } })).data;
  return { s, admin, jefe, tec, torno, prensa, presupuesto, encargar, queda, aprobar, costes, excesos };
}

describe('encargos que no caben en el presupuesto', () => {
  // A mano: 1000 de presupuesto. Se aprueban 700 y quedan 300: a uno de 400 le faltan 100.
  it('avisa de cuánto falta, deja aprobarlo y lo apunta hasta que se arregla', async () => {
    const t = await taller(false);
    const a = await t.encargar(700);
    expect(await t.queda(a)).toMatchObject({ falta: 0, ambitos: [] });
    await t.presupuesto(1000);
    expect((await t.queda(a)).ambitos).toMatchObject([{ maquina: null, libre: 1000, falta: 0 }]);
    const b = await t.encargar(400);
    expect((await t.costes()).comprometido).toMatchObject({ trabajos: 0, por_aprobar: 1100 });
    expect((await t.aprobar(a)).status).toBe(200);
    expect(await t.costes()).toMatchObject({ comprometido: { trabajos: 700, por_aprobar: 400 }, disponible: 300 });
    expect(await t.queda(b)).toMatchObject({ falta: 100, para: false, ambitos: [{ comprometido: 700, libre: 300 }] });
    // El suyo, ya aprobado, no cuenta dos veces.
    expect((await t.queda(a)).falta).toBe(0);
    expect((await t.aprobar(b)).status).toBe(200);
    const [x] = await t.excesos();
    expect(x).toMatchObject({ orden_id: b, importe: 400, falta: 100, urgente: false, resuelto: null });
    const resolver = (as = t.jefe) =>
      t.s.api('POST', '/api/costes/excesos/{id}/resolver', {
        ...{ as, params: { id: x!.id }, body: { solucion: 'Se amplió el presupuesto' } },
      });
    expect((await resolver(t.tec)).status).toBe(403);
    expect((await resolver()).status).toBe(200);
    expect((await resolver()).status).toBe(409);
    expect((await t.s.request('GET', `/api/ordenes/${b}/presupuesto`, { as: t.tec })).status).toBe(403);
  });

  it('si se ha puesto así, no deja pasarse sin explicarlo ni sin llevar el presupuesto', async () => {
    const t = await taller(true);
    await t.presupuesto(5000);
    await t.presupuesto(100, t.prensa);
    const a = await t.encargar(300, t.prensa);
    expect(await t.queda(a)).toMatchObject({ falta: 200, para: true });
    expect((await t.aprobar(a)).status).toBe(400);
    // Quien aprueba compras pero no lleva el presupuesto no se lo puede saltar, salvo que sea urgente.
    const compras = await t.s.persona({ rol: 'consulta' });
    await t.s.api('PUT', '/api/usuarios/{id}/permisos', {
      ...{ as: t.admin, params: { id: compras.id } },
      body: { permisos: [{ permiso: 'compras.aprobar', concedido: true }] },
    });
    expect((await t.aprobar(a, 'Sin él no se entrega', compras)).status).toBe(403);
    const urgente = await t.encargar(300, t.prensa, 1);
    expect((await t.aprobar(urgente, 'Está parada', compras)).status).toBe(200);
    expect((await t.aprobar(a, 'Sin él no se entrega')).status).toBe(200);
    expect(await t.excesos()).toMatchObject([
      { falta: 500, urgente: false, motivo: 'Sin él no se entrega' },
      { falta: 200, urgente: true, motivo: 'Está parada' },
    ]);
    // En otra máquina sí cabe.
    expect((await t.aprobar(await t.encargar(300))).status).toBe(200);
  });

  it('uno pequeño, que no pide aprobación, tampoco empieza si ya no queda presupuesto', async () => {
    const t = await taller(true);
    await t.s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'umbral_aprobacion_gasto', '500')",
      )
      .run();
    await t.presupuesto(100);
    const id = await t.encargar(300);
    const mover = (accion: string) =>
      t.s.request('POST', `/api/ordenes/${id}/acciones`, {
        as: t.jefe,
        body: { accion, ...(accion === 'asignar' ? { asignado_id: t.tec.id } : {}) },
      });
    await mover('aprobar');
    await mover('asignar');
    const r = await mover('iniciar');
    expect(r.status).toBe(409);
    expect(await r.text()).toContain('No queda presupuesto');
    await t.aprobar(id, 'Hace falta');
    expect((await mover('iniciar')).status).toBe(200);
  });
});

it('mira todos los ámbitos con presupuesto y se queda con lo que más falta', () => {
  expect(
    cabe(
      [
        { maquina: null, presupuesto: 1000, gastado: 400, comprometido: 300 },
        { maquina: 'A', presupuesto: 200, gastado: 50, comprometido: 0 },
      ],
      350,
    ),
  ).toMatchObject({
    falta: 200,
    ambitos: [
      { libre: 300, falta: 50 },
      { libre: 150, falta: 200 },
    ],
  });
  expect(cabe([{ maquina: null, presupuesto: 0, gastado: 9, comprometido: 0 }], 5)).toEqual({ ambitos: [], falta: 0 });
  expect([
    esUrgente({ prioridad: 1, riesgo: 0 }),
    esUrgente({ prioridad: 3, riesgo: 1 }),
    esUrgente({ prioridad: 2, riesgo: 0 }),
  ]).toEqual([true, true, false]);
});
