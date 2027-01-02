import { describe, expect, it } from 'vitest';
import {
  type Autorizacion,
  elegirAutorizacion,
  incoherencias,
  repartir,
  tocaProteccion,
} from '../../../apps/server/src/features/almacen/domain/protegido.ts';
import { createTestServer } from '../support/server.ts';

const dia = (mas: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(Date.now() + mas * 86_400_000));

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Jefe' });
  const otro = await s.persona({ rol: 'responsable', nombre: 'Otro' });
  const tecnico = await s.persona({ rol: 'tecnico', nombre: 'Téc' });
  const maquina = await s.maquina({ codigo: 'TOR-1' });
  const almacen = (await s.db.prepare('SELECT id FROM almacenes ORDER BY id LIMIT 1').first<{ id: number }>())!.id;
  const r = (
    await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo: 'R-1', descripcion: 'Husillo' } })
  ).data.id;
  const entra = (cantidad: number, almacen_id = almacen) =>
    s.api('POST', '/api/almacen/movimientos', {
      ...{ as: jefe, body: { tipo: 'entrada', repuesto_id: r, almacen_id, cantidad, precio: 50 } },
    });
  await entra(5);
  const orden = async (quien = tecnico) =>
    (await s.db
      .prepare(
        "INSERT INTO ordenes (activo_id, titulo, tipo, estado, asignado_id) VALUES (?, 'x', 'correctiva', 'en_curso', ?) RETURNING id",
      )
      .bind(maquina, quien.id)
      .first<{ id: number }>())!.id;
  const o = await orden();
  const sacar = (cantidad: number, mas: { devolver?: boolean; orden?: number; as?: typeof jefe } = {}) =>
    s.api('POST', '/api/ordenes/{id}/materiales', {
      ...{ as: mas.as ?? tecnico, params: { id: mas.orden ?? o } },
      body: { repuesto_id: r, almacen_id: almacen, cantidad, devolver: mas.devolver ?? false },
    });
  const reservar = (cantidad: number, id = o) =>
    s.api('POST', '/api/ordenes/{id}/reservas', {
      ...{ as: jefe, params: { id }, body: { repuesto_id: r, cantidad } },
    });
  const proteger = (cantidad: number, dos_personas = false, as = jefe) =>
    s.api('POST', '/api/almacen/protegido', {
      ...{ as, body: { repuesto_id: r, cantidad, dos_personas, motivo: 'Para el torno' } },
    });
  const pedir = (cantidad: number, mas: { as?: typeof jefe; orden_id?: number | null; hasta?: string } = {}) =>
    s.api('POST', '/api/almacen/protegido/autorizaciones', {
      as: mas.as ?? tecnico,
      body: {
        ...{ repuesto_id: r, cantidad, orden_id: mas.orden_id === undefined ? o : mas.orden_id },
        ...{ hasta: mas.hasta ?? dia(3), motivo: 'Avería' },
      },
    });
  const decidir = (id: number, vale: boolean, as = jefe) =>
    s.api('POST', '/api/almacen/protegido/autorizaciones/{id}/decision', {
      ...{ as, params: { id }, body: { vale, respuesta: vale ? '' : 'No toca' } },
    });
  const ver = async (as = jefe) => (await s.api('GET', '/api/almacen/protegido', { as })).data;
  return {
    ...{ s, admin, jefe, otro, tecnico, maquina, almacen, r, o, entra, orden, sacar, reservar, proteger, pedir },
    ...{ decidir, ver },
  };
}

