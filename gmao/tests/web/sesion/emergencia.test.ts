import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EmergenciaCuenta from '#lib/features/sesion/EmergenciaCuenta.svelte';
import { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
import { fakeApi, YO } from '../fake-api.ts';

afterEach(() => vi.unstubAllGlobals());

describe('acceso de emergencia en Mi cuenta', () => {
  it('se activa con un motivo y luego se puede terminar', async () => {
    let acceso: object | null = null;
    const { fetcher, calls } = fakeApi({
      'GET /api/yo': { body: YO },
      'GET /api/emergencia': () => ({ body: { designada: true, horas_maximas: 4, acceso } }),
      'POST /api/emergencia': () => {
        acceso = {
          id: 7,
          motivo: 'Avería',
          desde: '2026-12-28 08:00:00',
          hasta: '2026-12-28 12:00:00',
          estado: 'en_curso',
        };
        return { status: 201, body: { id: 7, hasta: '2026-12-28 12:00:00' } };
      },
    });
    vi.stubGlobal('fetch', fetcher);
    render(EmergenciaCuenta, { sesion: new Sesion(fetcher) });
    await fireEvent.input(await screen.findByLabelText('Motivo'), { target: { value: 'Avería' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Activar' }));
    expect(await screen.findByRole('button', { name: 'Terminar ahora' })).toBeTruthy();
    expect(calls.find((c) => c.key === 'POST /api/emergencia')?.body).toEqual({ motivo: 'Avería', horas: 4 });
  });
});
