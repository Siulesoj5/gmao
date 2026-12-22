import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const prov = await s.api('POST', '/api/proveedores', {
    as: admin,
    body: { codigo: 'ROD-SUR', nombre: 'Rodamientos del Sur', tipo: 'repuestos', plazo_entrega_dias: 7 },
  });
  const rep = await s.api('POST', '/api/almacen/repuestos', {
    as: jefe,
    body: {
      codigo: '6205-2RS',
      descripcion: 'Rodamiento rígido de bolas 6205-2RS',
      familia: 'ROD',
      proveedor_id: prov.data.id,
      stock_minimo: 2,
      punto_pedido: 4,
      stock_maximo: 10,
    },
  });
  const gen = await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>();
  return { s, admin, jefe, tec, prov: prov.data.id, rep: rep.data.id, alm: gen!.id };
}

async function entrada(
  s: Awaited<ReturnType<typeof preparar>>['s'],
  as: PersonaDePrueba,
  repuesto_id: number,
  almacen_id: number,
  cantidad: number,
  precio: number,
) {
  return s.api('POST', '/api/almacen/movimientos', {
    as,
    body: { tipo: 'entrada', repuesto_id, almacen_id, cantidad, precio },
  });
}

describe('almacén', () => {
  it('las entradas suman existencias y recalculan el precio medio ponderado', async () => {
    const { s, jefe, rep, alm } = await preparar();
    await entrada(s, jefe, rep, alm, 10, 5);
    await entrada(s, jefe, rep, alm, 5, 8);
    const r = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep } });
    // (10·5 + 5·8) / 15 = 6 €; valor = 15 · 6 = 90 €.
    expect(r.data).toMatchObject({ existencias: 15, precio: 6, valor: 90, a_pedir: false });
    expect(r.data.movimientos).toHaveLength(2);
  });

  it('el técnico saca repuestos para su orden, devuelve lo que sobra y el coste entra en el cierre', async () => {
    const { s, jefe, tec, rep, alm } = await preparar();
    await entrada(s, jefe, rep, alm, 6, 10);
    const torno = await s.maquina();
    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Cambiar rodamientos', tipo: 'correctiva', prioridad: 2, asignado_id: tec.id },
    });
    const params = { id: o.data.id };
    const sacar = (cantidad: number, devolver = false) =>
      s.request('POST', `/api/ordenes/${o.data.id}/materiales`, {
        as: tec,
        body: { repuesto_id: rep, almacen_id: alm, cantidad, devolver },
      });
    expect((await sacar(3)).status).toBe(201);
    expect((await sacar(1, true)).status).toBe(201);
    expect((await sacar(5, true)).status).toBe(400); // más de lo sacado
    expect((await sacar(50)).status).toBe(409); // no hay tantas
    const det = await s.api('GET', '/api/ordenes/{id}', { as: tec, params });
    expect(det.data.materiales).toEqual([expect.objectContaining({ codigo: '6205-2RS', cantidad: 2, coste: 20 })]);
    expect(det.data.coste_repuestos).toBe(20);
    expect(det.data.modalidad).toBe('inmediato');

    await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
    const el = await s.db
      .prepare("SELECT e.id FROM tax_elementos e WHERE e.codigo = 'ROD' LIMIT 1")
      .first<{ id: number }>();
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: tec,
      params,
      body: {
        accion: 'terminar',
        trabajo_realizado: 'Cambio de rodamientos del husillo',
        horas_trabajo: 3,
        horas_parada: 5,
        coste_materiales: 4.5, // grasa, que no está en el almacén
        elemento_id: el!.id,
        modo: 'NOI',
        mecanismo: '2.6',
        causa: '3.4',
        deteccion: 'CO',
        tipo_reparacion: 'SUS',
      },
    });
    const fin = await s.api('GET', '/api/ordenes/{id}', { as: tec, params });
    expect(fin.data.coste_materiales).toBe(24.5);
    const r = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep } });
    // Quedan 4: llega al punto de pedido (4) y se sugiere pedir hasta el máximo (10).
    expect(r.data).toMatchObject({ existencias: 4, a_pedir: true, cantidad_sugerida: 6 });
  });

  it('el ajuste de inventario apunta la diferencia con lo contado', async () => {
    const { s, jefe, rep, alm } = await preparar();
    await entrada(s, jefe, rep, alm, 6, 10);
    const r = await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'ajuste', repuesto_id: rep, almacen_id: alm, cantidad: 5, hueco: 'E-3' },
    });
    expect(r.status).toBe(201);
    const d = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep } });
    expect(d.data.existencias).toBe(5);
    expect(d.data.por_almacen[0]).toMatchObject({ cantidad: 5, hueco: 'E-3' });
    expect(d.data.movimientos[0]).toMatchObject({ tipo: 'ajuste', cantidad: -1 });
  });

  it('pedido: borrador, enviado con la fecha prevista del plazo pactado, recibido en dos veces', async () => {
    const { s, jefe, prov, rep, alm } = await preparar();
    const p = await s.api('POST', '/api/almacen/pedidos', {
      as: jefe,
      body: { proveedor_id: prov, referencia: 'P-001', lineas: [{ repuesto_id: rep, cantidad: 10, precio: 4 }] },
    });
    const params = { id: p.data.id };
    await s.api('POST', '/api/almacen/pedidos/{id}/acciones', {
      as: jefe,
      params,
      body: { accion: 'enviar', fecha: '2026-03-02' },
    });
    let ped = await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params });
    expect(ped.data).toMatchObject({
      estado: 'pedido',
      fecha_pedido: '2026-03-02',
      fecha_prevista: '2026-03-09',
      importe: 40,
    });
    const linea = ped.data.lineas[0]!.id;
    const r1 = await s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
      as: jefe,
      params,
      body: { almacen_id: alm, fecha: '2026-03-06', lineas: [{ linea_id: linea, cantidad: 6 }] },
    });
    expect(r1.data.estado).toBe('parcial');
    const r2 = await s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
      as: jefe,
      params,
      body: {
        almacen_id: alm,
        fecha: '2026-03-12',
        incidencia: 'Una caja abollada',
        lineas: [{ linea_id: linea, cantidad: 4 }],
      },
    });
    expect(r2.data.estado).toBe('recibido');
    ped = await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params });
    expect(ped.data.lineas[0]!.recibida).toBe(10);

    const st = await s.api('GET', '/api/proveedores/{id}', { as: jefe, params: { id: prov } });
    // Pedido el 2 y recibido (del todo) el 12: 10 días; previsto el 9: tarde; con incidencia.
    expect(st.data.estadisticas).toMatchObject({
      pedidos: 1,
      importe: 40,
      recibidos: 1,
      plazo_medio_dias: 10,
      a_tiempo_pct: 0,
      incidencias_pct: 100,
    });
    const rep2 = await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id: rep } });
    expect(rep2.data).toMatchObject({ existencias: 10, precio: 4 });
  });

  it('permisos: el técnico ve el almacén pero no da entradas; el operador ni lo ve', async () => {
    const { s, tec, rep, alm } = await preparar();
    const op = await s.persona({ rol: 'operador' });
    expect((await s.api('GET', '/api/almacen/repuestos', { as: tec })).status).toBe(200);
    const r = await s.request('POST', '/api/almacen/movimientos', {
      as: tec,
      body: { tipo: 'entrada', repuesto_id: rep, almacen_id: alm, cantidad: 1, precio: 1 },
    });
    expect(r.status).toBe(403);
    expect((await s.request('GET', '/api/almacen/repuestos', { as: op })).status).toBe(403);
  });

  it('la lista de repuestos de una máquina', async () => {
    const { s, jefe, rep } = await preparar();
    const torno = await s.maquina();
    await s.api('PUT', '/api/almacen/repuestos/{id}/maquinas', {
      as: jefe,
      params: { id: rep },
      body: { maquinas: [{ activo_id: torno, cantidad: 2 }] },
    });
    const lista = await s.api('GET', '/api/almacen/repuestos', { as: jefe, query: { activo_id: torno } });
    expect(lista.data.map((r) => r.codigo)).toEqual(['6205-2RS']);
  });
});

