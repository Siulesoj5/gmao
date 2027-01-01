import { beforeEach, describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';
import { zip } from '../support/zip.ts';

const b64 = (d: string | Uint8Array) => Buffer.from(d as string, 'latin1').toString('base64');

describe('hojas de cálculo, planos y copias de autómatas', () => {
  let s: ReturnType<typeof createTestServer>;
  let jefe: Awaited<ReturnType<typeof s.persona>>;
  let maquina: number;
  const subir = (nombre: string, datos: string | Uint8Array, extra = {}) =>
    s.request('POST', '/api/adjuntos', {
      as: jefe,
      body: {
        ...{ entidad: 'activo', entidad_id: maquina, nombre, tipo: 'application/octet-stream', datos: b64(datos) },
        ...extra,
      },
    });
  beforeEach(async () => {
    s = createTestServer();
    jefe = await s.persona({ rol: 'responsable' });
    maquina = await s.maquina({ codigo: 'TOR-1' });
  });

  it('se guardan y se descargan, sin que el navegador los interprete', async () => {
    const r = await subir('Cuadro.dwg', 'AC1032 plano');
    expect(r.status).toBe(201);
    const { id, retenido } = (await r.json()) as { id: number; retenido: string };
    expect(retenido).toBe('');
    const d = await s.request('GET', `/api/adjuntos/${id}`, { as: jefe });
    expect(d.headers.get('content-type')).toBe('application/octet-stream');
    expect(d.headers.get('content-disposition')).toMatch(/^attachment; .*Cuadro\.dwg$/);
    expect(await d.text()).toBe('AC1032 plano');
  });

  it('con macros se retiene, y no sirve de foto principal', async () => {
    const r = (await (await subir('horas.xlsm', zip(['xl/vbaProject.bin']))).json()) as {
      id: number;
      retenido: string;
    };
    expect(r.retenido).toContain('macros');
    expect((await s.request('GET', `/api/adjuntos/${r.id}`, { as: jefe })).status).toBe(403);
    const plano = (await (await subir('a.dwg', 'AC1032')).json()) as { id: number };
    const f = await s.request('PUT', `/api/activos/${maquina}/foto`, { as: jefe, body: { foto_id: plano.id } });
    expect(f.status).toBeGreaterThanOrEqual(400);
  });

  it('un programa no entra, ni con otro nombre', async () => {
    expect((await subir('a.exe', 'MZ')).status).toBe(400);
    expect((await subir('a.zap17', 'MZ')).status).toBe(400);
  });
});
