import { expect, it } from 'vitest';
import { revisarAvisos } from '../../../apps/server/src/features/notificaciones/infra/revisar.ts';
import { createTestServer } from '../support/server.ts';

const DIA = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

it('una máquina sale de su sitio, se sabe dónde está y vuelve', async () => {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const id = await s.maquina({ codigo: 'GRU-1' });
  const params = { id };
  type Cuerpo = {
    donde?: string;
    persona_id?: number | null;
    proveedor_id?: number | null;
    salida?: string;
    vuelve?: string;
  };
  const sale = (mas: Cuerpo = {}, as = jefe) =>
    s.api('POST', '/api/activos/{id}/salidas', {
      ...{ as, params },
      body: { motivo: 'obra', donde: 'Nave de Ondara', persona_id: tec.id, vuelve: DIA(2), ...mas },
    });
  const ver = async () => (await s.api('GET', '/api/activos/{id}/salidas', { as: tec, params })).data;
  const fuera = async () => (await s.api('GET', '/api/activos/fuera', { as: tec })).data.map((x) => x.codigo);

  expect((await sale({}, tec)).status).toBe(403);
  for (const mala of [
    { donde: '' },
    { persona_id: null },
    { proveedor_id: 1 },
    { salida: DIA(1) },
    { vuelve: DIA(-1) },
  ])
    expect((await sale(mala)).status, JSON.stringify(mala)).toBe(400);
  expect((await sale()).status).toBe(201);
  expect((await sale()).status).toBe(409);
  expect(await fuera()).toEqual(['GRU-1']);
  const [x] = await ver();
  expect(x).toMatchObject({ donde: 'Nave de Ondara', quien: tec.nombre, vuelta: null });

  const suyos = { ...params, salida: x!.id };
  const cambiar = (vuelve: string, motivo: string) =>
    s.api('PUT', '/api/activos/{id}/salidas/{salida}', { as: jefe, params: suyos, body: { vuelve, motivo } });
  expect((await cambiar(DIA(4), '')).status).toBe(400);
  expect((await cambiar(DIA(4), 'La obra se alarga')).status).toBe(200);
  const avisados = async () =>
    (
      await s.db
        .prepare("SELECT usuario_id FROM notificaciones WHERE texto LIKE '%haber vuelto%' ORDER BY usuario_id")
        .all<{ usuario_id: number }>()
    ).results.map((n) => n.usuario_id);
  await revisarAvisos(s.db, DIA(3));
  expect(await avisados()).toEqual([]);
  await revisarAvisos(s.db, DIA(5));
  await revisarAvisos(s.db, DIA(6));
  expect(await avisados()).toEqual([jefe.id, tec.id].sort((a, b) => a - b));

  const vuelve = (como: 'bien' | 'mal', nota = '') =>
    s.api('POST', '/api/activos/{id}/salidas/{salida}/vuelta', { as: jefe, params: suyos, body: { como, nota } });
  expect((await vuelve('mal')).status).toBe(400);
  expect((await vuelve('mal', 'No arranca')).status).toBe(200);
  expect((await vuelve('bien')).status).toBe(409);
  expect(await fuera()).toEqual([]);
  // Puede volver a salir, y queda lo de antes.
  expect((await sale()).status).toBe(201);
  expect((await ver()).map((y) => y.como_vuelve)).toEqual(['', 'mal']);
});
