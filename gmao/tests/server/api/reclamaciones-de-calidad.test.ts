import { describe, expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const nueva = async (titulo: string) =>
    (
      await s.api('POST', '/api/no-conformidades', {
        as: jefe,
        body: {
          ...{ titulo, origen: 'cliente', detectada: '2026-12-01' },
          ...{ descripcion: 'Mide de más', requisito: 'Plano 12' },
        },
      })
    ).data.id;
  const id = await nueva('Ejes fuera de medida');
  const reclamar = async (b: object = {}, as = jefe, nc = id) =>
    (
      await s.request('POST', `/api/no-conformidades/${nc}/reclamaciones`, {
        as,
        body: { de: 'cliente', cliente: 'Talleres Sur', texto: 'Devuelve 12 ejes', fecha: '2026-12-02', ...b },
      })
    ).status;
  const ver = async (nc = id) =>
    (await s.api('GET', '/api/no-conformidades/{id}', { as: jefe, params: { id: nc } })).data;
  const contestar = async (r: number, b: object = {}, as = jefe) =>
    (
      await s.request('PUT', `/api/no-conformidades/${id}/reclamaciones/${r}`, {
        as,
        body: { estado: 'aceptada', respuesta: 'Se hacen otros 12', contestada: '2026-12-10', ...b },
      })
    ).status;
  return { s, jefe, tec, id, nueva, reclamar, ver, contestar };
}

describe('reclamaciones por una no conformidad', () => {
  it('la de un cliente no deja cerrar hasta apuntar qué se contestó', async () => {
    const t = await taller();
    expect(await t.reclamar({}, t.tec)).toBe(403);
    expect(await t.reclamar({ cliente: '' })).toBe(400);
    expect(await t.reclamar({ fecha: '2999-01-01' })).toBe(400);
    expect(await t.reclamar({ limite: '2026-12-01' })).toBe(400);
    expect(await t.reclamar({ limite: '2026-12-15', referencia: 'R-7' })).toBe(201);
    const x = await t.ver();
    expect(x.reclamaciones).toMatchObject([{ de: 'cliente', quien: 'Talleres Sur', referencia: 'R-7' }]);
    expect(x.falta).toContain('apuntar qué se contestó a 1 reclamación');
    const r = x.reclamaciones[0]!.id;
    expect(await t.contestar(r, { respuesta: '' })).toBe(400);
    expect(await t.contestar(r, { contestada: '2026-12-01' })).toBe(400);
    expect(await t.contestar(r, {}, t.tec)).toBe(403);
    expect(await t.contestar(r)).toBe(200);
    expect(await t.contestar(r, { estado: 'rechazada' })).toBe(409);
    const y = await t.ver();
    expect(y.falta.join()).not.toContain('reclamación');
    expect(y.cambios[0]?.detalle).toBe('Reclamación aceptada: Se hacen otros 12');
  });

  it('la de un proveedor lleva el proveedor de la lista y avisa una vez al acabar el plazo', async () => {
    const t = await taller();
    const admin = await t.s.persona({ rol: 'administrador' });
    const proveedor_id = (
      await t.s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'ACN', nombre: 'Aceros Norte' } as never })
    ).data.id;
    expect(await t.reclamar({ de: 'proveedor', cliente: '' })).toBe(400);
    expect(await t.reclamar({ de: 'proveedor', cliente: '', proveedor_id: 999 })).toBe(400);
    expect(await t.reclamar({ de: 'proveedor', cliente: '', proveedor_id, limite: '2026-12-15' })).toBe(201);
    const avisos = async () =>
      (await t.s.db
        .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE 'Aceros Norte no ha%'")
        .bind(t.jefe.id)
        .first<number>('n'))!;
    await revisarAvisos(t.s.db, '2026-12-14');
    expect(await avisos()).toBe(0);
    await revisarAvisos(t.s.db, '2026-12-15');
    await revisarAvisos(t.s.db, '2026-12-16');
    expect(await avisos()).toBe(1);
  });

  it('si era repetida, la reclamación pasa a la que se queda', async () => {
    const t = await taller();
    const otra = await t.nueva('Ejes mal');
    expect(await t.reclamar()).toBe(201);
    await t.s.api('POST', '/api/no-conformidades/{id}/estado', {
      ...{ as: t.jefe, params: { id: t.id }, body: { estado: 'duplicada', duplicada_de: otra } },
    });
    expect((await t.ver(otra)).reclamaciones).toHaveLength(1);
    expect(await t.reclamar()).toBe(409);
  });
});