describe('proveedores', () => {
  it('no se repiten nombres escritos un poco distinto, y solo el administrador los da de alta', async () => {
    const { s, admin, jefe } = await preparar();
    const r = await s.request('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'OTRO', nombre: 'rodamientos del sur' },
    });
    expect(r.status).toBe(409);
    const j = await s.request('POST', '/api/proveedores', { as: jefe, body: { codigo: 'X', nombre: 'X' } });
    expect(j.status).toBe(403);
  });

  it('cuenta los trabajos del proveedor en las órdenes y las reincidencias en 30 días', async () => {
    const { s, jefe, tec, prov } = await preparar();
    const torno = await s.maquina();
    const el = await s.db
      .prepare("SELECT e.id FROM tax_elementos e WHERE e.codigo = 'ROD' LIMIT 1")
      .first<{ id: number }>();
    const cerrar = async (proveedor_id?: number) => {
      const o = await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo: 'Ruido en el cabezal', asignado_id: tec.id },
      });
      const params = { id: o.data.id };
      await s.api('POST', '/api/ordenes/{id}/acciones', { as: tec, params, body: { accion: 'iniciar' } });
      await s.api('POST', '/api/ordenes/{id}/acciones', {
        as: tec,
        params,
        body: {
          accion: 'terminar',
          trabajo_realizado: 'Reparado',
          horas_trabajo: 2,
          horas_parada: 8,
          elemento_id: el!.id,
          modo: 'NOI',
          mecanismo: '2.6',
          causa: '3.4',
          deteccion: 'CO',
          tipo_reparacion: 'SUS',
          ...(proveedor_id ? { proveedor_id, coste_externo: 350 } : {}),
        },
      });
      return o.data.id;
    };
    const primera = await cerrar(prov);
    await s.db.prepare("UPDATE ordenes SET fin = '2026-01-10 10:00:00' WHERE id = ?").bind(primera).run();
    const segunda = await cerrar();
    await s.db.prepare("UPDATE ordenes SET creada = '2026-01-25 09:00:00' WHERE id = ?").bind(segunda).run();
    const st = await s.api('GET', '/api/proveedores/{id}', { as: jefe, params: { id: prov } });
    expect(st.data.estadisticas).toMatchObject({
      intervenciones_terminadas: 1,
      coste_intervenciones: 350,
      horas_parada_intervenciones: 8,
      reincidencias_30_dias: 1,
    });
  });
});
