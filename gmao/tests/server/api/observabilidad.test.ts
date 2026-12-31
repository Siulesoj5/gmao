import { describe, expect, it } from 'vitest';
import { horaDe } from '../../../apps/server/src/features/observabilidad/domain/metricas.ts';
import { revisarObservabilidad } from '../../../apps/server/src/features/observabilidad/infra/http.ts';
import { createTestServer } from '../support/server.ts';

type S = ReturnType<typeof createTestServer>;
type P = Awaited<ReturnType<S['persona']>>;

const avisos = (s: S, a: P) =>
  s.db
    .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND tipo = 'alarma' ORDER BY id")
    .bind(a.id)
    .all<{ texto: string }>()
    .then((r) => r.results.map((x) => x.texto));

/** Apunta a mano los contadores de una hora, como los dejaría el servidor. */
const contar = (s: S, hora: string, grupo: string, peticiones: number, errores: number, ms_total: number) =>
  s.db
    .prepare(
      `INSERT INTO metricas_peticiones (hora, grupo, peticiones, errores, rechazadas, lentas, ms_total, ms_max)
         VALUES (?, ?, ?, ?, 0, 0, ?, 0)
       ON CONFLICT (hora, grupo) DO UPDATE SET peticiones = peticiones + excluded.peticiones,
         errores = errores + excluded.errores, ms_total = ms_total + excluded.ms_total`,
    )
    .bind(hora, grupo, peticiones, errores, ms_total)
    .run();

