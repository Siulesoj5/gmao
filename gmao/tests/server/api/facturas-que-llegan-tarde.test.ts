import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);
const ANIO = Number(HOY.slice(0, 4));

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const norte = (
    await s.api('POST', '/api/proveedores', { as: jefe, body: { codigo: 'NOR', nombre: 'Norte', homologado: true } })
  ).data.id;
  const costes = async () => (await s.api('GET', '/api/costes', { as: jefe, query: { anio: ANIO } })).data;
  const lista = async () => (await s.api('GET', '/api/costes/cargos', { as: jefe, query: { anio: ANIO } })).data;
  const gasto = (body: object) =>
    s.request('POST', '/api/costes/cargos', {
      as: jefe,
      body: { fecha: HOY, clase: 'gasto', partida: 'externo', concepto: 'Grúa', importe: 400, ...body },
    });
  const factura = (id: number, importe: number, documento = 'F-1', as = jefe) =>
    s.request('POST', `/api/costes/cargos/${id}/factura`, { as, body: { importe, documento } });
  const id = async (r: Promise<Response>) => ((await (await r).json()) as { id: number }).id;
  return { s, jefe, tec, torno, norte, costes, lista, gasto, factura, id };
}

describe('gastos estimados', () => {
  // A mano: se calculan 400 y la factura dice 430,55. Lo gastado pasa de 400 a 430,55 y deja de haber nada por confirmar.
  it('cuenta lo calculado hasta que llega la factura, y recuerda lo que se había calculado', async () => {
    const t = await taller();
    const g = await t.id(t.gasto({ estimado: true, activo_id: t.torno }));
    expect(await t.costes()).toMatchObject({ real: 400, por_confirmar: 400 });
    expect((await t.factura(g, 430.55, 'F-1', t.tec)).status).toBe(403);
    expect((await t.factura(g, 430.55, '')).status).toBe(400);
    expect((await t.factura(g, 430.55)).status).toBe(200);
    expect(await t.costes()).toMatchObject({ real: 430.55, por_confirmar: 0 });
    expect(await t.lista()).toMatchObject([
      { importe: 430.55, importe_estimado: 400, estimado: false, documento: 'F-1' },
    ]);
    expect((await t.factura(g, 500)).status).toBe(409);
  });

  it('el dinero que vuelve no se apunta como estimado', async () => {
    const t = await taller();
    expect((await t.gasto({ clase: 'recuperacion', estimado: true })).status).toBe(400);
  });
});

describe('dinero que vuelve de un gasto', () => {
  // A mano: de 400 vuelven 150 y quedan 250. Otros 250,01 ya no caben; 250 sí.
  it('hereda la máquina y nunca pasa de lo que se gastó', async () => {
    const t = await taller();
    const g = await t.id(t.gasto({ activo_id: t.torno, partida: 'materiales' }));
    const abono = (importe: number) =>
      t.gasto({ clase: 'recuperacion', concepto: 'Abono', importe, de_cargo_id: g, activo_id: null });
    const a = await t.id(abono(150));
    expect((await abono(250.01)).status).toBe(400);
    expect((await abono(250)).status).toBe(201);
    const l = await t.lista();
    expect(l.find((x) => x.id === g)).toMatchObject({ devuelto: 400 });
    expect(l.find((x) => x.id === a)).toMatchObject({
      ...{ activo_codigo: 'TOR-01', partida: 'materiales', de_cargo: 'Grúa' },
    });
    expect(await t.costes()).toMatchObject({ real: 400, recuperado: 400 });
  });

  it('un gasto con abonos no se anula hasta anularlos, y de un abono no vuelve nada', async () => {
    const t = await taller();
    const g = await t.id(t.gasto({}));
    const a = await t.id(t.gasto({ clase: 'recuperacion', importe: 10, de_cargo_id: g }));
    const anular = (x: number) =>
      t.s.request('POST', `/api/costes/cargos/${x}/anular`, { as: t.jefe, body: { motivo: 'Repetido' } });
    expect((await anular(g)).status).toBe(409);
    expect((await t.gasto({ clase: 'recuperacion', importe: 5, de_cargo_id: a })).status).toBe(409);
    expect((await t.gasto({ importe: 5, de_cargo_id: g })).status).toBe(400);
    expect((await anular(a)).status).toBe(200);
    expect((await anular(g)).status).toBe(200);
    expect((await t.gasto({ clase: 'recuperacion', importe: 5, de_cargo_id: g })).status).toBe(409);
  });

  it('la factura no puede quedar por debajo de lo que ya ha vuelto', async () => {
    const t = await taller();
    const g = await t.id(t.gasto({ estimado: true }));
    await t.gasto({ clase: 'recuperacion', importe: 300, de_cargo_id: g });
    expect((await t.factura(g, 299)).status).toBe(409);
    expect((await t.factura(g, 300)).status).toBe(200);
  });
});

