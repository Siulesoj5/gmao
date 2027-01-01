import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

it('el presupuesto se reparte por meses, y una vez aprobado hay que decir por qué se cambia', async () => {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const pct = [5, 5, 5, 5, 5, 5, 5, 45, 5, 5, 5, 5];
  const poner = async (meses: unknown, motivo = '', as = admin) =>
    (await s.request('PUT', '/api/costes/presupuestos/meses', { as, body: { anio: 2026, meses, motivo } })).status;
  const ver = async () => (await s.api('GET', '/api/costes', { as: admin, query: { anio: 2026 } })).data;
  const importes = async () => (await ver()).por_mes.map((m) => m.presupuesto);
  await s.api('PUT', '/api/costes/presupuestos', { as: admin, body: { anio: 2026, activo_id: null, importe: 12000 } });
  expect(await importes()).toEqual(Array(12).fill(1000));

  expect(await poner(pct, '', tec)).toBe(403);
  expect(await poner([...pct.slice(0, 11), 4])).toBe(400);
  expect(await poner(pct.slice(0, 11))).toBe(400);
  expect(await poner(pct)).toBe(200);
  // 12.000 € al 5 % y, en agosto, al 45 %.
  expect(await importes()).toEqual([600, 600, 600, 600, 600, 600, 600, 5400, 600, 600, 600, 600]);
  expect((await ver()).meses_pct).toEqual(pct);

  await s.api('POST', '/api/costes/presupuestos/aprobar', { as: admin, body: { anio: 2026 } });
  expect(await poner(null)).toBe(400);
  expect(await poner(null, 'La parada pasa a marzo')).toBe(200);
  expect((await ver()).meses_pct).toBeNull();
  expect(await importes()).toEqual(Array(12).fill(1000));
});
