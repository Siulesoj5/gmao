import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it, vi } from 'vitest';
import CambiarContrasena from '#lib/features/sesion/CambiarContrasena.svelte';
import Entrar from '#lib/features/sesion/Entrar.svelte';
import { Sesion } from '#lib/features/sesion/sesion.svelte.ts';
import { fakeApi, YO } from '../fake-api.ts';

const fuera = { status: 401, body: { error: 'Tienes que entrar' } };

describe('Sesion', () => {
  it('con sesión: «dentro», quién soy y qué puedo hacer', async () => {
    const s = new Sesion(fakeApi({ 'GET /api/yo': { body: YO } }).fetcher);
    await s.cargar();
    expect(s.estado).toBe('dentro');
    expect(s.puede('ordenes.avisar')).toBe(true);
    expect(s.puede('indicadores.ver')).toBe(false);
  });

  it('sin sesión: «fuera», o «primera-cuenta» si aún no hay nadie', async () => {
    const a = new Sesion(
      fakeApi({ 'GET /api/yo': fuera, 'GET /api/estado-inicial': { body: { necesitaPrimeraCuenta: false } } }).fetcher,
    );
    await a.cargar();
    expect(a.estado).toBe('fuera');
    const b = new Sesion(
      fakeApi({ 'GET /api/yo': fuera, 'GET /api/estado-inicial': { body: { necesitaPrimeraCuenta: true } } }).fetcher,
    );
    await b.cargar();
    expect(b.estado).toBe('primera-cuenta');
  });

  it('si el servidor no responde: «sin-conexion»', async () => {
    const s = new Sesion((() => Promise.reject(new TypeError('sin red'))) as unknown as typeof fetch);
    await s.cargar();
    expect(s.estado).toBe('sin-conexion');
  });
});

describe('<Entrar>', () => {
  it('con datos que no valen, el mensaje del servidor', async () => {
    const api = fakeApi({ 'POST /api/entrar': { status: 401, body: { error: 'Email o contraseña incorrectos' } } });
    render(Entrar, { sesion: new Sesion(api.fetcher) });
    await fireEvent.input(screen.getByLabelText('Email'), { target: { value: ' ana@ejemplo.org ' } });
    await fireEvent.input(screen.getByLabelText('Contraseña'), { target: { value: 'mala' } });
    await fireEvent.submit(screen.getByRole('button', { name: 'Entrar' }).closest('form')!);
    await vi.waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Email o contraseña incorrectos'));
    expect(api.calls[0]).toEqual({ key: 'POST /api/entrar', body: { email: 'ana@ejemplo.org', password: 'mala' } });
  });
});

describe('<CambiarContrasena>', () => {
  it('si no coinciden, lo dice sin llamar al servidor', async () => {
    const api = fakeApi({});
    render(CambiarContrasena, { sesion: new Sesion(api.fetcher) });
    await fireEvent.input(screen.getByLabelText('Contraseña nueva'), { target: { value: 'Una-buena.2027' } });
    await fireEvent.input(screen.getByLabelText('Repite la contraseña'), { target: { value: 'otra-cosa' } });
    await fireEvent.submit(screen.getByRole('button', { name: 'Guardar y entrar' }).closest('form')!);
    expect(screen.getByRole('alert').textContent).toBe('Las dos contraseñas no coinciden');
    expect(api.calls).toEqual([]);
  });

  it('guarda la nueva y vuelve a cargar la sesión', async () => {
    const api = fakeApi({ 'POST /api/yo/contrasena': { body: { ok: true } }, 'GET /api/yo': { body: YO } });
    const sesion = new Sesion(api.fetcher);
    render(CambiarContrasena, { sesion });
    for (const label of ['Contraseña nueva', 'Repite la contraseña'])
      await fireEvent.input(screen.getByLabelText(label), { target: { value: 'Una-buena.2027' } });
    await fireEvent.submit(screen.getByRole('button', { name: 'Guardar y entrar' }).closest('form')!);
    await vi.waitFor(() => expect(sesion.estado).toBe('dentro'));
    expect(api.calls[0]?.body).toEqual({ password: 'Una-buena.2027' });
  });
});
