import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const montar = async () => {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const anadir = async (lista: 'especialidades' | 'centros_coste' | 'inspecciones', body: object) =>
    s.request('POST', `/api/maestros/${lista}`, { as: admin, body });
  const filas = async (lista: 'especialidades' | 'inspecciones') =>
    (await s.api('GET', '/api/maestros/{lista}', { as: admin, params: { lista } })).data;
  const baja = (ruta: string, nombre: string) =>
    s.request('PUT', `/api/maestros/${ruta}`, { as: admin, body: { nombre, activo: false } });
  return { s, admin, anadir, filas, baja };
};

describe('códigos en uso de las tablas maestras', () => {
  it('una especialidad que solo usa una gama cuenta como usada y no se borra', async () => {
    const { s, admin, anadir, filas } = await montar();
    await anadir('especialidades', { codigo: 'sol', nombre: 'Soldadura' });
    const gama = await s.request('POST', '/api/gamas', {
      as: admin,
      body: { codigo: 'G1', nombre: 'Gama', especialidad: 'sol', tareas: [], repuestos: [] },
    });
    expect(gama.status).toBe(201);
    expect((await filas('especialidades')).filas.find((f) => f.codigo === 'sol')!.usos).toBe(1);
    expect((await s.request('DELETE', '/api/maestros/especialidades/sol', { as: admin })).status).toBe(409);
  });

  it('una ficha con un código dado de baja se puede seguir guardando, pero no elegirlo de nuevo', async () => {
    const { s, admin, anadir, baja } = await montar();
    await anadir('centros_coste', { codigo: 'L1', nombre: 'Línea 1' });
    await anadir('especialidades', { codigo: 'sol', nombre: 'Soldadura' });
    const clases = (await s.api('GET', '/api/taxonomia', { as: admin })).data.clases;
    const maquina = { codigo: 'M1', nombre: 'Máquina', clase_id: clases[0]!.id, centro_coste: 'L1' };
    const a = await s.request('POST', '/api/activos', { as: admin, body: maquina });
    const { id } = await a.json();
    const gama = { codigo: 'G1', nombre: 'Gama', especialidad: 'sol', tareas: [], repuestos: [] };
    const { id: gama_id } = await (await s.request('POST', '/api/gamas', { as: admin, body: gama })).json();
    const plan = {
      activo_id: id,
      titulo: 'Engrase',
      frecuencia_tipo: 'dias',
      frecuencia_valor: 30,
      ultima_fecha: '2026-12-01',
      especialidad: 'sol',
      gama_id,
    };
    const { id: plan_id } = await (await s.request('POST', '/api/planes', { as: admin, body: plan })).json();
    await baja('centros_coste/L1', 'Línea 1');
    await baja('especialidades/sol', 'Soldadura');

    const put = async (ruta: string, body: object) => (await s.request('PUT', ruta, { as: admin, body })).status;
    expect(await put(`/api/activos/${id}`, { ...maquina, nombre: 'Máquina de la línea' })).toBe(200);
    expect(await put(`/api/gamas/${gama_id}`, { ...gama, nombre: 'Gama nueva', activo: false })).toBe(200);
    expect(await put(`/api/planes/${plan_id}`, { ...plan, titulo: 'Engrase general' })).toBe(200);

    const otra = await s.request('POST', '/api/activos', { as: admin, body: { ...maquina, codigo: 'M2' } });
    expect(otra.status).toBe(400);
    expect((await s.request('POST', '/api/planes', { as: admin, body: plan })).status).toBe(400);
  });

  it('cada cuántos meses toca una inspección sale de la tabla y se puede cambiar', async () => {
    const { s, admin, filas } = await montar();
    const antes = await filas('inspecciones');
    expect(antes.numero).toBe('Cada (meses)');
    const bt = antes.filas.find((f) => f.codigo === 'BT')!;
    expect(bt.numero).toBe(60);
    const cambiar = (numero: unknown) =>
      s.request('PUT', '/api/maestros/inspecciones/BT', {
        as: admin,
        body: { nombre: bt.nombre, detalle: bt.detalle, numero },
      });
    expect((await cambiar(48)).status).toBe(200);
    expect((await filas('inspecciones')).filas.find((f) => f.codigo === 'BT')!.numero).toBe(48);
    expect((await cambiar(0)).status).toBe(400);
    // Cambiar solo el nombre no toca los meses.
    const nombre = { nombre: 'Baja tensión', detalle: bt.detalle };
    await s.request('PUT', '/api/maestros/inspecciones/BT', { as: admin, body: nombre });
    expect((await filas('inspecciones')).filas.find((f) => f.codigo === 'BT')!.numero).toBe(48);
  });

  it('queda en la auditoría quién añade, cambia y borra un código', async () => {
    const { s, admin, anadir } = await montar();
    await anadir('especialidades', { codigo: 'sol', nombre: 'Soldadura' });
    await s.request('PUT', '/api/maestros/especialidades/sol', { as: admin, body: { nombre: 'Soldadura y corte' } });
    await s.request('DELETE', '/api/maestros/especialidades/sol', { as: admin });
    const { data } = await s.api('GET', '/api/organizaciones/{id}/auditoria', { as: admin, params: { id: 1 } });
    const mias = data.filter((x) => x.accion.startsWith('maestros.'));
    expect(mias.map((x) => x.accion).sort()).toEqual(['maestros.alta', 'maestros.borrado', 'maestros.cambio']);
    expect(mias.find((x) => x.accion === 'maestros.cambio')!.detalle).toContain('Soldadura → Soldadura y corte');
  });
});