describe('la factura de una orden', () => {
  async function terminada(factura_pendiente: boolean) {
    const t = await taller();
    const orden = (
      await t.s.api('POST', '/api/ordenes', {
        as: t.jefe,
        body: { activo_id: t.torno, titulo: 'Rectificar', tipo: 'mejora', asignado_id: t.jefe.id },
      })
    ).data.id;
    const accion = (body: object) => t.s.request('POST', `/api/ordenes/${orden}/acciones`, { as: t.jefe, body });
    await accion({ accion: 'iniciar', seguridad: true });
    const r = await accion({
      ...{ accion: 'terminar', trabajo_realizado: 'Hecho', horas_trabajo: 0 },
      ...{ proveedor_id: t.norte, coste_externo: 200, factura_pendiente },
    });
    expect(r.status, await r.clone().text()).toBe(200);
    const poner = (body: object, as = t.jefe) =>
      t.s.request('POST', `/api/costes/ordenes/${orden}/facturas`, { as, body: { fecha: HOY, ...body } });
    const ver = async () =>
      (await t.s.api('GET', '/api/costes/ordenes/{id}/facturas', { as: t.jefe, params: { id: orden } })).data;
    return { ...t, orden, poner, ver };
  }

  // A mano: se calculan 200; la factura dice 180; luego se corrige a 185.
  it('se termina con un cálculo, se pone la factura al llegar y corregirla pide el motivo', async () => {
    const t = await terminada(true);
    expect(await t.costes()).toMatchObject({
      ...{ real: 200, por_confirmar: 200 },
      faltan_datos: [{ id: t.orden, sin_factura: true }],
    });
    expect(await t.ver()).toMatchObject({ externa: true, pendiente: true, importe: 200, puede: true, facturas: [] });
    expect((await t.poner({ importe: 180, documento: 'A-7' }, t.tec)).status).toBe(403);
    expect((await t.poner({ importe: 180, documento: 'A-7' })).status).toBe(201);
    expect(await t.costes()).toMatchObject({ real: 180, por_confirmar: 0, faltan_datos: [] });
    expect((await t.poner({ importe: 185, documento: 'A-7' })).status).toBe(400);
    expect((await t.poner({ importe: 185, documento: 'A-7', motivo: 'Faltaban los portes' })).status).toBe(201);
    expect(await t.ver()).toMatchObject({
      ...{ pendiente: false, importe: 185 },
      facturas: [
        { importe: 185, antes: 180, motivo: 'Faltaban los portes' },
        { importe: 180, antes: 200 },
      ],
    });
  });

  it('si al terminarla ya se sabía lo que costaba, no falta nada', async () => {
    const t = await terminada(false);
    expect(await t.costes()).toMatchObject({ real: 200, por_confirmar: 0, faltan_datos: [] });
  });

  it('una orden sin terminar o sin proveedor no lleva factura', async () => {
    const t = await taller();
    const { id } = (
      await t.s.api('POST', '/api/ordenes', {
        as: t.jefe,
        body: { activo_id: t.torno, titulo: 'Engrasar', tipo: 'mejora' },
      })
    ).data;
    const poner = () =>
      t.s.request('POST', `/api/costes/ordenes/${id}/facturas`, {
        as: t.jefe,
        body: { importe: 1, documento: 'X', fecha: HOY },
      });
    expect((await poner()).status).toBe(409);
    await t.s.db.prepare("UPDATE ordenes SET estado = 'cerrada' WHERE id = ?").bind(id).run();
    expect((await poner()).status).toBe(409);
  });
});
