import { describe, expect, it } from 'vitest';
import {
  importeDe,
  permisoParaDecidir,
  puedeDecidir,
  situacion,
} from '../../../apps/server/src/features/almacen/domain/solicitudes.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const pieza = async (codigo: string, mas = {}) =>
    (
      await s.api('POST', '/api/almacen/repuestos', {
        as: jefe,
        body: { codigo, descripcion: `Pieza ${codigo}`, precio: 10, ...mas },
      })
    ).data.id;
  const a = await pieza('A-1');
  const b = await pieza('B-1', { revisar_al_recibir: true });
  const proveedor = (await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'NOR', nombre: 'Norte' } }))
    .data.id;
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/almacen/solicitudes/{id}', { as, params: { id } })).data;
  type Linea = { repuesto_id?: number; descripcion?: string; cantidad: number; precio?: number };
  const pedir = (lineas: Linea[], as = tec) =>
    s.api('POST', '/api/almacen/solicitudes', { as, body: { motivo: 'Se ha roto', lineas } });
  const decidir = (id: number, body: object, as = jefe) =>
    s.api('POST', '/api/almacen/solicitudes/{id}/decision', { as, params: { id }, body: body as never });
  const comprar = (id: number, lineas: object[], as = jefe) =>
    s.api('POST', '/api/almacen/solicitudes/{id}/pedir', { as, params: { id }, body: { lineas } as never });
  const accion = (id: number, que: 'enviar' | 'cancelar') =>
    s.api('POST', '/api/almacen/pedidos/{id}/acciones', { as: jefe, params: { id }, body: { accion: que } });
  const pedido = async (id: number) =>
    (await s.api('GET', '/api/almacen/pedidos/{id}', { as: jefe, params: { id } })).data;
  const recibir = (id: number, lineas: object[], incidencia = '') =>
    s.api('POST', '/api/almacen/pedidos/{id}/recepcion', {
      as: jefe,
      params: { id },
      body: { almacen_id: gen, lineas, incidencia } as never,
    });
  const articulo = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data;
  const avisos = async (id: number) =>
    (
      await s.db
        .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ? ORDER BY id')
        .bind(id)
        .all<{ texto: string }>()
    ).results.map((x) => x.texto);
  return {
    ...{ s, admin, jefe, tec, a, b, proveedor, gen, ver, pedir, decidir, comprar, accion, pedido },
    recibir,
    articulo,
    avisos,
  };
}

describe('reglas de las solicitudes de compra', () => {
  it('suma lo que cuesta y dice quién decide', () => {
    // 3 × 1,10 + 2 × 0,35 = 4,00
    expect(
      importeDe([
        { cantidad: 3, precio: 1.1 },
        { cantidad: 2, precio: 0.35 },
      ]),
    ).toBe(4);
    const lleva = (p: string) => p === 'almacen.gestionar';
    expect(puedeDecidir({ importe: 499.99, propia: false }, 500, lleva)).toBe(true);
    expect(puedeDecidir({ importe: 500, propia: false }, 500, lleva)).toBe(false);
    expect(puedeDecidir({ importe: 1, propia: true }, 500, lleva)).toBe(false);
    expect(puedeDecidir({ importe: 9000, propia: true }, 500, () => true)).toBe(true);
    expect(permisoParaDecidir(0, 0)).toBe('compras.aprobar');
  });
  it('dice cómo va', () => {
    const de = (aprobada: number, pedida: number, recibida: number) =>
      situacion({ estado: 'aprobada', aprobada, pedida, recibida });
    expect([de(5, 0, 0), de(5, 3, 3), de(5, 5, 3), de(5, 5, 5)]).toEqual([
      'aprobada',
      'aprobada',
      'pedida',
      'recibida',
    ]);
    expect(situacion({ estado: 'rechazada', aprobada: 0, pedida: 0, recibida: 0 })).toBe('rechazada');
  });
});

