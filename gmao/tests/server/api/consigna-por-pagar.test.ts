import { describe, expect, it } from 'vitest';
import { totalDe } from '../../../apps/web/src/lib/features/almacen/ajeno.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const dueno = (
    await s.api('POST', '/api/proveedores', {
      as: admin,
      body: { codigo: 'ROD', nombre: 'Rodavent', homologado: true },
    })
  ).data.id;
  const almacen = (
    await s.api('POST', '/api/almacen/almacenes', {
      ...{ as: admin, body: { codigo: 'CON', nombre: 'Armario', tipo: 'consigna', propietario_id: dueno } },
    })
  ).data.id;
  const r = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'R-1', descripcion: 'Rodamiento' } })
  ).data.id;
  await s.api('POST', '/api/almacen/movimientos', {
    ...{ as: jefe, body: { tipo: 'entrada', repuesto_id: r, almacen_id: almacen, cantidad: 20, precio: 8 } },
  });
  const o = (await s.db
    .prepare(
      "INSERT INTO ordenes (activo_id, titulo, tipo, estado, asignado_id) VALUES (?, 'x', 'correctiva', 'en_curso', ?) RETURNING id",
    )
    .bind(torno, jefe.id)
    .first<{ id: number }>())!.id;
  const sacar = (cantidad: number, devolver = false) =>
    s.api('POST', '/api/ordenes/{id}/materiales', {
      ...{ as: jefe, params: { id: o }, body: { repuesto_id: r, almacen_id: almacen, cantidad, devolver } },
    });
  const ver = async (as = jefe) => (await s.api('GET', '/api/almacen/consigna', { as })).data;
  const pagar = (cantidad: number, precio: number, as = jefe) =>
    s.api('POST', '/api/almacen/consigna', {
      ...{ as, body: { almacen_id: almacen, documento: 'F-1', lineas: [{ repuesto_id: r, cantidad, precio }] } },
    });
  return { s, jefe, almacen, r, sacar, ver, pagar };
}

describe('consigna por pagar', () => {
  it('redondea línea a línea', () => {
    expect(totalDe([{ cantidad: 3, precio: 8.25 }])).toBe(24.75);
    expect(
      totalDe([
        { cantidad: 2, precio: 10 },
        { cantidad: -1, precio: 4.5 },
      ]),
    ).toBe(15.5);
  });

  it('cuenta lo gastado menos lo devuelto, y lo pagado no vuelve a salir', async () => {
    const t = await taller();
    expect((await t.ver()).almacenes).toMatchObject([{ propietario: 'Rodavent', lineas: [] }]);
    expect((await t.sacar(5)).status).toBe(201);
    expect((await t.sacar(2, true)).status).toBe(201);
    expect((await t.ver()).almacenes[0]!.lineas).toMatchObject([{ codigo: 'R-1', cantidad: 3, precio: 8 }]);
    // 3 a 8,25 € son 24,75 €.
    expect((await t.pagar(3, 8.25)).data).toMatchObject({ importe: 24.75 });
    const d = await t.ver();
    expect(d.almacenes[0]!.lineas).toEqual([]);
    expect(d.hechas).toMatchObject([{ importe: 24.75, documento: 'F-1', lineas: [{ cantidad: 3, precio: 8.25 }] }]);
    expect((await t.pagar(3, 8.25)).status).toBe(409);
    // Lo que se devuelve después de pagarlo queda a favor.
    await t.sacar(1, true);
    expect((await t.ver()).almacenes[0]!.lineas).toMatchObject([{ cantidad: -1 }]);
    expect((await t.pagar(-1, 8.25)).data.importe).toBe(-8.25);
  });

  it('si mientras tanto se gasta más, hay que volver a mirarlo', async () => {
    const t = await taller();
    await t.sacar(1);
    await t.sacar(1);
    expect((await t.pagar(1, 8)).status).toBe(409);
    expect((await t.ver()).almacenes[0]!.lineas).toMatchObject([{ cantidad: 2 }]);
  });

  it('usa el precio que pide su dueño, y solo lo paga quien lleva el almacén', async () => {
    const t = await taller();
    await t.s.db
      .prepare(
        `INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, precio)
         SELECT ?, propietario_id, 9.5 FROM almacenes WHERE id = ?`,
      )
      .bind(t.r, t.almacen)
      .run();
    await t.sacar(1);
    expect((await t.ver()).almacenes[0]!.lineas).toMatchObject([{ precio: 9.5 }]);
    const tecnico = await t.s.persona({ rol: 'tecnico' });
    expect((await t.pagar(1, 9.5, tecnico)).status).toBe(403);
    const org = await t.s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await t.s.persona({ rol: 'responsable', organizacion_id: org });
    expect(await t.ver(ajeno)).toEqual({ almacenes: [], hechas: [] });
    expect((await t.pagar(1, 9.5, ajeno)).status).toBe(404);
  });
});
