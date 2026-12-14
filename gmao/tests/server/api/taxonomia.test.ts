import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

describe('taxonomía', () => {
  it('devuelve las tres clases del borrador con sus subunidades y elementos, y las listas de la ISO 14224', async () => {
    const s = createTestServer();
    const p = await s.persona({ rol: 'operador' });
    const { status, data } = await s.api('GET', '/api/taxonomia', { as: p });
    expect(status).toBe(200);
    expect(data.clases.map((c) => c.codigo)).toEqual(['FRE', 'NEU', 'TOR']);
    const torno = data.clases.find((c) => c.codigo === 'TOR')!;
    expect(torno.subunidades.length).toBeGreaterThan(0);
    expect(data.modos.map((m) => m.codigo)).toContain('VIB');
  });
});
