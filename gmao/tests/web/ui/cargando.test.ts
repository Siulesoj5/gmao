import { render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { ApiError } from '#lib/api/client.ts';
import PantallaDePrueba from './PantallaDePrueba.svelte';

/** Una promesa que la prueba resuelve cuando quiere. */
function pendiente() {
  let resolve!: (v: string) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<string>((ok, mal) => ([resolve, reject] = [ok, mal]));
  return { promise, resolve, reject };
}

describe('Cargando', () => {
  it('la primera vez enseña «Cargando…» y después el contenido', async () => {
    const p = pendiente();
    render(PantallaDePrueba, { promesa: p.promise });
    expect(screen.getByRole('status').textContent).toBe('Cargando…');
    p.resolve('uno');
    expect(await screen.findByText('Dato: uno')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('al volver a cargar deja lo anterior a la vista y no borra lo que se estaba escribiendo', async () => {
    const { rerender } = render(PantallaDePrueba, { promesa: Promise.resolve('uno') });
    const campo = (await screen.findByLabelText('Comentario')) as HTMLInputElement;
    campo.value = 'a medias';
    const p = pendiente();
    await rerender({ promesa: p.promise });
    expect(screen.getByText('Dato: uno')).toBeTruthy();
    expect(screen.queryByText('Cargando…')).toBeNull();
    expect(screen.getByRole('progressbar')).toBeTruthy();
    p.resolve('dos');
    expect(await screen.findByText('Dato: dos')).toBeTruthy();
    expect(screen.getByLabelText('Comentario')).toBe(campo);
    expect(campo.value).toBe('a medias');
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('una respuesta antigua que llega tarde no pisa a la nueva', async () => {
    const vieja = pendiente();
    const { rerender } = render(PantallaDePrueba, { promesa: vieja.promise });
    await rerender({ promesa: Promise.resolve('nueva') });
    await screen.findByText('Dato: nueva');
    vieja.resolve('vieja');
    await vieja.promise;
    await rerender({});
    expect(screen.getByText('Dato: nueva')).toBeTruthy();
  });

  it('si falla al volver a cargar, avisa y conserva lo que había', async () => {
    const { rerender } = render(PantallaDePrueba, { promesa: Promise.resolve('uno') });
    await screen.findByText('Dato: uno');
    await rerender({ promesa: Promise.reject(new ApiError(500, 'Se ha roto')) });
    expect((await screen.findByRole('alert')).textContent).toBe('Se ha roto');
    expect(screen.getByText('Dato: uno')).toBeTruthy();
  });

  it('callado no enseña ni la espera ni el error', async () => {
    const p = pendiente();
    render(PantallaDePrueba, { promesa: p.promise, callado: true });
    expect(screen.queryByRole('status')).toBeNull();
    p.reject(new ApiError(500, 'Se ha roto'));
    await p.promise.catch(() => undefined);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