describe('solicitudes de compra', () => {
  it('se pide, se aprueba una parte y no se compra más de lo aprobado', async () => {
    const { s, jefe, tec, a, proveedor, ver, pedir, decidir, comprar, accion, pedido, avisos } = await taller();
    expect((await pedir([{ descripcion: 'Un gato hidráulico', cantidad: 1 }])).status).toBe(400);
    const { id } = (
      await pedir([
        { repuesto_id: a, cantidad: 5 },
        { descripcion: 'Un gato hidráulico', cantidad: 2, precio: 100 },
      ])
    ).data;
    expect((await avisos(jefe.id)).some((t) => t.includes(`Solicitud de compra ${id}`))).toBe(true);
    const antes = await ver(id);
    expect(antes).toMatchObject({ importe: 250, situacion: 'pendiente', puede_decidir: true });
    const [uno, dos] = antes.lineas;
    expect((await ver(id, tec)).puede_decidir).toBe(false);
    expect((await decidir(id, { decision: 'aprobar' }, tec)).status).toBe(403);
    const parte = [{ linea_id: dos!.id, cantidad: 1 }];
    expect((await decidir(id, { decision: 'aprobar', lineas: parte })).status).toBe(400);
    const de_mas = [{ linea_id: dos!.id, cantidad: 3 }];
    expect((await decidir(id, { decision: 'aprobar', comentario: 'x', lineas: de_mas })).status).toBe(400);
    expect((await decidir(id, { decision: 'aprobar', comentario: 'Con uno basta', lineas: parte })).status).toBe(200);
    expect((await decidir(id, { decision: 'rechazar', comentario: 'x' })).status).toBe(409);
    expect((await avisos(tec.id)).at(-1)).toContain('Aprobada en parte');
    expect((await ver(id)).pasos.map((p) => p.paso)).toEqual(['enviada', 'aprobada']);

    const linea = (l: { id: number }, cantidad: number, mas = {}) => ({
      linea_id: l.id,
      proveedor_id: proveedor,
      cantidad,
      ...mas,
    });
    expect((await comprar(id, [linea(uno!, 6)])).status).toBe(409);
    expect((await comprar(id, [linea(dos!, 1)])).status).toBe(400);
    expect((await comprar(id, [linea(uno!, 2)], tec)).status).toBe(403);
    const p1 = (await comprar(id, [linea(uno!, 3)])).data.pedidos[0]!.id;
    expect((await ver(id)).lineas.map((l) => l.por_pedir)).toEqual([2, 1]);
    const p2 = (await comprar(id, [linea(uno!, 2), linea(dos!, 1, { repuesto_id: a })])).data.pedidos[0]!.id;
    expect(p2).toBe(p1);
    expect((await pedido(p1)).lineas.map((l) => [l.cantidad, l.solicitud_id])).toEqual([
      [3, id],
      [2, id],
      [1, id],
    ]);
    expect((await ver(id)).situacion).toBe('pedida');
    expect((await s.api('POST', '/api/almacen/solicitudes/{id}/cancelar', { as: tec, params: { id } })).status).toBe(
      409,
    );
    // Si se cancela el pedido, vuelve a estar por pedir.
    await accion(p1, 'cancelar');
    expect(await ver(id)).toMatchObject({ situacion: 'aprobada', puede_cancelar: true });
    expect((await s.api('POST', '/api/almacen/solicitudes/{id}/cancelar', { as: tec, params: { id } })).status).toBe(
      200,
    );
  });

  it('desde el importe de la organización la decide quien aprueba las compras, y la propia no la decide uno', async () => {
    const { s, admin, jefe, tec, a, ver, pedir, decidir, avisos } = await taller();
    const cara = (await pedir([{ repuesto_id: a, cantidad: 50 }])).data.id;
    expect((await decidir(cara, { decision: 'aprobar' })).status).toBe(403);
    expect((await avisos(admin.id)).length).toBeGreaterThan(0);
    expect((await avisos(jefe.id)).length).toBe(0);
    expect((await decidir(cara, { decision: 'aprobar' }, admin)).status).toBe(200);
    const propia = (await pedir([{ repuesto_id: a, cantidad: 1 }], jefe)).data.id;
    expect((await decidir(propia, { decision: 'aprobar' })).status).toBe(403);
    // Rechazada, se corrige y vuelve a quedar por decidir. Otro técnico no la toca.
    const id = (await pedir([{ repuesto_id: a, cantidad: 4 }])).data.id;
    expect((await decidir(id, { decision: 'rechazar' })).status).toBe(400);
    await decidir(id, { decision: 'rechazar', comentario: 'Pide menos' });
    const otro = await s.persona({ rol: 'tecnico' });
    const corregir = (as: typeof tec) =>
      s.api('PUT', '/api/almacen/solicitudes/{id}', {
        as,
        params: { id },
        body: { motivo: 'Con dos vale', lineas: [{ repuesto_id: a, cantidad: 2 }] },
      });
    expect((await corregir(otro)).status).toBe(409);
    expect((await corregir(tec)).status).toBe(200);
    expect(await ver(id)).toMatchObject({ situacion: 'pendiente', importe: 20 });
    expect((await ver(id)).pasos.map((p) => p.paso)).toEqual(['enviada', 'rechazada', 'corregida']);
  });
});

