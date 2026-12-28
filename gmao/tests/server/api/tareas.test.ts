import { describe, expect, it } from 'vitest';
import { estadoTarea } from '../../../apps/server/src/features/tareas/domain/reglas.ts';
import { ejecutarTarea, olvidarEjecuciones } from '../../../apps/server/src/features/tareas/infra/ejecutar.ts';
import { generarPreventivas } from '../../../apps/server/src/features/preventivo/infra/generar.ts';
import { ejecutarProgramados, trabajosProgramados } from '../../../apps/server/src/scheduled.ts';
import type { Env } from '../../../apps/server/src/env.ts';
import { createTestServer } from '../support/server.ts';

const tarea = (run: () => Promise<number>) => ({ id: 'preventivas', nombre: 'Generar preventivas', run });
const falla = tarea(() => Promise.reject(new Error('sin conexión')));
const filas = (s: ReturnType<typeof createTestServer>) =>
  s.db
    .prepare('SELECT ocurrencia, estado, intentos, hechas, error FROM tareas_ejecuciones ORDER BY ocurrencia')
    .all<{ ocurrencia: string; estado: string; intentos: number; hechas: number | null; error: string }>()
    .then((r) => r.results);

describe('tareas automáticas', () => {
  it('la misma hora se hace una sola vez, y todas las tareas quedan apuntadas', async () => {
    const s = createTestServer();
    const hora = new Date('2026-12-28T08:00:00Z');
    await Promise.all(ejecutarProgramados({ DB: s.db } as unknown as Env, hora));
    await Promise.all(ejecutarProgramados({ DB: s.db } as unknown as Env, hora));
    const f = await filas(s);
    expect(f).toHaveLength(trabajosProgramados(hora).length);
    expect(f.every((x) => x.estado === 'bien' && x.ocurrencia === '2026-12-28T08')).toBe(true);
  });

  it('si falla lo intenta otra vez, y si sale bien no queda como error', async () => {
    const s = createTestServer();
    let n = 0;
    const r = await ejecutarTarea(
      s.db,
      tarea(() => (++n === 1 ? Promise.reject(new Error('un corte')) : Promise.resolve(4))),
      'a',
      { pausa: 0 },
    );
    expect(r).toBe('bien');
    expect(await filas(s)).toEqual([{ ocurrencia: 'a', estado: 'bien', intentos: 2, hechas: 4, error: '' }]);
  });

  it('con el cupo del día gastado no insiste', async () => {
    const s = createTestServer();
    const sinCupo = tarea(() => Promise.reject(new Error("exceeded D1's free tier daily row read limit")));
    expect(await ejecutarTarea(s.db, sinCupo, 'a', { pausa: 0 })).toBe('error');
    expect((await filas(s))[0]).toMatchObject({ estado: 'error', intentos: 1 });
  });

  it('no hay dos a la vez, pero una interrumpida deja paso', async () => {
    const s = createTestServer();
    const poner = (hace: string) =>
      s.db
        .prepare(
          `INSERT OR REPLACE INTO tareas_ejecuciones (tarea, ocurrencia, inicio)
           VALUES ('preventivas', 'vieja', datetime('now', ?))`,
        )
        .bind(hace)
        .run();
    const bien = tarea(() => Promise.resolve(0));
    await poner('-5 minutes');
    expect(await ejecutarTarea(s.db, bien, 'a')).toBe('omitida');
    await poner('-16 minutes');
    expect(await ejecutarTarea(s.db, bien, 'a')).toBe('bien');
  });

  it('avisa una sola vez a los tres fallos seguidos, y solo a quien administra la instalación', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    await s.persona({ rol: 'responsable' });
    const avisos = async () =>
      (await s.db.prepare('SELECT usuario_id, texto FROM notificaciones').all<{ usuario_id: number }>()).results;
    await ejecutarTarea(s.db, falla, 'a', { pausa: 0 });
    await ejecutarTarea(s.db, falla, 'b', { pausa: 0 });
    expect(await avisos()).toHaveLength(0);
    await ejecutarTarea(s.db, falla, 'c', { pausa: 0 });
    await ejecutarTarea(s.db, falla, 'd', { pausa: 0 });
    expect((await avisos()).map((a) => a.usuario_id)).toEqual([admin.id]);
  });

  it('quien gestiona la instalación ve cómo van y las vuelve a ejecutar; los demás no', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const jefe = await s.persona({ rol: 'responsable' });
    await ejecutarTarea(s.db, falla, 'a', { pausa: 0 });
    const ver = async () =>
      (await s.api('GET', '/api/tareas-automaticas', { as: admin })).data.find((t) => t.id === 'preventivas');
    expect(await ver()).toMatchObject({ estado: 'error', error: 'sin conexión', fallos_seguidos: 1 });
    await s.db.prepare("UPDATE tareas_ejecuciones SET inicio = datetime('now', '-1 hour')").run();
    const r = await s.api('POST', '/api/tareas-automaticas/{tarea}/ejecutar', {
      as: admin,
      params: { tarea: 'preventivas' },
    });
    expect(r.data).toEqual({ ok: true });
    expect(await ver()).toMatchObject({ estado: 'bien', error: '', fallos_seguidos: 0 });
    expect((await s.request('GET', '/api/tareas-automaticas', { as: jefe })).status).toBe(403);
    expect((await s.request('POST', '/api/tareas-automaticas/otra/ejecutar', { as: admin })).status).toBe(404);
  });

  it('las ejecuciones se olvidan a los 30 días', async () => {
    const s = createTestServer();
    await ejecutarTarea(
      s.db,
      tarea(() => Promise.resolve(0)),
      'a',
    );
    expect(await olvidarEjecuciones(s.db)).toBe(0);
    await s.db.prepare("UPDATE tareas_ejecuciones SET inicio = datetime('now', '-31 days')").run();
    expect(await olvidarEjecuciones(s.db)).toBe(1);
  });

  it('dos generaciones a la vez no crean la misma preventiva dos veces', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const torno = await s.maquina();
    await s.api('POST', '/api/planes', {
      as: jefe,
      body: { activo_id: torno, titulo: 'Engrase', frecuencia_tipo: 'dias', frecuencia_valor: 30 },
    });
    await s.db.prepare("UPDATE planes SET ultima_fecha = '2020-01-01'").run();
    await Promise.allSettled([generarPreventivas(s.db, '2026-12-28'), generarPreventivas(s.db, '2026-12-28')]);
    expect(await s.db.prepare('SELECT COUNT(*) AS n FROM ordenes').first('n')).toBe(1);
  });

  it('el estado distingue lo interrumpido y lo retrasado', () => {
    const ahora = Date.parse('2026-12-28T12:00:00Z');
    expect(estadoTarea(null, ahora)).toBe('sin_ejecutar');
    expect(estadoTarea({ estado: 'en_curso', inicio: '2026-12-28 11:50:00' }, ahora)).toBe('en_curso');
    expect(estadoTarea({ estado: 'en_curso', inicio: '2026-12-28 11:45:00' }, ahora)).toBe('interrumpida');
    expect(estadoTarea({ estado: 'bien', inicio: '2026-12-28 11:00:00' }, ahora)).toBe('bien');
    expect(estadoTarea({ estado: 'bien', inicio: '2026-12-28 09:00:00' }, ahora)).toBe('retrasada');
  });
});
