import { describe, expect, it } from 'vitest';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const HOY = new Date().toISOString().slice(0, 10);

describe('lo que no ha cumplido un proveedor', () => {
  it('sale de las órdenes y los pedidos, con su no conformidad, y cada uno ve lo suyo', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina({ codigo: 'TOR-01' });
    const proveedor = (
      await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'NORTE', nombre: 'Taller Norte' } })
    ).data.id;
    const orden = (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo: 'Rectificar el husillo', tipo: 'mejora' },
      })
    ).data.id;
    const correr = (sql: string, ...x: unknown[]) =>
      s.db
        .prepare(sql)
        .bind(...x)
        .run();
    await correr('UPDATE ordenes SET proveedor_id = ? WHERE id = ?', proveedor, orden);
    await correr(
      `INSERT INTO orden_tiempos_proveedor (orden_id, avisado, llega, espera_horas, horas_llegada)
       VALUES (?, ?, ?, 0, 4)`,
      ...[orden, `${sumarDias(HOY, -3)} 08:00:00`, `${sumarDias(HOY, -3)} 14:00:00`],
    );
    await correr(
      "INSERT INTO orden_recepciones (orden_id, proveedor_id, resultado, comprobado, falta) VALUES (?, ?, 'rechazado', 'x', 'Vibra')",
      ...[orden, proveedor],
    );
    await correr(
      `INSERT INTO pedidos (proveedor_id, organizacion_id, estado, fecha_pedido, fecha_prevista, incidencia)
       VALUES (?, 1, 'enviado', ?, ?, '')`,
      ...[proveedor, sumarDias(HOY, -20), sumarDias(HOY, -5)],
    );
    const ver = async (as = jefe, query = {}) =>
      (await s.api('GET', '/api/proveedores/{id}/incumplimientos', { as, params: { id: proveedor }, query })).data;
    const r = await ver();
    expect(r.lista.map((x) => [x.clase, x.que, x.no_conformidad_id])).toEqual(
      expect.arrayContaining([
        ['plazo', 'Tardó en llegar 6 h', null],
        ['defecto', 'Trabajo rechazado: Vibra', null],
        ['plazo', 'El material no ha llegado', null],
      ]),
    );
    expect(r).toMatchObject({ trabajos: 1, pedidos: 1 });
    expect(r.lista).toHaveLength(3);
    const nc = await s.api('POST', '/api/no-conformidades', {
      as: jefe,
      body: {
        ...{ titulo: 'Vibra', origen: 'proveedor', detectada: HOY, descripcion: 'x', requisito: 'y' },
        ...{ evidencia: '', contencion: '', orden_id: orden, proveedor_id: proveedor },
      } as never,
    });
    expect(nc.status).toBe(201);
    expect((await ver()).lista.filter((x) => x.no_conformidad_abierta)).toHaveLength(2);
    // De un contrato que no tiene trabajos no sale nada, tampoco los pedidos.
    expect(await ver(jefe, { cobertura_id: 999 })).toEqual({ lista: [], trabajos: 0, pedidos: 0 });
    const operario = await s.persona({ rol: 'operador' });
    const ajeno = await s.request('GET', `/api/proveedores/${proveedor}/incumplimientos`, { as: operario });
    expect(ajeno.status).toBe(403);
  });
});