describe('observabilidad', () => {
  it('cuenta cada petición en su hora y su grupo, y devuelve su identificador', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const r = await s.request('GET', '/api/expedientes', { as: admin });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-correlacion')).toBeTruthy();
    await s.request('GET', '/api/no-existe-esto', { as: admin });
    await s.request('POST', '/api/observabilidad/umbrales/errores', {
      as: await s.persona({ rol: 'consulta' }),
      body: {},
    });
    await s.settle();
    const filas = await s.db
      .prepare('SELECT grupo, peticiones, errores, rechazadas FROM metricas_peticiones ORDER BY grupo')
      .all<{ grupo: string; peticiones: number; errores: number; rechazadas: number }>();
    expect(filas.results).toEqual(
      expect.arrayContaining([
        { grupo: 'expedientes', peticiones: 1, errores: 0, rechazadas: 0 },
        { grupo: 'observabilidad', peticiones: 1, errores: 0, rechazadas: 1 },
        { grupo: 'sin_ruta', peticiones: 1, errores: 0, rechazadas: 1 },
      ]),
    );
    // Sin la dirección pedida: la ruta inventada no crea un grupo.
    expect(filas.results.some((f) => f.grupo.includes('existe'))).toBe(false);
  });

  it('enseña las métricas a quien atiende o administra la central, y a nadie más', async () => {
    const s = createTestServer();
    const otra = await s.organizacion();
    const admin = await s.persona({ rol: 'administrador' });
    const soporte = await s.persona({ rol: 'soporte' });
    const tecnico = await s.persona({ rol: 'tecnico' });
    const ajeno = await s.persona({ rol: 'administrador', organizacion_id: otra });
    const hora = horaDe(new Date());
    await contar(s, hora, 'ordenes', 1000, 10, 250_000);
    const r = await s.api('GET', '/api/observabilidad', { as: admin });
    expect(r.status).toBe(200);
    const m = Object.fromEntries(r.data.metricas.map((x) => [x.metrica, x]));
    // 10 fallos en 1000 peticiones: 1 % (aviso desde 1 %); 250 ms de media; 99 % de disponibilidad (crítico bajo 99 %
    // no: 99 no está por debajo de 99, así que es aviso).
    expect(m.errores).toMatchObject({ valor: 1, nivel: 'aviso' });
    expect(m.latencia).toMatchObject({ valor: 250, nivel: 'bien' });
    expect(m.disponibilidad).toMatchObject({ valor: 99, nivel: 'aviso' });
    expect(m.copias).toMatchObject({ valor: null, nivel: 'sin_datos' });
    expect(r.data.puede_ajustar).toBe(true);
    expect((await s.api('GET', '/api/observabilidad', { as: soporte })).data.puede_ajustar).toBe(false);
    expect((await s.api('GET', '/api/observabilidad', { as: tecnico })).status).toBe(403);
    expect((await s.api('GET', '/api/observabilidad', { as: ajeno })).status).toBe(403);
  });

  it('cambia los umbrales con sentido y lo deja en la auditoría', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const soporte = await s.persona({ rol: 'soporte' });
    const umbral = (as: P, metrica: 'errores' | 'latencia', body: Record<string, unknown>) =>
      s.request('POST', `/api/observabilidad/umbrales/${metrica}`, { as, body });
    expect((await umbral(soporte, 'errores', { aviso: 2, critico: 10 })).status).toBe(403);
    expect((await umbral(admin, 'errores', { aviso: 10, critico: 2 })).status).toBe(400);
    expect((await s.request('POST', '/api/observabilidad/umbrales/inventada', { as: admin, body: {} })).status).toBe(
      404,
    );
    const r = await s.api('POST', '/api/observabilidad/umbrales/{metrica}', {
      as: admin,
      params: { metrica: 'errores' },
      body: { aviso: 2, critico: 10 },
    });
    expect(r.data).toEqual({ metrica: 'errores', aviso: 2, critico: 10, activo: true });
    const g = await s.api('GET', '/api/observabilidad', { as: admin });
    expect(g.data.metricas.find((x) => x.metrica === 'errores')).toMatchObject({ aviso: 2, critico: 10 });
    const a = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'observabilidad.umbral'")
      .first<string>('detalle');
    expect(a).toBe('Fallos del servidor: aviso 1 → 2, crítico 5 → 10');
  });

  it('la alerta de prueba llega al responsable sin secretos ni datos de nadie', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador', nombre: 'Administración central' });
    const responsable = await s.persona({ rol: 'tecnico', nombre: 'Guardia de sistemas' });
    const otro = await s.persona({ rol: 'administrador', nombre: 'Otra administradora' });
    // Una cuenta técnica con su credencial, para comprobar que no aparece en ningún aviso.
    const cuenta = await s.api('POST', '/api/cuentas-tecnicas', {
      as: admin,
      body: { nombre: 'Sensores', finalidad: 'Medidas', rol: 'tecnico', responsable_id: admin.id },
    });
    const secreto = cuenta.data.credencial;
    // Sin responsable: a quien gestiona los ajustes de la central (las dos personas administradoras).
    const r1 = await s.api('POST', '/api/observabilidad/prueba', { as: admin, body: {} });
    expect(r1.data.avisados).toBe(2);
    await s.api('POST', '/api/observabilidad/umbrales/{metrica}', {
      as: admin,
      params: { metrica: 'copias' },
      body: { aviso: 26, critico: 48, responsable_id: responsable.id },
    });
    const r2 = await s.api('POST', '/api/observabilidad/prueba', { as: admin, body: { metrica: 'copias' } });
    expect(r2.data.avisados).toBe(1);
    const recibidos = await avisos(s, responsable);
    expect(recibidos).toEqual([expect.stringContaining('Alerta de prueba')]);
    expect(await avisos(s, otro)).toHaveLength(1);
    const todo = JSON.stringify(
      (await s.db.prepare("SELECT texto, enlace FROM notificaciones WHERE tipo = 'alarma'").all()).results,
    );
    for (const prohibido of [secreto, 'Sensores', 'Administración central', 'Guardia', 'Organización'])
      expect(todo).not.toContain(prohibido);
    const historial = await s.api('GET', '/api/observabilidad', { as: admin });
    expect(historial.data.alertas.map((x) => [x.metrica, x.nivel, x.avisados])).toEqual([
      ['copias', 'prueba', 1],
      ['disponibilidad', 'prueba', 2],
    ]);
    expect((await s.request('POST', '/api/observabilidad/prueba', { as: responsable, body: {} })).status).toBe(403);
    expect(
      (
        await s.api('POST', '/api/observabilidad/umbrales/{metrica}', {
          as: admin,
          params: { metrica: 'copias' },
          body: { aviso: 26, critico: 48, responsable_id: cuenta.data.id },
        })
      ).status,
    ).toBe(400);
  });

  it('la tarea avisa una vez por hora de lo que pasa de su umbral, y no de lo apagado', async () => {
    const s = createTestServer();
    const admin = await s.persona({ rol: 'administrador' });
    const ahora = new Date();
    await contar(s, horaDe(ahora), 'ordenes', 100, 8, 300_000); // 8 % de fallos: crítico; 3000 ms de media: crítico
    expect(await revisarObservabilidad(s.db, ahora)).toBe(3); // fallos, tiempo medio y disponibilidad (92 %)
    expect(await revisarObservabilidad(s.db, ahora)).toBe(0);
    const recibidos = await avisos(s, admin);
    expect(recibidos).toContain('Crítico: fallos del servidor en 8 % (crítico desde 5 %)');
    expect(recibidos).toContain('Crítico: tiempo medio de respuesta en 3000 ms (crítico desde 2000 ms)');
    await s.api('POST', '/api/observabilidad/umbrales/{metrica}', {
      as: admin,
      params: { metrica: 'latencia' },
      body: { aviso: 800, critico: 2000, activo: false },
    });
    const luego = new Date(ahora.getTime() + 30 * 60_000 + 3_600_000);
    await contar(s, horaDe(luego), 'ordenes', 100, 8, 300_000);
    expect(await revisarObservabilidad(s.db, luego)).toBe(2);
    // Las métricas de hace más de 30 días se borran.
    await contar(s, '2026-01-01 00:00', 'ordenes', 1, 0, 1);
    await revisarObservabilidad(s.db, luego);
    expect(
      await s.db.prepare("SELECT COUNT(*) AS n FROM metricas_peticiones WHERE hora = '2026-01-01 00:00'").first('n'),
    ).toBe(0);
  });
});
