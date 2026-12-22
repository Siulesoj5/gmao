import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Avisos from '#lib/ui/Avisos.svelte';
import { ApiError } from '#lib/api/client.ts';
import { avisos } from '#lib/ui/toast.svelte.ts';

const boton = () => screen.queryByRole('button', { name: 'Deshacer' });
/** Deja que terminen las promesas de `deshacer` sin mover el reloj. */
const respiro = async () => {
  await vi.advanceTimersByTimeAsync(0);
  await tick();
};

describe('avisos con «Deshacer»', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    history.replaceState(null, '', '/ordenes');
    render(Avisos);
  });
  afterEach(() => {
    for (const a of avisos.items) avisos.quitar(a.id);
    vi.useRealTimers();
  });

  it('sale 8 segundos y se va solo; uno normal, 3,5', async () => {
    avisos.hecho('Guardado', vi.fn(), vi.fn());
    avisos.ok('Copiado');
    await vi.advanceTimersByTimeAsync(3600);
    expect(screen.queryByText('Copiado')).toBeNull();
    expect(boton()).toBeTruthy();
    await vi.advanceTimersByTimeAsync(4500);
    expect(boton()).toBeNull();
  });

  it('con el ratón encima no se va', async () => {
    avisos.hecho('Guardado', vi.fn(), vi.fn());
    await tick();
    const aviso = screen.getByRole('status');
    await fireEvent.pointerEnter(aviso);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(boton()).toBeTruthy();
    await fireEvent.pointerLeave(aviso);
    await vi.advanceTimersByTimeAsync(8100);
    expect(boton()).toBeNull();
  });

  it('al pulsarlo revierte, vuelve a cargar la pantalla y lo dice', async () => {
    const pasos: string[] = [];
    avisos.hecho(
      'Guardado',
      async () => pasos.push('revertir'),
      () => pasos.push('recargar'),
    );
    await tick();
    await fireEvent.click(boton()!);
    await respiro();
    expect(pasos).toEqual(['revertir', 'recargar']);
    expect(screen.getByText('Cambio deshecho')).toBeTruthy();
    expect(boton()).toBeNull();
  });

  it('desde otra pantalla vuelve a montar la actual, no la de antes', async () => {
    const recargar = vi.fn();
    const antes = avisos.remontar;
    avisos.hecho('Guardado', async () => undefined, recargar);
    await tick();
    history.replaceState(null, '', '/activos');
    await fireEvent.click(boton()!);
    await respiro();
    expect(recargar).not.toHaveBeenCalled();
    expect(avisos.remontar).toBe(antes + 1);
  });

  it('si el servidor no deja, dice por qué', async () => {
    avisos.hecho('Orden pendiente', () => Promise.reject(new ApiError(409, 'Ha pasado demasiado tiempo')), vi.fn());
    await tick();
    await fireEvent.click(boton()!);
    await respiro();
    expect(screen.getByRole('alert').textContent).toContain('No se ha podido deshacer: Ha pasado demasiado tiempo');
  });

  it('solo se deshace el último cambio', async () => {
    const primero = vi.fn();
    const segundo = vi.fn(async () => undefined);
    avisos.hecho('Uno', primero, vi.fn());
    avisos.hecho('Dos', segundo, vi.fn());
    await tick();
    expect(screen.getAllByRole('button', { name: 'Deshacer' })).toHaveLength(1);
    await fireEvent.click(boton()!);
    await respiro();
    expect(segundo).toHaveBeenCalledOnce();
    expect(primero).not.toHaveBeenCalled();
  });
});
