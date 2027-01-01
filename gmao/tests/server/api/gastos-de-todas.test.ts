import { describe, expect, it } from 'vitest';
import { segunPesos } from '../../../apps/server/src/features/costes/domain/reparto.ts';
import { repartir } from '../../../apps/web/src/lib/features/costes/comunes.ts';
import { createTestServer } from '../support/server.ts';

const ESTE = new Date().getUTCFullYear();

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const [a, b, c] = [
    await s.maquina({ codigo: 'M-1' }),
    await s.maquina({ codigo: 'M-2' }),
    await s.maquina({ codigo: 'M-3' }),
  ];
  const cargo = (importe: number, activo_id: number | null, fecha = `${ESTE}-01-01`) =>
    s.db
      .prepare(
        `INSERT INTO cargos (organizacion_id, fecha, clase, partida, concepto, importe, activo_id)
         VALUES ((SELECT organizacion_id FROM activos WHERE id = ?), ?, 'gasto', 'externo', 'Luz', ?, ?)`,
      )
      .bind(a, fecha, importe, activo_id)
      .run();
  const ver = async (as = jefe) => s.api('GET', '/api/costes/comunes', { as, query: { anio: ESTE } });
  const guardar = (clave: 'iguales' | 'gasto' | 'horas' | 'mano', mas: object = {}, as = jefe) =>
    s.api('POST', '/api/costes/comunes', { as, body: { anio: ESTE, clave, ...mas } });
  return { s, jefe, a, b, c, cargo, ver, guardar };
}

describe('gastos de todas las máquinas', () => {
  it('reparte al céntimo, igual en la pantalla que en el servidor', () => {
    // 100 entre 3 son 33,33 y sobra un céntimo, que va a la primera.
    for (const f of [segunPesos, repartir]) {
      expect(f(100, [1, 1, 1])).toEqual([33.34, 33.33, 33.33]);
      // 90 € con 20, 10 y 0 horas: 60, 30 y nada.
      expect(f(90, [20, 10, 0])).toEqual([60, 30, 0]);
      expect(f(90, [0, 0])).toEqual([0, 0]);
    }
  });

  it('a partes iguales y según lo gastado; el último guardado es el que vale', async () => {
    const t = await taller();
    await t.cargo(100, null);
    await t.cargo(5000, null, `${ESTE - 1}-06-01`);
    await t.cargo(30, t.a);
    await t.cargo(10, t.b);
    expect((await t.ver()).data).toMatchObject({
      comun: 100,
      maquinas: [{ gasto: 30 }, { gasto: 10 }, { gasto: 0 }],
      guardados: [],
    });
    expect((await t.guardar('iguales')).status).toBe(201);
    expect((await t.guardar('gasto', { motivo: 'Acordado' })).status).toBe(201);
    const g = (await t.ver()).data.guardados;
    expect(g.map((x) => x.clave)).toEqual(['gasto', 'iguales']);
    // 100 € según 30 y 10: 75 y 25. La que no ha gastado no entra.
    expect(g[0]!.partes.map((p) => p.importe)).toEqual([75, 25]);
    expect(g[1]!.partes).toHaveLength(3);
  });

  it('a mano, y si nadie tiene el dato lo dice', async () => {
    const t = await taller();
    expect((await t.guardar('iguales')).status).toBe(409);
    await t.cargo(100, null);
    expect((await t.guardar('horas')).status).toBe(409);
    expect((await t.guardar('mano')).status).toBe(400);
    expect((await t.guardar('mano', { pesos: [{ activo_id: 99999, peso: 1 }] })).status).toBe(404);
    const pesos = [
      { activo_id: t.a, peso: 60 },
      { activo_id: t.c, peso: 40 },
    ];
    expect((await t.guardar('mano', { pesos })).status).toBe(201);
    expect((await t.ver()).data.guardados[0]!.partes).toMatchObject([
      { codigo: 'M-1', importe: 60 },
      { codigo: 'M-3', importe: 40 },
    ]);
  });

  it('solo lo guarda quien lleva los costes, y cada empresa ve lo suyo', async () => {
    const t = await taller();
    await t.cargo(100, null);
    const mira = await t.s.persona({ rol: 'consulta' });
    expect((await t.guardar('iguales', {}, mira)).status).toBe(403);
    await t.guardar('iguales');
    // Quien solo ve una máquina no puede saber lo que gastan las demás.
    const suya = await t.s.persona({ rol: 'responsable' });
    await t.s.db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(suya.id, t.a).run();
    expect((await t.ver(suya)).status).toBe(403);
    expect((await t.guardar('iguales', {}, suya)).status).toBe(403);
    const org = await t.s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await t.s.persona({ rol: 'responsable', organizacion_id: org });
    expect((await t.ver(ajeno)).data).toMatchObject({ comun: 0, maquinas: [], guardados: [] });
  });
});
