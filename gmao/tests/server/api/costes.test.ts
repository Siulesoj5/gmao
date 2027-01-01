import { describe, expect, it } from 'vitest';
import { apuntarCuotas } from '../../../apps/server/src/features/costes/infra/cargos.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const ANIO = Number(HOY.slice(0, 4));

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const otra = await s.maquina({ codigo: 'FRE-01' });
  const costes = async (anio = ANIO) => (await s.api('GET', '/api/costes', { as: jefe, query: { anio } })).data;
  const cargos = async () => (await s.api('GET', '/api/costes/cargos', { as: jefe, query: { anio: ANIO } })).data;
  const apuntar = (b: object = {}, as = jefe) =>
    s.api('POST', '/api/costes/cargos', {
      as,
      body: { fecha: HOY, clase: 'gasto', partida: 'externo', concepto: 'Grúa', importe: 80, ...b } as never,
    });
  const tarifa = (coste_hora: number) =>
    s.api('PATCH', '/api/usuarios/{id}', { as: admin, params: { id: tec.id }, body: { coste_hora } });
  const orden = async (terminar: object, titulo = 'Reparar') => {
    const { id } = (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo, tipo: 'mejora', asignado_id: tec.id },
      })
    ).data;
    const accion = (body: object) =>
      s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params: { id }, body: body as never });
    await accion({ accion: 'iniciar' });
    expect((await accion({ accion: 'terminar', trabajo_realizado: 'Hecho', ...terminar })).status).toBe(200);
    return id;
  };
  return { s, admin, jefe, tec, torno, otra, costes, cargos, apuntar, tarifa, orden };
}

describe('gastos sin orden', () => {
  it('suman en el año, en su mes y en su máquina; lo que vuelve va aparte', async () => {
    const t = await taller();
    await t.s.api('PUT', '/api/costes/presupuestos', { as: t.jefe, body: { anio: ANIO, importe: 1000 } });
    expect((await t.apuntar({ activo_id: t.torno })).status).toBe(201);
    await t.apuntar({ partida: 'materiales', importe: 20.5, concepto: 'Trapos' });
    await t.apuntar({ clase: 'recuperacion', importe: 30, concepto: 'Abono' });
    const c = await t.costes();
    // 80 + 20,50 = 100,50 gastados. Quedan 1000 − 100,50 + 30 = 929,50.
    expect(c).toMatchObject({ real: 100.5, sin_maquina: 20.5, recuperado: 30, disponible: 929.5 });
    expect(c.por_tipo.general).toMatchObject({ externo: 80, otros_materiales: 20.5, total: 100.5 });
    expect(c.por_mes[Number(HOY.slice(5, 7)) - 1]).toMatchObject({ total: 100.5 });
    expect(c.por_maquina).toEqual([expect.objectContaining({ codigo: 'TOR-01', total: 80 })]);
    const panel = await t.s.api('GET', '/api/panel', { as: t.jefe });
    expect(panel.data.coste_mes).toMatchObject({ total: 100.5, externo: 80 });
  });

  it('solo los apunta quien gestiona los costes, con fecha pasada, y se anulan diciendo por qué', async () => {
    const t = await taller();
    expect((await t.apuntar({}, t.tec)).status).toBe(403);
    expect((await t.s.api('GET', '/api/costes/cargos', { as: t.tec })).status).toBe(403);
    for (const mal of [{ importe: -1 }, { activo_id: 999 }, { fecha: `${ANIO + 1}-01-01` }])
      expect((await t.apuntar(mal)).status).toBe(400);
    const { id } = (await t.apuntar()).data;
    const anular = (motivo: string) =>
      t.s.api('POST', '/api/costes/cargos/{id}/anular', { as: t.jefe, params: { id }, body: { motivo } });
    expect((await anular('')).status).toBe(400);
    expect((await anular('Repetido')).status).toBe(200);
    expect((await anular('Repetido')).status).toBe(409);
    expect((await t.costes()).real).toBe(0);
    expect(await t.cargos()).toEqual([expect.objectContaining({ id, anulado_motivo: 'Repetido' })]);
  });
});