describe('material protegido', () => {
  it('reparte lo que hay sin sumar lo protegido', () => {
    // 10 hay, 4 protegidos, 3 reservados: 3 libres y 4 con permiso.
    expect(repartir(10, 4, 3)).toEqual({ libre: 3, con_permiso: 4, reservado: 3, comprometido: 0, falta: 0 });
    // 8 reservados: 6 de fuera y 2 de lo protegido.
    expect(repartir(10, 4, 8)).toEqual({ libre: 0, con_permiso: 2, reservado: 8, comprometido: 2, falta: 0 });
    // Hay menos de lo protegido.
    expect(repartir(3, 4, 0)).toEqual({ libre: 0, con_permiso: 3, reservado: 0, comprometido: 0, falta: 1 });
    expect(tocaProteccion(3, 10, 4)).toBe(0);
    expect(tocaProteccion(8, 10, 4)).toBe(2);
    expect(tocaProteccion(2, 3, 4)).toBe(2);
  });

  it('avisa de límites que no casan', () => {
    const bien = { stock_minimo: 2, stock_critico: 1, stock_maximo: 10, punto_pedido: 4, protegida: 2 };
    expect(incoherencias(bien)).toEqual([]);
    expect(incoherencias({ ...bien, stock_maximo: null, punto_pedido: null })).toEqual([]);
    expect(incoherencias({ ...bien, stock_critico: 11 })).toHaveLength(1);
    expect(incoherencias({ ...bien, punto_pedido: 1 })).toHaveLength(2);
  });

  it('elige la de la orden y la que acaba antes', () => {
    const a = (id: number, mas: Partial<Autorizacion>): Autorizacion => ({
      ...{ id, orden_id: null, cantidad: 2, usado: 0, hasta: '2027-02-01', estado: 'vale', decidido_por_id: 9 },
      ...mas,
    });
    const x = { toca: 1, orden: 5, persona: 1, dosPersonas: false, hoy: '2027-01-10' };
    expect(elegirAutorizacion([a(1, {}), a(2, { orden_id: 5 })], x)?.id).toBe(2);
    expect(elegirAutorizacion([a(1, {}), a(2, { hasta: '2027-01-10' })], x)?.id).toBe(2);
    expect(
      elegirAutorizacion([a(1, { orden_id: 6 }), a(2, { usado: 2 }), a(3, { hasta: '2027-01-09' })], x),
    ).toBeNull();
    expect(elegirAutorizacion([a(1, { decidido_por_id: 1 })], { ...x, dosPersonas: true })).toBeNull();
  });

  it('sale lo de encima; lo protegido, solo con permiso, y lo devuelto vuelve a contar', async () => {
    const t = await taller();
    expect((await t.proteger(3, false, t.tecnico)).status).toBe(403);
    expect((await t.proteger(3)).status).toBe(200);
    expect((await t.sacar(2)).status).toBe(201);
    const no = await t.sacar(1);
    expect(no.status).toBe(409);
    expect(JSON.stringify(no.data)).toContain('protegidos');
    const { id, vale } = (await t.pedir(2)).data;
    expect(vale).toBe(false);
    // Pedirlo dos veces para lo mismo, no.
    expect((await t.pedir(1)).status).toBe(409);
    expect((await t.sacar(1)).status).toBe(409);
    expect((await t.decidir(id, true, t.tecnico)).status).toBe(403);
    expect((await t.decidir(id, true)).status).toBe(200);
    // En otra orden no vale.
    expect((await t.sacar(1, { orden: await t.orden() })).status).toBe(409);
    expect((await t.sacar(3)).status).toBe(409);
    expect((await t.sacar(2)).status).toBe(201);
    expect((await t.ver()).autorizaciones[0]).toMatchObject({ usado: 2, cantidad: 2 });
    expect((await t.ver()).articulos[0]).toMatchObject({ hay: 1, protegida: 3, con_permiso: 1, falta: 2 });
    expect((await t.sacar(1, { devolver: true })).status).toBe(201);
    expect((await t.ver()).autorizaciones[0]).toMatchObject({ usado: 1 });
    expect((await t.sacar(1)).status).toBe(201);
    const n = await t.s.db
      .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%lo protegido de R-1%'")
      .bind(t.jefe.id)
      .first<{ n: number }>();
    expect(n!.n).toBe(3);
  });

  it('con dos personas, ni quien lo pide ni quien lo saca da el permiso', async () => {
    const t = await taller();
    await t.proteger(5, true);
    const mia = await t.orden(t.jefe);
    const a = (await t.pedir(1, { as: t.jefe, orden_id: mia })).data;
    expect(a.vale).toBe(false);
    expect((await t.decidir(a.id, true)).status).toBe(403);
    expect((await t.decidir(a.id, true, t.otro)).status).toBe(200);
    expect((await t.sacar(1, { as: t.jefe, orden: mia })).status).toBe(201);
    const suya = await t.orden(t.otro);
    const b = (await t.pedir(1, { orden_id: suya })).data;
    await t.decidir(b.id, true, t.otro);
    expect((await t.sacar(1, { as: t.otro, orden: suya })).status).toBe(409);
  });

  it('caduca, se rechaza y se retira', async () => {
    const t = await taller();
    await t.proteger(5);
    expect((await t.pedir(1, { hasta: dia(-1) })).status).toBe(400);
    const no = (await t.pedir(1)).data.id;
    await t.decidir(no, false);
    expect((await t.decidir(no, true)).status).toBe(409);
    expect((await t.sacar(1)).status).toBe(409);
    // Quien lleva el almacén lo da directamente.
    const { id, vale } = (await t.pedir(1, { as: t.jefe })).data;
    expect(vale).toBe(true);
    await t.s.db.prepare('UPDATE autorizaciones_protegido SET hasta = ? WHERE id = ?').bind(dia(-1), id).run();
    expect((await t.sacar(1)).status).toBe(409);
    await t.s.db.prepare('UPDATE autorizaciones_protegido SET hasta = ? WHERE id = ?').bind(dia(0), id).run();
    const retirar = () =>
      t.s.api('POST', '/api/almacen/protegido/autorizaciones/{id}/retirar', {
        ...{ as: t.jefe, params: { id }, body: { motivo: 'Ya no' } },
      });
    expect((await retirar()).status).toBe(200);
    expect((await retirar()).status).toBe(409);
    expect((await t.sacar(1)).status).toBe(409);
    // Con cero deja de estar protegido, y queda lo que había.
    expect((await t.proteger(0)).status).toBe(200);
    expect((await t.ver()).antes[0]).toMatchObject({ cantidad: 5, motivo: 'Para el torno' });
    expect((await t.sacar(1)).status).toBe(201);
  });

  it('reservar de lo protegido pide el mismo permiso, y se vuelve a mirar al sacarlo', async () => {
    const t = await taller();
    await t.proteger(3);
    expect((await t.reservar(2)).status).toBe(201);
    const otra = await t.orden();
    expect((await t.reservar(1, otra)).status).toBe(409);
    const { id } = (await t.pedir(1, { as: t.jefe, orden_id: otra })).data;
    expect((await t.reservar(1, otra)).status).toBe(201);
    expect((await t.ver()).articulos[0]).toMatchObject({ libre: 0, reservado: 3, comprometido: 1, con_permiso: 2 });
    await t.s.api('POST', '/api/almacen/protegido/autorizaciones/{id}/retirar', {
      ...{ as: t.jefe, params: { id }, body: { motivo: 'Ya no' } },
    });
    await t.sacar(2);
    expect((await t.sacar(1, { orden: otra })).status).toBe(409);
  });

  it('no se reserva lo de otra empresa sin su permiso', async () => {
    const t = await taller();
    const dueno = (
      await t.s.api('POST', '/api/proveedores', {
        ...{ as: t.admin, body: { codigo: 'CLI', nombre: 'Cliente', homologado: true } },
      })
    ).data.id;
    const suyo = (
      await t.s.api('POST', '/api/almacen/almacenes', {
        ...{ as: t.admin, body: { codigo: 'AJE', nombre: 'Ajeno', tipo: 'terceros', propietario_id: dueno } },
      })
    ).data.id;
    await t.entra(4, suyo);
    expect((await t.reservar(6)).status).toBe(409);
    await t.s.api('POST', '/api/almacen/ajeno/permisos', {
      ...{ as: t.jefe, body: { almacen_id: suyo, repuesto_id: t.r, cantidad: 1, desde: dia(0), documento: 'Correo' } },
    });
    expect((await t.reservar(6)).status).toBe(201);
    expect((await t.reservar(7)).status).toBe(409);
  });

  it('cada organización protege lo suyo', async () => {
    const t = await taller();
    await t.proteger(3);
    const org = await t.s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const fuera = await t.s.persona({ rol: 'responsable', organizacion_id: org });
    const d = await t.ver(fuera);
    expect([d.articulos, d.autorizaciones, d.antes]).toEqual([[], [], []]);
    const { id } = (await t.pedir(1)).data;
    expect((await t.decidir(id, true, fuera)).status).toBe(404);
  });
});
