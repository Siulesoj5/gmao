import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** El código que pone el programa al dar de alta sin escribirlo. */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const poner = (body: object, as = admin) => s.request('PUT', '/api/codigos-automaticos', { as, body });
  const siguientes = async () =>
    (await s.api('GET', '/api/codigos-automaticos', { as: admin })).data.map((x) => x.siguiente);
  const maquina = (codigo: string) =>
    s.request('POST', '/api/activos', { as: admin, body: { codigo, nombre: 'Torno', clase_id: 1 } });
  const codigos = async () => (await s.api('GET', '/api/activos', { as: admin })).data.map((m) => m.codigo);
  return { s, admin, poner, siguientes, maquina, codigos };
}

describe('códigos automáticos', () => {
  it('sin decir nada hay que escribirlo; después, el programa pone el siguiente', async () => {
    const { s, admin, poner, siguientes, maquina, codigos } = await preparar();
    expect(await siguientes()).toEqual([null, null, null]);
    expect((await maquina('')).status).toBe(400);
    expect((await poner({ clase: 'activo', activo: true, prefijo: 'MAQ2' })).status).toBe(400);
    expect((await poner({ clase: 'activo', activo: true, prefijo: 'maq-', cifras: 3 })).status).toBe(200);
    expect((await maquina('')).status).toBe(201);
    // Cuentan también los escritos a mano, y los que no son de la serie no estorban.
    for (const c of ['MAQ-007', 'MAQ-9B', 'OTRA-50']) expect((await maquina(c)).status).toBe(201);
    expect((await siguientes())[0]).toBe('MAQ-008');
    expect((await maquina('')).status).toBe(201);
    expect(await codigos()).toEqual(['MAQ-001', 'MAQ-007', 'MAQ-008', 'MAQ-9B', 'OTRA-50']);
    // Un alta que falla no gasta el número.
    const mala = await s.request('POST', '/api/activos', { as: admin, body: { codigo: '', nombre: 'Sin clase' } });
    expect(mala.status).toBe(400);
    expect((await siguientes())[0]).toBe('MAQ-009');
    expect((await poner({ clase: 'activo', activo: false })).status).toBe(200);
    expect((await maquina('')).status).toBe(400);
  });

  it('un código que tuvo antes una máquina no se da a otra', async () => {
    const { s, admin, poner, siguientes, maquina } = await preparar();
    await poner({ clase: 'activo', activo: true, prefijo: 'MAQ-', cifras: 3 });
    const { id } = (await (await maquina('MAQ-005')).json()) as unknown as { id: number };
    const r = await s.request('PUT', `/api/activos/${id}`, {
      as: admin,
      body: { codigo: 'TOR-1', nombre: 'Torno', clase_id: 1, motivo: 'Etiqueta nueva' },
    });
    expect(r.status).toBe(200);
    expect((await siguientes())[0]).toBe('MAQ-006');
  });

  it('vale para repuestos y proveedores, y solo lo cambia quien administra', async () => {
    const { s, admin, poner, siguientes } = await preparar();
    const anio = new Date().getUTCFullYear();
    const jefe = await s.persona({ rol: 'responsable' });
    expect((await poner({ clase: 'repuesto', activo: true, prefijo: 'R-' }, jefe)).status).toBe(403);
    await poner({ clase: 'repuesto', activo: true, prefijo: 'R-', con_anio: true, cifras: 2 });
    await poner({ clase: 'proveedor', activo: true, prefijo: 'P-' });
    const alta = async (ruta: string, body: object) => (await s.request('POST', ruta, { as: admin, body })).status;
    expect(await alta('/api/almacen/repuestos', { codigo: '', descripcion: 'Correa', familia: 'ROD' })).toBe(201);
    expect(await alta('/api/proveedores', { codigo: '', nombre: 'Suministros' })).toBe(201);
    expect(await siguientes()).toEqual([null, `R-${anio}-02`, 'P-0002']);
  });
});