describe('revisar lo que llega', () => {
  it('no cuenta hasta aceptarlo; lo rechazado se repone y se avisa a quien lo pidió', async () => {
    const t = await taller();
    const { s, jefe, tec, b, proveedor, gen, ver, pedido, articulo } = t;
    const { id } = (await t.pedir([{ repuesto_id: b, cantidad: 10 }])).data;
    await t.decidir(id, { decision: 'aprobar' });
    const l = (await ver(id)).lineas[0]!;
    const pid = (await t.comprar(id, [{ linea_id: l.id, proveedor_id: proveedor, cantidad: 10 }])).data.pedidos[0]!.id;
    await t.accion(pid, 'enviar');
    const linea_id = (await pedido(pid)).lineas[0]!.id;
    expect((await t.recibir(pid, [{ linea_id, cantidad: 12 }])).status).toBe(400);
    expect((await t.recibir(pid, [{ linea_id, cantidad: 10 }])).data).toMatchObject({
      estado: 'recibido',
      por_revisar: 1,
    });
    expect(await articulo(b)).toMatchObject({ existencias: 0, en_revision: 10, en_camino: 0 });
    expect((await ver(id)).situacion).toBe('pedida');
    const lista = async () => (await s.api('GET', '/api/almacen/revisiones', { as: tec })).data;
    const rev = (await lista())[0]!;
    const decidir = (body: object, as = jefe, cual = rev.id) =>
      s.api('POST', '/api/almacen/revisiones/{id}/decision', { as, params: { id: cual }, body: body as never });
    expect((await decidir({ aceptada: 10 }, tec)).status).toBe(403);
    expect((await decidir({ aceptada: 11 })).status).toBe(400);
    expect((await decidir({ aceptada: 7, destino: 'reponer' })).status).toBe(400);
    expect((await decidir({ aceptada: 7, comentario: 'Oxidadas' })).status).toBe(400);
    expect((await decidir({ aceptada: 7, comentario: 'Oxidadas', destino: 'reponer' })).status).toBe(200);
    expect((await decidir({ aceptada: 7 })).status).toBe(409);
    expect(await articulo(b)).toMatchObject({ existencias: 7, en_revision: 0, en_camino: 3 });
    expect(await pedido(pid)).toMatchObject({ estado: 'parcial', incidencia: 'No valen 3 de B-1: Oxidadas.' });
    expect((await t.avisos(tec.id)).at(-1)).toBe('Ha llegado lo que pediste: 7 de Pieza B-1');
    await t.recibir(pid, [{ linea_id, cantidad: 3 }]);
    await decidir({ aceptada: 0, comentario: 'Rotas', destino: 'desechar' }, jefe, (await lista())[0]!.id);
    expect(await articulo(b)).toMatchObject({ existencias: 7, en_revision: 0, en_camino: 0 });
    expect((await pedido(pid)).lineas[0]).toMatchObject({ recibida: 10, devuelta: 3 });

    const devolver = (cantidad: number, reponer: boolean) =>
      s.api('POST', '/api/almacen/pedidos/{id}/devolucion', {
        as: jefe,
        params: { id: pid },
        body: { linea_id, almacen_id: gen, cantidad, motivo: 'Medida mala', reponer },
      });
    expect((await devolver(8, false)).status).toBe(409);
    expect((await devolver(2, false)).status).toBe(200);
    expect((await devolver(1, true)).status).toBe(200);
    expect(await articulo(b)).toMatchObject({ existencias: 4, en_camino: 1 });
    expect((await pedido(pid)).lineas[0]).toMatchObject({ recibida: 9, devuelta: 5 });
  });

  it('al devolver, el precio medio vuelve al de antes', async () => {
    const t = await taller();
    const mover = (cantidad: number, precio: number) =>
      t.s.api('POST', '/api/almacen/movimientos', {
        as: t.jefe,
        body: { tipo: 'entrada', repuesto_id: t.a, almacen_id: t.gen, cantidad, precio },
      });
    await mover(10, 2);
    const { id } = (
      await t.s.api('POST', '/api/almacen/pedidos', {
        as: t.jefe,
        body: { proveedor_id: t.proveedor, lineas: [{ repuesto_id: t.a, cantidad: 10, precio: 4 }] },
      })
    ).data;
    await t.accion(id, 'enviar');
    const linea_id = (await t.pedido(id)).lineas[0]!.id;
    await t.recibir(id, [{ linea_id, cantidad: 10 }]);
    // (10 × 2 + 10 × 4) / 20 = 3
    expect((await t.articulo(t.a)).precio).toBe(3);
    await t.s.api('POST', '/api/almacen/pedidos/{id}/devolucion', {
      as: t.jefe,
      params: { id },
      body: { linea_id, almacen_id: t.gen, cantidad: 10, motivo: 'No era' },
    });
    // (20 × 3 − 10 × 4) / 10 = 2
    expect(await t.articulo(t.a)).toMatchObject({ precio: 2, existencias: 10 });
  });
});
