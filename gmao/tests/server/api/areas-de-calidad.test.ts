import { expect, it } from 'vitest';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const hoy = new Date().toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const lola = await s.persona({ rol: 'responsable', nombre: 'Lola' });
  const sitio = async (nombre: string, padre: number | null) =>
    (await s.db
      .prepare('INSERT INTO ubicaciones (nombre, padre_id) VALUES (?, ?) RETURNING id')
      .bind(nombre, padre)
      .first<number>('id'))!;
  const nave = await sitio('Nave', null);
  const linea = await sitio('Linea', nave);
  const torno = await s.maquina({ codigo: 'TOR-01' });
  await s.db.prepare('UPDATE activos SET ubicacion_id = ? WHERE id = ?').bind(linea, torno).run();
  const crear = (body: object, as = admin) => s.request('POST', '/api/areas-calidad', { as, body });
  const nueva = async (extra: object = {}) => {
    const r = await s.api('POST', '/api/no-conformidades', {
      as: jefe,
      body: {
        ...{ titulo: 'Eje torcido', origen: 'trabajo', detectada: hoy, descripcion: 'X', requisito: 'Y' },
        ...{ activo_id: torno, ...extra },
      },
    });
    return (await s.api('GET', '/api/no-conformidades/{id}', { as: jefe, params: { id: r.data.id } })).data;
  };
  const areas = async () => (await s.api('GET', '/api/areas-calidad', { as: jefe })).data;
  return { s, admin, jefe, lola, nave, linea, crear, nueva, areas };
}

it('lo de una máquina va al área del sitio más cercano, y a quien responde de ella', async () => {
  const { s, jefe, lola, nave, linea, crear, nueva, areas } = await taller();
  expect((await nueva()).area).toBeNull();
  expect((await crear({ nombre: 'Toda la nave', ubicacion_id: nave })).status).toBe(201);
  expect(await nueva()).toMatchObject({ area: 'Toda la nave', responsable: null });
  await crear({ nombre: 'Mecanizado', ubicacion_id: linea, responsable_id: lola.id });
  expect(await nueva()).toMatchObject({ area: 'Mecanizado', responsable: 'Lola' });
  const avisos = await s.api('GET', '/api/notificaciones', { as: lola });
  expect(JSON.stringify(avisos.data)).toContain('Te toca llevar');

  const [cerca, lejos] = await areas();
  expect([cerca!.abiertas, lejos!.abiertas]).toEqual([1, 1]);
  // Elegida a mano, manda. Y se puede cambiar después.
  const x = await nueva({ area_id: lejos!.id });
  expect(x.area).toBe('Toda la nave');
  const r = await s.request('PUT', `/api/no-conformidades/${x.id}`, { as: jefe, body: { ...x, area_id: cerca!.id } });
  expect(r.status).toBe(200);
  const panel = await s.api('GET', '/api/calidad', { as: jefe });
  expect(panel.data.pareto.area[0]).toMatchObject({ clave: 'Mecanizado', valor: 2 });
});

it('fuera de sus fechas no se usa, y lo que ya la tenía la conserva', async () => {
  const { s, admin, jefe, linea, crear, nueva, areas } = await taller();
  const ayer = sumarDias(hoy, -1);
  const vieja = { nombre: 'Mecanizado', ubicacion_id: linea, desde: sumarDias(hoy, -30) };
  await crear(vieja);
  const x = await nueva();
  const [a] = await areas();
  await s.request('PUT', `/api/areas-calidad/${a!.id}`, { as: admin, body: { ...vieja, hasta: ayer } });
  expect((await areas())[0]!.vigente).toBe(false);
  expect((await nueva()).area).toBeNull();
  const igual = await s.request('PUT', `/api/no-conformidades/${x.id}`, { as: jefe, body: { ...x, titulo: 'Otro' } });
  expect(igual.status).toBe(200);
  const sin = await nueva();
  const r = await s.request('PUT', `/api/no-conformidades/${sin.id}`, { as: jefe, body: { ...sin, area_id: a!.id } });
  expect(r.status).toBe(400);

  expect((await crear({ nombre: 'mecanizado' })).status).toBe(409);
  expect((await crear({ nombre: 'Otra', desde: hoy, hasta: ayer })).status).toBe(400);
  expect((await crear({ nombre: 'Otra', ubicacion_id: 999 })).status).toBe(400);
  expect((await crear({ nombre: 'Otra' }, jefe)).status).toBe(403);
});