describe('cuotas de los contratos', () => {
  const contrato = async (t: Awaited<ReturnType<typeof taller>>, b: object = {}) => {
    const proveedor_id = (
      await t.s.api('POST', '/api/proveedores', { as: t.admin, body: { codigo: 'SAT', nombre: 'Servicio Norte' } })
    ).data.id;
    const r = await t.s.api('POST', '/api/coberturas', {
      as: t.jefe,
      body: {
        ...{ clase: 'contrato', titulo: 'Revisión', proveedor_id, mano_obra: true, desde: `${ANIO - 1}-01-01` },
        ...{ hasta: null, activos: [t.torno, t.otra], cuota: 100.01, cuota_cada: 'trimestre', ...b },
      } as never,
    });
    expect(r.status).toBe(201);
    return r.data.id;
  };

  it('entran solas el día en que tocan, una vez, repartidas entre sus máquinas y sin las de otros años', async () => {
    const t = await taller();
    await contrato(t);
    expect(await apuntarCuotas(t.s.db, `${ANIO}-05-10`)).toBe(2);
    expect(await apuntarCuotas(t.s.db, `${ANIO}-05-10`)).toBe(0);
    const c = await t.costes();
    expect(c).toMatchObject({ real: 200.02, cuotas: 200.02 });
    expect(c.por_maquina.map((m) => m.total).sort()).toEqual([100, 100.02]);
    expect((await t.costes(ANIO - 1)).real).toBe(0);
    // Anulada, no vuelve a entrar.
    const [x] = await t.cargos();
    await t.s.api('POST', '/api/costes/cargos/{id}/anular', {
      ...{ as: t.jefe, params: { id: x!.id }, body: { motivo: 'No la han cobrado' } },
    });
    expect(await apuntarCuotas(t.s.db, `${ANIO}-05-10`)).toBe(0);
    // Las que quedan cuentan como comprometidas en el año que viene entero: 4 × 100,01.
    expect((await t.costes(ANIO + 1)).comprometido).toEqual({ cuotas: 400.04, trabajos: 0, por_aprobar: 0 });
  });

  it('un contrato parado no suma', async () => {
    const t = await taller();
    const id = await contrato(t);
    await t.s.api('POST', '/api/coberturas/{id}/estado', {
      ...{ as: t.jefe, params: { id }, body: { estado: 'suspendida', motivo: 'Impago' } },
    });
    expect(await apuntarCuotas(t.s.db, `${ANIO}-12-31`)).toBe(0);
    expect((await t.costes(ANIO + 1)).comprometido.cuotas).toBe(0);
  });
});

describe('lo que costó cada orden', () => {
  it('subir lo que cuesta la hora no cambia lo ya gastado', async () => {
    const t = await taller();
    await t.tarifa(30);
    await t.orden({ horas_trabajo: 2 });
    await t.tarifa(50);
    expect((await t.costes()).real).toBe(60);
    await t.orden({ horas_trabajo: 1 });
    expect((await t.costes()).real).toBe(110);
  });

  it('dice a qué órdenes les faltan datos', async () => {
    const t = await taller();
    const id = await t.orden({ horas_trabajo: 2 }, 'Sin tarifa');
    expect((await t.costes()).faltan_datos).toEqual([
      { id, titulo: 'Sin tarifa', activo_codigo: 'TOR-01', mes: HOY.slice(0, 7), sin_tarifa: true, sin_factura: false },
    ]);
    await t.tarifa(20);
    const c = await t.costes();
    expect(c.faltan_datos).toEqual([]);
    expect(c.real).toBe(40);
  });
});

