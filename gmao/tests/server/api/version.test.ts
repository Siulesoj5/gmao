import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '../../../apps/server/src/env.ts';
import { MIGRACIONES } from '../../../apps/server/src/features/version/domain/migraciones.ts';
import { avisoRetirada } from '../../../apps/server/src/features/version/infra/http.ts';
import { createTestServer } from '../support/server.ts';

describe('versión instalada', () => {
  it('cualquiera ve la versión y las notas; el esquema, solo quien gestiona los ajustes', async () => {
    const s = createTestServer();
    const tecnica = await s.persona({ rol: 'tecnico' });
    const admin = await s.persona({ rol: 'administrador' });
    const vista = await s.api('GET', '/api/version', { as: tecnica });
    expect(vista.status).toBe(200);
    expect(vista.data).toMatchObject({ plataforma: '0.1.0', api: { actual: 1, admitidas: [1] }, esquema: null });
    expect(vista.data.publicaciones[0]?.version).toBe('0.1.0');
    expect(vista.data.conectores.map((k) => k.clave)).toContain('sensores');
    // Las pruebas montan la base sin el registro de Wrangler.
    expect((await s.api('GET', '/api/version', { as: admin })).data.esquema?.estado).toBe('sin_registro');
    await s.db.prepare('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT)').run();
    const todas = MIGRACIONES.slice(0, -1);
    await s.db.batch(todas.map((m) => s.db.prepare('INSERT INTO d1_migrations (name) VALUES (?)').bind(m)));
    expect((await s.api('GET', '/api/version', { as: admin })).data.esquema).toMatchObject({
      estado: 'faltan',
      faltan: [MIGRACIONES.at(-1)],
    });
    expect((await s.request('GET', '/api/version')).status).toBe(401);
  });

  it('una ruta en retirada avisa mientras dura la transición y responde 410 al llegar la fecha', async () => {
    const app = new Hono<AppEnv>();
    const lista = [
      {
        que: 'Vieja',
        tipo: 'api' as const,
        metodo: 'GET',
        ruta: '/vieja',
        desde: '2026-01-01',
        retirada: '2999-01-01',
        sustituto: '/api/v1/nueva',
      },
      {
        que: 'Pasada',
        tipo: 'api' as const,
        metodo: 'GET',
        ruta: '/pasada',
        desde: '2026-01-01',
        retirada: '2026-06-01',
        sustituto: '/api/v1/nueva',
      },
    ];
    app.use('/api/*', avisoRetirada(lista));
    app.get('/api/vieja', (c) => c.json({ ok: true }));
    app.get('/api/pasada', (c) => c.json({ ok: true }));
    app.get('/api/otra', (c) => c.json({ ok: true }));
    const vieja = await app.request('/api/vieja');
    expect(vieja.status).toBe(200);
    expect(vieja.headers.get('Deprecation')).toBe('@1767225600');
    expect(vieja.headers.get('Sunset')).toBe('Tue, 01 Jan 2999 00:00:00 GMT');
    const pasada = await app.request('/api/pasada');
    expect(pasada.status).toBe(410);
    expect(await pasada.json()).toEqual({ error: 'Ya no está disponible desde el 2026-06-01. Usa /api/v1/nueva' });
    expect((await app.request('/api/otra')).headers.get('Deprecation')).toBeNull();
  });
});
