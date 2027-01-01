import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** Un torno con una fuga reparada por fuera el 10 de mayo y un aviso de la misma fuga el 20 de junio de 2026. */
async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const admin = await s.persona({ rol: 'administrador' });
  const prod = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const fresa = await s.maquina({ codigo: 'FRE-01' });
  await s.db.prepare("INSERT INTO proveedores (id, codigo, nombre) VALUES (90, 'HID', 'Hidráulica Sur')").run();
  const modo = (await s.db.prepare('SELECT codigo FROM tax_modos ORDER BY codigo LIMIT 1').first<string>('codigo'))!;
  const orden = async (x: {
    creada: string;
    fin?: string;
    activo?: number;
    modo?: string | null;
    proveedor?: number;
  }) =>
    Number(
      (
        await s.db
          .prepare(
            `INSERT INTO ordenes (activo_id, tipo, estado, titulo, solicitante_id, creada, fin, modo, proveedor_id,
               trabajo_realizado) VALUES (?, 'correctiva', ?, 'Fuga de aceite', ?, ?, ?, ?, ?, 'Cambiada la junta')`,
          )
          .bind(
            ...[x.activo ?? torno, x.fin ? 'cerrada' : 'aviso', prod.id, x.creada, x.fin ?? null],
            ...[x.modo === undefined ? modo : x.modo, x.proveedor ?? null],
          )
          .run()
      ).meta.last_row_id,
    );
  const antes = await orden({ creada: '2026-05-09 08:00:00', fin: '2026-05-10 10:00:00', proveedor: 90 });
  const ahora = await orden({ creada: '2026-06-20 08:00:00' });
  const ver = async (id = ahora, as = jefe) =>
    (await s.api('GET', '/api/ordenes/{id}/antecedentes', { as, params: { id } })).data;
  const garantia = async (id: number, hasta: string, as = admin) =>
    (await s.request('POST', `/api/ordenes/${id}/garantia`, { as, body: { hasta } })).status;
  return { s, jefe, admin, prod, torno, fresa, orden, antes, ahora, ver, garantia };
}

describe('averías que vuelven', () => {
  it('dice si ya había pasado en esa máquina, hace cuánto y cómo se arregló', async () => {
    const t = await taller();
    // No cuentan: otra máquina, sin nada en común, hace más de un año o posterior.
    await t.orden({ creada: '2026-05-01 08:00:00', fin: '2026-05-02 08:00:00', activo: t.fresa });
    await t.orden({ creada: '2026-05-01 08:00:00', fin: '2026-05-02 08:00:00', modo: null });
    await t.orden({ creada: '2025-05-01 08:00:00', fin: '2025-05-02 08:00:00' });
    await t.orden({ creada: '2026-06-25 08:00:00', fin: '2026-06-26 08:00:00' });
    const d = await t.ver();
    expect(d.veces).toBe(1);
    // Del 10 de mayo al 20 de junio van 41 días.
    expect(d.lista).toMatchObject([
      { id: t.antes, dias: 41, mismo_modo: true, mismo_elemento: false, trabajo_realizado: 'Cambiada la junta' },
    ]);
    // Quien avisó ve su aviso, no las otras órdenes.
    expect((await t.ver(t.ahora, t.prod)).lista).toEqual([]);
  });

  it('la garantía de la reparación sale en la avería siguiente y entre las de la máquina', async () => {
    const t = await taller();
    expect(await t.garantia(t.antes, '2026-11-10', t.prod)).toBe(403);
    expect(await t.garantia(t.ahora, '2026-11-10')).toBe(409);
    expect(await t.garantia(t.antes, '2026-05-10')).toBe(400);
    expect((await t.ver(t.antes, t.admin)).puede_garantia).toBe(true);
    expect(await t.garantia(t.antes, '2026-11-10')).toBe(201);
    expect(await t.garantia(t.antes, '2026-12-10')).toBe(409);
    expect(await t.ver(t.antes, t.admin)).toMatchObject({ puede_garantia: false, garantia: { hasta: '2026-11-10' } });
    const [x] = (await t.ver()).lista;
    expect(x!.garantia_id).not.toBeNull();
    const { data } = await t.s.api('GET', '/api/ordenes/{id}', { as: t.jefe, params: { id: t.ahora } });
    expect(data.cobertura.posibles.map((y) => y.proveedor)).toEqual(['Hidráulica Sur']);
    // En diciembre ya no vale.
    const tarde = await t.orden({ creada: '2026-12-20 08:00:00' });
    expect((await t.ver(tarde)).lista.every((y) => y.garantia_id === null)).toBe(true);
  });
});
