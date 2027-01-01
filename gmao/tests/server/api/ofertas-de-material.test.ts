import { describe, expect, it } from 'vitest';
import { costeElegido, pideMotivo, totalDe } from '../../../apps/server/src/features/almacen/domain/ofertas.ts';
import { createTestServer } from '../support/server.ts';

const linea = (id: number, de: number, cantidad: number, precio: number, diferencia = '') => ({
  ...{ id, solicitud_linea_id: de, cantidad, precio, diferencia },
});

describe('comparar ofertas de material', () => {
  const norte = { id: 1, portes: 0, valida_hasta: null, lineas: [linea(1, 10, 5, 8), linea(2, 11, 2, 30)] };
  const sur = { id: 2, portes: 12, valida_hasta: '2027-01-10', lineas: [linea(3, 10, 3, 7, 'Otra marca')] };
  it('suma lo que hace falta y los portes, y dice lo que se queda sin ofrecer', () => {
    const falta = [
      { id: 10, cantidad: 4 },
      { id: 11, cantidad: 2 },
    ];
    // 4 × 8 + 2 × 30 = 92. Del sur, 3 × 7 + 12 = 33, pero faltan una de las cuatro y todo lo segundo.
    expect(totalDe(norte, falta)).toEqual({ total: 92, faltan: 0, distintas: 0 });
    expect(totalDe(sur, falta)).toEqual({ total: 33, faltan: 2, distintas: 1 });
  });
  it('pide explicarlo cuando no se ve por qué', () => {
    const igual = { ...sur, id: 3, portes: 0, lineas: [linea(4, 10, 5, 8)] };
    expect(pideMotivo([1], [norte, igual], '2027-01-01')).toBe(false);
    expect(pideMotivo([2], [norte, igual], '2027-01-01')).toBe(true); // Solo lo ofrece uno.
    expect(pideMotivo([1], [norte, sur], '2027-01-01')).toBe(true); // Hay otro más barato.
    expect(pideMotivo([3], [norte, sur], '2027-01-01')).toBe(true); // No es justo lo pedido.
    expect(pideMotivo([1], [norte, igual], '2027-01-11')).toBe(true); // La otra ya ha caducado.
  });
  it('cuenta los portes de cada oferta una vez', () => {
    // 2 × 5 + 1 × 3 + 4 × 2,5 + 6 + 1 = 30
    expect(
      costeElegido([
        { oferta_id: 1, cantidad: 2, precio: 5, portes: 6 },
        { oferta_id: 1, cantidad: 1, precio: 3, portes: 6 },
        { oferta_id: 2, cantidad: 4, precio: 2.5, portes: 1 },
      ]),
    ).toBe(30);
  });
});

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const pieza = (
    await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: 'A-1', descripcion: 'Pieza A', precio: 10 },
    })
  ).data.id;
  const proveedor = async (codigo: string, nombre: string) =>
    (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo, nombre } })).data.id;
  const norte = await proveedor('NOR', 'Norte');
  const sur = await proveedor('SUR', 'Sur');
  const { id } = (
    await s.api('POST', '/api/almacen/solicitudes', {
      as: tec,
      body: {
        motivo: 'Se ha roto',
        lineas: [
          { repuesto_id: pieza, cantidad: 10 },
          { descripcion: 'Un gato', cantidad: 1, precio: 50 },
        ],
      },
    })
  ).data;
  const params = { id };
  const ver = async (as = jefe) => (await s.api('GET', '/api/almacen/solicitudes/{id}/ofertas', { as, params })).data;
  const pedir = (proveedores: number[], as = jefe) =>
    s.api('POST', '/api/almacen/solicitudes/{id}/ofertas', {
      as,
      params,
      body: { proveedores, limite: '2099-01-10' },
    });
  const contesta = (oferta: number, body: object) =>
    s.api('PUT', '/api/almacen/solicitudes/{id}/ofertas/{oferta}', { as: jefe, params: { id, oferta }, body });
  const elegir = (lineas: object[], motivo = '', as = jefe) =>
    s.api('POST', '/api/almacen/solicitudes/{id}/ofertas/elegir', {
      as,
      params,
      body: { lineas, motivo } as never,
    });
  const aprobar = () =>
    s.api('POST', '/api/almacen/solicitudes/{id}/decision', { as: admin, params, body: { decision: 'aprobar' } });
  const solicitud = async () => (await s.api('GET', '/api/almacen/solicitudes/{id}', { as: jefe, params })).data;
  return { s, admin, jefe, tec, pieza, norte, sur, id, ver, pedir, contesta, elegir, aprobar, solicitud };
}

