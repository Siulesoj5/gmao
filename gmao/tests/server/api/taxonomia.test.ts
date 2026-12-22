import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

describe('taxonomía', () => {
  it('devuelve las clases del borrador con sus subunidades y elementos, y las listas de la ISO 14224', async () => {
    const s = createTestServer();
    const p = await s.persona({ rol: 'operador' });
    const { status, data } = await s.api('GET', '/api/taxonomia', { as: p });
    expect(status).toBe(200);
    const codigos = data.clases.map((c) => c.codigo);
    expect(codigos).toHaveLength(16);
    expect(codigos).toEqual(expect.arrayContaining(['FRE', 'NEU', 'TOR', 'TCN', 'CMZ', 'OTR']));
    // Con todas se puede clasificar una avería, y el mecanismo esperado de cada elemento existe.
    const mecanismos = data.mecanismos.map((m) => m.codigo);
    for (const c of data.clases) {
      const elementos = c.subunidades.flatMap((s) => s.elementos);
      expect(elementos.length, c.nombre).toBeGreaterThan(2);
      for (const e of elementos) expect(mecanismos, `${c.nombre}: ${e.nombre}`).toContain(e.mecanismo_esperado);
      for (const s of c.subunidades) expect(s.elementos.length, `${c.nombre}: ${s.nombre}`).toBeGreaterThan(0);
    }
    const torno = data.clases.find((c) => c.codigo === 'TOR')!;
    expect(torno.subunidades.length).toBeGreaterThan(0);
    expect(data.modos.map((m) => m.codigo)).toContain('VIB');
  });
});
