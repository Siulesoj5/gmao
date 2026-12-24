import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** Ningún campo admite cualquier cosa: lo que no tiene sentido se rechaza con un mensaje que dice qué falla. */
describe('campos con sentido', () => {
  const preparar = async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const probar = async (metodo: 'POST' | 'PUT', ruta: string, body: Record<string, unknown>) =>
      (await s.request(metodo, ruta, { as: admin, body })).status;
    return { s, admin, probar };
  };

  it('un nombre hecho solo de signos no vale', async () => {
    const { probar } = await preparar();
    expect(await probar('POST', '/api/maestros/habilitaciones', { codigo: 'X', nombre: '---', detalle: '' })).toBe(400);
    expect(await probar('POST', '/api/maestros/habilitaciones', { codigo: 'GRUA', nombre: 'Gruista' })).toBe(201);
  });

  it('el teléfono y el email de un proveedor tienen que serlo', async () => {
    const { probar } = await preparar();
    const p = { nombre: 'Rodamientos', tipo: 'repuestos' };
    expect(await probar('POST', '/api/proveedores', { ...p, codigo: 'P1', telefono: 'llamar a Juan' })).toBe(400);
    expect(await probar('POST', '/api/proveedores', { ...p, codigo: 'P1', telefono: '123' })).toBe(400);
    expect(await probar('POST', '/api/proveedores', { ...p, codigo: 'P1', email: 'ventas' })).toBe(400);
    expect(
      await probar('POST', '/api/proveedores', {
        ...p,
        codigo: 'P1',
        telefono: '+34 961 234 567 ext. 12',
        email: 'ventas@ejemplo.org',
      }),
    ).toBe(201);
    // La extensión interna sola también vale; con letras detrás, no.
    expect(
      await probar('POST', '/api/proveedores', { ...p, nombre: 'Correas', codigo: 'P2', telefono: 'Ext. 2011' }),
    ).toBe(201);
    expect(
      await probar('POST', '/api/proveedores', { ...p, nombre: 'Juntas', codigo: 'P3', telefono: 'Ext. Juan' }),
    ).toBe(400);
  });

  it('las piezas y los días no llevan decimales, y el nombre de una persona no lleva números', async () => {
    const { probar } = await preparar();
    const p = { codigo: 'P1', nombre: 'Rodamientos', tipo: 'repuestos' };
    expect(await probar('POST', '/api/proveedores', { ...p, plazo_entrega_dias: 2.5 })).toBe(400);
    expect(await probar('POST', '/api/proveedores', { ...p, plazo_entrega_dias: 2 })).toBe(201);
    expect(await probar('POST', '/api/activos', { codigo: 'TOR-01', nombre: 'Torno', clase_id: 1 })).toBe(201);
    const turno = { activo_id: 1, fecha: '2026-01-15', turno: 'mañana', minutos_planificados: 480 };
    expect(await probar('POST', '/api/produccion', { ...turno, piezas: 'f' })).toBe(400);
    expect(await probar('POST', '/api/produccion', { ...turno, piezas: 10.5 })).toBe(400);
    expect(await probar('POST', '/api/produccion', { ...turno, piezas: 10 })).toBeLessThan(300);
    const persona = { email: 'ana@ejemplo.org', password: 'Clave-segura-123', rol: 'tecnico' };
    expect(await probar('POST', '/api/usuarios', { ...persona, nombre: 'Ana 3' })).toBe(400);
    expect(await probar('POST', '/api/usuarios', { ...persona, nombre: "Mª José O'Brien-Núñez" })).toBe(201);
  });

  it('las fechas de una máquina siguen un orden', async () => {
    const { probar } = await preparar();
    const m = { codigo: 'TOR-01', nombre: 'Torno', clase_id: 1 };
    const futuro = new Date().getFullYear() + 5;
    expect(await probar('POST', '/api/activos', { ...m, anio: futuro })).toBe(400);
    expect(await probar('POST', '/api/activos', { ...m, anio: 2020, fecha_puesta_servicio: '2018-01-01' })).toBe(400);
    expect(
      await probar('POST', '/api/activos', {
        ...m,
        fecha_puesta_servicio: '2021-03-01',
        garantia_hasta: '2020-03-01',
      }),
    ).toBe(400);
    expect(
      await probar('POST', '/api/activos', {
        ...m,
        anio: 2020,
        fecha_puesta_servicio: '2021-03-01',
        garantia_hasta: '2023-03-01',
      }),
    ).toBe(201);
  });

  it('la unidad de un repuesto sale de la tabla, y si falta se añade a la tabla', async () => {
    const { probar } = await preparar();
    const r = { codigo: 'ACE-1', descripcion: 'Aceite', precio: 0 };
    expect(await probar('POST', '/api/almacen/repuestos', { ...r, unidad: 'garrafa' })).toBe(400);
    const u = { codigo: 'GARRAFA', nombre: 'Garrafa', detalle: 'garrafa' };
    expect(await probar('POST', '/api/maestros/unidades', u)).toBe(201);
    expect(await probar('POST', '/api/maestros/unidades', { ...u, codigo: 'OTRA', nombre: 'Otra' })).toBe(409);
    expect(await probar('POST', '/api/almacen/repuestos', { ...r, unidad: 'garrafa' })).toBe(201);
  });

  it('el punto de pedido no puede pasar del stock máximo', async () => {
    const { probar } = await preparar();
    const r = { codigo: 'ROD-1', descripcion: 'Rodamiento', unidad: 'ud', precio: 0, stock_maximo: 10 };
    expect(await probar('POST', '/api/almacen/repuestos', { ...r, punto_pedido: 20 })).toBe(400);
    expect(await probar('POST', '/api/almacen/repuestos', { ...r, punto_pedido: 4 })).toBe(201);
  });

  it('los EPI salen de la tabla, pero se respeta lo que la máquina ya tenía', async () => {
    const { s, admin, probar } = await preparar();
    const { data } = await s.api('POST', '/api/activos', {
      as: admin,
      body: { codigo: 'FRE-01', nombre: 'Fresadora', clase_id: 2 },
    });
    const ruta = `/api/activos/${data.id}/seguridad`;
    const b = { riesgos: [], consignacion: '' };
    expect(await probar('PUT', ruta, { ...b, epis: 'lo que sea' })).toBe(400);
    expect(await probar('PUT', ruta, { ...b, epis: 'Gafas de seguridad, Calzado de seguridad' })).toBe(200);
    await s.db.prepare('UPDATE activos SET epis = ? WHERE id = ?').bind('Mandil antiguo', data.id).run();
    expect(await probar('PUT', ruta, { ...b, epis: 'Mandil antiguo, Gafas de seguridad' })).toBe(200);
  });
});
