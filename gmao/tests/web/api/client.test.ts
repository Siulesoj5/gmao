import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, datosListos } from '#lib/api/client.ts';
import { fakeApi } from '../fake-api.ts';

describe('consultas recordadas', () => {
  let servidor: ReturnType<typeof fakeApi>;
  let n = 0;
  const consultas = () => servidor.calls.filter((c) => c.key === 'GET /api/activos').length;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    n = 0;
    servidor = fakeApi({
      'GET /api/activos': () => ({ body: [{ id: ++n }] }),
      'POST /api/salir': { body: {} },
    });
    vi.stubGlobal('fetch', servidor.fetcher);
  });
  afterEach(async () => {
    // Una escritura deja la memoria vacía para la prueba siguiente.
    await api('POST', '/api/salir');
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('al volver a pedir lo mismo no se pregunta otra vez, y cada pantalla recibe su copia', async () => {
    const a = await api('GET', '/api/activos');
    a.length = 0;
    expect(await api('GET', '/api/activos')).toEqual([{ id: 1 }]);
    expect(consultas()).toBe(1);
  });

  it('a los 30 segundos se vuelve a preguntar', async () => {
    await api('GET', '/api/activos');
    vi.advanceTimersByTime(30_001);
    expect(await api('GET', '/api/activos')).toEqual([{ id: 2 }]);
  });

  it('después de guardar algo se vuelve a preguntar, también si se guardó con otro fetcher', async () => {
    await api('GET', '/api/activos');
    await api('POST', '/api/salir', { fetcher: servidor.fetcher });
    expect(await api('GET', '/api/activos')).toEqual([{ id: 2 }]);
  });

  it('un error no se recuerda', async () => {
    vi.stubGlobal('fetch', fakeApi({ 'GET /api/activos': { status: 500, body: { error: 'Mal' } } }).fetcher);
    await expect(api('GET', '/api/activos')).rejects.toThrow('Mal');
    vi.stubGlobal('fetch', servidor.fetcher);
    expect(await api('GET', '/api/activos')).toEqual([{ id: 1 }]);
  });

  it('con un fetcher propio se pregunta siempre', async () => {
    await api('GET', '/api/activos', { fetcher: servidor.fetcher });
    await api('GET', '/api/activos', { fetcher: servidor.fetcher });
    expect(consultas()).toBe(2);
  });

  it('datosListos espera también a las peticiones encadenadas', async () => {
    let fin = false;
    void api('GET', '/api/activos')
      .then(() => api('GET', '/api/activos', { fetcher: servidor.fetcher }))
      .then(() => (fin = true));
    await datosListos();
    expect(fin).toBe(true);
  });
});