describe('presupuesto aprobado', () => {
  it('después de aprobarlo se explica cada cambio, y se puede pasar dinero de una máquina a otra', async () => {
    const t = await taller();
    const poner = (importe: number, activo_id: number, motivo?: string) =>
      t.s.api('PUT', '/api/costes/presupuestos', {
        as: t.jefe,
        body: { anio: ANIO, importe, activo_id, ...(motivo ? { motivo } : {}) },
      });
    const aprobar = (as = t.jefe) => t.s.api('POST', '/api/costes/presupuestos/aprobar', { as, body: { anio: ANIO } });
    const pasar = (importe: number) =>
      t.s.api('POST', '/api/costes/presupuestos/traspaso', {
        as: t.jefe,
        body: { anio: ANIO, de: t.torno, a: t.otra, importe, motivo: 'La fresadora está peor' },
      });
    const ver = async () =>
      (await t.s.api('GET', '/api/costes/presupuestos/aprobacion', { as: t.jefe, query: { anio: ANIO } })).data;
    expect((await aprobar(t.tec)).status).toBe(403);
    expect((await aprobar()).status).toBe(409);
    await poner(900, t.torno);
    await poner(1000, t.torno);
    expect((await pasar(100)).status).toBe(409);
    expect((await aprobar()).status).toBe(200);
    expect((await aprobar()).status).toBe(409);
    expect(await ver()).toMatchObject({ inicial: 1000, vigente: 1000, cambios: [] });
    expect((await poner(1500, t.torno)).status).toBe(400);
    expect((await poner(1500, t.torno, 'Hay que rectificar el husillo')).status).toBe(200);
    expect((await pasar(1600)).status).toBe(400);
    expect((await pasar(400)).status).toBe(200);
    const v = await ver();
    expect(v).toMatchObject({ inicial: 1000, vigente: 1500 });
    expect(v.cambios.map((x) => [x.activo_codigo, x.antes, x.despues, x.traspaso])).toEqual([
      ['FRE-01', 0, 400, 1],
      ['TOR-01', 1500, 1100, 1],
      ['TOR-01', 1000, 1500, 0],
    ]);
    expect(await t.costes()).toMatchObject({ presupuesto: 1500, presupuesto_inicial: 1000 });
    const { data: lineas } = await t.s.api('GET', '/api/costes/presupuestos', { as: t.jefe, query: { anio: ANIO } });
    const quitar = await t.s.api('DELETE', '/api/costes/presupuestos/{id}', {
      ...{ as: t.jefe, params: { id: lineas[0]!.id } },
    });
    expect(quitar.status).toBe(409);
  });
});

describe('meses cerrados', () => {
  it('se cierran en orden, y lo que llega tarde cuenta en el siguiente', async () => {
    const t = await taller();
    const anio = ANIO - 1;
    const gasto = (mes: string, importe: number) => t.apuntar({ fecha: `${anio}-${mes}-10`, importe });
    const cerrar = (mes: string, as = t.jefe) =>
      t.s.api('POST', '/api/costes/cierres', { as, body: { mes: `${anio}-${mes}` } });
    const reabrir = (id: number, motivo = 'Estaba mal') =>
      t.s.api('POST', '/api/costes/cierres/{id}/reabrir', { as: t.jefe, params: { id }, body: { motivo } });
    const totales = async () => (await t.costes(anio)).por_mes.slice(0, 3).map((m) => m.total);
    await gasto('01', 100);
    await gasto('02', 50);
    expect((await cerrar('01', t.tec)).status).toBe(403);
    expect((await cerrar('02')).status).toBe(409);
    const hoy = await t.s.api('POST', '/api/costes/cierres', { as: t.jefe, body: { mes: HOY.slice(0, 7) } });
    expect(hoy.status).toBe(400);
    const enero = (await cerrar('01')).data.id;
    expect((await cerrar('01')).status).toBe(409);
    await gasto('01', 30);
    expect(await totales()).toEqual([100, 80, 0]);
    expect((await t.costes(anio)).real).toBe(180);
    const febrero = (await cerrar('02')).data.id;
    expect((await reabrir(enero)).status).toBe(409);
    expect((await reabrir(febrero)).status).toBe(200);
    expect((await reabrir(enero)).status).toBe(200);
    expect(await totales()).toEqual([130, 50, 0]);
    expect((await t.costes(anio)).cierres.map((x) => [x.total, x.ajuste, Boolean(x.reabierto)])).toEqual([
      [100, 0, true],
      [80, 30, true],
    ]);
  });

  it('si faltan datos de ese mes hay que decir por qué se cierra', async () => {
    const t = await taller();
    const id = await t.orden({ horas_trabajo: 2 });
    await t.s.db
      .prepare("UPDATE ordenes SET fin = ? || '-01-15 10:00:00' WHERE id = ?")
      .bind(String(ANIO - 1), id)
      .run();
    const cerrar = (motivo: string) =>
      t.s.api('POST', '/api/costes/cierres', { as: t.jefe, body: { mes: `${ANIO - 1}-01`, motivo } });
    expect((await cerrar('')).status).toBe(400);
    expect((await cerrar('No se va a saber')).status).toBe(201);
  });
});
