import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** Mete una avería ya cerrada directamente en la base de datos. */
async function averia(
  s: ReturnType<typeof createTestServer>,
  o: { activo: number; creada: string; horas: number; elemento: string; parada: number; coste?: number; tec?: number },
) {
  const el = await s.db
    .prepare('SELECT id FROM tax_elementos WHERE codigo = ? LIMIT 1')
    .bind(o.elemento)
    .first<{ id: number }>();
  await s.db
    .prepare(
      `INSERT INTO ordenes (activo_id, tipo, prioridad, estado, titulo, creada, inicio, fin, trabajo_realizado,
         horas_trabajo, horas_parada, coste_materiales, elemento_id, modo, mecanismo, causa, deteccion,
         horas_uso_fallo, modalidad, asignado_id)
       VALUES (?, 'correctiva', 2, 'cerrada', 'Avería', ?, datetime(?, '+2 hours'), datetime(?, '+6 hours'), 'Hecho',
         2, ?, ?, ?, 'NOI', '2.6', '3.4', 'CO', ?, 'inmediato', ?)`,
    )
    .bind(o.activo, o.creada, o.creada, o.creada, o.parada, o.coste ?? 0, el!.id, o.horas, o.tec ?? null)
    .run();
}

describe('historial de averías', () => {
  it('tiempo entre fallos por máquina, averías repetitivas y coste con la mano de obra', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const tec = await s.persona({ rol: 'tecnico' });
    await s.db.prepare('UPDATE usuarios SET coste_hora = 25 WHERE id = ?').bind(tec.id).run();
    const torno = await s.maquina();
    const otro = await s.maquina();
    await averia(s, { activo: torno, creada: '2026-01-10 08:00:00', horas: 1000, elemento: 'ROD', parada: 6 });
    await averia(s, { activo: otro, creada: '2026-02-01 08:00:00', horas: 50, elemento: 'ROD', parada: 1 });
    await averia(s, {
      activo: torno,
      creada: '2026-03-01 08:00:00',
      horas: 1240,
      elemento: 'ROD',
      parada: 4,
      coste: 30,
      tec: tec.id,
    });
    const r = await s.api('GET', '/api/averias', { as: jefe, query: { activo_id: torno } });
    expect(r.data.filas).toHaveLength(2);
    const [ultima, primera] = r.data.filas;
    // 1240 − 1000 = 240 h de uso; 50 días después, el mismo elemento: repetitiva.
    expect(ultima).toMatchObject({ tbf_horas: 240, repetitiva: true, coste_mano_obra: 50, coste_total: 80 });
    expect(primera).toMatchObject({ tbf_horas: null, repetitiva: false });
    expect(r.data.resumen).toMatchObject({ averias: 2, horas_parada: 10, repetitivas: 1, tbf_medio_horas: 240 });

    const solo = await s.api('GET', '/api/averias', { as: jefe, query: { repetitivas: '1' } });
    expect(solo.data.filas.map((f) => f.activo_id)).toEqual([torno]);
    const fechas = await s.api('GET', '/api/averias', {
      as: jefe,
      query: { desde: '2026-02-01', hasta: '2026-02-28' },
    });
    expect(fechas.data.filas.map((f) => f.activo_id)).toEqual([otro]);
  });

  it('con un elemento elegido, el tiempo entre fallos es el de ese elemento', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    const otro = await s.maquina();
    const a = { activo: torno, parada: 1 };
    await averia(s, { ...a, creada: '2026-01-10 08:00:00', horas: 1000, elemento: 'ROD' });
    await averia(s, { ...a, creada: '2026-02-10 08:00:00', horas: 1150, elemento: 'MOT' });
    await averia(s, { activo: otro, parada: 1, creada: '2026-02-20 08:00:00', horas: 900, elemento: 'ROD' });
    await averia(s, { ...a, creada: '2026-03-10 08:00:00', horas: 1240, elemento: 'ROD' });
    const todas = await s.api('GET', '/api/averias', { as: jefe, query: { activo_id: torno } });
    // De la máquina: 1240 − 1150 = 90 h y 1150 − 1000 = 150 h; media, 120 h.
    expect(todas.data.filas.map((f) => f.tbf_horas)).toEqual([90, 150, null]);
    expect(todas.data.resumen.tbf_medio_horas).toBe(120);
    const elemento_id = todas.data.filas[0]!.elemento_id!;
    const solo = await s.api('GET', '/api/averias', { as: jefe, query: { activo_id: torno, elemento_id } });
    // Del elemento: 1240 − 1000 = 240 h.
    expect(solo.data.filas.map((f) => f.tbf_horas)).toEqual([240, null]);
    expect(solo.data.resumen.tbf_medio_horas).toBe(240);
  });

  it('el operador no ve el historial', async () => {
    const s = createTestServer();
    const op = await s.persona({ rol: 'operador' });
    expect((await s.request('GET', '/api/averias', { as: op })).status).toBe(403);
  });
});

describe('panel del correctivo', () => {
  it('lo abierto por estado y las averías repetitivas del último año', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const op = await s.persona({ rol: 'operador' });
    const torno = await s.maquina();
    await s.api('POST', '/api/ordenes', { as: op, body: { activo_id: torno, titulo: 'Pierde aceite' } });
    await s.api('POST', '/api/ordenes', { as: jefe, body: { activo_id: torno, titulo: 'No arranca', prioridad: 1 } });
    const hace = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString().replace('T', ' ').slice(0, 19);
    await averia(s, { activo: torno, creada: hace(40), horas: 10, elemento: 'ROD', parada: 2 });
    await averia(s, { activo: torno, creada: hace(20), horas: 20, elemento: 'ROD', parada: 4 });
    const r = await s.api('GET', '/api/correctivo', { as: jefe });
    expect(r.data.por_estado).toEqual({ aviso: 1, pendiente: 1 });
    expect(r.data.abiertas[0]).toMatchObject({ titulo: 'No arranca', modalidad: 'inmediato' });
    expect(r.data.ultimos_12_meses).toMatchObject({
      averias: 2,
      inmediatas: 2,
      horas_hasta_empezar: 2,
      parada_media_horas: 3,
    });
    expect(r.data.repetitivas[0]).toMatchObject({ activo_id: torno, averias: 2 });
  });

  it('una avería diferida se marca así al crearla', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    const o = await s.api('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Fuga leve', prioridad: 1, modalidad: 'diferido' },
    });
    const d = await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: o.data.id } });
    expect(d.data.modalidad).toBe('diferido');
    const mal = await s.request('POST', '/api/ordenes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'x', tipo: 'correctiva', modalidad: 'predictivo' },
    });
    expect(mal.status).toBe(400);
  });
});
