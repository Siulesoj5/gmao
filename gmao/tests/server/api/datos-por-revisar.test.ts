import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const m = await s.maquina();
  const sql = (q: string, ...args: (string | number | null)[]) =>
    s.db
      .prepare(q)
      .bind(...args)
      .run();
  const orden = async (titulo: string, mas: Record<string, string | number | null> = {}) => {
    const f: Record<string, string | number | null> = {
      ...{ activo_id: m, tipo: 'correctiva', estado: 'cerrada', titulo, modalidad: 'diferido' },
      ...{ creada: '2026-12-01 08:00:00', inicio: '2026-12-01 09:00:00', fin: '2026-12-01 10:00:00' },
      ...{ horas_parada: 2, ...mas },
    };
    const r = await sql(
      `INSERT INTO ordenes (${Object.keys(f).join(', ')}) VALUES (${Object.keys(f)
        .map(() => '?')
        .join(', ')})`,
      ...Object.values(f),
    );
    return Number(r.meta.last_row_id);
  };
  const ver = async (as = jefe) => {
    const { data } = await s.api('GET', '/api/indicadores/datos', { as });
    return new Map(data.comprobaciones.map((c) => [c.clave, c.lista.filter((x) => !x.buena).map((x) => x.objeto_id)]));
  };
  const decir = (body: Record<string, unknown>, as = jefe) =>
    s.api('PUT', '/api/indicadores/datos', { as, body: body as { regla: string; objeto_id: number } });
  return { s, jefe, ana, m, sql, orden, ver, decir };
}

describe('datos por revisar', () => {
  it('encuentra lo imposible y lo repetido, y no lo que está bien', async () => {
    const t = await taller();
    const bien = await t.orden('Correa rota');
    const reves = await t.orden('Fuga', { inicio: '2026-12-01 11:00:00' });
    // Duró 2 horas: con el margen de un día caben 26 de parada, pero no 27.
    await t.orden('Ruido', { horas_parada: 26 });
    const larga = await t.orden('Humo', { horas_parada: 27 });
    const otra = await t.orden('  correa ROTA ', { creada: '2026-12-02 07:59:00', fin: '2026-12-02 10:00:00' });
    await t.orden('Correa rota', { creada: '2026-12-05 08:00:00', fin: '2026-12-05 10:00:00' });
    await t.orden('Correa rota', { creada: '2026-12-01 09:00:00', parte_de: bien });
    const r = await t.ver();
    expect(r.get('fechas_al_reves')).toEqual([reves]);
    expect(r.get('parada_larga')).toEqual([larga]);
    expect(r.get('averia_repetida')).toEqual([otra]);
  });

  it('suma las horas de un día y cuenta máquinas paradas, series y planes', async () => {
    const t = await taller();
    const [a, b] = [await t.orden('Uno'), await t.orden('Dos')];
    const hoy = new Date().toISOString().slice(0, 10);
    for (const [o, h] of [
      [a, 9],
      [b, 8],
    ] as const)
      await t.sql(
        'INSERT INTO orden_partes (orden_id, usuario_id, fecha, horas) VALUES (?, ?, ?, ?)',
        o,
        t.ana.id,
        hoy,
        h,
      );
    await t.sql('INSERT INTO usos (activo_id, fecha, horas) VALUES (?, ?, 24), (?, ?, 1)', t.m, hoy, t.m, hoy);
    const m2 = await t.s.maquina();
    const m3 = await t.s.maquina();
    await t.sql("UPDATE activos SET numero_serie = 'S-1' WHERE id IN (?, ?)", t.m, m2);
    await t.sql("UPDATE activos SET estado = 'parada' WHERE id = ?", m2);
    await t.sql("INSERT INTO usos (activo_id, fecha, horas) VALUES (?, '2026-01-01', 5)", m3);
    const r = await t.ver();
    expect(r.get('horas_persona')).toHaveLength(1);
    expect(r.get('horas_maquina')).toHaveLength(1);
    expect(r.get('serie_repetida')).toEqual([m2]);
    expect(r.get('parada_sin_averia')).toEqual([m2]);
    expect(r.get('sin_uso')).toEqual([m3]);
    await t.sql("UPDATE activos SET estado = 'baja' WHERE id = ?", m3);
    const plan = await t.sql(
      "INSERT INTO planes (activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha) VALUES (?, 'Engrase', 'dias', 30, '2026-12-01')",
      m3,
    );
    expect((await t.ver()).get('plan_de_baja')).toEqual([Number(plan.meta.last_row_id)]);
  });

  it('se encarga a alguien, se da por bueno con motivo y desaparece al corregirlo', async () => {
    const t = await taller();
    const o = await t.orden('Sin horas', { horas_parada: null });
    const dato = { regla: 'sin_parada', objeto_id: o };
    expect((await t.decir({ ...dato, responsable_id: t.ana.id })).status).toBe(200);
    const aviso = await t.s.db
      .prepare('SELECT enlace FROM notificaciones WHERE usuario_id = ?')
      .bind(t.ana.id)
      .first<{ enlace: string }>();
    expect(aviso?.enlace).toBe('/indicadores/datos');
    expect((await t.decir({ ...dato, buena: true })).status).toBe(400);
    expect((await t.decir({ ...dato, buena: true, motivo: 'No se paró' })).status).toBe(200);
    expect((await t.ver()).get('sin_parada')).toEqual([]);
    expect((await t.decir({ ...dato }, t.ana)).status).toBe(403);
    await t.sql('UPDATE ordenes SET horas_parada = 0 WHERE id = ?', o);
    expect((await t.decir({ ...dato })).status).toBe(409);
    expect((await t.decir({ regla: 'otra', objeto_id: o })).status).toBe(400);
  });

  it('cada organización ve lo suyo', async () => {
    const t = await taller();
    await t.orden('Fuga', { inicio: '2026-12-01 11:00:00' });
    const organizacion_id = await t.s.organizacion();
    const fuera = await t.s.persona({ rol: 'responsable', organizacion_id });
    expect([...(await t.ver(fuera)).values()].flat()).toEqual([]);
  });
});
