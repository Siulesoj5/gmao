import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '#lib/api/client.ts';

/** Las claves que recibe el servidor cuando la pantalla repite una escritura (ADR 0021). */
describe('escrituras repetidas', () => {
  const claves: (string | null)[] = [];
  let responder: () => Promise<Response>;
  const bien = () => Promise.resolve(new Response('{"id":1}', { status: 201 }));
  const cortada = () => Promise.reject(new TypeError('Failed to fetch'));
  const avisar = (nombre: string) =>
    api('POST', '/api/almacen/almacenes', { body: { codigo: 'CEN', nombre } as never });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    claves.length = 0;
    vi.stubGlobal('fetch', (_: string, init: RequestInit) => {
      claves.push(new Headers(init.headers).get('idempotency-key'));
      return responder();
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('con dos pulsaciones seguidas se envía una sola vez', async () => {
    responder = bien;
    const [a, b] = await Promise.all([avisar('a'), avisar('a')]);
    expect(a).toEqual(b);
    expect(claves).toHaveLength(1);
    expect(claves[0]).toMatch(/^[0-9a-f]{32}$/);
  });

  it('dos envíos iguales con respuesta son dos operaciones', async () => {
    responder = bien;
    await avisar('b');
    await avisar('b');
    expect(new Set(claves).size).toBe(2);
  });

  it('si se corta la conexión, al repetir lo mismo va la misma clave, y otra si se cambia algo', async () => {
    responder = cortada;
    await expect(avisar('c')).rejects.toThrow();
    responder = bien;
    await avisar('otro');
    await avisar('c');
    expect(claves[2]).toBe(claves[0]);
    expect(claves[1]).not.toBe(claves[0]);
  });

  it('mientras el servidor no sepa cómo acabó, se conserva la clave', async () => {
    responder = () =>
      Promise.resolve(new Response('{"error":"Ya"}', { status: 409, headers: { Idempotencia: 'en-curso' } }));
    await expect(avisar('d')).rejects.toThrow('Ya');
    await expect(avisar('d')).rejects.toThrow('Ya');
    expect(claves[1]).toBe(claves[0]);
  });

  it('a los 10 minutos ya es otra operación', async () => {
    responder = cortada;
    await expect(avisar('e')).rejects.toThrow();
    vi.advanceTimersByTime(10 * 60_000 + 1);
    responder = bien;
    await avisar('e');
    expect(claves[1]).not.toBe(claves[0]);
  });
});
