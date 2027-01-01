import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const m = await s.maquina();
  const orden = async (creada: string, fin: string, horas: number) =>
    Number(
      (
        await s.db
          .prepare(
            `INSERT INTO ordenes (activo_id, tipo, estado, titulo, modalidad, creada, inicio, fin, horas_parada)
             VALUES (?, 'correctiva', 'cerrada', 'Avería', 'diferido', ?, ?, ?, ?)`,
          )
          .bind(m, creada, creada, fin, horas)
          .run()
      ).meta.last_row_id,
    );
  const ver = async (as = jefe) => (await s.api('GET', '/api/costes/paradas', { as, query: { anio: 2026 } })).data;
  const tarifa = (mas: Record<string, unknown>, as = jefe) =>
    s.api('POST', '/api/costes/paradas/tarifas', {
      as,
      body: { activo_id: m, desde: '2026-01-01', motivo: 'Contabilidad', ...mas },
    });
  const decidir = (id: number, aprobar: boolean, as = jefe) =>
    s.api('POST', '/api/costes/paradas/tarifas/{id}/decidir', { as, params: { id }, body: { aprobar } });
  return { s, jefe, m, orden, ver, tarifa, decidir };
}

describe('coste de las paradas', () => {
  it('solo se valora con tarifa, sin contar dos veces y quitando lo recuperado', async () => {
    const t = await taller();
    const una = await t.orden('2026-05-04 08:00:00', '2026-05-04 12:00:00', 4);
    await t.orden('2026-05-04 10:00:00', '2026-05-04 15:00:00', 5);
    await t.orden('2025-05-04 10:00:00', '2025-05-04 15:00:00', 5);
    expect(await t.ver()).toMatchObject({ coste: 0, horas: 7, sin_valorar: 7 });
    expect((await t.tarifa({})).status).toBe(400);
    expect((await t.tarifa({ margen_unidad: 2 })).status).toBe(400);
    // 50 unidades por hora a 2 € son 100 €/h.
    expect((await t.tarifa({ margen_unidad: 2, unidades_hora: 50 })).data.aprobada).toBe(true);
    expect(await t.ver()).toMatchObject({ coste: 700, horas: 7, sin_valorar: 0 });
    const recuperar = (horas: number, as = t.jefe) =>
      t.s.api('PUT', '/api/costes/paradas/ordenes/{id}/recuperadas', {
        ...{ as, params: { id: una }, body: { horas, motivo: 'Turno del sábado' } },
      });
    expect((await recuperar(5)).status).toBe(400);
    expect((await recuperar(1)).status).toBe(200);
    const d = await t.ver();
    expect(d).toMatchObject({ coste: 600, horas: 6 });
    expect(d.maquinas).toMatchObject([{ paradas: 2, horas: 6, coste: 600 }]);
    // No se mezcla con lo gastado en mantenimiento.
    expect((await t.s.api('GET', '/api/costes', { as: t.jefe, query: { anio: 2026 } })).data.real).toBe(0);
  });

  it('si valida otra persona, no se usa hasta que la aprueba otra', async () => {
    const t = await taller();
    await t.orden('2026-05-04 08:00:00', '2026-05-04 12:00:00', 4);
    await t.s.db
      .prepare(
        "INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'validar_otra_persona', '1')",
      )
      .run();
    const { data } = await t.tarifa({ euros_hora: 10 });
    expect(data.aprobada).toBe(false);
    expect((await t.ver()).coste).toBe(0);
    expect((await t.decidir(data.id, true)).status).toBe(409);
    const otra = await t.s.persona({ rol: 'responsable' });
    expect((await t.decidir(data.id, true, otra)).status).toBe(200);
    expect((await t.ver()).coste).toBe(40);
    expect((await t.decidir(data.id, false, otra)).status).toBe(409);
    const mal = (await t.tarifa({ euros_hora: 99 })).data.id;
    expect((await t.decidir(mal, false)).status).toBe(200);
    expect((await t.ver()).tarifas).toHaveLength(1);
  });

  it('otra organización no la ve ni la cambia', async () => {
    const t = await taller();
    await t.orden('2026-05-04 08:00:00', '2026-05-04 12:00:00', 4);
    const fuera = await t.s.persona({ rol: 'responsable', organizacion_id: await t.s.organizacion() });
    expect(await t.ver(fuera)).toMatchObject({ paradas: [], tarifas: [] });
    expect((await t.tarifa({ euros_hora: 1 }, fuera)).status).toBe(400);
    const { id } = (await t.tarifa({ euros_hora: 1 })).data;
    expect((await t.decidir(id, false, fuera)).status).toBe(404);
  });
});