describe('ofertas de lo que se va a comprar', () => {
  it('se piden, se comparan y lo elegido pasa a pedidos con su precio', async () => {
    const t = await taller();
    const { s, jefe, tec, pieza, norte, sur, id } = t;
    expect((await t.pedir([norte])).status).toBe(409);
    await t.aprobar();
    expect((await t.pedir([norte], tec)).status).toBe(403);
    expect((await s.api('GET', '/api/almacen/solicitudes/{id}/ofertas', { as: tec, params: { id } })).status).toBe(403);
    expect((await t.pedir([])).status).toBe(400);
    expect((await t.pedir([norte, sur])).status).toBe(201);
    expect((await t.pedir([norte])).status).toBe(409);
    const pendientes = (await s.api('GET', '/api/externos/pendientes', { as: jefe })).data;
    expect(pendientes.filter((x) => x.ruta === `/almacen/solicitudes/${id}`)).toHaveLength(2);

    const [dePieza, deGato] = (await t.solicitud()).lineas;
    const [n, x] = (await t.ver()).ofertas;
    const l = (linea_id: number, cantidad: number, precio: number, diferencia = '') => ({
      ...{ linea_id, cantidad, precio, diferencia },
    });
    expect((await t.contesta(n!.id, { lineas: [] })).status).toBe(400);
    expect((await t.contesta(n!.id, { lineas: [l(99999, 1, 1)] })).status).toBe(400);
    await t.contesta(n!.id, { plazo_dias: 3, lineas: [l(dePieza!.id, 10, 9), l(deGato!.id, 1, 48)] });
    await t.contesta(x!.id, { portes: 4.5, lineas: [l(dePieza!.id, 6, 8.5)] });
    // 10 × 9 + 48 = 138, y 6 × 8,5 + 4,5 = 55,5, pero al Sur le faltan cuatro piezas y el gato.
    expect((await t.ver()).ofertas).toMatchObject([
      { proveedor: 'Norte', total: 138, faltan: 0, plazo_dias: 3 },
      { proveedor: 'Sur', total: 55.5, faltan: 2 },
    ]);
    expect(await t.solicitud()).toMatchObject({ ofertas_pedidas: 2, ofertas_recibidas: 2 });

    const [oN, oS] = (await t.ver()).ofertas;
    const e = (oferta_linea_id: number, cantidad: number, mas = {}) => ({ oferta_linea_id, cantidad, ...mas });
    expect((await t.elegir([e(oS!.lineas[0]!.id, 7)])).status).toBe(409);
    expect((await t.elegir([e(oS!.lineas[0]!.id, 6), e(oN!.lineas[0]!.id, 5)], 'x')).status).toBe(409);
    expect((await t.elegir([e(oN!.lineas[1]!.id, 1)], 'x')).status).toBe(400); // Falta qué artículo es.
    expect((await t.elegir([e(oN!.lineas[0]!.id, 4)])).status).toBe(400); // No es la más barata.
    const reparto = [e(oS!.lineas[0]!.id, 6), e(oN!.lineas[0]!.id, 4), e(oN!.lineas[1]!.id, 1, { repuesto_id: pieza })];
    const { data, status } = await t.elegir(reparto, 'Sur no tiene bastante');
    expect(status).toBe(201);
    expect(data.pedidos.map((p) => p.proveedor).sort()).toEqual(['Norte', 'Sur']);
    const delNorte = data.pedidos.find((p) => p.proveedor === 'Norte')!.id;
    const pedido = (await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params: { id: delNorte } })).data;
    expect(pedido.lineas.map((y) => [y.cantidad, y.precio])).toEqual([
      [4, 9],
      [1, 48],
    ]);
    const delSur = data.pedidos.find((p) => p.proveedor === 'Sur')!.id;
    expect(await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params: { id: delSur } })).toMatchObject({
      data: { notas: expect.stringContaining('Portes según su oferta: 4,50 €') },
    });
    expect((await t.solicitud()).situacion).toBe('pedida');
    const final = await t.ver();
    expect(final.elecciones).toHaveLength(3);
    expect(final.elecciones[1]).toMatchObject({ proveedor: 'Norte', cantidad: 4, pedido_id: delNorte });
    expect((await t.elegir([e(oN!.lineas[0]!.id, 1)], 'x')).status).toBe(409);
  });

  it('si cambia la oferta se guarda la de antes, y una caducada no se elige', async () => {
    const t = await taller();
    await t.aprobar();
    await t.pedir([t.norte, t.sur]);
    const de = (await t.solicitud()).lineas[0]!.id;
    const [n, x] = (await t.ver()).ofertas;
    const con = (precio: number, mas = {}) => ({ lineas: [{ linea_id: de, cantidad: 10, precio }], ...mas });
    await t.contesta(n!.id, con(9));
    await t.contesta(n!.id, con(8, { valida_hasta: '2020-01-01' }));
    expect((await t.contesta(n!.id, con(7))).status).toBe(409);
    expect((await t.contesta(x!.id, { no_llega: true })).status).toBe(200);
    const { ofertas } = await t.ver();
    expect(ofertas.map((o) => [o.proveedor, o.version, o.estado])).toEqual([
      ['Norte', 2, 'recibida'],
      ['Norte', 1, 'sustituida'],
      ['Sur', 1, 'no_recibida'],
    ]);
    expect(ofertas[0]!.caducada).toBe(true);
    const una = [{ oferta_linea_id: ofertas[0]!.lineas[0]!.id, cantidad: 10 }];
    expect((await t.elegir(una, 'x')).status).toBe(409);
    const vieja = [{ oferta_linea_id: ofertas[1]!.lineas[0]!.id, cantidad: 10 }];
    expect((await t.elegir(vieja, 'x')).status).toBe(409);
  });

  it('si sale más caro de lo aprobado, lo elige quien aprueba las compras', async () => {
    const t = await taller();
    await t.aprobar();
    await t.pedir([t.norte]);
    const de = (await t.solicitud()).lineas[0]!.id;
    await t.contesta((await t.ver()).ofertas[0]!.id, { lineas: [{ linea_id: de, cantidad: 10, precio: 900 }] });
    const una = [{ oferta_linea_id: (await t.ver()).ofertas[0]!.lineas[0]!.id, cantidad: 10 }];
    expect((await t.elegir(una, 'Es el único')).status).toBe(403);
    expect((await t.elegir(una, 'Es el único', t.admin)).status).toBe(201);
  });
});
